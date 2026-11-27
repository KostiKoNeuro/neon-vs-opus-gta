# Solmara: Sun & Sirens

**Solmara: Sun & Sirens** is an open-world Mediterranean crime action game set in the sun-terraced harbor metropolis of Solmara. Play as harbor driver **Marco Vega** across seven living coastal districts — pull off five escalating syndicate heists against a balanced five-star Policia pursuit in **Story Mode**, or drop into **Free Mode** with zero police, instant vehicle spawning, portable stunt ramps, hydraulics hops, infinite nitro, and low gravity. Available in both **English** and **Russian**.

## Stage 7: bug fix

- **Cause of the black flashes**: `extractNormalizedParts()` in `src/assets/assetLoader.js` called `computeVertexNormals()` unconditionally on every loaded GLB mesh, overwriting valid authored unit normals with `(0, 0, 0)` on collinear zero-area triangles in `assets/models/vehicles/car.glb` (`veh_sedan`) and `assets/models/vehicles/taxi.glb` (`veh_taxi`). Whenever an MSAA sub-sample in the 4× MSAA half-float `EffectComposer` target hit one of those triangles, Three.js's PBR shader evaluated `normalize(vec3(0.0))` → `NaN`, which `HemisphereLight` propagated into the HDR framebuffer and `UnrealBloomPass`'s 5-level separable Gaussian blur expanded into a huge pure-black rectangle over the 3D view.
- **What changed**:
  - Updated `src/assets/assetLoader.js` (`ensureValidNormals()`, `extractNormalizedParts()`, `mergeBufferGeometries()`, `mergeColoredParts()`, and `cloneSkinnedCharacter()`) to snapshot transformed authored GLB normals before `computeVertexNormals()` and restore valid authored normals (or a unit `(0, 1, 0)` fallback) wherever a computed normal is zero-length or non-finite, while keeping normal recomputation intact for all valid faces.
  - Hardened custom GLSL shaders in `src/city/environment.js` (night sky Milky Way band and coastal water), `src/city/landmarks.js` (lighthouse beam), and `src/life/livingWorld.js` (helicopter spotlight) against undefined `pow(negative, ...)` and zero-length `normalize()` inputs.

## Launch Trailer (Stage 6)

**Solmara: Sun & Sirens** includes a real-time, in-engine **66-second Launch Trailer** (`src/trailer/trailerDirector.js`, `src/trailer/trailerAudio.js`) with directed cinematic cameras, beat-synced procedural Web Audio music and foley, localized English/Russian title cards, and a bespoke Art-Deco sunburst logo reveal.

### How to Play the Trailer

1. Serve this folder with any static HTTP server:
   ```bash
   python -m http.server 8000
   ```
2. **From the Title Screen**: Open `http://localhost:8000`, pick **EN** or **РУС** if desired, and click **▶ TRAILER** (**▶ ТРЕЙЛЕР**).
3. **Directly via URL parameter** (starts automatically with zero input — ideal for 1920×1080 recording):
   - `http://localhost:8000/?trailer=1` — plays in your chosen language (defaults to English)
   - `http://localhost:8000/?trailer=1&lang=en` — English title cards & logo
   - `http://localhost:8000/?trailer=1&lang=ru` — Russian title cards & logo
   - *(Aliases `?trailer` and `?mode=trailer` are also supported.)*
4. **Controls during playback**: The trailer runs identically every time with no input, ends on the final **SOLMARA: SUN & SIRENS** title card, and automatically returns to the Title Screen. Press **Esc** (or move the mouse to reveal **Exit Trailer**) at any time to return to the menu early.

## What Changed in Stage 5: Map & Language

- **Upgraded HUD Minimap & Full-Screen Interactive City Map (`src/game/mapRenderer.js`, `src/game/minimap.js`, `src/game/worldMap.js`)**:
  - Built a shared **1024×1024 HiDPI cartographic base map** of Solmara featuring bathymetric coastline shading, golden beaches, the Grand Canal, botanical parklands, hillside elevation contours, height-shaded building footprints, road hierarchy, bridges, roundabouts, and piers.
  - Upgraded the rotating **HUD Minimap** with HiDPI rendering, nearby patrolling police indicators, pursuing cruisers with forward vision cones, roadblocks, helicopter tracking, active mission GPS routes, custom waypoint magenta GPS routes, live target distance pill, localized North badge (`N` / `С`), and one-click `[M]` map access.
  - Added a **Full-Screen Interactive City Map** (`[M]`, clicking the minimap, or via the Pause Menu) working in **both Story Mode and Free Mode**: smooth drag-to-pan, cursor-centered scroll zoom, district names, interactive hover tooltips, a complete **Legend & GPS Panel**, and **custom waypoint marking** (Left-Click anywhere to place a mark and generate a road-following GPS route + 3D world beacon & distance marker; Right-Click or button to clear; auto-clears on arrival).
- **Full English & Russian Localization (`src/i18n/i18n.js`, `src/game/gameUI.js`, `src/ui/hud.js`, `src/game/missionSystem.js`, `index.html`)**:
  - Added an **EN / РУС** language switch on both the **Title Screen** and the **Pause Menu**, persisted automatically in `localStorage` (`solmara_lang`) — including the loading screen on reload.
  - Localized every visible screen and system into natural Russian game localization: Title Screen, Pause Menu, dedicated **Controls Screen**, contextual **3-step New-Player Onboarding Tutorial**, HUD, Minimap, Full-Screen Map & Legend, all 5 Story Missions & Elena's radio calls, district/landmark/vehicle/weapon names, action toasts, Detained/Flatlined outcome screens, Free Mode garage/sandbox tools, and Watch Mode HUD.
  - Tuned Cyrillic typography, tracking, button sizing, and toast widths so every Russian text fits cleanly without clipping or overlapping.
- **Calmer, Fairer Police Pursuit Rebalance (`src/game/policeSystem.js`, `src/game/playerSystem.js`)**:
  - Re-tuned wanted heat escalation so small crimes (a single carjacking, witness-seen fender-bender, or light cruiser bump) trigger a **1-star chase with 1 patrol cruiser** at fair pursuit speed, no PIT-ramming, no cheap teleporting ahead of you, and a **6.5-second** evade timer once you break their forward vision cone — rewarding good driving and cornering.
  - Escalated smoothly across 1–5 stars: cruisers scale from 1 to 5 units, slow realistically on sharp turns, use realistic forward vision cones matching the minimap, give a fairer ~4-second arrest window when pinned, and save aggressive flanking, roadblocks, and helicopter gunfire for real 3–5 star mayhem.

## Previous Highlights (Stages 1–4)

- **Real 3D Models & Animated Characters (`assets/`, `src/assets/assetLoader.js`, `src/game/characterRig.js`)**: 9 CC0 3D vehicle classes, 10 rigged CC0 `SkinnedMesh` characters with procedural 49-bone animation, real 3D GLB weapons & street props, and Poly Haven 1K CC0 PBR surface textures.
- **Auto-Following Chase/Drift Camera & Arcade Driving (`src/game/playerSystem.js`)**: Responsive drifting with anti-spinout stabilization, drift-exit boost, hill-crest & stunt-ramp launches, and wall-safe 3rd-person camera.
- **Dedicated Free Mode Sandbox (`src/game/gameManager.js`, `src/game/gameUI.js`)**: Zero police, instant spawning of all 10 vehicle classes (`[V]`), portable stunt ramps (`[B]`), hydraulics hop (`[X]`), respray/repair (`[O]`), infinite nitro (`[I]`), low gravity (`[L]`), playground teleports, and full GPS map waypoint support.
- **Modern Riviera Visuals & 50+ FPS Performance (`src/main.js`)**: Half-resolution selective HDR `UnrealBloomPass`, ACES Filmic Riviera Color Grading, dynamic vehicle headlight `SpotLight`s & police siren wash lights, deadlock-free AI traffic, and adaptive performance scaling.

See [CREDITS.md](./CREDITS.md) for the full list of CC0 3D models, PBR textures, sources, and licenses.

## Running

Serve this folder with any static HTTP server (no build step or API keys required):

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser. Choose **EN / РУС** on the Title Screen (or anytime in the `Esc` Game Menu), then launch **PLAY STORY**, **FREE MODE**, **▶ TRAILER**, **Watch Tour**, or **Free Flight** (or append `?trailer=1` to play the launch trailer directly).

## Controls

### On Foot
- **W A S D** / **Arrow Keys**: Walk & move
- **Mouse** (click canvas to lock pointer, or drag with mouse): Look & aim
- **Shift**: Sprint
- **Space**: Jump
- **F** (or **E**): Animated enter / hijack nearest vehicle
- **Left Click**: Shoot (when armed) / Melee punch (unarmed)
- **Right Click** (hold): Over-the-shoulder tactical aim zoom
- **1 / 2 / 3** (or **Q** / **Scroll Wheel**): Switch weapon (`1` Melee, `2` 9mm Sidearm, `3` Micro-SMG)

### Driving
- **W** / **Up**: Accelerate
- **S** / **Down**: Brake / Reverse
- **A / D** or **Left / Right**: Steer
- **Space**: Handbrake drift (controllable slide, charges Nitro & gives drift-exit boost)
- **Shift**: Nitro Turbo boost
- **Mouse**: Free look around the car (smoothly auto-centers behind the car when released)
- **F** (or **E**): Animated exit / bail out of vehicle
- **Left Click**: Drive-by shot
- **G**: Horn / toggle Policia Cruiser siren
- **C** (or **Scroll Wheel**): Cycle chase camera distance (Close / Standard / Wide)
- **R**: Reset vehicle onto nearest road if wedged

### Map, Menus, Missions & Watch Mode
- **M** (or click the **HUD Minimap**): Open / close the **Full-Screen Interactive City Map** — **Left-Click** anywhere to set a GPS waypoint mark (works in Story & Free Mode), **Right-Click** to clear, **Drag** to pan, **Scroll** to zoom
- **Esc** (or **Tab**): Pause Menu — switch **Language (EN / РУС)**, open **Full Map** or **Controls Screen**, switch between **Story Mode**, **Free Mode**, and **Watch City**, pick any Story Mission, jump to any Time of Day, inspect Career Stats, or toggle Graphics Quality (`High` / `Performance`)
- **F1**: Open / close the **Controls** reference screen
- **N**: Quick-start next Story Mission *(Story Mode)*
- **T**: Cycle Time of Day (Noon → Golden Hour → Sunset → Night → Dawn)
- **- / =** (or **, / .**): Scrub Time of Day smoothly backward / forward
- **U**: Mute / unmute procedural game audio
- **H**: Hide / show game HUD
- **In Watch Mode**: **1** Cinematic Tour · **2** Free Flight (`WASD`, `Space`/`E` up, `Q`/`C` down, `Shift` boost) · **3** Street Explorer · **Drag / Scroll** Orbit & Zoom · **V** Cycle viewpoints · **U** Mute/unmute · **Enter / Esc** Return to Game

### Free Mode Sandbox Toys
- **V**: Open / close **Spawn Any Vehicle** garage drawer (all 10 vehicle classes)
- **B**: Drop a **Portable Stunt Ramp** straight ahead of you (up to 4 active ramps)
- **X**: Trigger **Hydraulics / Stunt Hop**
- **O**: Instant **Metallic Paint Respray & Full Repair**
- **I**: Toggle **Infinite Nitro** (ON by default in Free Mode)
- **L**: Toggle **Low Gravity** for massive ramp & hill air
- **Sandbox Bar**: One-click access to all toys, **Map (`[M]`)**, **Clear Ramps**, and **Teleport** to 6 stunt & scenic playgrounds (plus optional **Teleport to Mark** on the Full-Screen Map!)

## Story Missions

1. **M1 — SUNLIT INTERCEPT** *(Aurelia Core → Puente del Sol → Punta Faro · $1,500)*: Chase down a Directorate courier speeding in a gold armored sedan, disable the vehicle, seize the Gold Ledger Case, and escape across Puente del Sol to Faro Solmara lighthouse.
2. **M2 — CANALE CONTRABAND** *(Canale Verde → Solvana Alta · $2,500)*: Take on armed Syndicate enforcers along the Canale Verde market quays, recover 3 glowing contraband crates, and haul them up the hillside switchbacks to Piazza Campana.
3. **M3 — CRANE YARD HEIST** *(Porto Ferro → Jardines de Mirador · $3,500)*: Infiltrate the Porto Ferro container terminal, steal the guarded Turquoise V12 Prototype, punch through a 3-star Policia lockdown and roadblock, and deliver it to Museo Solmara.
4. **M4 — OBSERVATORY BLACKOUT** *(Cabo Helios → La Ribera · $5,000)*: Climb the Cabo Helios cliffs to Observatorio Helios, destroy 3 Directorate Signal Relay Vans while dodging cruisers and the searchlight helicopter, and extract at Muelle del Sol pier.
5. **M5 — THE SOLMARA SCORE** *(Torre Solmara → Citywide Escape → La Ribera Marina · $10,000)*: Breach the Directorate Vault at Torre Solmara plaza under siege, then tear through 3 escape checkpoints across Solmara under a 4-star lockdown to extract at La Ribera Marina.
