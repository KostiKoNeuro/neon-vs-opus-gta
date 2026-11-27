/**
 * Minimal, Refined On-Screen HUD for Solmara.
 * Shows the city title, live current district indicator, active camera mode badge,
 * and a compact controls hint bar. Uses crisp system typography (no external fonts).
 */

export function createHUD(cityData, cameraController, ambientAudio) {
  const root = document.createElement('div');
  root.id = 'solmara-hud';
  root.innerHTML = `
    <div class="hud-title-card">
      <div class="hud-city-row">
        <span class="hud-city-name">SOLMARA</span>
        <span class="hud-mode-pill" id="hud-mode">TOUR</span>
      </div>
      <div class="hud-district" id="hud-district">Aurelia Core · Golden Hour</div>
    </div>
    <div class="hud-controls-bar">
      <span><b>Drag</b> Orbit</span>
      <span><b>Scroll</b> Zoom</span>
      <span><b>1</b> Tour</span>
      <span><b>2</b> Free Fly</span>
      <span><b>3</b> Street</span>
      <span><b>V</b> Views</span>
      <span><b>M</b> Sound</span>
      <span><b>H</b> Hide HUD</span>
    </div>
  `;
  document.body.appendChild(root);

  const modeEl = root.querySelector('#hud-mode');
  const districtEl = root.querySelector('#hud-district');

  const modeLabels = {
    tour: 'CINEMATIC TOUR',
    orbit: 'ORBIT',
    fly: 'FREE FLIGHT',
    street: 'STREET LEVEL',
  };

  let visible = true;
  let lastDistrictId = '';

  function updateMode(m) {
    modeEl.textContent = modeLabels[m] || m.toUpperCase();
  }
  cameraController.onModeChange = updateMode;
  updateMode(cameraController.mode);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') {
      visible = !visible;
      root.classList.toggle('hud-hidden', !visible);
    } else if (e.code === 'KeyM') {
      ambientAudio.toggle();
    }
  });

  return {
    update(cameraPos, targetPos = null, mode = 'tour') {
      const sample = mode === 'street' || !targetPos ? cameraPos : targetPos;
      if (mode !== 'street' && cameraPos.z > 240 && cameraPos.x < 180 && (!targetPos || targetPos.z > 155)) {
        if (lastDistrictId !== 'bay') {
          lastDistrictId = 'bay';
          districtEl.textContent = 'Bay of Solmara · Golden-Hour Harbor Approach';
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
      visible = v;
      root.classList.toggle('hud-hidden', !visible);
    },
  };
}
