/* The surface of things. Normally a light film grain; `wood` brings back planks, shingles and brushed snow.
 * One small repeating image, read two or three times per pixel. Comparing it with itself a little
 * further along gives raised edges a lit side and a shaded side, which is where the depth comes from.
 * It fades by distance on its own, because the image is averaged down as it gets smaller.
 */
(function () {
  const T = THREE, N = 256; let tex = null; const amt = { value: 1 }, wood = { value: 0 }, paint = { value: 0 };
  function image() {
    if (tex) return tex; let s = 7; const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917 | 0) >>> 0) / 4294967296, field = () => Float32Array.from({ length: N * N }, rnd), at = (a, i, j) => a[((j + N) % N) * N + (i + N) % N];
    const smooth = (a, rx, ry) => { for (const [r, h] of [[rx, 1], [ry, 0]]) { if (!r) continue; const o = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let q = 0, w = 0; for (let k = -r; k <= r; k++) { const g = 1 - Math.abs(k) / (r + 1); q += at(a, h ? i + k : i, h ? j : j + k) * g; w += g; } o[j * N + i] = q / w; } a = o; } return a; };
    const even = (a, k) => { let m = 0, v = 0; for (const q of a) m += q; m /= a.length; for (const q of a) v += (q - m) ** 2; v = Math.sqrt(v / a.length) || 1; return a.map((q) => 0.5 + (q - m) / v * k); }, mix = (...l) => { const o = new Float32Array(N * N); for (const [a, k] of l) for (let i = 0; i < o.length; i++) o[i] += (a[i] - 0.5) * k; return o; };
    const speck = even(mix([even(smooth(field(), 1, 1), 0.2), 1], [even(smooth(field(), 3, 3), 0.2), 0.8]), 0.19), blot = even(mix([even(smooth(field(), 16, 16), 0.2), 1], [even(smooth(field(), 6, 6), 0.2), 0.6]), 0.2), wood = even(mix([even(smooth(field(), 30, 0), 0.2), 1], [even(smooth(field(), 44, 2), 0.2), 1]), 0.2), brush = even(smooth(field(), 9, 1), 0.2);
    const d = new Uint8Array(N * N * 4); [speck, blot, wood, brush].forEach((a, c) => { for (let i = 0; i < N * N; i++) d[i * 4 + c] = Math.max(0, Math.min(255, a[i] * 255)); });
    tex = new T.DataTexture(d, N, N, T.RGBAFormat); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.generateMipmaps = true; tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter; tex.needsUpdate = true; return tex;
  }
  const HEAD = 'uniform sampler2D gT; uniform float gK,gW,gP;\n';
  /** built things: planks on what stands up, courses of shingle on what slopes, speckle on what lies flat */
  const BUILT = (k) => `if(gW<.5){ vec3 gn=abs(vN2); vec4 a=texture2D(gT,(gn.y>.7?vW.xz:vec2(gn.x>gn.z?vW.z:vW.x,vW.y))*6.); diffuseColor.rgb*=1.+gK*((a.r-.5)*.24+(a.g-.5)*.16); if(gP>.01){ vec2 q=gn.y>.7?vW.xz:vec2(gn.x>gn.z?vW.z:vW.x,vW.y); float a1=texture2D(gT,q*1.3).g-.5, b=texture2D(gT,q*3.1+.37).g-.5, lum=dot(diffuseColor.rgb,vec3(.33)); vec3 pale=mix(diffuseColor.rgb,vec3(.98,.95,.9),.12+clamp(a1*.5+b*.3,-.1,.2)); diffuseColor.rgb=mix(diffuseColor.rgb,pale*(1.+min(0.,a1*.4+b*.2)),gP); } } else { float near=smoothstep(.0002,.0011,length(fwidth(vW))); vec3 gn=abs(normalize(vN2)); float along=gn.x>gn.z?vW.z:vW.x, lum=dot(diffuseColor.rgb,vec3(.33)), snow=smoothstep(.8,.88,lum)*step(.35,gn.y); float wall=1.-smoothstep(.25,.4,gn.y), flat_=smoothstep(.93,.98,gn.y);
    vec2 gu=mix(vec2(along*2.4,vW.y*7.),vW.xz*5.,flat_); vec4 a=texture2D(gT,gu), b=texture2D(gT,gu+vec2(.006,.012)), f=texture2D(gT,vec2(along,vW.y)*6.+vW.xz*flat_*3.);
    float up_=1.-.42*(1.-wall); float g=(a.b-.5)*.56*up_*(1.-flat_)+(a.r-.5)*.4*flat_+(a.b-b.b)*.7*up_*(1.-flat_)+(a.r-b.r)*.4*flat_+(f.r-.5)*.26+(f.g-.5)*.22;
    float roof=(1.-wall)*(1.-flat_)*(1.-snow), ry=vW.y/.0085, rf=smoothstep(.55,.12,fwidth(ry)), row=floor(ry), st=fract(ry); float slab=fract(sin(row*12.99+floor(along/.011+fract(row*.5)))*437.5); g+=roof*rf*((st-.5)*.2+(slab-.5)*.2-smoothstep(.16,.0,st)*.22);
    diffuseColor.rgb*=1.+gK*mix(.4,1.,near)*(${k === 'room' ? 'mix(.8,.3,flat_)' : '1.'})*mix(g,(f.r-.5)*.12+(a.a-.5)*.08,snow); }`;
  /** the ground: brushed snow, mottled grass, and a broad unevenness you only notice when it is gone */
  const GROUND = `if(gW<.5){ vec4 a=texture2D(gT,vP.xz*5.), c=texture2D(gT,vP.xz*.37); gM=gK*((a.r-.5)*.2+(a.g-.5)*.1+(c.g-.5)*.12)*mix(1.,.55,smoothstep(.62,.8,dot(g,vec3(.33)))); g*=1.+gM; if(gP>.01){ vec3 g0=g; float a3_=texture2D(gT,vP.xz*.19).g-.5, b=texture2D(gT,vP.xz*.83+.3).g-.5, c1=texture2D(gT,vP.xz*.057+.6).g-.5, w=a3_*.8+b*.4+c1*.5; g=mix(g,vec3(.98,.95,.9),clamp(.16+w*.7,0.,.38)); g*=1.+min(0.,w)*.35; g+=vec3(-.02,.012,.03)*c1*2.; g=mix(g0,g,gP); } } else { vec2 p=vP.xz; float near=mix(.3,1.,smoothstep(.0002,.0013,px)); float white=smoothstep(.62,.8,dot(g,vec3(.33))); vec4 a=texture2D(gT,p*2.3), b=texture2D(gT,p*2.3+vec2(.008,.006)), c=texture2D(gT,p*.31), d=texture2D(gT,mat2(.8,.6,-.6,.8)*p*.9), e=texture2D(gT,p*13.);
    float m=(a.r-.5)*.3+(a.r-b.r)*.55+(c.g-.5)*.34+(d.a-.5)*.26+(e.r-.5)*.24, s=(d.a-.5)*.13+(a.r-b.r)*.22+(c.g-.5)*.12+(e.r-.5)*.09; gM=gK*near*mix(m,s,white); g*=1.+gM; }`;
  /** which surface: 'blend' (grain close up, watercolour from afar), 'grain', 'wash' or 'wood' */
  const at = (view) => { const m = window.GRAIN.mode; wood.value = m === 'wood' ? 1 : 0; paint.value = m === 'wash' ? 1 : m === 'blend' ? (() => { const t = Math.max(0, Math.min(1, Math.log(view / 1.7) / Math.log(12 / 1.7))); return t * t * (3 - 2 * t); })() : 0; };
  window.GRAIN = { mode: 'grain', at, paint, amt, wood, image, HEAD, BUILT, GROUND, uniforms: () => ({ gT: { value: image() }, gK: amt, gW: wood, gP: paint }) };
})();
