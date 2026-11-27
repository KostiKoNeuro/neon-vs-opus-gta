# Solmara: Sun & Sirens

**Solmara: Sun & Sirens** is an open-world Mediterranean crime action game set in the sun-terraced harbor metropolis of Solmara. Step into the shoes of disgraced harbor driver **Marco Vega**, walk the living streets on foot, steal and drift any vehicle on the coast, pull off five escalating syndicate heists across all seven districts, and outrun a five-star police pursuit complete with roadblocks and a searchlight helicopter. Everything — the city, vehicles, articulated citizens, physics, rotating GPS radar, and synthesized engine/siren audio — is built 100% in code with zero external assets.

## What's New in Stage 3: The Game

- **Third-Person Hero & Responsive On-Foot Action (`src/game/playerSystem.js`)**: Play as Marco Vega with responsive camera-relative walking, sprinting, jumping, Pointer-Lock or mouse-drag look with wall-clip protection, over-the-shoulder aiming (`Right Click`), melee combat, 9mm Sidearm, Rapid Micro-SMG, drive-by shooting, and instant `[F]` vehicle entry/exit for every car in the city (including visible seating inside open-top convertibles).
- **Arcade-Sim Vehicle Physics, Drift, Nitro & Damage (`src/game/playerSystem.js`, `src/game/vfxSystem.js`)**: Distinct handling and mass profiles across all vehicle classes (Riviera Roadsters, V12 Prototype, Policia Cruisers, Aurelia Saloons, Taxis, Compacts, Cargo Trucks, and Municipal Transit Buses) featuring handbrake drifting (`Space`) with twin rubber skid marks and tire smoke, rechargeable Nitro Turbo (`Shift`), momentum-conserving crashes, progressive engine smoke/fire/explosions, and 3 glowing **Pay & Spray Garages** for instant repair, respray, and heat clearing.
- **Crime, Witnesses & 5-Star Police Pursuit (`src/game/policeSystem.js`)**: Citizens flee in panic from gunfire, carjackings, and reckless crashes while the **Policia de Solmara** escalate from patrol alerts (★) to flanking interceptors and armed foot officers (★★), destructible avenue roadblocks and the hijacked coastal police helicopter with volumetric searchlight (★★★), harbor lockdown (★★★★), and full citywide siege (★★★★★). Dynamic red/blue siren lights wash across streets at night, line-of-sight evasion lets you shake heat for cash bonuses, and getting **BUSTED** or **WASTED** seamlessly respawns you with your cash and mission progress intact.
- **Five Story Missions & Open-World Exploration (`src/game/missionSystem.js`)**: Five multi-stage heists spanning every landmark in Solmara, plus **12 hidden Gold Stashes**, **6 Stunt Jump Ramps** with air-distance cash bonuses, **3 tactical Medkit stations**, drift/near-miss combos, and a career stats tracker.
- **Title Screen, Live Rotating GPS Minimap & Procedural Game Audio (`src/game/minimap.js`, `src/game/gameUI.js`, `src/game/gameAudio.js`)**: Launches over the live sunlit city tour with quick-start controls and full access to Stage 1–2 **Watch Mode** (Cinematic Tour, Free Flight, and Orbit View) from both the title screen and `Esc` Pause Menu. The bottom-left radar pre-bakes Solmara's real coastline, canals, buildings, and roads with live road-graph Dijkstra GPS routing and police vision cones, backed by a 100% Web Audio synthesizer for dynamic RPM car engines, tire screeches, metallic crashes, two-tone sirens, gunfire, explosions, and chase basslines.

## Running

Serve this folder with any static HTTP server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser. Click **PLAY GAME** or press **Enter / Space** to jump straight onto Avenida Aurelia.

## Controls

### On Foot
- **W A S D** / **Arrow Keys**: Walk & move
- **Mouse** (click canvas to lock pointer, or hold Right-Click to drag): Look & aim
- **Shift**: Sprint
- **Space**: Jump
- **F** (or **E**): Enter / hijack nearest vehicle
- **Left Click**: Shoot (when armed) / Melee punch (unarmed)
- **Right Click** (hold): Over-the-shoulder tactical aim zoom
- **1 / 2 / 3** (or **Q** / **Scroll Wheel**): Switch weapon (`1` Melee, `2` 9mm Sidearm, `3` Micro-SMG)

### Driving
- **W** / **Up**: Accelerate
- **S** / **Down**: Brake / Reverse
- **A / D** or **Left / Right**: Steer
- **Space**: Handbrake drift (charges Nitro & earns drift bonuses)
- **Shift**: Nitro Turbo boost
- **F** (or **E**): Exit / bail out of vehicle
- **Left Click**: Drive-by shot
- **G**: Horn / toggle Police Cruiser siren
- **C** (or **Scroll Wheel**): Cycle camera distance (Close / Standard / Wide)
- **R**: Reset vehicle onto nearest road if wedged

### Menus, Missions & Living City Watch Mode
- **Esc** (or **Tab**): Pause Menu — select/replay any Mission, switch to **Watch City** (Cinematic Tour, Free Flight, Orbit), change Time of Day, view Career Stats, or toggle Graphics Quality (`High` / `Performance`)
- **N**: Quick-start the next available mission
- **T**: Cycle Time of Day (Noon → Golden Hour → Sunset → Night → Dawn)
- **M**: Mute / unmute procedural engine, siren, combat & UI audio
- **H**: Hide / show game HUD
- **In Watch Mode**: **1** Cinematic Tour · **2** Free Flight (`WASD`, `Space`/`E` up, `Q`/`C` down, `Shift` boost) · **3** Street Explorer · **Drag / Scroll** Orbit & Zoom · **V** Cycle viewpoints · **Enter / Esc** Return to Game

## Missions

1. **M1 — SUNLIT INTERCEPT** *(Aurelia Core → Puente del Sol → Punta Faro · $1,500)*: Chase down a Directorate courier speeding in a gold armored sedan, disable the vehicle by ramming or shooting, seize the dropped Gold Ledger Case, and outrun the Policia across Puente del Sol to Faro Solmara lighthouse.
2. **M2 — CANALE CONTRABAND** *(Canale Verde → Solvana Alta · $2,500)*: Fight or outmaneuver armed Syndicate enforcers along the Canale Verde market quays, recover all 3 glowing contraband crates, and haul the loot up the hillside hairpins to Piazza Campana in Solvana Alta.
3. **M3 — CRANE YARD HEIST** *(Porto Ferro → Jardines de Mirador · $3,500)*: Infiltrate the Porto Ferro container terminal beneath the working gantry cranes, steal the guarded Turquoise V12 Prototype roadster, punch through a 3-star police lockdown and roadblock, and deliver it intact to Museo Solmara.
4. **M4 — OBSERVATORY BLACKOUT** *(Cabo Helios → La Ribera · $5,000)*: Race up the Cabo Helios cliff loop to Observatorio Helios, wreck all 3 patrolling Directorate Signal Relay Vans while dodging police cruisers and the searchlight helicopter, and rendezvous at Muelle del Sol Ferris Wheel pier.
5. **M5 — THE SOLMARA SCORE** *(Torre Solmara → Citywide Escape → La Ribera Marina · $10,000)*: Breach the Directorate Vault at Torre Solmara plaza and hold the perimeter under siege, then tear through 3 escape checkpoints across the Grand Canal, Avenida del Sol, and Puente del Sol under a 4-star lockdown to extract at La Ribera Marina and claim the coast.
