/* Where the trees are, for ride.js: node tools/bake_forest.cjs OUT.pgm heights.pgm, both on the 25 m grid of heights.webp */
const fs = require('fs'), z = require('zlib'), path = require('path'); global.window = global; require(path.join(__dirname, '..', 'detail.js'));
const D = global.DETAIL, n = D.n, cover = z.inflateSync(Buffer.from(D.parts[2], 'base64')), W = 641, H = 601, o = Buffer.alloc(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = (5 + i * 0.25) * 10, y = (-25 + j * 0.25) * 10; let v = 0; if (y >= 1.5 && y < n - 2 && x < n - 2) { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += cover[Math.round(y + b) * n + Math.round(x + a)] === 1 ? 28 : 0; } else v = 1; o[j * W + i] = v; }
fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P5 ${W} ${H} 255\n`), o]));
