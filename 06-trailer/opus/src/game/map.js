// Stage 5: GPS routes over the street graph and the full-screen map
// (legend, district and landmark names, click to set a waypoint).
import { t, fmtDist, getLang } from './i18n.js';
import { T } from '../citydata.js';

// ------------------------------------------------------------------ GPS --
// A shortest-path tree towards the goal's street (multi-source Dijkstra from
// both ends of the goal's road segment); any start point then just follows it.
export class GPS {
  constructor(world, city) {
    this.W = world; this.N = city.nodes;
    this.edges = city.edges.filter(e => e.type !== 'alley');
    const n = this.N.length;
    this.D = new Float64Array(n); this.NX = new Int32Array(n);
    this.goalE = null; this.gp = null;
  }
  // nearest point on a (non-alley) road + its edge
  snap(x, z) {
    let best = null, bd = Infinity, bx = 0, bz = 0;
    for (const e of this.edges) {
      const px = Math.min(Math.max(x, Math.min(e.x0, e.x1)), Math.max(e.x0, e.x1)), pz = Math.min(Math.max(z, Math.min(e.z0, e.z1)), Math.max(e.z0, e.z1));
      const d = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (d < bd) { bd = d; best = e; bx = px; bz = pz; }
    }
    return { e: best, x: bx, z: bz, d: Math.sqrt(bd) };
  }
  tree(gs) {
    const { e } = gs, N = this.N, D = this.D, NX = this.NX, adj = this.W.adj;
    D.fill(1e9); NX.fill(-1);
    const heap = [];
    const push = (d, u) => { heap.push([d, u]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } };
    for (const id of [e.a, e.b]) { const d = Math.hypot(N[id].x - gs.x, N[id].z - gs.z); if (d < D[id]) { D[id] = d; NX[id] = -2; push(d, id); } }
    while (heap.length) {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } }
      const [d, u] = top; if (d > D[u]) continue;
      for (const [w, len] of adj[u]) { const nd = d + len; if (nd < D[w]) { D[w] = nd; NX[w] = u; push(nd, w); } }
    }
    this.goalE = e;
  }
  // route as a flat [x, z, x, z, …] list from (px, pz) to (gx, gz); also returns its length
  route(px, pz, gx, gz) {
    const gs = this.snap(gx, gz);
    if (!gs.e) return null;
    if (gs.e !== this.goalE) this.tree(gs);
    const N = this.N, D = this.D, NX = this.NX;
    const ps = this.snap(px, pz);
    const out = [px, pz, ps.x, ps.z];
    let len = ps.d;
    if (ps.e === gs.e) { out.push(gs.x, gs.z); len += Math.hypot(gs.x - ps.x, gs.z - ps.z); }
    else {
      const ca = Math.hypot(N[ps.e.a].x - ps.x, N[ps.e.a].z - ps.z) + D[ps.e.a], cb = Math.hypot(N[ps.e.b].x - ps.x, N[ps.e.b].z - ps.z) + D[ps.e.b];
      let u = ca <= cb ? ps.e.a : ps.e.b;
      if (D[u] >= 1e9) return null;
      len += Math.min(ca, cb);
      for (let k = 0; k < 400 && u >= 0; k++) { out.push(N[u].x, N[u].z); u = NX[u]; }
      out.push(gs.x, gs.z);
    }
    if (gs.d > 3) out.push(gx, gz);
    len += gs.d;
    return { pts: out, len };
  }
}

// draw a route polyline with a dark casing; toS maps world -> screen
export function strokeRoute(m, pts, toS, color, w) {
  if (!pts || pts.length < 4) return;
  m.beginPath();
  for (let i = 0; i < pts.length; i += 2) { const [x, y] = toS(pts[i], pts[i + 1]); if (i === 0) m.moveTo(x, y); else m.lineTo(x, y); }
  m.lineJoin = 'round'; m.lineCap = 'round';
  m.strokeStyle = 'rgba(10,6,20,.8)'; m.lineWidth = w + 3.5; m.stroke();
  m.strokeStyle = color; m.lineWidth = w; m.stroke();
}

// a map pin (waypoint) at screen (x, y)
export function drawPin(m, x, y, s = 1) {
  m.save(); m.translate(x, y); m.scale(s, s);
  m.beginPath(); m.moveTo(0, 0); m.bezierCurveTo(-3, -6, -8, -9, -8, -15); m.arc(0, -15, 8, Math.PI, 0); m.bezierCurveTo(8, -9, 3, -6, 0, 0); m.closePath();
  m.fillStyle = '#c86bff'; m.strokeStyle = '#1a0c24'; m.lineWidth = 1.6; m.fill(); m.stroke();
  m.beginPath(); m.arc(0, -15, 3.2, 0, Math.PI * 2); m.fillStyle = '#fff'; m.fill();
  m.restore();
}
// blip shapes shared by the minimap and the big map
export function drawBlip(m, b, sx, sy, k = 1) {
  const r = b.r * k;
  m.fillStyle = b.color; m.strokeStyle = 'rgba(0,0,0,.65)'; m.lineWidth = 1.5;
  m.beginPath();
  if (b.shape === 'sq') m.rect(sx - r, sy - r, r * 2, r * 2);
  else if (b.shape === 'tri') { m.moveTo(sx, sy - r * 1.2); m.lineTo(sx + r, sy + r * 0.8); m.lineTo(sx - r, sy + r * 0.8); m.closePath(); }
  else m.arc(sx, sy, r, 0, Math.PI * 2);
  m.fill(); m.stroke();
  if (b.label) { m.fillStyle = '#111'; m.font = `bold ${Math.round(10 * k)}px "Segoe UI", sans-serif`; m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText(b.label, sx, sy + 0.5); }
}
export function drawArrow(m, x, y, rot, s = 1) {
  m.save(); m.translate(x, y); m.rotate(rot); m.scale(s, s);
  m.beginPath(); m.moveTo(0, -9); m.lineTo(6.5, 7); m.lineTo(0, 3.5); m.lineTo(-6.5, 7); m.closePath();
  m.fillStyle = '#fff'; m.strokeStyle = '#000'; m.lineWidth = 1.5; m.fill(); m.stroke();
  m.restore();
}

const CSS = `
#g-fmap { position: fixed; inset: 0; z-index: 9; display: none; background: #1e3c5c; font-family: "Segoe UI", system-ui, sans-serif; color: #fff7ec; user-select: none; }
#g-fmap.on { display: block; }
#g-fmap canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair; }
#g-fmap canvas.drag { cursor: grabbing; }
#g-fmap .hd { position: absolute; left: 24px; top: 18px; pointer-events: none; text-shadow: 0 2px 10px rgba(0,0,0,.8); }
#g-fmap .hd b { font-family: Georgia, serif; font-weight: 400; font-size: 26px; letter-spacing: .22em; display: block; }
#g-fmap .hd span { font-size: 13px; opacity: .85; display: block; margin-top: 4px; }
#g-fmap .lg { position: absolute; right: 18px; top: 18px; background: rgba(16,10,26,.78); border: 1px solid rgba(255,220,180,.25); border-radius: 12px; padding: 10px 14px 8px; font-size: 13px; line-height: 1.5; backdrop-filter: blur(4px); max-height: calc(100vh - 110px); overflow: auto; min-width: 170px; }
#g-fmap .lg > b { display: block; font-size: 11px; letter-spacing: .25em; color: #ffd9a8; margin-bottom: 4px; }
#g-fmap .lg div { display: flex; align-items: center; gap: 9px; white-space: nowrap; }
#g-fmap .lg i { width: 18px; height: 18px; flex: none; display: inline-block; }
#g-fmap .ft { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); background: rgba(16,10,26,.78); border-radius: 10px; padding: 8px 16px; font-size: 13px; text-align: center; max-width: calc(100vw - 40px); line-height: 1.6; }
#g-fmap .ft kbd { white-space: nowrap;  background: rgba(255,255,255,.2); border-radius: 4px; padding: 0 6px; font-family: inherit; font-size: 12px; }
#g-fmap .wp { color: #e0a8ff; font-weight: 600; }
#g-fmap .zb { position: absolute; right: 18px; bottom: 18px; display: flex; flex-direction: column; gap: 6px; }
#g-fmap .zb span { width: 34px; height: 34px; border-radius: 8px; background: rgba(16,10,26,.78); border: 1px solid rgba(255,220,180,.3); display: flex; align-items: center; justify-content: center; font-size: 20px; cursor: pointer; }
#g-fmap .zb span:hover { background: rgba(255,140,90,.4); }
#g-fmap .x { position: absolute; left: 50%; top: 14px; transform: translateX(-50%); }
@media (max-width: 900px) { #g-fmap .lg { font-size: 11.5px; padding: 8px 10px; min-width: 0; } #g-fmap .lg i { width: 14px; height: 14px; } #g-fmap .hd b { font-size: 20px; } #g-fmap .ft { font-size: 11.5px; bottom: 8px; } }
@media (max-height: 520px) { #g-fmap .lg { font-size: 11px; line-height: 1.3; } #g-fmap .lg i { width: 13px; height: 13px; } }
`;

// legend icons as tiny inline SVGs
const ICON = {
  you: '<svg viewBox="0 0 20 20"><path d="M10 2 L16 17 L10 13.5 L4 17 Z" fill="#fff" stroke="#000" stroke-width="1.5"/></svg>',
  goal: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="6.5" fill="#ffd23a" stroke="#000" stroke-width="1.5"/></svg>',
  job: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#ffc23a" stroke="#000" stroke-width="1.5"/><text x="10" y="14" font-size="11" font-weight="bold" text-anchor="middle" fill="#111">!</text></svg>',
  target: '<svg viewBox="0 0 20 20"><rect x="3.5" y="3.5" width="13" height="13" fill="#ff4fd8" stroke="#000" stroke-width="1.5"/></svg>',
  wp: '<svg viewBox="0 0 20 20"><path d="M10 19 C8 15 4 13 4 8.5 A6 6 0 0 1 16 8.5 C16 13 12 15 10 19 Z" fill="#c86bff" stroke="#1a0c24" stroke-width="1.4"/><circle cx="10" cy="8.5" r="2.4" fill="#fff"/></svg>',
  route: '<svg viewBox="0 0 20 20"><path d="M2 15 L8 9 L12 12 L18 5" fill="none" stroke="#1a0c24" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 15 L8 9 L12 12 L18 5" fill="none" stroke="#ffd23a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  police: '<svg viewBox="0 0 20 20"><circle cx="7" cy="10" r="5" fill="#ff3b3b" stroke="#000" stroke-width="1.3"/><circle cx="13" cy="10" r="5" fill="#3b7bff" stroke="#000" stroke-width="1.3"/></svg>',
  heli: '<svg viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" fill="#9fd0ff" stroke="#000" stroke-width="1.5"/></svg>',
  search: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="rgba(80,150,255,.3)" stroke="rgba(140,190,255,.9)" stroke-width="1.5"/></svg>',
  garage: '<svg viewBox="0 0 20 20"><rect x="3.5" y="3.5" width="13" height="13" fill="#6be38a" stroke="#000" stroke-width="1.5"/><text x="10" y="14" font-size="10" font-weight="bold" text-anchor="middle" fill="#111">R</text></svg>',
  sunstone: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="4.5" fill="#ffe680" stroke="#000" stroke-width="1.3"/></svg>',
};

export class MapUI {
  constructor(game) {
    this.g = game;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const d = document.createElement('div'); d.id = 'g-fmap';
    d.innerHTML = `<canvas></canvas><div class="hd"><b></b><span class="wpi"></span></div><div class="lg"></div>
      <div class="zb"><span data-z="1">+</span><span data-z="-1">−</span><span data-z="0">◎</span></div><div class="ft"></div>`;
    document.body.appendChild(d);
    this.el = d; this.cv = d.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    this.cx = 0; this.cz = 0; this.s = 0.4;
    this.labels = null;
    this.bind();
  }
  get open() { return this.el.classList.contains('on'); }
  show(on) {
    if (on) {
      const p = this.g.player;
      this.el.classList.add('on');
      this.fit();
      this.s = Math.max(this.minS, Math.min(1.1, this.minS * 1.7));
      this.cx = p.x; this.cz = p.z;
      this.clampView();
      this.relabel();
      this.draw();
    } else this.el.classList.remove('on');
  }
  fit() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.minS = Math.min(w / 2900, h / 2700);
  }
  clampView() {
    this.s = Math.max(this.minS * 0.95, Math.min(5, this.s));
    this.cx = Math.max(-1350, Math.min(1500, this.cx)); this.cz = Math.max(-1300, Math.min(1400, this.cz));
  }
  toS(x, z) { return [this.cv.width / 2 + (x - this.cx) * this.s, this.cv.height / 2 + (z - this.cz) * this.s]; }
  toW(sx, sy) { return [this.cx + (sx - this.cv.width / 2) / this.s, this.cz + (sy - this.cv.height / 2) / this.s]; }
  relabel() {
    const free = this.g.mode === 'free';
    this.el.querySelector('.hd b').textContent = t('map.title');
    const rows = [['you', 'map.you'], ['wp', 'map.wp'], ['route', 'map.route']];
    if (!free) rows.push(['goal', 'map.goal'], ['job', 'map.job'], ['target', 'map.target'], ['police', 'map.police'], ['heli', 'map.heli'], ['search', 'map.search'], ['garage', 'map.garage'], ['sunstone', 'map.sunstone']);
    this.el.querySelector('.lg').innerHTML = `<b>${t('map.legend')}</b>` + rows.map(([i, k]) => `<div><i>${ICON[i]}</i>${t(k)}</div>`).join('');
    this.el.querySelector('.ft').innerHTML = t('map.help') + (free && this.g.waypoint ? ' · ' + t('map.helpFree') : '');
    const wp = this.g.waypoint, p = this.g.player;
    this.el.querySelector('.wpi').innerHTML = wp ? `<span class="wp">${t('map.wpSet', fmtDist(this.g.wpLen || Math.hypot(wp.x - p.x, wp.z - p.z)))}</span>` : t('map.wpNone');
  }
  bind() {
    const cv = this.cv;
    let down = null;
    cv.addEventListener('mousedown', (e) => { e.preventDefault(); down = { x: e.clientX, y: e.clientY, cx: this.cx, cz: this.cz, b: e.button, moved: false }; });
    window.addEventListener('mousemove', (e) => {
      if (!down || !this.open) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 5) { down.moved = true; cv.classList.add('drag'); }
      if (down.moved) { this.cx = down.cx - dx / this.s; this.cz = down.cz - dy / this.s; this.clampView(); this.draw(); }
    });
    window.addEventListener('mouseup', (e) => {
      if (!down || !this.open) { down = null; return; }
      cv.classList.remove('drag');
      if (!down.moved) {
        const r = cv.getBoundingClientRect();
        const [wx, wz] = this.toW(e.clientX - r.left, e.clientY - r.top);
        const wp = this.g.waypoint;
        if (down.b === 2 || (wp && Math.hypot((wx - wp.x) * this.s, (wz - wp.z) * this.s) < 16)) this.g.setWaypoint(null);
        else this.g.setWaypoint(wx, wz);
        this.relabel(); this.draw();
      }
      down = null;
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      const [wx, wz] = this.toW(mx, my);
      this.s *= Math.exp(-e.deltaY * 0.0015); this.clampView();
      this.cx = wx - (mx - cv.width / 2) / this.s; this.cz = wz - (my - cv.height / 2) / this.s; this.clampView();
      this.draw();
    }, { passive: false });
    this.el.querySelector('.zb').addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; this.zoomKey(+b.dataset.z); });
    window.addEventListener('resize', () => { if (this.open) { this.fit(); this.clampView(); this.draw(); } });
  }
  zoomKey(z) {
    if (z === 0) { this.cx = this.g.player.x; this.cz = this.g.player.z; }
    else this.s *= z > 0 ? 1.4 : 1 / 1.4;
    this.clampView(); this.draw();
  }
  key(k) {
    const step = 120 / this.s;
    if (k === '+' || k === '=') this.zoomKey(1);
    else if (k === '-' || k === '_') this.zoomKey(-1);
    else if (k === ' ' || k === 'c') this.zoomKey(0);
    else if (k === 'arrowleft' || k === 'a') { this.cx -= step; this.clampView(); this.draw(); }
    else if (k === 'arrowright' || k === 'd') { this.cx += step; this.clampView(); this.draw(); }
    else if (k === 'arrowup' || k === 'w') { this.cz -= step; this.clampView(); this.draw(); }
    else if (k === 'arrowdown' || k === 's') { this.cz += step; this.clampView(); this.draw(); }
    else if (k === 'delete' || k === 'backspace') { this.g.setWaypoint(null); this.relabel(); this.draw(); }
    else if (k === 'enter' && this.g.mode === 'free' && this.g.waypoint) { const wp = this.g.waypoint; this.g.closeMap(); this.g.teleport(wp.x, wp.z, this.g.player.car ? this.g.player.car.heading : this.g.player.h); this.g.hud.toast(t('free.tp', t('tp.mark'))); }
  }
  // district centroids (computed once)
  places() {
    if (this.labels) return this.labels;
    const c = this.g.city, acc = {};
    for (let z = -1250; z < 1350; z += 24) for (let x = -1300; x < 1500; x += 24) {
      const v = c.cellAt(x, z); if (v === T.WATER) continue;
      if (v === T.VOID && c.terrainHeight(x, z) < -0.5) continue;
      const k = c.districtAt(x, z); if (!k || k === 'river' || k === 'sea') continue;
      const a = acc[k] || (acc[k] = [0, 0, 0]); a[0] += x; a[1] += z; a[2]++;
    }
    const d = Object.entries(acc).filter(([, a]) => a[2] > 20).map(([k, a]) => ({ k, x: a[0] / a[2], z: a[1] / a[2] }));
    const L = c.landmarks || {}, M = this.g.mission, be = this.g.world.bridge;
    const lm = [];
    if (L.sunspire) lm.push(['lm.sunspire', L.sunspire.x, L.sunspire.z]);
    if (L.basilica) lm.push(['lm.basilica', L.basilica.x, L.basilica.z]);
    if (L.wheel) lm.push(['lm.wheel', L.wheel.x, L.wheel.z]);
    if (L.island) lm.push(['lm.lighthouse', L.island.x, L.island.z + 20]);
    if (be) lm.push(['lm.span', be.x, (be.z0 + be.z1) / 2]);
    if (L.observatory) lm.push(['lm.observatory', L.observatory.x, L.observatory.z]);
    if (L.park) lm.push(['lm.gardens', (L.park.x0 + L.park.x1) / 2, (L.park.z0 + L.park.z1) / 2]);
    lm.push(['lm.clinic', M.hospital.x, M.hospital.z], ['lm.precinct', M.precinct.x, M.precinct.z]);
    this.labels = { d, lm };
    return this.labels;
  }
  draw() {
    if (!this.open) return;
    this.fit();
    const m = this.ctx, g = this.g, H = g.hud, W = this.cv.width, Hh = this.cv.height, s = this.s;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.fillStyle = '#28507a'; m.fillRect(0, 0, W, Hh);
    // city image (2 m per pixel)
    const [ox, oy] = this.toS(H.mx0, H.mz0);
    m.imageSmoothingEnabled = s < 1.2;
    m.drawImage(H.mapImg, ox, oy, H.mapImg.width * 2 * s, H.mapImg.height * 2 * s);
    // soft vignette so labels read
    const gr = m.createRadialGradient(W / 2, Hh / 2, Math.min(W, Hh) * 0.3, W / 2, Hh / 2, Math.max(W, Hh) * 0.75);
    gr.addColorStop(0, 'rgba(10,6,20,0)'); gr.addColorStop(1, 'rgba(10,6,20,.45)'); m.fillStyle = gr; m.fillRect(0, 0, W, Hh);
    const toS = (x, z) => this.toS(x, z);
    const ru = getLang() === 'ru';
    // districts
    const P = this.places();
    m.textAlign = 'center'; m.textBaseline = 'middle';
    const dFont = Math.round(Math.max(12, Math.min(22, 15 * Math.sqrt(s / 0.35))));
    const boxes = [];
    const hit = (x0, y0, x1, y1) => boxes.some(b => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]);
    for (const d of P.d) {
      const [x, y] = toS(d.x, d.z);
      const name = t('d.' + d.k).toUpperCase();
      m.font = `600 ${dFont}px "Segoe UI", sans-serif`;
      const hw = m.measureText(name).width / 2 + name.length * (ru ? 1 : 2) + 4; boxes.push([x - hw, y - dFont * 0.7, x + hw, y + dFont * 0.7]);
      if ('letterSpacing' in m) m.letterSpacing = ru ? '2px' : '4px';
      m.lineWidth = 4; m.strokeStyle = 'rgba(15,8,25,.7)'; m.strokeText(name, x, y);
      m.fillStyle = 'rgba(255,226,190,.95)'; m.fillText(name, x, y);
    }
    if ('letterSpacing' in m) m.letterSpacing = '0px';
    // landmarks
    if (s > this.minS * 1.6) {
      m.font = `${Math.round(Math.max(11, Math.min(14, 12 * Math.sqrt(s / 0.5))))}px "Segoe UI", sans-serif`;
      for (const [k, wx, wz] of P.lm) {
        const [x, y] = toS(wx, wz);
        m.save(); m.translate(x, y); m.rotate(Math.PI / 4); m.fillStyle = '#fff'; m.strokeStyle = '#222'; m.lineWidth = 1.2; m.fillRect(-3.5, -3.5, 7, 7); m.strokeRect(-3.5, -3.5, 7, 7); m.restore();
        const txt = t(k), tw = m.measureText(txt).width, fh = 9;
        let lx = x + 8, ly = y;
        if (hit(lx, ly - fh, lx + tw, ly + fh)) { ly = y - 15; lx = x - tw / 2; if (hit(lx, ly - fh, lx + tw, ly + fh)) { ly = y + 15; if (hit(lx, ly - fh, lx + tw, ly + fh)) continue; } }
        boxes.push([lx, ly - fh, lx + tw, ly + fh]);
        m.textAlign = 'left'; m.lineWidth = 3; m.strokeStyle = 'rgba(15,8,25,.8)'; m.strokeText(txt, lx, ly); m.fillStyle = '#fff'; m.fillText(txt, lx, ly);
      }
    }
    m.textAlign = 'center';
    // police search area
    const Po = g.police;
    if (g.mode !== 'free' && Po.stars > 0 && Po.searching) {
      const [x, y] = toS(Po.last.x, Po.last.z);
      m.beginPath(); m.arc(x, y, (60 + Po.stars * 20) * s, 0, Math.PI * 2); m.fillStyle = 'rgba(80,150,255,0.22)'; m.fill(); m.strokeStyle = 'rgba(140,190,255,.8)'; m.lineWidth = 1.5; m.stroke();
    }
    // routes
    const k = Math.max(0.9, Math.min(1.6, Math.sqrt(s / 0.4)));
    if (g.wpRoute) strokeRoute(m, g.wpRoute.pts, toS, '#d58cff', (g.goalRoute ? 7 : 4.5) * k);
    if (g.goalRoute) strokeRoute(m, g.goalRoute.pts, toS, '#ffd23a', (g.wpRoute ? 3 : 4.5) * k);
    // blips
    const blips = g.mapBlips(true);
    for (const b of blips) { const [x, y] = toS(b.x, b.z); if (x < -20 || y < -20 || x > W + 20 || y > Hh + 20) continue; drawBlip(m, b, x, y, 1.25); }
    if (g.waypoint) { const [x, y] = toS(g.waypoint.x, g.waypoint.z); drawPin(m, x, y, 1.3); }
    const p = g.player; const [px, py] = toS(p.x, p.z);
    m.beginPath(); m.arc(px, py, 14, 0, Math.PI * 2); m.fillStyle = 'rgba(255,255,255,.18)'; m.fill();
    drawArrow(m, px, py, Math.PI - p.h, 1.35);
  }
}
