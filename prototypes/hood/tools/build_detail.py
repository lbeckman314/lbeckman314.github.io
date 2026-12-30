"""Bake the 10 m map used by the big-country looks into detail.js.

usage: build_detail.py CACHE_DIR OUT_JS   (needs numpy, pillow, rasterio)
Same bbox as build_data.py, 10x finer, plus a coarse 208 km square for the horizon.
"""
import sys, math, json, zlib, base64, io, pathlib, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
import rasterio
from rasterio.windows import from_bounds

LAT0, LAT1, LON0, LON1 = 45.255, 45.405, -121.80, -121.59
N, CELL = 1680, 10.0
MX = 111320 * math.cos(math.radians((LAT0 + LAT1) / 2)); MY = 111200
cache = pathlib.Path(sys.argv[1])

def merc(lat, lon, z):
    n = 2 ** z
    return (np.asarray(lon) + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n

def tile(z, x, y):
    p = cache / f't{z}_{x}_{y}.png'
    if not p.exists(): p.write_bytes(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=40).read())
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

def heights(lat, lon, z):
    """bilinear elevation at a grid of lat rows by lon columns"""
    X, Y = merc(lat, lon.mean(), z)[1], merc(lat.mean(), lon, z)[0]  # rows, columns
    x0, x1, y0, y1 = int(Y.min()), int(Y.max() + .01), int(X.min()), int(X.max() + .01)
    with ThreadPoolExecutor(16) as ex: t = list(ex.map(lambda q: tile(z, *q), [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]))
    w = x1 - x0 + 1; big = np.block([[t[j * w + i] for i in range(w)] for j in range(y1 - y0 + 1)])
    r, c = np.clip((X - y0) * 256 - .5, 0, big.shape[0] - 1.001), np.clip((Y - x0) * 256 - .5, 0, big.shape[1] - 1.001)
    i, j = r.astype(int), c.astype(int); f, g = (r - i)[:, None], (c - j)[None]
    q = lambda a, b: big[np.ix_(i + a, j + b)]
    return (q(0, 0) * (1 - f) + q(1, 0) * f) * (1 - g) + (q(0, 1) * (1 - f) + q(1, 1) * f) * g

lon = LON0 + (np.arange(N) + .5) * CELL / MX; lat = LAT1 - (np.arange(N) + .5) * CELL / MY
H = np.round(heights(lat, lon, 14) * 2).astype(np.int32)  # half metres
R, RC = 261, 800.0  # horizon grid, centred on the map; odd so its lines meet the map edge exactly
hl = LON0 + ((np.arange(R + 1) - R / 2) * RC + N * CELL / 2) / MX; ha = LAT1 - ((np.arange(R + 1) - R / 2) * RC + N * CELL / 2) / MY
F = np.maximum(0, np.round(heights(ha, hl, 9))).astype(np.int32)

SS = 3
def canvas(): return Image.new('L', (N * SS, N * SS))
im = {k: canvas() for k in ('water', 'road', 'piste', 'ice')}; dr = {k: ImageDraw.Draw(v) for k, v in im.items()}
def px(g): return [((p['lon'] - LON0) * MX / CELL * SS, (LAT1 - p['lat']) * MY / CELL * SS) for p in g if p]
KEY = {'water': 'water', 'glacier': 'ice'}
for e in json.load(open(cache / 'osm.json'))['elements']:
    t = e.get('tags', {}); k = KEY.get(t.get('natural'))
    if e['type'] == 'relation' and k:
        for role, fill in (('outer', 255), ('inner', 0)):
            for m in e['members']:
                if 'geometry' in m and m['role'] == role and len(m['geometry']) > 2: dr[k].polygon(px(m['geometry']), fill=fill)
    elif e['type'] == 'way' and e.get('geometry'):
        p = px(e['geometry'])
        if k and len(p) > 2: dr[k].polygon(p, fill=255)
        elif t.get('piste:type') == 'downhill':
            if p[0] == p[-1] and len(p) > 2: dr['piste'].polygon(p, fill=255)
            else: dr['piste'].line(p, fill=255, width=SS * 4, joint='curve')
        elif t.get('highway') and t['highway'] != 'path': dr['road'].line(p, fill=255, width=int(SS * (2.6 if t['highway'] in ('trunk', 'primary', 'secondary') else 1.5)), joint='curve')
        elif t.get('waterway') in ('river', 'stream'): dr['water'].line(p, fill=150, width=SS)
cov = {k: np.asarray(v.resize((N, N), Image.BOX)) >> 5 for k, v in im.items()}  # 3 bits: keeps edges smooth

u = '/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N45W123_Map.tif'
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open(u) as r:
    a = r.read(1, window=from_bounds(LON0, LAT0, LON1, LAT1, r.transform))
a = a[np.ix_((np.arange(N) * a.shape[0] / N).astype(int), (np.arange(N) * a.shape[1] / N).astype(int))]
wc = np.zeros((N, N), np.uint8)
for c, v in ((10, 1), (20, 2), (30, 2), (40, 2), (90, 2), (95, 2), (100, 2), (50, 3), (60, 4), (70, 5), (80, 6)): wc[a == c] = v

def pack16(g):
    """2D prediction then zigzag, split into low and high bytes"""
    d = g.copy(); d[:, 1:] -= g[:, :-1]; e = d.copy(); e[1:] -= d[:-1]
    z = np.where(e < 0, -2 * e - 1, 2 * e).astype(np.uint16)
    return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
raw = [pack16(H), pack16(F), wc.tobytes(), (cov['water'] | cov['road'] << 3).astype(np.uint8).tobytes(), (cov['piste'] | cov['ice'] << 3).astype(np.uint8).tobytes()]
z = [zlib.compress(b, 9) for b in raw]
s = 'window.DETAIL=' + json.dumps(dict(n=N, r=R, rc=RC / 100, parts=[base64.b64encode(b).decode() for b in z])) + ';\n'
open(sys.argv[2], 'w').write(s)
print(f'{len(s) / 1e6:.2f} MB', [round(len(b) / 1e6, 2) for b in z], 'elev', H.min() / 2, H.max() / 2, 'horizon', F.min(), F.max())
for name, la, lo in (('Adams 3743', 46.2024, -121.4909), ('St Helens 2549', 46.1914, -122.1956), ('Jefferson 3199', 44.6743, -121.7996)):
    i, j = np.abs(ha - la).argmin(), np.abs(hl - lo).argmin(); print(name, F[max(0, i - 2):i + 3, max(0, j - 2):j + 3].max())
print('cover', dict(zip(*np.unique(wc, return_counts=True))))
