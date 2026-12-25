"""One read of narration.json with a stock ElevenLabs voice, plus the second each word starts.
Usage: ELEVENLABS_API_KEY=... python3 voice.py <out folder>   (a second run reuses the saved read)"""
import base64, json, math, os, pathlib, re, subprocess, sys, urllib.request

VOICE, MODEL = 'iP95p4xoKVk53GoZ742B', 'eleven_multilingual_v2'   # "Chris", a stock voice
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
parts = json.load(open(pathlib.Path(__file__).with_name('narration.json')))
text = '\n\n'.join(p['say'] for p in parts)
read = out / 'read.json'
if not read.exists() or json.loads(read.read_text())['text'] != text:
    body = json.dumps({'text': text, 'model_id': MODEL, 'seed': 7, 'voice_settings': {'stability': 0.5, 'similarity_boost': 0.75, 'style': 0.15, 'speed': 1.0}}).encode()
    r = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_192', body,
                               {'xi-api-key': os.environ['ELEVENLABS_API_KEY'], 'content-type': 'application/json'})
    d = json.load(urllib.request.urlopen(r, timeout=180))
    (out / 'read.mp3').write_bytes(base64.b64decode(d['audio_base64']))
    read.write_text(json.dumps({'text': text, 'alignment': d['alignment']}))
a = json.loads(read.read_text())['alignment']
start, end = a['character_start_times_seconds'], a['character_end_times_seconds']
assert ''.join(a['characters']) == text, 'the timings do not match the text'

# Cut the read between parts, in the middle of the silence, and rejoin it with the pauses the picture needs.
spans, i = [], 0
for p in parts:
    spans.append((i, i + len(p['say']))); i += len(p['say']) + 2
cuts = [0.0] + [(end[b - 1] + start[c]) / 2 for (_, b), (c, _) in zip(spans, spans[1:])] + [end[-1] + 0.25]
t, scenes, filters = 0.0, [], []
for k, (p, (s, e)) in enumerate(zip(parts, spans)):
    lead = 0.3 if k == 0 else 0.0
    words = [{'w': m.group(), 'at': round(t + lead + start[s + m.start()] - cuts[k], 3), 'end': round(t + lead + end[s + m.end() - 1] - cuts[k], 3)} for m in re.finditer(r'\S+', p['say'])]
    length = math.ceil((lead + cuts[k + 1] - cuts[k] + p['pad']) * 30) / 30   # whole frames, so scenes filmed apart join exactly
    filters.append(f'[0:a]atrim={cuts[k]:.3f}:{cuts[k + 1]:.3f},asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=0.01,adelay={int(lead * 1000)}:all=1,apad=whole_dur={length:.5f}[p{k}]')
    scenes.append({'id': p['id'], 'at': round(t, 5), 'end': round(t + length, 5), 'words': words}); t += length
graph = ';'.join(filters) + ';' + ''.join(f'[p{k}]' for k in range(len(parts))) + f'concat=n={len(parts)}:v=0:a=1[j];[j]loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000[o]'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', out / 'read.mp3', '-filter_complex', graph, '-map', '[o]', '-ac', '2', out / 'voice.wav'], check=True)
(out / 'scenes.json').write_text(json.dumps(scenes, indent=1))
print(f'{t:.1f} seconds, {len(text)} characters')
for s in scenes: print(f"{s['at']:7.2f} {s['end']:7.2f} {s['id']}")
