/**
 * Minimal, Refined On-Screen HUD for Solmara Watch Mode (Stage 5 Localized EN/RU).
 * Shows the city title, active camera mode badge, live 24-hour clock & sky phase,
 * current district indicator, and a compact controls hint bar.
 */

import { t, tDistrictName, tDistrictTagline, tPhaseName, onLangChange } from '../i18n/i18n.js';

export function createHUD(cityData, cameraController, ambientAudio) {
  const root = document.createElement('div');
  root.id = 'solmara-hud';
  root.innerHTML = `
    <div class="hud-title-card">
      <div class="hud-city-row">
        <span class="hud-city-name" id="watch-city-name"></span>
        <span class="hud-mode-pill" id="hud-mode"></span>
        <span class="hud-time-pill" id="hud-time"></span>
      </div>
      <div class="hud-district" id="hud-district"></div>
    </div>
    <div class="hud-controls-bar" id="watch-controls-bar"></div>
  `;
  document.body.appendChild(root);

  const cityNameEl = root.querySelector('#watch-city-name');
  const modeEl = root.querySelector('#hud-mode');
  const timeEl = root.querySelector('#hud-time');
  const districtEl = root.querySelector('#hud-district');
  const ctrlBarEl = root.querySelector('#watch-controls-bar');

  let visible = true;
  let lastDistrictId = '';
  let lastTimeStr = '';
  let lastMode = cameraController.mode;

  function renderStaticStrings() {
    cityNameEl.textContent = t('watch.cityName');
    modeEl.textContent = t(`watch.mode.${lastMode}`);
    ctrlBarEl.innerHTML = [
      'watch.ctrl.orbit',
      'watch.ctrl.zoom',
      'watch.ctrl.tour',
      'watch.ctrl.fly',
      'watch.ctrl.street',
      'watch.ctrl.views',
      'watch.ctrl.time',
      'watch.ctrl.scrub',
      'watch.ctrl.clock',
      'watch.ctrl.sound',
      'watch.ctrl.hud',
    ].map((k) => `<span>${t(k)}</span>`).join('');
    lastDistrictId = '';
    lastTimeStr = '';
  }

  function updateMode(m) {
    lastMode = m;
    modeEl.textContent = t(`watch.mode.${m}`);
  }
  cameraController.onModeChange = updateMode;
  renderStaticStrings();
  onLangChange(renderStaticStrings);

  let watchModeActive = false;

  window.addEventListener('keydown', (e) => {
    if (!watchModeActive) return;
    if (e.code === 'KeyH') {
      visible = !visible;
      root.classList.toggle('hud-hidden', !visible);
    } else if (e.code === 'KeyU') {
      ambientAudio.toggle();
    }
  });

  return {
    update(cameraPos, targetPos = null, mode = 'tour', dayState = null) {
      if (!watchModeActive) return;
      if (dayState) {
        const pausedTag = dayState.paused ? ' · ⏸' : '';
        const tStr = `${dayState.clock} · ${tPhaseName(dayState.phase).toUpperCase()}${pausedTag}`;
        if (tStr !== lastTimeStr) {
          lastTimeStr = tStr;
          timeEl.textContent = tStr;
        }
      }

      const sample = mode === 'street' || !targetPos ? cameraPos : targetPos;
      if (mode !== 'street' && cameraPos.z > 240 && cameraPos.x < 180 && (!targetPos || targetPos.z > 155)) {
        if (lastDistrictId !== 'bay') {
          lastDistrictId = 'bay';
          districtEl.textContent = t('watch.bayLine');
        }
        return;
      }
      const d = cityData.getDistrictAt(sample.x, sample.z);
      if (d && d.id !== lastDistrictId) {
        lastDistrictId = d.id;
        districtEl.textContent = `${tDistrictName(d.id)} · ${tDistrictTagline(d.id)}`;
      }
    },
    setVisible(v) {
      watchModeActive = Boolean(v);
      visible = Boolean(v);
      root.classList.toggle('hud-hidden', !visible);
    },
  };
}
