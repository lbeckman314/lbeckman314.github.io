"""Bake true-scale structures into town.js.

usage: build_scale.py CACHE_DIR DATA_JS OUT_JS
CACHE_DIR must hold bld.json (Overpass, see buildings.overpassql).
Coordinates are centimetre-ish integers: 1000 per grid unit (100 m), so 1 = 10 cm.
"""
import json, math, sys, heapq, random, pathlib
LAT1, LON0, N = 45.405, -121.80, 168
MX = 111320 * math.cos(math.radians(45.33)); MY = 111200
cache = pathlib.Path(sys.argv[1]); random.seed(1937)
els = json.load(open(cache / 'bld.json'))['elements']
D = json.loads(open(sys.argv[2]).read()[len('window.HOOD='):].rstrip().rstrip(';'))
def xz(g): return ((g['lon'] - LON0) * MX / 100, (LAT1 - g['lat']) * MY / 100)
def elev(x, z):
    x = min(max(x - .5, 0), N - 1.001); z = min(max(z - .5, 0), N - 1.001); i, j = int(x), int(z); f, g = x - i, z - j; h = D['h']
    return (h[j * N + i] * (1 - f) + h[j * N + i + 1] * f) * (1 - g) + (h[(j + 1) * N + i] * (1 - f) + h[(j + 1) * N + i + 1] * f) * g
inside = lambda p, m=0.3: m < p[0] < N - m and m < p[1] < N - m
def simp(p, tol):
    if len(p) < 3: return p
    (ax, az), (bx, bz) = p[0], p[-1]; L = math.hypot(bx - ax, bz - az); best, k = -1, 0
    for i in range(1, len(p) - 1):
        d = abs((bx - ax) * (az - p[i][1]) - (ax - p[i][0]) * (bz - az)) / L if L > 1e-9 else math.dist(p[0], p[i])
        if d > best: best, k = d, i
    return simp(p[:k + 1], tol)[:-1] + simp(p[k:], tol) if best > tol else [p[0], p[-1]]
def flat(p): # first point, then deltas
    o, q = [], (0, 0)
    for a in p:
        r = (round(a[0] * 1000), round(a[1] * 1000)); o += [r[0] - q[0], r[1] - q[1]]; q = r
    return o
def area(p): return sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) / 2
def ring(p):
    p = p[:-1] if p[0] == p[-1] else p; return p if area(p) > 0 else p[::-1]
def pip(p, x, z):
    c = False
    for (a, b), (u, v) in zip(p, p[-1:] + p[:-1]):
        if (b > z) != (v > z) and x < (u - a) * (z - b) / (v - b) + a: c = not c
    return c
def wings(p):
    """cover a mostly right-angled footprint with overlapping rectangles, one gabled roof each"""
    dirs = {}
    for a, b in zip(p, p[1:] + p[:1]): k = round(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 90 / 3) % 30 * 3; dirs[k] = dirs.get(k, 0) + math.dist(a, b)
    th = math.radians(max(dirs, key=dirs.get)); c, s = math.cos(th), math.sin(th); q = [(x * c + z * s, z * c - x * s) for x, z in p]
    def axis(v):
        o = []
        for a in sorted(v):
            if not o or a - o[-1] > .016: o.append(a)
        return o + [max(v)] if max(v) - o[-1] > 1e-6 else o
    X, Z = axis([a for a, _ in q]), axis([b for _, b in q]); nx, nz = len(X) - 1, len(Z) - 1
    if nx < 1 or nz < 1: return []
    full = [[pip(q, (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2) for i in range(nx)] for j in range(nz)]; left = {(i, j) for j in range(nz) for i in range(nx) if full[j][i]}; out = []
    ar = lambda i, j: (X[i + 1] - X[i]) * (Z[j + 1] - Z[j]); tot = sum(ar(*k) for k in left)
    while left and len(out) < 9 and sum(ar(*k) for k in left) > .04 * tot:
        best = None
        for i0 in range(nx):
            for j0 in range(nz):
                m = nx
                for j1 in range(j0, nz):
                    i1 = i0
                    while i1 < m and full[j1][i1]: i1 += 1
                    m = i1
                    if m == i0: break
                    new = sum(ar(i, j) for i in range(i0, m) for j in range(j0, j1 + 1) if (i, j) in left); a = (X[m] - X[i0]) * (Z[j1 + 1] - Z[j0]); sc = new + .15 * a
                    if new > 0 and (not best or sc > best[0]): best = (sc, i0, m, j0, j1 + 1)
        if not best: break
        _, a, b, u, v = best; left -= {(i, j) for i in range(a, b) for j in range(u, v)}; x, z = (X[a] + X[b]) / 2, (Z[u] + Z[v]) / 2
        out.append([round((x * c - z * s) * 1000), round((x * s + z * c) * 1000), round((X[b] - X[a]) * 1000), round((Z[v] - Z[u]) * 1000), round(math.degrees(th))])
    return out
bld, lots, lifts, pyl, roads, pistes = [], [], [], [], [], []
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'node': pyl.append(xz(e)); continue
    if e['type'] == 'relation':
        geo = [m['geometry'] for m in e['members'] if m.get('role') == 'outer' and 'geometry' in m]
        if not geo: continue
        p = [xz(g) for g in geo[0]]
    else: p = [xz(g) for g in e['geometry'] if g]
    if len(p) < 2: continue
    if 'building' in t and len(p) > 3 and all(inside(q) for q in p):
        r = ring(simp(p, .004)) if len(p) > 5 else ring(p); a = abs(area(r)) * 1e4
        if len(r) < 3 or a < 8: continue
        lv = t.get('building:levels'); lv = float(lv) if lv and lv.replace('.', '').isdigit() else (3 if a > 700 else 2 if a > 60 else 1)
        bld.append([t.get('name', ''), lv, 1 if t['building'] == 'roof' else 0, wings(r)])
    elif t.get('amenity') == 'parking' and all(inside(q) for q in p): lots.append([t.get('name', ''), flat(ring(simp(p, .01)))])
    elif t.get('aerialway') == 'chair_lift': lifts.append([t.get('name', 'Chairlift'), int(t.get('aerialway:occupancy', 2)), p])
    elif t.get('highway'): roads.append((t, p))
    elif t.get('piste:type') == 'downhill' and p[0] != p[-1]: pistes.append(p)

# ---- roads: ribbons as drawn, plus the through routes traffic follows ----
W = dict(trunk=11, primary=9, secondary=8, tertiary=7, trunk_link=7, primary_link=7, unclassified=6, residential=6, service=5)
out_roads = []
for t, p in roads:
    cur = []
    for q in p + [(-9, -9)]:
        if inside(q, .05): cur.append(q)
        else:
            if len(cur) > 1: out_roads.append([W.get(t['highway'], 5), flat(simp(cur, .01))])
            cur = []
adj, pos = {}, {}
for t, p in roads:
    k = [(round(a * 1e4), round(b * 1e4)) for a, b in p]
    for a, b, u, v in zip(k, k[1:], p, p[1:]):
        w = math.dist(u, v); pos[a], pos[b] = u, v; adj.setdefault(a, []).append((b, w, t.get('ref', ''))); adj.setdefault(b, []).append((a, w, t.get('ref', '')))
def dij(s, g, cost):
    d, pr, h = {s: 0}, {}, [(0, s)]
    while h:
        c, u = heapq.heappop(h)
        if u == g: break
        if c > d[u]: continue
        for v, w, x in adj.get(u, []):
            q = c + cost(u, v, w, x)
            if q < d.get(v, 1e9): d[v] = q; pr[v] = u; heapq.heappush(h, (q, v))
    if g not in d: return None
    o = [g]
    while o[-1] != s: o.append(pr[o[-1]])
    return o[::-1]
near = lambda q, f=lambda k: True: min((k for k in pos if f(k)), key=lambda k: math.dist(pos[k], q))
has = lambda r: {k for k in adj if any(r in x for _, _, x in adj[k])}
u26, o35 = has('US 26'), has('OR 35'); print('US26 nodes', len(u26), 'OR35', len(o35))
ing = lambda s: [k for k in s if inside(pos[k], 0)]
w = min(ing(u26), key=lambda k: pos[k][0]); se = max(ing(u26), key=lambda k: pos[k][0] + pos[k][1]); ne = max(ing(o35), key=lambda k: pos[k][0] - pos[k][1])
pen = lambda r: (lambda u, v, d, x: d if r in x else d * 6)
hub = near((69.7, 83.4)); jn = min(o35, key=lambda k: min(math.dist(pos[k], pos[j]) for j in list(u26)[::7]))
tm = min(u26, key=lambda k: math.dist(pos[k], (39, 113)))
ways = []
for nm, a, b, r in (('US 26', w, se, 'US 26'), ('OR 35', jn, ne, 'OR 35'), ('Timberline Hwy', tm, hub, '~')):
    k = dij(a, b, pen(r)); p = [pos[q] for q in k]; L = sum(map(math.dist, p, p[1:])); ways.append([nm, flat(simp(p, .01))]); print(nm, 'km', round(L / 10, 1), [round(v, 1) for v in (*p[0], *p[-1])])

# ---- ski runs: shortest-ish ways down the mapped pistes from each lift to nearby lifts ----
adj, pos = {}, {}; pid = []
for p in pistes:
    q = [p[0]]
    for b in p[1:]:
        a = q[-1]; n = max(1, int(math.dist(a, b) / .25)); q += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(1, n + 1)]
    ids = []
    for v in q: pos[len(pid)] = v; ids.append(len(pid)); pid.append(elev(*v))
    for a, b in zip(ids, ids[1:]): adj.setdefault(a, []).append((b, math.dist(pos[a], pos[b]), '')); adj.setdefault(b, []).append((a, math.dist(pos[a], pos[b]), ''))
grid = {}
for k, v in pos.items(): grid.setdefault((int(v[0] * 2), int(v[1] * 2)), []).append(k)
def around(v, r):
    m = int(r * 2) + 1; return [(k, math.dist(pos[k], v)) for i in range(-m, m + 1) for j in range(-m, m + 1) for k in grid.get((int(v[0] * 2) + i, int(v[1] * 2) + j), []) if math.dist(pos[k], v) < r]
for k in list(pos):
    for v, d in around(pos[k], .3):
        if v != k: adj.setdefault(k, []).append((v, d * 2, ''))
runs, L2 = [], []
for l in lifts:
    p = l[2]
    if elev(*p[0]) > elev(*p[-1]): p.reverse()
    a, b = p[0], p[-1]; L = math.dist(a, b)
    ts = sorted({round(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L / L, 4) for x, z in pyl if abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / L < .12 and .01 < ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L / L < .99})
    L2.append([l[0], l[1], *flat([a, b]), [round(t * 1000) for t in ts]]); l += [a, b]
def steep(u, v, d, x): return d * jit.setdefault((min(u, v), max(u, v)) if 0 else u // 9, random.uniform(.6, 1.9)) * (1 + max(0, (pid[v] - pid[u]) / (d * 100 + 1e-6)) * 25)
for i, l in enumerate(lifts):
    a, b = l[3], l[4]; S = around(b, 2.2)
    for j, m in enumerate(lifts):
        if i != j and (elev(*m[3]) > elev(*b) - 40 or math.dist(b, m[3]) > 26): continue
        G = around(m[3], 1.8); seen = set()
        if not S or not G: 
            if i == j: runs.append([i, j, flat([b, a])]); print('no pistes for', l[0])
            continue
        for v in range(5 if i == j else 2):  # a few different ways down
            jit = {}; adj['s'] = [(k, d * 3, '') for k, d in S]; pid_s = elev(*b); end = {k: d * 3 for k, d in G}
            d, pr, h = {}, {}, []
            for k, w0 in S: d[k] = w0 * 3; heapq.heappush(h, (w0 * 3, k))
            hit = None; bc = 1e9
            while h:
                c, u = heapq.heappop(h)
                if c > d[u]: continue
                if c >= bc: break
                if u in end and c + end[u] < bc: bc, hit = c + end[u], u
                for y, w0, x in adj.get(u, []):
                    q = c + steep(u, y, w0, x)
                    if q < d.get(y, 1e9): d[y] = q; pr[y] = u; heapq.heappush(h, (q, y))
            if hit is None: continue
            o = [hit]
            while o[-1] in pr: o.append(pr[o[-1]])
            p = [b] + [pos[k] for k in o[::-1]] + [m[3]]; ln = sum(map(math.dist, p, p[1:]))
            if ln > 2.6 * math.dist(b, m[3]) + 3 or (i != j and ln > 45): continue
            q = simp(p, .06); key = tuple((round(x), round(z)) for x, z in q)
            if key in seen: continue
            seen.add(key); runs.append([i, j, flat(q)])
        if i == j and not seen: runs.append([i, j, flat([b, a])]); print('straight fallback', l[0])
o = dict(b=bld, p=lots, l=L2, r=out_roads, w=ways, s=runs)
s = 'window.TOWN=' + json.dumps(o, separators=(',', ':'), ensure_ascii=False) + ';\n'; open(sys.argv[3], 'w').write(s)
print(len(s) // 1024, 'KB; buildings', len(bld), 'lots', len(lots), 'lifts', len(L2), 'roads', len(out_roads), 'runs', len(runs))
print([(a[0], sum(r[0] == i for r in runs), sorted({lifts[r[1]][0] for r in runs if r[0] == i}), len(L2[i][-1]), [round(v / 1000, 1) for v in L2[i][2:6]]) for i, a in enumerate(lifts)])
for b in bld:
    if b[0] in ('North Lodge', 'South Lodge', 'Multorpor Restaurant and Lounge', 'Timberline Lodge', 'Huckleberry Inn', 'Hood River Meadows Base Lodge', 'Historic Warming Hut', 'Summit','Cloud Cap Inn'): print(b[0], b[3])
