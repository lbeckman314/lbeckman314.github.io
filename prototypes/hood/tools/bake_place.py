"""Pack a town for place.js: python3 -I tools/bake_place.py NAME raw.json W,S,E,N DEMDIR OUT.js
raw.json is OpenStreetMap, from Overpass (out geom) or the small-area export; heights come from the public Terrain Tiles."""
import json, sys, math, os, subprocess, re
import numpy as np
from PIL import Image
name, raw, bb, dem, out = sys.argv[1:6]; W, S, E, N = map(float, bb.split(',')); KX = 111320 * math.cos(math.radians((S + N) / 2)); KZ = 111200
X = lambda lon: (lon - W) * KX; Zz = lambda lat: (N - lat) * KZ; ww, hh = X(E), Zz(S)
d = json.load(open(raw))['elements']; nodes = {e['id']: (e['lon'], e['lat']) for e in d if e['type'] == 'node'}; ways = {}
for e in d:
    if e['type'] == 'way': e['g'] = [(X(p['lon']), Zz(p['lat'])) for p in e['geometry']] if 'geometry' in e else [(X(nodes[n][0]), Zz(nodes[n][1])) for n in e['nodes'] if n in nodes]; ways[e['id']] = e
def simp(p, e):
    if len(p) < 3: return p
    st = [(0, len(p) - 1)]; keep = {0, len(p) - 1}
    while st:
        a, b = st.pop(); A, B = p[a], p[b]; L = math.dist(A, B); m, k = 0, 0
        for i in range(a + 1, b):
            q = abs((B[0]-A[0])*(A[1]-p[i][1]) - (A[0]-p[i][0])*(B[1]-A[1])) / L if L > .01 else math.dist(A, p[i])
            if q > m: m, k = q, i
        if m > e: keep.add(k); st += [(a, k), (k, b)]
    return [p[i] for i in sorted(keep)]
def clip(p, lo=-60):  # polygon against the frame
    for ax, lim, sg in ((0, lo, 1), (0, ww - lo, -1), (1, lo, 1), (1, hh - lo, -1)):
        o = []
        for i in range(len(p)):
            a, b = p[i - 1], p[i]; ia, ib = (a[ax] - lim) * sg >= 0, (b[ax] - lim) * sg >= 0
            if ia != ib: t = (lim - a[ax]) / (b[ax] - a[ax]); o.append((a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t))
            if ib: o.append(b)
        p = o
        if not p: break
    return p
def runs(p):  # line pieces inside the frame
    o, c = [], []
    for q in p:
        if -40 < q[0] < ww + 40 and -40 < q[1] < hh + 40: c.append(q)
        else:
            if len(c) > 1: o.append(c)
            c = []
    if len(c) > 1: o.append(c)
    return o
def enc(p, k=2):
    o = []; x = z = 0
    for a, b in p: a, b = round(a * k), round(b * k); o += [a - x, b - z]; x, z = a, b
    return o
def rings(e):
    seg = [[(X(p['lon']), Zz(p['lat'])) for p in m['geometry']] if 'geometry' in m else ways[m['ref']]['g'] for m in e['members'] if m['type'] == 'way' and m.get('role') in ('outer', '') and ('geometry' in m or m['ref'] in ways)]; o = []
    while seg:
        c = list(seg.pop(0)); go = True
        while go and math.dist(c[0], c[-1]) > .5:
            go = False
            for i, s in enumerate(seg):
                if math.dist(s[0], c[-1]) < .5: c += s[1:]; seg.pop(i); go = True; break
                if math.dist(s[-1], c[-1]) < .5: c += s[::-1][1:]; seg.pop(i); go = True; break
        o.append(c)
    far = [c for c in o if math.dist(c[0], c[-1]) > .5]; o = [c for c in o if math.dist(c[0], c[-1]) <= .5]  # banks that carry on past the export: join them up outside the frame
    if far:
        c = far.pop(0)
        while far:
            i, fl = min(((i, f) for i in range(len(far)) for f in (0, 1)), key=lambda q: math.dist(c[-1], far[q[0]][-1 if q[1] else 0])); s = far.pop(i); c += s[::-1] if fl else s
        o.append(c + [c[0]])
    return o
RW = dict(motorway=11, trunk=11, primary=10, secondary=10, tertiary=9, residential=7, unclassified=7, living_street=6, pedestrian=6, service=4, footway=2, cycleway=2.6, path=1.6, motorway_link=6, trunk_link=6, primary_link=6, secondary_link=6)
B, R, A, L, T, P, seen = [], [], [], [], [], [], set()
num = lambda s: float(re.match(r'[\d.]+', s).group()) if s and re.match(r'[\d.]+', s) else 0
area = lambda p: abs(sum(p[i-1][0]*p[i][1] - p[i][0]*p[i-1][1] for i in range(len(p)))) / 2
for e in d:
    t = e.get('tags', {})
    if e['type'] == 'node':
        x, z = X(e['lon']), Zz(e['lat'])
        if not (5 < x < ww - 5 and 5 < z < hh - 5) or not t: continue
        if t.get('natural') == 'tree': T.append((x, z))
        elif len(t.get('name', '')) > 2 and (t.get('shop') or t.get('amenity') in ('cafe','restaurant','pub','bar','fast_food','cinema','theatre','library','ice_cream') or t.get('tourism') in ('artwork','attraction','museum','viewpoint')): P.append([round(x*2), round(z*2), t['name'][:34], 0 if t.get('shop') else 2 if t.get('tourism') else 1])
        continue
    gs = [e['g']] if e['type'] == 'way' else rings(e) if e['type'] == 'relation' and t.get('type') == 'multipolygon' else []
    if e['type'] == 'relation' and t.get('natural') == 'water':
        for m in e['members']:
            if m.get('role') == 'inner' and (m['ref'] in ways or 'geometry' in m):
                q = simp(clip([(X(p['lon']), Zz(p['lat'])) for p in m['geometry']] if 'geometry' in m else ways[m['ref']]['g']), 1.6)
                if len(q) > 3 and area(q) > 300: A.append(['q', 0, enc(q)])
    for g in gs:
        if len(g) < 2: continue
        shut = math.dist(g[0], g[-1]) < .6
        if t.get('building') and shut and t['building'] != 'roof':
            q = simp(g, .9)[:-1]
            if len(q) < 3 or not all(4 < a < ww - 4 and 4 < b < hh - 4 for a, b in q) or area(q) < 22: continue
            h = num(t.get('height')) or num(t.get('building:levels')) * 3.6 or (4.6 if area(q) < 120 else 6.5 if area(q) < 420 else 8.5); B.append([round(h), enc(q), t.get('name', '')[:40]] if len(t.get('name', '')) > 3 else [round(h), enc(q)])
        elif t.get('highway') in RW:
            if t['highway'] == 'footway' and t.get('footway') in ('crossing',) or t.get('tunnel') == 'yes' or t.get('indoor') == 'yes': continue
            if t['highway'] == 'service' and t.get('service') in ('parking_aisle',): continue
            w = RW[t['highway']]; ln = num(t.get('lanes')); w = max(w, ln * 3.2) if ln else w
            for q in runs(g): q = simp(q, .8); R.append([round(w * 2), 1 if t.get('bridge') else 0, enc(q)] + ([t.get('bridge:name') or t.get('name')] if t.get('bridge') and (t.get('bridge:name') or t.get('name')) else []))
        elif t.get('railway') in ('rail', 'light_rail', 'tram') and t.get('tunnel') != 'yes' and t.get('service') is None:
            for q in runs(g): L.append([{'rail': 0, 'light_rail': 1, 'tram': 2}[t['railway']], 1 if t.get('bridge') else 0, enc(simp(q, .5))])
        elif shut or e['type'] == 'relation' or t.get('waterway') in ('river', 'stream'):
            k = 'w' if t.get('natural') == 'water' or t.get('waterway') == 'riverbank' else 's' if t.get('natural') in ('beach', 'sand') else 'f' if t.get('natural') == 'wood' or t.get('landuse') == 'forest' else 'o' if t.get('landuse') in ('orchard', 'vineyard') else 'p' if t.get('leisure') in ('park', 'garden', 'pitch', 'golf_course') or t.get('landuse') == 'grass' else 'i' if t.get('man_made') == 'pier' else None
            if t.get('waterway') in ('river', 'stream'):
                for q in runs(g): A.append(['r', 14 if t['waterway'] == 'river' else 3, enc(simp(q, 1.5))])
            elif k and shut:
                q = simp(clip(g[:-1] if g[0] == g[-1] else g), 1.6)
                if len(q) > 2 and area(q) > 60: A.append([k, 0, enc(q)])
        elif t.get('man_made') == 'pier':
            for q in runs(g): A.append(['j', 3, enc(simp(q, .8))])
# heights every 30 m
Z = 14; n = 2 ** Z; ST = 30; os.makedirs(dem, exist_ok=True); px = lambda lon: (lon + 180) / 360 * n * 256; py = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256; cache = {}
def tile(x, y):
    if (x, y) not in cache:
        f = f'{dem}/{x}_{y}.png'
        if not os.path.exists(f): subprocess.run(['curl','-s','-m','30','--retry','3','-A','hobby-map','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png'], check=True)
        a = np.asarray(Image.open(f).convert('RGB')).astype(float); cache[x, y] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return cache[x, y]
nx, nz = math.ceil(ww / ST) + 1, math.ceil(hh / ST) + 1; H = []
for j in range(nz):
    for i in range(nx):
        u, v = px(W + i * ST / KX), py(N - j * ST / KZ); s = 0
        for a, b in ((-1, 0), (1, 0), (0, 0), (0, -1), (0, 1)): U, V = u + a, v + b; s += tile(int(U // 256), int(V // 256))[int(V % 256), int(U % 256)]
        H.append(round(s / 5 * 2))
dh = [H[0]] + [H[i] - H[i - 1] for i in range(1, len(H))]
o = dict(w=round(ww), h=round(hh), nx=nx, nz=nz, st=ST, H=dh, b=B, r=R, a=A, l=L, t=enc(sorted(T)), p=P, ll=[W, N, KX, KZ])
s = f'/* Baked by tools/bake_place.py from OpenStreetMap (ODbL) and the public Terrain Tiles. */\n(window.PLACES = window.PLACES || {{}}).{name} = ' + json.dumps(o, separators=(',', ':'), ensure_ascii=False) + ';\n'; open(out, 'w').write(s)
print(name, len(s), 'size', round(ww), round(hh), 'buildings', len(B), 'roads', len(R), 'areas', len(A), 'rails', len(L), 'trees', len(T), 'names', len(P), 'heights', min(H) / 2, max(H) / 2, 'bridges', sorted({r[3] for r in R if len(r) > 3})[:40])
