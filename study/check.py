#!/usr/bin/env python3
"""Reproduce every number the app shows about its estimate. Standard library only, under a minute.

Data: ten people who each corrected the same 50 essays (Bryant and Ng, ACL 2015). Not copied here. Download it from
https://www.comp.nus.edu.sg/~nlp/sw/10gec_annotations.zip, unzip it, then run:  python3 study/check.py <folder>

Take two of the ten as "the readers" and the other eight as the truth: a mistake is real if at least half of them
marked that word. Count what both readers missed, and compare each guess with it.
"""
import html, itertools, math, random, re, statistics as st, sys
from pathlib import Path

root = Path(sys.argv[1])

def load(n):
    out = []
    for line in (root / f"A{n}.m2").open(encoding="utf8"):
        if line.startswith("S "):
            out.append((line[2:].split(), set()))
        elif line.startswith("A "):
            span, kind = line[2:].split("|||")[:2]
            start = int(span.split()[0])
            if start >= 0 and kind.lower() != "noop":
                out[-1][1].add(start)  # one mark per word, where the correction starts
    return out

people = [load(n) for n in range(1, 11)]
assert len({len(p) for p in people}) == 1

# Which sentences belong to which essay, from the essays' lengths.
sgml = (root / "A1.sgml").read_text(encoding="utf8")
texts = [re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]+>", "", t))) for t in re.findall(r"<TEXT>(.*?)</TEXT>", sgml, re.S)]
essays, i = [], 0
for t in texts:
    start, seen = i, 0
    while i < len(people[0]) and seen < len(t) * 0.985:
        seen += len("".join(people[0][i][0])); i += 1
    essays.append((start, i))
assert len(essays) == 50 and essays[-1][1] == len(people[0])

def cases(readers, which, size, skim=(False, False)):
    """(found, shared, hidden, usual sum) for every pair of readers and every page of `size` sentences."""
    for x, y in itertools.combinations(readers, 2):
        rest = [k for k in range(10) if k not in (x, y)]
        for d in which:
            s, e = essays[d]
            for q in range(s, e, size):
                votes = {}
                for j in range(q, min(q + size, e)):
                    for k in rest:
                        for w in people[k][j][1]:
                            votes[j, w] = votes.get((j, w), 0) + 1
                real = {p for p, v in votes.items() if v >= 4}
                a, b = ({p for p in real if p[1] in people[r][p[0]][1] and (not only_easy or votes[p] >= 7)}
                        for r, only_easy in zip((x, y), skim))
                found, shared = len(a | b), len(a & b)
                if found:
                    usual = (len(a) + 1) * (len(b) + 1) / (shared + 1) - 1 - found
                    yield found, shared, len(real) - found, usual

def fit(rows):
    """hidden = found * exp(level + slope * shared/found), by Poisson regression; spread is the extra scatter."""
    level, slope = math.log(sum(r[2] for r in rows) / sum(r[0] for r in rows)), 0.0
    for _ in range(60):
        g0 = g1 = 0.0; h0 = h1 = h2 = 1e-6
        for found, shared, hidden, _u in rows:
            o = shared / found; mu = found * math.exp(level + slope * o)
            g0 += hidden - mu; g1 += (hidden - mu) * o; h0 += mu; h1 += mu * o; h2 += mu * o * o
        det = h0 * h2 - h1 * h1
        level += (h2 * g0 - h1 * g1) / det; slope += (h0 * g1 - h1 * g0) / det
    guess = lambda r: r[0] * math.exp(level + slope * r[1] / r[0])
    return level, slope, st.mean((r[2] - guess(r)) ** 2 / guess(r) for r in rows)

WHOLE = 10**6
level, slope, spread = fit(list(cases(range(10), range(50), WHOLE)))
print(f"In the app: LEVEL {level:.3f}, OVERLAP {slope:.3f}, SPREAD {spread:.2f}")

print("\nAverage miss, on readers and essays the numbers were not fitted on (six random halves)")
for name, size in (("Short pages (six sentences)", 6), ("Whole essays", WHOLE)):
    rnd, miss, held, found = random.Random(1), {"nothing left": [], "usual sum": [], "this app": []}, [], []
    for _ in range(6):
        ds, rs = list(range(50)), list(range(10)); rnd.shuffle(ds); rnd.shuffle(rs)
        a, b, c = fit(list(cases(rs[:5], ds[:25], size)))
        for f, s, h, u in cases(rs[5:], ds[25:], size):
            g = f * math.exp(a + b * s / f); give = 1.28 * math.sqrt(c * g)
            miss["nothing left"].append(h); miss["usual sum"].append(abs(h - u)); miss["this app"].append(abs(h - g))
            held.append(math.floor(max(0, g - give)) <= h <= math.ceil(g + give)); found.append(f)
    print(f"  {name}, about {st.median(found):.0f} found: " + ", ".join(f"{k} {st.mean(v):.1f}" for k, v in miss.items())
          + f". The range held {100 * st.mean(held):.0f}% of the time.")

print("\nSkimming: a reader cut down to the mistakes at least seven of the other eight also marked")
for name, skim in (("both careful", (False, False)), ("both skim", (True, True))):
    rows = list(cases(range(10), range(50), 6, skim))
    print(f"  {name}: the app says {st.mean(f * math.exp(level + slope * s / f) for f, s, _h, _u in rows):.1f}, truly left {st.mean(r[2] for r in rows):.1f}")
