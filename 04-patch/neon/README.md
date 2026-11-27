# Solmara: Sun & Sirens

**Solmara: Sun & Sirens** is an open-world Mediterranean crime action game set in the sun-terraced harbor metropolis of Solmara. Play as harbor driver **Marco Vega** across seven living coastal districts — pull off five escalating syndicate heists against a five-star Policia pursuit in **Story Mode**, or drop into **Free Mode** with zero police, instant vehicle spawning, portable stunt ramps, hydraulics hops, infinite nitro, and low gravity.

## What Changed in Stage 4: The Patch

- **Real 3D Models & Animated Characters (`assets/`, `src/assets/assetLoader.js`, `src/game/characterRig.js`)**:
  - Replaced box/cylinder vehicles with **9 CC0 3D vehicle models** (sports car, saloon, urban SUV, taxi, police interceptor, transit bus, heavy dump truck, ambulance, and fire engine) rendered with glossy clearcoat metallic paint, dark reflective automotive glass, and instanced HDR headlights, brake taillights, and flashing emergency strobes.
  - Replaced geometric characters with **10 rigged CC0 `SkinnedMesh` humanoid characters** (Marco Vega in tailored ivory linen, tactical Policia officers, Syndicate enforcers, and district-matched citizens) driven by a procedural 49-bone skeletal animator (`idle`, `walk`, `run`, `flee`, `jump`, `aim`, `punch`, `enter_car`, `exit_car`, `knocked`) with real 3D GLB pistol & SMG models and animated car boarding/exiting transitions.
  - Replaced placeholder street props with real CC0 3D palm trees, pines, Mediterranean trees, wrought-iron streetlamps, bushes, benches, street signs, rooftop AC/antennas, dock crates/barrels, and tactical roadblock barriers.
- **Auto-Following Chase/Drift Camera & Wall-Safe Third-Person Camera (`src/game/playerSystem.js`)**:
  - In a vehicle, the camera follows smoothly behind velocity + heading, swings naturally into turns and drifts, and allows free mouse look-around that always re-centers automatically behind the car once released.
  - On foot, a comfortable over-the-shoulder third-person camera uses 3-probe wall/terrain ray clipping with fast snap-in and smooth ease-out so it never gets stuck inside buildings.
- **Arcade Driving, Effortless Drifts & Hill Jumps (`src/game/playerSystem.js`)**:
  - Re-tuned steering authority, launch torque, and responsive counter-steering across all 10 vehicle classes so turning and police getaways feel punchy, fast, and fun.
  - Holding `Space` initiates smooth, controllable handbrake drifts with automatic anti-spinout stabilization, thick tire smoke, dual skid marks, and a drift-exit speed surge.
  - Vehicles launch cleanly off both **stunt ramps** and **steep hill crests** with pitch-aligned airborne arcs, landing suspension compression, sparks, and jump distance cash bonuses.
- **Modern Visuals, Lighting, Post-Processing & Crash VFX (`src/main.js`, `src/textures/proceduralTextures.js`, `src/city/roadBuilder.js`, `src/game/vfxSystem.js`)**:
  - Added **Poly Haven 1K CC0 PBR textures** (diffuse, normal, roughness) for asphalt roads, cobblestones, concrete sidewalks/walls, and terracotta roofs; upgraded building glass curtains and travertine facades with deeper architectural shading and normal relief.
  - Upgraded roads with weathered **granite kerbs**, subtle **lane tire-track wear**, solid **white shoulder edge lines**, zebra crosswalks, and crisp **traffic stop bars**.
  - Added real dynamic **`SpotLight` vehicle headlights** and rear **brake `PointLight`** pools at dusk/night, paired with a lightweight **half-resolution selective HDR `UnrealBloomPass`** + custom **ACES Filmic Riviera Color Grading & high-speed edge-rush pass** (50+ FPS on integrated graphics, with automatic adaptive performance scaling).
  - Added HDR bouncing **crash sparks**, tumbling **3D crash debris**, engine smoke/fire, and punchy **impact camera shake**.
- **Dedicated Free Mode Sandbox (`src/game/gameManager.js`, `src/game/gameUI.js`)**:
  - Accessible directly from the Title Screen (**FREE MODE**) or the `Esc` Pause Menu — zero police, zero missions, zero pressure, and instant health restore.
  - Includes an on-screen Sandbox Bar & hotkeys: **`[V]` Spawn Any Car** (all 10 vehicle classes anywhere), **`[B]` Drop Portable Stunt Ramp** right ahead of you, **`[X]` Hydraulics Stunt Hop**, **`[O]` Instant Metallic Respray & Repair**, **`[I]` Infinite Nitro**, **`[L]` Low Gravity**, and **Playground Teleports** (Marina Leap, Puente del Sol, Cabo Helios Cliff, Porto Ferro Yard, Solvana Switchbacks, Avenida Aurelia).
- **Deadlock-Free Traffic Flow & Original Solmara Branding (`src/life/vehicleSystem.js`, `src/game/`)**:
  - Fixed intersection and lane deadlocks so AI traffic keeps flowing smoothly (ignores opposite-lane oncoming traffic, uses moving-only junction priority, smoothly swerves around abandoned cars, and clears prolonged stalls automatically).
  - Replaced all third-party borrowed names with original Solmara branding: repair shops are now **Costa Auto Bay** (*Aurelia Auto Bay*, *La Ribera Paintworks*, *Porto Ferro Bodyshop*), and arrest/defeat screens are **DETAINED** and **FLATLINED**.

See [CREDITS.md](./CREDITS.md) for the full list of CC0 3D models, PBR textures, sources, and licenses.

## Running

Serve this folder with any static HTTP server (no build step or API keys required):

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser. Choose **PLAY STORY**, **FREE MODE**, **Watch Tour**, or **Free Flight**.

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

### Free Mode Sandbox Toys
- **V**: Open / close **Spawn Any Vehicle** garage drawer (all 10 vehicle classes)
- **B**: Drop a **Portable Stunt Ramp** straight ahead of you (up to 4 active ramps)
- **X**: Trigger **Hydraulics / Stunt Hop**
- **O**: Instant **Metallic Paint Respray & Full Repair**
- **I**: Toggle **Infinite Nitro** (ON by default in Free Mode)
- **L**: Toggle **Low Gravity** for massive ramp & hill air
- **Sandbox Bar**: One-click access to all toys, **Clear Ramps**, and **Teleport** to 6 stunt & scenic playgrounds

### Menus, Missions & Living City Watch Mode
- **Esc** (or **Tab**): Pause Menu — switch between **Story Mode**, **Free Mode**, and **Watch City** (Cinematic Tour, Free Flight, Orbit), pick any Story Mission, jump to any Time of Day, inspect Career Stats, or toggle Graphics Quality (`High` / `Performance`)
- **N**: Quick-start next Story Mission *(Story Mode)*
- **T**: Cycle Time of Day (Noon → Golden Hour → Sunset → Night → Dawn)
- **- / =** (or **, / .**): Scrub Time of Day smoothly backward / forward
- **M**: Mute / unmute procedural game audio
- **H**: Hide / show game HUD
- **In Watch Mode**: **1** Cinematic Tour · **2** Free Flight (`WASD`, `Space`/`E` up, `Q`/`C` down, `Shift` boost) · **3** Street Explorer · **Drag / Scroll** Orbit & Zoom · **V** Cycle viewpoints · **Enter / Esc** Return to Game

## Story Missions

1. **M1 — SUNLIT INTERCEPT** *(Aurelia Core → Puente del Sol → Punta Faro · $1,500)*: Chase down a Directorate courier speeding in a gold armored sedan, disable the vehicle, seize the Gold Ledger Case, and escape across Puente del Sol to Faro Solmara lighthouse.
2. **M2 — CANALE CONTRABAND** *(Canale Verde → Solvana Alta · $2,500)*: Take on armed Syndicate enforcers along the Canale Verde market quays, recover 3 glowing contraband crates, and haul them up the hillside switchbacks to Piazza Campana.
3. **M3 — CRANE YARD HEIST** *(Porto Ferro → Jardines de Mirador · $3,500)*: Infiltrate the Porto Ferro container terminal, steal the guarded Turquoise V12 Prototype, punch through a 3-star Policia lockdown and roadblock, and deliver it to Museo Solmara.
4. **M4 — OBSERVATORY BLACKOUT** *(Cabo Helios → La Ribera · $5,000)*: Climb the Cabo Helios cliffs to Observatorio Helios, destroy 3 Directorate Signal Relay Vans while dodging cruisers and the searchlight helicopter, and extract at Muelle del Sol pier.
5. **M5 — THE SOLMARA SCORE** *(Torre Solmara → Citywide Escape → La Ribera Marina · $10,000)*: Breach the Directorate Vault at Torre Solmara plaza under siege, then tear through 3 escape checkpoints across Solmara under a 4-star lockdown to extract at La Ribera Marina.
