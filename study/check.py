#!/usr/bin/env python3
"""Reproduce every number the app shows about its estimate. Needs numpy. Takes a few seconds.

Three documents with a fixed list of known mistakes, checked by many people who were told not to confer:
  paper   22 people, 38 mistakes (37 planted, one found later), an 18-page technical paper (Wohlin, Runeson and
          Brantestam, 1995)
  garage  15 people, 30 defects, a parking garage specification (Regnell, Runeson and Thelin, 2000)
  bank    15 people, 29 defects, a cash machine specification (same study)
and 50 student essays that ten people each corrected (Bryant and Ng, 2015), where nobody knows every mistake, so one
counts as real when at least half of the other eight readers marked it.

Then two studies that play no part in the settings. We had seen their results before we let the two readers differ in
how much they catch, so they are a test of the settings and not of that choice:
  review1  programmers looking for 22 known bugs in three code changes (Baum, Schneider and Bacchelli, 2019)
  review2  the same bugs, other programmers, most of whom found very little (Goncalves et al., 2022)

The app gives no number when two readers share no mistake, and neither does the textbook formula, so those pairs are
counted but not scored.

None of it is copied here. Put it in one folder, then run:  uv run --with numpy python3 study/check.py <folder>
  curl -L -o paper.pdf https://www.wohlin.eu/stvr95.pdf && pdftotext -layout paper.pdf
  curl -L -o specs.pdf https://lup.lub.lu.se/search/files/2596645/777880.pdf && pdftotext -layout specs.pdf
  curl -L -O https://www.comp.nus.edu.sg/~nlp/sw/10gec_annotations.zip && unzip 10gec_annotations.zip
  curl -L -o review1.zip https://ndownloader.figshare.com/files/12991244 && unzip -p review1.zip "*/results.csv" > review1.csv
  curl -L -o review2.csv https://zenodo.org/api/records/5653341/files/AllDevelopers.csv/content
"""
import csv, html, itertools, math, random, re, statistics as st, sys
from functools import lru_cache
from pathlib import Path
import numpy as np

root, app = Path(sys.argv[1]), (Path(__file__).parent.parent / "src/estimate.ts").read_text()
CLUMPING = [float(x) for x in re.search(r"CLUMPING = \[(.*?)\]", app)[1].split(",")]
SEEN, WEIGHT = (float(re.search(rf"\b{k} = ([\d.]+)", app)[1]) for k in ("SEEN", "WEIGHT"))

RATES = (np.arange(25) + 0.5) / 25

@lru_cache(None)
def guess(mine, theirs, both, seen=SEEN, weight=WEIGHT, clumping=tuple(CLUMPING)):
    """The same sum as src/estimate.ts: (low, middle, high)."""
    p, q, c = (x.ravel() for x in np.meshgrid(RATES, RATES, clumping, indexing="ij"))
    shared = p * q + c * np.sqrt(p * (1 - p) * q * (1 - q)); only_p, only_q = p - shared, q - shared; any_ = only_p + only_q + shared
    ok = (only_p > 0) & (only_q > 0) & (any_ < 1); p, q, shared, only_p, only_q, any_ = (x[ok] for x in (p, q, shared, only_p, only_q, any_))
    found = mine + theirs - both
    fit = ((seen * weight - 1) * np.log(p * q) + ((1 - seen) * weight - 1) * np.log((1 - p) * (1 - q))
           + both * np.log(shared) + (mine - both) * np.log(only_p) + (theirs - both) * np.log(only_q) - found * np.log(any_))
    ok = fit > fit.max() - 20; fit, none = fit[ok] - fit.max(), 1 - any_[ok]
    now, at, run, hidden = np.exp(fit) / np.exp(fit).sum() * (1 - none) ** found, [], 0.0, 0
    while len(at) < 3:
        run += now.sum()
        while len(at) < 3 and (run >= (0.1, 0.5, 0.9)[len(at)] or hidden >= 100 * found): at.append(hidden)
        now = now * none * (found + hidden) / (hidden + 1); hidden += 1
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
    """(found, shared, hidden, what the textbook formula says is hidden, what this app's first version said, each reader's count)"""
    found, shared = len(a | b), len(a & b)
    if not shared: return found, 0, real - found, None, None, len(a), len(b)
    return found, shared, real - found, len(a) * len(b) / shared - found, found * math.exp(-0.37 - 2.231 * shared / found), len(a), len(b)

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

def clump(rows):
    """How much of the luck belongs to the mistake instead of the reader."""
    real = sum(r[0] + r[2] for r in rows); both = sum(r[1] for r in rows) / real; seen = sum(r[5] + r[6] for r in rows) / real / 2
    return (both - seen ** 2) / (seen * (1 - seen))

def settings(names):
    """SEEN, WEIGHT (from how much documents differ and how much their readers do) and five steps of CLUMPING."""
    means = [st.mean(rates[k]) for k in names]; m = st.mean(means); clumps = [clump(whole[k]) for k in names]
    spread = st.pvariance(means) + st.mean(st.pvariance(rates[k]) for k in names)
    return m, m * (1 - m) / spread - 1, tuple(min(clumps) + i / 4 * (max(clumps) - min(clumps)) for i in range(5))

whole = {k: list(pairs(m)) for k, m in known.items()} | {"essays": list(essay_pairs(10**6))}
rates = {k: [st.mean(reader) for reader in zip(*m)] for k, m in known.items()} | {"essays": []}  # what each reader caught
each = {x: [0, 0] for x in range(10)}
for (x, y, _), r in zip(((x, y, e) for x, y in itertools.combinations(range(10), 2) for e in essays), whole["essays"], strict=True):
    for who, n in ((x, r[5]), (y, r[6])): each[who][0] += n; each[who][1] += r[0] + r[2]
rates["essays"] = [n / real for n, real in each.values()]
print("What one reader catches, and clumping: " + ", ".join(f"{k} {st.mean(v):.2f} (varies by {st.pstdev(v):.2f}) {clump(whole[k]):.2f}" for k, v in rates.items()))
seen, weight, clumps = settings(rates)
print(f"Settings from all four: SEEN {seen:.2f}, WEIGHT {weight:.1f}, CLUMPING {[round(c, 2) for c in clumps]}. In the app: {SEEN}, {WEIGHT}, {CLUMPING}")

def score(name, rows, *own):
    """Average guess, how far off it was, and for this app how often its range held."""
    rows = list(rows); usable = [r for r in rows if r[1]]; ours = [guess(r[5], r[6], r[1], *own) for r in usable]
    mean = lambda f: st.mean(f(r, g) for r, g in zip(usable, ours))
    off = lambda f: f"{mean(f):4.1f} (off by {mean(lambda r, g: abs(f(r, g) - r[2])):4.1f})"
    print(f"  {name:20} found {mean(lambda r, g: r[0]):4.1f}, still hiding {mean(lambda r, g: r[2]):4.1f} | textbook {off(lambda r, g: r[3])}"
          f" | first version {off(lambda r, g: r[4])} | app {off(lambda r, g: g[1])}, range held {100 * mean(lambda r, g: g[0] <= r[2] <= g[2]):.0f}%"
          f" | shared nothing: {len(rows) - len(usable)} of {len(rows)} pairs")

print("\nEvery mistake known. Every pair of readers, with all three settings worked out without the document being scored")
for k, marks in known.items():
    own = settings([j for j in rates if j != k])
    score(k, whole[k], *own); score(f"{k}, 10 mistakes", pairs(marks, 10, 40), *own)
print("\nThe same, with the app's own settings")
for k in known: score(k, whole[k])
print("\nEssays, with the app's own settings. Not a separate test: the essays helped to set them")
score("essays", whole["essays"]); score("essays, short page", essay_pairs(6))

print("\nNo part in the settings. Everyone who finished all three reviews")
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
    print(f"  {name}: the app says {st.mean(guess(r[5], r[6], r[1])[1] for r in rows):.1f}, truly left {st.mean(r[2] for r in rows):.1f}. They shared {100 * st.mean(r[1] / r[0] for r in rows):.0f}% of what they found")
