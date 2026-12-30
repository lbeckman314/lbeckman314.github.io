/* The saucer and whoever is driving it. One model, used twice: it hovers over the mountain at night, and
 * tools/bake_visitors.cjs takes its picture for the loading screen, so both are the same ship.
 */
(function () {
  const T = THREE, flat = (g) => { const o = g.index ? g.toNonIndexed() : g; o.computeVertexNormals(); return o; };
  const LOOK = { alien: 1, coat: '#8d9fd6', skinC: '#9bdc78', hatC: '#9bdc78', legsC: '#59628f', glove: '#9bdc78', scarf: '#ffd766', hat: 0, hair: 0, eyes: 0, mouth: 0, legs: 1, top: 1, gear: 0, top2: '#c9d3f5' };
  let map = null;
  function card(pose, w = 1) { // the driver, painted like everybody else
    if (!map) { [map] = BRUSH.sheet([0, 8, 6, 7].map((p) => BRUSH.draw(LOOK, 0, p)), 1, 192); map.userData = { cells: 8 }; } const q = new T.PlaneGeometry(1.8 * w, 1.8 * w), u = q.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (u.getX(i) + pose) / 8); q.translate(0, 0.9 * w - 0.16 * w, 0); return new T.Mesh(q, new T.MeshBasicMaterial({ map, alphaTest: 0.42, side: T.DoubleSide }));
  }
  /** a saucer 3.4 across: hull, a dome that tips back, and somebody inside */
  function ufo() {
    const G = new T.Group(), trash = [], mat = (o) => { const m = new T.MeshLambertMaterial({ flatShading: true, ...o }); trash.push(m); return m; }, add = (g, m, to = G) => { const o = new T.Mesh(flat(g), m); trash.push(o.geometry); o.castShadow = true; to.add(o); return o; }, P = (a) => a.map(([x, y]) => new T.Vector2(x, y));
    add(new T.LatheGeometry(P([[0.95, 0.24], [1.7, 0.02], [1.74, -0.06]]), 14), mat({ color: '#c7b9ee' })); add(new T.LatheGeometry(P([[1.74, -0.06], [1.05, -0.3], [0.5, -0.42], [0.001, -0.44]]), 14), mat({ color: '#8d80c6', side: T.DoubleSide })); add(new T.LatheGeometry(P([[0.8, 0.12], [0.86, 0.3], [0.97, 0.26], [0.99, 0.2]]), 14), mat({ color: '#7a6db4', side: T.DoubleSide })); add(new T.CircleGeometry(0.86, 14).rotateX(-1.5708).translate(0, 0.16, 0), mat({ color: '#4d4580' }));
    ['#ffd766', '#ff9f8e', '#8fe3c9'].forEach((c, k) => { for (let i = k; i < 12; i += 3) add(new T.IcosahedronGeometry(0.105, 0).translate(Math.cos(i * 0.5236 + 0.26) * 1.46, 0.09, Math.sin(i * 0.5236 + 0.26) * 1.46), mat({ color: c, emissive: c, emissiveIntensity: 0.55 })); });
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52, L = add(new T.CylinderGeometry(0.035, 0.05, 0.5, 5), mat({ color: '#5c5290' })); L.position.set(Math.cos(a) * 0.82, -0.55, Math.sin(a) * 0.82); L.rotation.set(Math.sin(a) * -0.35, 0, Math.cos(a) * 0.35); }
    const hinge = new T.Group(), lid = new T.Group(); hinge.position.set(0, 0.28, 0); add(new T.SphereGeometry(0.84, 9, 4, 0, 6.2832, 0, 1.5708).scale(1, 0.95, 1), mat({ color: '#a5e4e6', emissive: '#2f7d86', emissiveIntensity: 0.25, side: T.DoubleSide }), lid); hinge.add(lid); G.add(hinge);
    const seat = new T.Group(), calm = card(0, 1.45), peace = card(1, 1.45); for (const c of [calm, peace]) { const p = c.geometry.attributes.position, u = c.geometry.attributes.uv, y0 = p.getY(2), h = p.getY(0) - y0; for (const i of [2, 3]) { p.setY(i, y0 + h * 0.28); u.setY(i, 0.28); } } // no feet through the floor seat.add(calm, peace); peace.visible = false; G.add(seat);
    G.userData = { hinge, lid, seat, calm, peace, /** k: 0 shut to 1 wide open, with the driver standing up; az and pitch are the camera's */
      open(k, wave, az, turn) { const s = Math.min(1, k * 1.4), e = s * s * (3 - 2 * s), A = az - turn; hinge.position.set(-Math.sin(A) * 0.8 * e, 0.28, -Math.cos(A) * 0.8 * e); lid.position.set(Math.sin(A) * 0.8 * e, 0, Math.cos(A) * 0.8 * e); hinge.quaternion.setFromAxisAngle(new T.Vector3(Math.cos(A), 0, -Math.sin(A)), -1.45 * e); seat.visible = k > 0.3; seat.position.y = -1.5 + 1.15 * Math.max(0, Math.min(1, (k - 0.3) / 0.7)); seat.rotation.y = A; calm.visible = !wave; peace.visible = !!wave; peace.rotation.z = wave ? Math.sin(wave) * 0.07 : 0; },
      dispose() { for (const q of trash) q.dispose(); for (const c of [calm, peace]) { c.geometry.dispose(); c.material.dispose(); } } }; G.userData.open(0, 0, 0, 0); return G;
  }
  window.VISITORS = { ufo, card, LOOK };
})();
