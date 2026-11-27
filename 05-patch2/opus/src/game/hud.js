// Game interface: title screen, pause menu, money / stars / health, minimap,
// objective line, big banners and small toasts. Plain DOM + one 2D canvas.
import { T } from '../citydata.js';
import { t, fmtMoney, fmtDist } from './i18n.js';
import { strokeRoute, drawPin, drawBlip, drawArrow } from './map.js';

const CSS = `
#g-hud { position: fixed; inset: 0; pointer-events: none; z-index: 5; font-family: "Segoe UI", system-ui, sans-serif; color: #fff7ec; display: none; }
#g-hud.on { display: block; }
#g-top { position: absolute; right: 22px; top: 82px; text-align: right; text-shadow: 0 2px 8px rgba(0,0,0,.7); }
#g-money { font-family: Georgia, serif; font-size: 30px; color: #b8f5a0; letter-spacing: .04em; font-variant-numeric: tabular-nums; }
#g-stars { font-size: 30px; letter-spacing: 4px; margin-top: 2px; height: 36px; }
#g-stars i { font-style: normal; color: rgba(255,255,255,.18); -webkit-text-stroke: 1px rgba(0,0,0,.4); }
#g-stars i.on { color: #ffd23a; text-shadow: 0 0 10px rgba(255,190,40,.8); }
#g-stars.blink i.on { animation: gblink .6s steps(2) infinite; }
@keyframes gblink { 50% { color: rgba(255,210,58,.25); text-shadow: none; } }
#g-escape { width: 170px; height: 4px; background: rgba(255,255,255,.15); margin: 4px 0 0 auto; border-radius: 2px; overflow: hidden; visibility: hidden; }
#g-escape b { display: block; height: 100%; width: 0; background: #7fd8ff; }
.g-bar { width: 170px; height: 8px; background: rgba(0,0,0,.45); border-radius: 4px; margin: 6px 0 0 auto; overflow: hidden; border: 1px solid rgba(255,255,255,.15); }
.g-bar b { display: block; height: 100%; width: 100%; border-radius: 4px; transition: width .2s; }
#g-hp b { background: linear-gradient(90deg, #e9473a, #ff8a5c); }
#g-car b { background: linear-gradient(90deg, #6fb3ff, #a8e0ff); }
.g-lbl { font-size: 10px; letter-spacing: .2em; opacity: .7; margin-top: 6px; text-transform: uppercase; }
#g-mapinfo { position: absolute; left: 22px; bottom: 238px; width: 210px; text-align: center; font-size: 12.5px; line-height: 1.45; }
#g-mapinfo > div { display: table; margin-left: auto; margin-right: auto; background: rgba(15,10,25,.55); border-radius: 6px; padding: 1px 9px; margin-top: 2px; }
#g-mapinfo > div.k { background: none; } #g-mapinfo { text-shadow: 0 1px 4px #000, 0 0 8px rgba(0,0,0,.7); }
#g-mapinfo .w { color: #e3b2ff; font-weight: 600; } #g-mapinfo .g { color: #ffd23a; font-weight: 600; } #g-mapinfo .k { opacity: .65; font-size: 11px; }
#g-map { position: absolute; left: 22px; bottom: 22px; width: 210px; height: 210px; border-radius: 50%; pointer-events: auto; cursor: pointer; box-shadow: 0 6px 24px rgba(0,0,0,.5), inset 0 0 0 3px rgba(255,240,220,.65); background: #1b2a3a; }
#g-speed { position: absolute; right: 26px; bottom: 40px; text-align: right; text-shadow: 0 2px 10px rgba(0,0,0,.8); display: none; }
#g-speed .v { font-family: Georgia, serif; font-size: 46px; font-variant-numeric: tabular-nums; line-height: 1; }
#g-speed .u { font-size: 11px; letter-spacing: .25em; opacity: .7; }
#g-speed .n { font-size: 12px; letter-spacing: .15em; opacity: .85; text-transform: uppercase; margin-bottom: 4px; color: #ffd9a8; }
#g-obj { position: absolute; left: 50%; bottom: 30px; transform: translateX(-50%); max-width: 56vw; text-align: center; font-size: 17px; background: rgba(15,10,25,.55); padding: 8px 18px; border-radius: 8px; border-left: 3px solid #ffd23a; text-shadow: 0 1px 4px #000; }
#g-obj:empty { display: none; }
#g-obj .t { color: #ffd23a; font-weight: 600; margin-left: 10px; font-variant-numeric: tabular-nums; }
#g-banner { position: absolute; left: 0; right: 0; top: 30%; text-align: center; opacity: 0; transition: opacity .5s; }
#g-banner.show { opacity: 1; }
#g-banner .b { font-family: Georgia, serif; font-size: clamp(36px, 6vw, 72px); letter-spacing: .14em; text-shadow: 0 4px 24px rgba(0,0,0,.8); }
#g-banner .s { font-size: 18px; letter-spacing: .1em; margin-top: 6px; color: #ffd9a8; text-shadow: 0 2px 8px #000; }
#g-toasts { position: absolute; left: 22px; top: 150px; width: 330px; max-width: calc(100vw - 260px); }
#g-toasts div { background: rgba(15,10,25,.62); border-left: 3px solid #ff8a5c; padding: 7px 12px; margin-bottom: 6px; border-radius: 4px; font-size: 14px; animation: gtoast 5s forwards; }
@keyframes gtoast { 0% { opacity: 0; transform: translateX(-12px); } 6% { opacity: 1; transform: none; } 85% { opacity: 1; } 100% { opacity: 0; } }
#g-hint { position: absolute; left: 50%; top: 62%; transform: translateX(-50%); font-size: 15px; background: rgba(15,10,25,.55); padding: 6px 14px; border-radius: 6px; display: none; }
#g-hint kbd, .g-menu kbd { background: rgba(255,255,255,.2); border-radius: 4px; padding: 1px 7px; font-family: inherit; }
#g-streaks { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 2; opacity: 0; transition: opacity .2s; }
#g-toys { position: absolute; right: 18px; bottom: 120px; max-width: 420px; background: rgba(12,28,30,.62); border: 1px solid rgba(107,227,200,.45); border-radius: 12px; padding: 10px 14px; font-size: 12.5px; line-height: 1.75; display: none; backdrop-filter: blur(4px); }
#g-toys b { color: #6be3c8; letter-spacing: .2em; } #g-toys span { opacity: .6; font-size: 11px; }
#g-toys kbd, #g-tut kbd, #g-obj kbd { background: rgba(255,255,255,.2); border-radius: 4px; padding: 0 6px; font-family: inherit; font-size: 11.5px; }
#g-tut { position: absolute; left: 50%; top: 92px; transform: translate(-50%, -12px); min-width: 360px; max-width: 620px; text-align: center; background: rgba(20,12,30,.7); border: 1px solid rgba(255,210,150,.45); border-radius: 14px; padding: 12px 20px; font-size: 14px; line-height: 1.8; opacity: 0; transition: opacity .5s, transform .5s; backdrop-filter: blur(5px); }
#g-tut.on { opacity: 1; transform: translate(-50%, 0); }
#g-tut > b { display: block; letter-spacing: .25em; font-size: 12px; color: #ffcf8a; margin-bottom: 2px; }
#g-nitro { position: absolute; right: 26px; bottom: 26px; width: 150px; height: 6px; border-radius: 3px; background: rgba(255,255,255,.15); overflow: hidden; display: none; }
#g-nitro i { display: block; height: 100%; background: linear-gradient(90deg, #3fb6ff, #a8f0ff); width: 100%; }
.g-free { border-color: rgba(107,227,200,.8) !important; background: rgba(20,90,80,.45) !important; font-weight: 600; letter-spacing: .14em !important; }
#g-cross { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%; background: rgba(255,255,255,.8); box-shadow: 0 0 0 1px rgba(0,0,0,.5); display: none; }
#g-bust { position: absolute; left: 50%; top: 40%; transform: translateX(-50%); width: 240px; text-align: center; display: none; font-size: 13px; letter-spacing: .2em; color: #9fc8ff; }
#g-bust .g-bar { margin: 6px auto 0; width: 240px; } #g-bust .g-bar b { background: #3d7bff; }
#g-fade { position: fixed; inset: 0; background: #000; opacity: 0; pointer-events: none; z-index: 4; transition: opacity .8s; }
#g-flash { position: fixed; inset: 0; pointer-events: none; z-index: 5; box-shadow: inset 0 0 160px 40px rgba(200,0,0,.0); transition: box-shadow .3s; }
.g-menu { position: fixed; inset: 0; z-index: 8; display: none; align-items: center; justify-content: center; flex-direction: column; color: #fff7ec; font-family: "Segoe UI", system-ui, sans-serif; }
.g-menu.on { display: flex; }
#g-title { background: linear-gradient(180deg, rgba(25,10,35,.15) 0%, rgba(25,10,35,0) 30%, rgba(20,8,30,.55) 100%); justify-content: flex-start; padding-top: 12vh; cursor: pointer; }
#g-title .k { font-size: 13px; letter-spacing: .6em; margin-right: -.6em; opacity: .85; text-shadow: 0 2px 10px rgba(0,0,0,.6); }
#g-title .n { font-family: Georgia, serif; font-size: clamp(54px, 10vw, 128px); letter-spacing: .12em; margin-right: -.12em; line-height: 1; text-shadow: 0 6px 40px rgba(120,20,40,.7), 0 2px 0 rgba(0,0,0,.3);
  background: linear-gradient(180deg, #fff4dc 10%, #ffb36b 55%, #ff5e62 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 4px 18px rgba(80,10,40,.6)); }
#g-title .p { font-family: Georgia, serif; font-style: italic; font-size: 19px; margin-top: 14px; opacity: .92; text-shadow: 0 2px 10px rgba(0,0,0,.7); max-width: 640px; text-align: center; }
#g-title .start { margin-top: 5vh; font-size: 18px; letter-spacing: .3em; padding: 12px 30px; border: 1px solid rgba(255,220,180,.6); border-radius: 999px; background: rgba(255,120,80,.25); animation: gpulse 1.6s ease-in-out infinite; }
@keyframes gpulse { 50% { background: rgba(255,120,80,.45); } }
.g-ctl { position: absolute; bottom: 4vh; display: grid; grid-template-columns: auto auto auto; gap: 4px 34px; font-size: 13px; background: rgba(20,10,30,.5); backdrop-filter: blur(6px); padding: 14px 22px; border-radius: 12px; border: 1px solid rgba(255,220,180,.18); }
.g-ctl div { white-space: nowrap; } .g-ctl b { color: #ffd9a8; font-weight: 600; margin-right: 6px; }
.g-links { margin-top: 18px; display: flex; gap: 12px; }
.g-btn { pointer-events: auto; cursor: pointer; padding: 8px 18px; border-radius: 999px; border: 1px solid rgba(255,220,180,.4); background: rgba(30,15,40,.5); font-size: 14px; letter-spacing: .08em; }
.g-btn:hover { background: rgba(255,140,90,.35); }
#g-pause { background: rgba(12,6,20,.6); backdrop-filter: blur(3px); }
#g-pause h2 { font-family: Georgia, serif; font-weight: 400; letter-spacing: .3em; font-size: 40px; margin: 0 0 18px; }
#g-pause .col { display: flex; flex-direction: column; gap: 10px; min-width: 260px; }
#g-pause .g-btn { text-align: center; font-size: 16px; padding: 10px 18px; }
#g-pause .info { margin-top: 18px; font-size: 13px; opacity: .8; max-width: 520px; text-align: center; line-height: 1.6; }
#g-watch { position: fixed; right: 22px; bottom: 44px; z-index: 8; display: none; }
#g-watch.on { display: block; }
#g-fpsg { position: absolute; right: 22px; bottom: 14px; font-size: 11px; opacity: .5; font-variant-numeric: tabular-nums; }
`;

export class HUD {
  constructor(city) {
    this.city = city;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const d = document.createElement('div'); d.id = 'g-hud';
    d.innerHTML = `
      <div id="g-top"><div id="g-money">$0</div><div id="g-stars"></div><div id="g-escape"><b></b></div>
        <div class="g-bar" id="g-hp"><b></b></div><div class="g-bar" id="g-car" style="display:none"><b></b></div><div class="g-lbl" id="g-extra"></div></div>
      <div id="g-mapinfo"></div><canvas id="g-map" width="210" height="210"></canvas>
      <div id="g-speed"><div class="n"></div><div class="v">0</div><div class="u"></div></div>
      <div id="g-obj"></div><div id="g-banner"><div class="b"></div><div class="s"></div></div>
      <div id="g-toasts"></div><div id="g-hint"></div><div id="g-cross"></div>
      <div id="g-bust"><span></span><div class="g-bar"><b></b></div></div>`;
    document.body.appendChild(d);
    const f = document.createElement('div'); f.id = 'g-fade'; document.body.appendChild(f);
    const fl = document.createElement('div'); fl.id = 'g-flash'; document.body.appendChild(fl);
    this.el = (id) => document.getElementById(id);
    this.root = d;
    this.el('g-stars').innerHTML = '<i>★</i>'.repeat(5);
    this.stars = [...this.el('g-stars').children];
    this.map = this.el('g-map').getContext('2d');
    this.buildMapImage();
    this.last = {};
    this.relabel();
  }
  show(on) { this.root.classList.toggle('on', on); }
  relabel() { this.el('g-speed').querySelector('.u').textContent = t('hud.kmh'); this.el('g-bust').firstChild.textContent = t('hud.cuffing'); this.last = {}; }
  mapInfo(html) { this.set('g-mapinfo', 'mi', html, (e, v) => { e.innerHTML = v; }); }
  set(id, key, val, fn) { if (this.last[key] === val) return; this.last[key] = val; fn(this.el(id), val); }
  money(v) { this.set('g-money', 'm', v, (e) => { e.textContent = fmtMoney(v); }); }
  wanted(n, searching, esc) {
    this.set('g-stars', 'w', n + '|' + searching, () => { this.stars.forEach((s, i) => s.classList.toggle('on', i < n)); this.el('g-stars').classList.toggle('blink', searching && n > 0); });
    const e = this.el('g-escape'); e.style.visibility = searching && n > 0 ? 'visible' : 'hidden'; e.firstChild.style.width = Math.round(esc * 100) + '%';
  }
  health(hp, car) {
    this.el('g-hp').firstElementChild.style.width = Math.max(0, hp) + '%';
    const c = this.el('g-car');
    c.style.display = car === null ? 'none' : 'block';
    if (car !== null) c.firstElementChild.style.width = Math.max(0, car * 100) + '%';
  }
  extra(t) { this.set('g-extra', 'x', t, (e, v) => { e.textContent = v; }); }
  speed(kmh, name) {
    const e = this.el('g-speed');
    if (kmh === null) { e.style.display = 'none'; return; }
    e.style.display = 'block'; e.querySelector('.v').textContent = Math.round(kmh); e.querySelector('.n').textContent = name;
  }
  objective(html) { this.set('g-obj', 'o', html, (e, v) => { e.innerHTML = v; }); }
  hint(html) { this.set('g-hint', 'h', html, (e, v) => { e.style.display = v ? 'block' : 'none'; e.innerHTML = v || ''; }); }
  banner(big, small, dur = 3.5, color = '#fff7ec') {
    const b = this.el('g-banner'); b.querySelector('.b').textContent = big; b.querySelector('.b').style.color = color; b.querySelector('.s').textContent = small || '';
    b.classList.add('show'); this.bannerT = dur;
  }
  toast(t, color) {
    const box = this.el('g-toasts'); const d = document.createElement('div'); d.innerHTML = t; if (color) d.style.borderLeftColor = color;
    box.appendChild(d); setTimeout(() => d.remove(), 5000);
    while (box.children.length > 4) box.firstChild.remove();
  }
  tick(dt) { if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.el('g-banner').classList.remove('show'); } }
  bust(k) { const e = this.el('g-bust'); e.style.display = k > 0 ? 'block' : 'none'; if (k > 0) e.querySelector('b').style.width = Math.round(k * 100) + '%'; }
  fade(on) { this.el('g-fade').style.opacity = on ? 1 : 0; }
  hurt(k) { this.el('g-flash').style.boxShadow = `inset 0 0 160px 40px rgba(200,0,0,${Math.min(0.6, k).toFixed(2)})`; }

  // ------------------------------------------------------------- minimap --
  buildMapImage() {
    const c = this.city, x0 = -1400, z0 = -1300, W = 1450, H = 1400; // 2 m per pixel
    this.mx0 = x0; this.mz0 = z0;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const m = cv.getContext('2d');
    const img = m.createImageData(W, H), D = img.data;
    const col = {
      [T.ROAD]: [96, 100, 112], [T.SIDEWALK]: [150, 146, 140], [T.BUILDING]: [58, 52, 66], [T.WATER]: [44, 92, 140], [T.PARK]: [86, 132, 78],
      [T.PLAZA]: [176, 160, 132], [T.DOCK]: [120, 116, 110], [T.PROMENADE]: [190, 170, 136], [T.POOL]: [70, 160, 200], [T.PIER]: [150, 120, 90], [T.LOT]: [118, 128, 96],
    };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + i * 2 + 1, z = z0 + j * 2 + 1;
      let v = c.cellAt(x, z), rgb = col[v];
      if (!rgb) { const h = c.terrainHeight(x, z); rgb = h < -0.95 ? [40, 84, 130] : h < 0.4 && z > 560 ? [214, 196, 150] : [104 + Math.min(40, h * 0.3), 112, 82]; }
      const k = (j * W + i) * 4; D[k] = rgb[0]; D[k + 1] = rgb[1]; D[k + 2] = rgb[2]; D[k + 3] = 255;
    }
    m.putImageData(img, 0, 0);
    // the Gull Span
    const be = c.edges.find(e => e.bridge === 'suspension');
    m.fillStyle = 'rgb(200,80,60)'; m.fillRect((be.x0 - be.width / 2 - x0) / 2, (Math.min(be.z0, be.z1) - z0) / 2, be.width / 2, Math.abs(be.z1 - be.z0) / 2);
    this.mapImg = cv;
  }
  // blips: [{x, z, color, r, shape, edge}]
  drawMap(px, pz, yaw, heading, radius, blips, ring, routes, wp) {
    const m = this.map, S = 210, R = S / 2, sc = R / radius;
    m.save();
    m.clearRect(0, 0, S, S);
    m.beginPath(); m.arc(R, R, R - 2, 0, Math.PI * 2); m.clip();
    m.fillStyle = '#28507a'; m.fillRect(0, 0, S, S);
    m.translate(R, R); m.rotate(yaw + Math.PI); m.scale(sc * 2, sc * 2);
    m.translate(-(px - this.mx0) / 2, -(pz - this.mz0) / 2);
    m.imageSmoothingEnabled = true;
    m.drawImage(this.mapImg, 0, 0);
    m.restore();
    m.save();
    m.beginPath(); m.arc(R, R, R - 2, 0, Math.PI * 2); m.clip();
    const cs = Math.cos(yaw + Math.PI), sn = Math.sin(yaw + Math.PI);
    const toS = (x, z) => { const dx = (x - px) * sc, dz = (z - pz) * sc; return [R + dx * cs - dz * sn, R + dx * sn + dz * cs]; };
    if (ring) {
      const [sx, sy] = toS(ring.x, ring.z);
      m.beginPath(); m.arc(sx, sy, ring.r * sc, 0, Math.PI * 2); m.fillStyle = 'rgba(80,150,255,0.18)'; m.fill(); m.strokeStyle = 'rgba(120,180,255,0.6)'; m.lineWidth = 1.5; m.stroke();
    }
    if (routes) { const [gr, wr] = routes; if (wr) strokeRoute(m, wr.pts, toS, wr.color, gr ? 7 : 5); if (gr) strokeRoute(m, gr.pts, toS, gr.color, wr ? 3.2 : 5); }
    for (const b of blips) {
      let [sx, sy] = toS(b.x, b.z);
      const dx = sx - R, dy = sy - R, d = Math.hypot(dx, dy);
      if (d > R - 10) { if (!b.edge) continue; sx = R + dx / d * (R - 10); sy = R + dy / d * (R - 10); }
      drawBlip(m, b, sx, sy, 1);
    }
    if (wp) {
      let [sx, sy] = toS(wp.x, wp.z);
      const dx = sx - R, dy = sy - R, d = Math.hypot(dx, dy);
      if (d > R - 14) { sx = R + dx / d * (R - 14); sy = R + dy / d * (R - 14) + 8; }
      drawPin(m, sx, sy, 0.85);
    }
    // player arrow (rotated by heading relative to view)
    drawArrow(m, R, R, -(heading - yaw), 1);
    m.restore();
    // north marker on the rim
    const [nx, ny] = toS(px, pz - 1e4), nd = Math.hypot(nx - R, ny - R) || 1;
    const qx = R + (nx - R) / nd * (R - 11), qy = R + (ny - R) / nd * (R - 11);
    m.beginPath(); m.arc(qx, qy, 8, 0, Math.PI * 2); m.fillStyle = 'rgba(20,12,30,.85)'; m.fill(); m.strokeStyle = 'rgba(255,240,220,.7)'; m.lineWidth = 1; m.stroke();
    m.fillStyle = '#fff'; m.font = 'bold 10px "Segoe UI", sans-serif'; m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText(t('hud.north'), qx, qy + 0.5);
  }
}
