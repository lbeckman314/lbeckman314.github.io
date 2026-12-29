"""Bake real Mt Hood data into data.js.

usage: build_data.py CACHE_DIR OUT_JS
CACHE_DIR must hold osm.json (Overpass, see query.overpassql). Elevation tiles
and the forecast are downloaded into it.
"""
import json, math, sys, time, urllib.request, pathlib, io
import numpy as np
from PIL import Image, ImageDraw

LAT0, LAT1, LON0, LON1 = 45.255, 45.405, -121.80, -121.59
N, CELL = 168, 100.0
MX = 111320 * math.cos(math.radians((LAT0 + LAT1) / 2)); MY = 111200
cache = pathlib.Path(sys.argv[1])

def get(url, name):
    p = cache / name
    if not p.exists():
        p.write_bytes(urllib.request.urlopen(url, timeout=40).read())
    return p

def xz(lat, lon):
    """grid coords; x east, z south"""
    return (lon - LON0) * MX / CELL, (LAT1 - lat) * MY / CELL

Z = 12
def tile(lat, lon):
    n = 2 ** Z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n

tx0, ty0 = map(int, tile(LAT1, LON0)); tx1, ty1 = map(int, tile(LAT0 - .01, LON1 + .01))
big = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256))
for ty in range(ty0, ty1 + 1):
    for tx in range(tx0, tx1 + 1):
        a = np.asarray(Image.open(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png', f'e{tx}_{ty}.png')).convert('RGB')).astype(float)
        big[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
H = np.zeros((N, N), int)
for j in range(N):
    for i in range(N):
        lon = LON0 + (i + .5) * CELL / MX; lat = LAT1 - (j + .5) * CELL / MY
        px, py = tile(lat, lon); px = int((px - tx0) * 256); py = int((py - ty0) * 256)
        H[j, i] = round(big[py - 1:py + 2, px - 1:px + 2].mean())

SS = 4
masks = {k: Image.new('L', (N * SS, N * SS)) for k in ('water', 'glacier', 'piste')}
def poly(k, pts, hole=False):
    if len(pts) > 2: ImageDraw.Draw(masks[k]).polygon([(x * SS, z * SS) for x, z in pts], fill=0 if hole else 255)
def simp(pts, tol=.35):
    out = [pts[0]]
    for p in pts[1:-1]:
        if math.dist(p, out[-1]) > tol * 2: out.append(p)
    return [[round(a, 1), round(b, 1)] for a, b in out + [pts[-1]]]
def clip(pts):
    """split a polyline at the map edge"""
    cur = []
    for p in pts:
        if 0 <= p[0] < N and 0 <= p[1] < N: cur.append(p)
        else:
            if len(cur) > 1: yield cur
            cur = []
    if len(cur) > 1: yield cur

roads, trails, streams, lifts, places = [], [], [], [], []
for e in json.load(open(cache / 'osm.json'))['elements']:
    t = e.get('tags', {}); nm = t.get('name', '')
    if e['type'] == 'node':
        x, z = xz(e['lat'], e['lon'])
        if nm and t.get('natural') == 'peak' and 0 < x < N and 0 < z < N: places.append([nm, 'peak', round(x, 1), round(z, 1)])
        continue
    if e['type'] == 'relation':
        k = t['natural'];
        for m in e['members']:
            if 'geometry' in m and m['type'] == 'way': poly(k, [xz(g['lat'], g['lon']) for g in m['geometry']], m['role'] == 'inner')
        continue
    pts = [xz(g['lat'], g['lon']) for g in e['geometry'] if g]
    cx, cz = np.mean(pts, axis=0)
    if t.get('aerialway') in ('chair_lift',):
        lifts.append([nm or 'Chairlift', *[round(v, 1) for v in (*pts[0], *pts[-1])]])
    elif t.get('aerialway'): pass
    elif t.get('piste:type') == 'downhill':
        if pts[0] == pts[-1]: poly('piste', pts)
        else: ImageDraw.Draw(masks['piste']).line([(x * SS, z * SS) for x, z in pts], fill=255, width=SS)
    elif t.get('natural') in ('water', 'glacier'):
        poly(t['natural'], pts)
        if nm: places.append([nm, t['natural'], round(cx, 1), round(cz, 1)])
    elif t.get('highway') == 'path':
        for c in clip(pts): trails.append([nm, simp(c)])
    elif t.get('waterway'):
        for c in clip(pts): streams.append(simp(c))
    elif t.get('highway'):
        big_ = t['highway'] in ('trunk', 'primary', 'secondary')
        for c in clip(pts): roads.append([2 if big_ else 1, simp(c)])
    elif nm and 0 < cx < N and 0 < cz < N: places.append([nm, 'building' if t.get('building') else 'spot', round(cx, 1), round(cz, 1)])

flags = np.zeros((N, N), int)
for bit, k, th in ((1, 'water', 80), (2, 'glacier', 128), (4, 'piste', 90)):
    a = np.asarray(masks[k]).reshape(N, SS, N, SS).mean((1, 3)); flags |= bit * (a > th)

w = json.load(open(get('https://api.open-meteo.com/v1/forecast?latitude=45.331&longitude=-121.711&hourly=temperature_2m,precipitation,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code&forecast_days=16&timeformat=unixtime&wind_speed_unit=mph&temperature_unit=fahrenheit', 'wx.json')))['hourly']
wx = {'t0': w['time'][0], 'baked': int(time.time()), 'temp': w['temperature_2m'], 'precip': w['precipitation'], 'snow': w['snowfall'], 'cloud': w['cloud_cover'], 'wind': w['wind_speed_10m'], 'dir': w['wind_direction_10m'], 'code': w['weather_code']}
out = dict(n=N, cell=CELL, bbox=[LAT0, LAT1, LON0, LON1], h=H.ravel().tolist(), f=''.join(map(str, flags.ravel())), roads=roads, trails=trails, streams=streams, lifts=lifts, places=places, wx=wx)
s = 'window.HOOD=' + json.dumps(out, separators=(',', ':'), ensure_ascii=False) + ';\n'
open(sys.argv[2], 'w').write(s)
print(len(s) // 1024, 'KB; elevation', H.min(), H.max(), '; water', (flags & 1).sum(), 'glacier', (flags & 2 > 0).sum(), 'piste', (flags & 4 > 0).sum(), '; lifts', len(lifts), 'roads', len(roads), 'trails', len(trails), 'places', len(places))
Image.fromarray((np.clip((H - H.min()) / (H.max() - H.min()), 0, 1) * 255).astype('uint8')).resize((504, 504), 0).save(cache / 'h.png')
j, i = np.unravel_index(H.argmax(), H.shape); print('summit cell', i, j, 'expected', xz(45.3735, -121.6959))
for p in places:
    if p[0] in ('Timberline Lodge', 'Trillium Lake', 'Mirror Lake', 'Silcox Hut', 'Huckleberry Inn', 'Hood River Meadows Base Lodge', 'Cooper Spur Shelter', 'Cloud Cap Inn', 'Mount Hood Brewery','North Lodge','South Lodge','Multorpor Restaurant and Lounge','Play Structure','Trillium Lake Campground'): print(p)
print(lifts)
