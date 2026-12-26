#!/usr/bin/env python3
"""Reproduce every number the app shows about its estimate. Standard library only, under a minute.

Three documents with a fixed list of known mistakes, checked by many people who were told not to confer:
  paper   22 people, 38 mistakes (37 planted, one found later), an 18-page technical paper (Wohlin, Runeson and
          Brantestam, 1995)
  garage  15 people, 30 defects, a parking garage specification (Regnell, Runeson and Thelin, 2000)
  bank    15 people, 29 defects, a cash machine specification (same study)
and 50 student essays that ten people each corrected (Bryant and Ng, 2015), where nobody knows every mistake, so one
counts as real when at least half of the other eight readers marked it.

Then two studies that played no part in choosing the settings. They were scored once, after the settings were fixed:
  review1  programmers looking for 22 known bugs in three code changes (Baum, Schneider and Bacchelli, 2019)
  review2  the same bugs, other programmers, most of whom found very little (Goncalves et al., 2022)

The app gives no number when two readers share no mistake, and neither does the textbook formula, so those pairs are
counted but not scored.

None of it is copied here. Put it in one folder, then run:  python3 study/check.py <folder>
  curl -L -o paper.pdf https://www.wohlin.eu/stvr95.pdf && pdftotext -layout paper.pdf
  curl -L -o specs.pdf https://lup.lub.lu.se/search/files/2596645/777880.pdf && pdftotext -layout specs.pdf
  curl -L -O https://www.comp.nus.edu.sg/~nlp/sw/10gec_annotations.zip && unzip 10gec_annotations.zip
  curl -L -o review1.zip https://ndownloader.figshare.com/files/12991244 && unzip -p review1.zip "*/results.csv" > review1.csv
  curl -L -o review2.csv https://zenodo.org/api/records/5653341/files/AllDevelopers.csv/content
"""
import csv, html, itertools, math, random, re, statistics as st, sys
from functools import lru_cache
from pathlib import Path

root, app = Path(sys.argv[1]), (Path(__file__).parent.parent / "src/estimate.ts").read_text()
CLUMPING = [float(x) for x in re.search(r"CLUMPING = \[(.*?)\]", app)[1].split(",")]
SEEN, WEIGHT = (float(re.search(rf"\b{k} = ([\d.]+)", app)[1]) for k in ("SEEN", "WEIGHT"))

@lru_cache(None)
def guess(found, shared, seen=SEEN, weight=WEIGHT, clumping=tuple(CLUMPING)):
    """The same sum as src/estimate.ts: (low, middle, high)."""
    tries = []
    for c in clumping:
        for i in range(50):
            m = (i + 0.5) / 50; luck = m * (1 - m)
            both, one = m * m + c * luck, 2 * luck * (1 - c)
            tries.append(((seen * weight - 1) * math.log(m) + ((1 - seen) * weight - 1) * math.log(1 - m)
                          + shared * math.log(both / (both + one)) + (found - shared) * math.log(one / (both + one)), 1 - both - one))
    best = max(t[0] for t in tries); total = math.log(sum(math.exp(t[0] - best) for t in tries))
    now = [math.exp(f - best - total + found * math.log(1 - n)) for f, n in tries]; at, run, hidden = [], 0.0, 0
    while len(at) < 3:
        run += sum(now)
        while len(at) < 3 and (run >= (0.1, 0.5, 0.9)[len(at)] or hidden > 100 * found): at.append(hidden)
        now = [p * n * (found + hidden) / (hidden + 1) for p, (_, n) in zip(now, tries)]; hidden += 1
    return tuple(at)

def table(name, title, columns):
    """Read a mistakes-by-readers table of 0s and 1s. The printed sums catch any misread row."""
    rows, on = {}, False
    for line in (root / name).read_text(encoding="utf8", errors="replace").splitlines():
        if re.match(rf"\s*{title}\. ", line, re.I): on = True
        elif on and re.match(r"\s*S(um)?\s+\d", line): break
        elif on and re.fullmatch(r"[\s\d]+", line) and len(n := [int(x) for x in line.split()]) > 1:
            marks, at = [], 1
            for size in columns:
                assert sum(n[at:at + size]) == n[at + size], line
                marks += n[at:at + size]; at += size + 1
            rows[n[0]] = marks
    assert sorted(rows) == list(range(1, len(rows) + 1)) and rows, title
    return [rows[k] for k in sorted(rows)]

groups = [table("paper.txt", f"Table {t}", [size]) for t, size in ((5, 7), (6, 7), (7, 8))]
known = {"paper": [a + b + c for a, b, c in zip(*groups)], "garage": table("specs.txt", "Table 5", [5, 5, 5]), "bank": table("specs.txt", "Table 6", [5, 5, 5])}
assert [(len(m), len(m[0])) for m in known.values()] == [(38, 22), (30, 15), (29, 15)]

def pairs(marks, size=None, times=1):
    """One case for every pair of readers, on all the mistakes or a random few of them."""
    rnd = random.Random(1)
    for _ in range(times):
        some = range(len(marks)) if size is None else rnd.sample(range(len(marks)), size)
        for x, y in itertools.combinations(range(len(marks[0])), 2):
            yield case({i for i in some if marks[i][x]}, {i for i in some if marks[i][y]}, len(some))

def case(a, b, real):
    """(found, shared, hidden, what the textbook formula says is hidden, what this app's first version said)"""
    found, shared = len(a | b), len(a & b)
    if not shared: return found, 0, real - found, None, None
    return found, shared, real - found, len(a) * len(b) / shared - found, found * math.exp(-0.37 - 2.231 * shared / found)

def load(n):
    out = []
    for line in next(root.rglob(f"A{n}.m2")).open(encoding="utf8"):
        if line.startswith("S "): out.append((line[2:].split(), set()))
        elif line.startswith("A "):
            span, kind = line[2:].split("|||")[:2]; start = int(span.split()[0])
            if start >= 0 and kind.lower() != "noop": out[-1][1].add(start)  # one mark per word, where the correction starts
    return out

people = [load(n) for n in range(1, 11)]
sgml = next(root.rglob("A1.sgml")).read_text(encoding="utf8")  # which sentences belong to which essay, from their lengths
texts = [re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]+>", "", t))) for t in re.findall(r"<TEXT>(.*?)</TEXT>", sgml, re.S)]
essays, i = [], 0
for t in texts:
    start, seen = i, 0
    while i < len(people[0]) and seen < len(t) * 0.985: seen += len("".join(people[0][i][0])); i += 1
    essays.append((start, i))
assert len(essays) == 50 and essays[-1][1] == len(people[0])

def essay_pairs(size, skim=False):
    for x, y in itertools.combinations(range(10), 2):
        rest = [k for k in range(10) if k not in (x, y)]
        for s, e in essays:
            for q in range(s, e, size):
                votes = {}
                for j in range(q, min(q + size, e)):
                    for k in rest:
                        for w in people[k][j][1]: votes[j, w] = votes.get((j, w), 0) + 1
                real = {p for p, v in votes.items() if v >= 4}
                yield case(*({p for p in real if p[1] in people[r][p[0]][1] and (not skim or votes[p] >= 7)} for r in (x, y)), len(real))

def habits(rows):
    """How much one reader catches, and how much of the luck belongs to the mistake."""
    real = sum(r[0] + r[2] for r in rows); both = sum(r[1] for r in rows) / real; seen = both + sum(r[0] - r[1] for r in rows) / real / 2
    return seen, (both - seen ** 2) / (seen * (1 - seen))

def settings(kinds):
    """SEEN, WEIGHT and five steps of CLUMPING across what these documents show."""
    m, clump = st.mean(k[0] for k in kinds), [k[1] for k in kinds]
    return m, m * (1 - m) / st.pvariance([k[0] for k in kinds]) - 1, tuple(min(clump) + i / 4 * (max(clump) - min(clump)) for i in range(5))

whole = {k: list(pairs(m)) for k, m in known.items()} | {"essays": list(essay_pairs(10**6))}
habit = {k: habits(rows) for k, rows in whole.items()}
print("What one reader catches, and clumping: " + ", ".join(f"{k} {a:.2f} {b:.2f}" for k, (a, b) in habit.items()))
print("Settings from all four: SEEN %.2f, WEIGHT %.0f" % settings(habit.values())[:2] + f". The app's CLUMPING runs a little wider than these, {CLUMPING[0]} to {CLUMPING[-1]}")

def score(name, rows, *own):
    """Average guess, how far off it was, and for this app how often its range held."""
    rows = list(rows); usable = [r for r in rows if r[1]]; ours = [guess(r[0], r[1], *own) for r in usable]
    mean = lambda f: st.mean(f(r, g) for r, g in zip(usable, ours))
    off = lambda f: f"{mean(f):4.1f} (off by {mean(lambda r, g: abs(f(r, g) - r[2])):4.1f})"
    print(f"  {name:20} found {mean(lambda r, g: r[0]):4.1f}, still hiding {mean(lambda r, g: r[2]):4.1f} | textbook {off(lambda r, g: r[3])}"
          f" | first version {off(lambda r, g: r[4])} | app {off(lambda r, g: g[1])}, range held {100 * mean(lambda r, g: g[0] <= r[2] <= g[2]):.0f}%"
          f" | shared nothing: {len(rows) - len(usable)} of {len(rows)} pairs")

print("\nEvery mistake known. Every pair of readers, with all three settings worked out without the document being scored")
for k, marks in known.items():
    own = settings([v for j, v in habit.items() if j != k])
    score(k, whole[k], *own); score(f"{k}, 10 mistakes", pairs(marks, 10, 40), *own)
print("\nThe same, with the app's own settings")
for k in known: score(k, whole[k])
print("\nEssays, with the app's own settings. Not a separate test: the essays are why WEIGHT is low")
score("essays", whole["essays"]); score("essays, short page", essay_pairs(6))

print("\nNever seen while choosing the settings. Everyone who finished all three reviews")
for name, sep in (("review1", ";"), ("review2", ",")):
    with (root / f"{name}.csv").open(encoding="utf8", newline="") as f:
        reviews = [[r[c] for c in r if c.startswith("d_")] for r in csv.DictReader(f, delimiter=sep) if r["excludeAsDuplicate"] != "true"]
    done = [r for r in reviews if set(r) <= {"0", "1"}]  # -1 means that change was not reviewed
    score(name, pairs(list(zip(*[[int(x) for x in r] for r in done]))))
    print(f"    {len(done)} reviewers, {len(done[0])} bugs. {sum('1' not in r for r in done)} of them found nothing")

print("\nShare of the known mistakes a pair missed: " + ", ".join(f"{k} {100 * st.mean(r[2] / (r[0] + r[2]) for r in whole[k]):.0f}%" for k in known)
      + f". Median for the paper: found {st.median(r[0] for r in whole['paper']):.0f}, missed {st.median(r[2] for r in whole['paper']):.0f}")

print("\nSkimming (short essay pages): readers cut down to the mistakes at least seven of the other eight also marked")
for name, skim in (("both careful", False), ("both skim", True)):
    rows = [r for r in essay_pairs(6, skim) if r[1]]
    print(f"  {name}: the app says {st.mean(guess(r[0], r[1])[1] for r in rows):.1f}, truly left {st.mean(r[2] for r in rows):.1f}. They shared {100 * st.mean(r[1] / r[0] for r in rows):.0f}% of what they found")
