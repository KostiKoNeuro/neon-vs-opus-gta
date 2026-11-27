/**
 * Minimal, Refined On-Screen HUD for Solmara.
 * Shows the city title, active camera mode badge, live 24-hour clock & sky phase,
 * current district indicator, and a compact controls hint bar.
 */

export function createHUD(cityData, cameraController, ambientAudio) {
  const root = document.createElement('div');
  root.id = 'solmara-hud';
  root.innerHTML = `
    <div class="hud-title-card">
      <div class="hud-city-row">
        <span class="hud-city-name">SOLMARA</span>
        <span class="hud-mode-pill" id="hud-mode">TOUR</span>
        <span class="hud-time-pill" id="hud-time">16:00 · AFTERNOON</span>
      </div>
      <div class="hud-district" id="hud-district">Aurelia Core · Art-Deco Financial Towers & Civic Plazas</div>
    </div>
    <div class="hud-controls-bar">
      <span><b>Drag</b> Orbit</span>
      <span><b>Scroll</b> Zoom</span>
      <span><b>1</b> Tour</span>
      <span><b>2</b> Free Fly</span>
      <span><b>3</b> Street</span>
      <span><b>V</b> Views</span>
      <span><b>T</b> Time</span>
      <span><b>-/=</b> Scrub</span>
      <span><b>P</b> Clock</span>
      <span><b>M</b> Sound</span>
      <span><b>H</b> Hide HUD</span>
    </div>
  `;
  document.body.appendChild(root);

  const modeEl = root.querySelector('#hud-mode');
  const timeEl = root.querySelector('#hud-time');
  const districtEl = root.querySelector('#hud-district');

  const modeLabels = {
    tour: 'CINEMATIC TOUR',
    orbit: 'ORBIT',
    fly: 'FREE FLIGHT',
    street: 'STREET LEVEL',
  };

  let visible = true;
  let lastDistrictId = '';
  let lastTimeStr = '';

  function updateMode(m) {
    modeEl.textContent = modeLabels[m] || m.toUpperCase();
  }
  cameraController.onModeChange = updateMode;
  updateMode(cameraController.mode);

  let watchModeActive = false;

  window.addEventListener('keydown', (e) => {
    if (!watchModeActive) return;
    if (e.code === 'KeyH') {
      visible = !visible;
      root.classList.toggle('hud-hidden', !visible);
    } else if (e.code === 'KeyM') {
      ambientAudio.toggle();
    }
  });

  return {
    update(cameraPos, targetPos = null, mode = 'tour', dayState = null) {
      if (!watchModeActive) return;
      if (dayState) {
        const pausedTag = dayState.paused ? ' · ⏸' : '';
        const tStr = `${dayState.clock} · ${dayState.phase.toUpperCase()}${pausedTag}`;
        if (tStr !== lastTimeStr) {
          lastTimeStr = tStr;
          timeEl.textContent = tStr;
        }
      }

      const sample = mode === 'street' || !targetPos ? cameraPos : targetPos;
      if (mode !== 'street' && cameraPos.z > 240 && cameraPos.x < 180 && (!targetPos || targetPos.z > 155)) {
        if (lastDistrictId !== 'bay') {
          lastDistrictId = 'bay';
          districtEl.textContent = 'Bay of Solmara · Living Harbor & Suspension Bridge';
        }
        return;
      }
      const d = cityData.getDistrictAt(sample.x, sample.z);
      if (d && d.id !== lastDistrictId) {
        lastDistrictId = d.id;
        districtEl.textContent = `${d.name} · ${d.tagline}`;
      }
    },
    setVisible(v) {
      watchModeActive = Boolean(v);
      visible = Boolean(v);
      root.classList.toggle('hud-hidden', !visible);
    },
  };
}
