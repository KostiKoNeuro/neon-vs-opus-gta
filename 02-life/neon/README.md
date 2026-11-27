# Solmara — The Sun-Terraced Harbor City

**Solmara** is a living Mediterranean coastal metropolis built around a turquoise bay, an arched grand canal, and sun-baked hillside terraces. Seven distinct districts span from the Art-Deco glass skyline of **Aurelia Core** and the terracotta villas of **Solvana Alta** to the palm boardwalk and Ferris wheel pier of **La Ribera**, the market quays of **Canale Verde**, the gantry cranes of **Porto Ferro**, the botanical terraces of **Jardines de Mirador**, and the cliffside **Observatorio Helios** linked across the bay by the twin-pylon **Puente del Sol** suspension bridge. Everything — terrain, road graph, architecture, PBR textures, GLSL water and sky, vehicles, pedestrians, wildlife, and procedural coastal audio — is generated purely in code.

## What's New in Stage 2: Life

- **Full 24-Hour Day & Night Cycle (`src/life/dayNightCycle.js`)**: Smooth continuous solar and lunar arcs passing through rosy coastal dawn, crisp Mediterranean noon, golden hour, peach-violet sunset, blue-hour twilight, and a starlit night sky with pinpoint twinkling stars and drifting clouds. Pre-baked day/sunset/night PMREM environments keep reflections responsive without frame stutters, while building windows, streetlamp halos, warm sidewalk light pools, pooled dynamic local streetlights, boutique fascia signs, bridge cable lights, carnival Ferris wheel LEDs, and shimmering night water reflections ignite seamlessly after dusk.
- **Coordinated Traffic Signals (`src/life/trafficSignals.js`)**: 18 signalized intersections equipped with 4-way cantilevered gantries, live Red/Amber/Green lenses with night halos, synchronized pedestrian Walk/Stop indicators, and green-wave timing along Avenida del Sol and Avenida Aurelia.
- **Multi-Class Autonomous Traffic (`src/life/vehicleSystem.js`)**: 150+ procedural GPU-instanced vehicles across 7 stylized classes — coastal compacts, executive sedans, yellow Solmara taxis with glowing roof beacons, open-top Riviera convertibles, Porto Ferro cargo trucks, municipal transit buses pausing at bus shelters, and coastal police cruisers with pulsing red/blue patrol lightbars — plus dedicated off-lane parked cars. Vehicles follow right-hand lanes, orbit all four roundabouts (including Plaza del Sol) counter-clockwise, obey red/yellow signals behind zebra crosswalks, yield to crossing pedestrians and other cars, flare crimson brake lights when stopping, and cast dual headlight beams at night. Every vehicle exposes clean Stage 3–4 gameplay hooks (`takeControl()`, `releaseControl()`, `getEnterPoint()`, `role`, `isPolice`).
- **Articulated Pedestrians & District Street Life (`src/life/pedestrianSystem.js`)**: ~280 stylized 7-part articulated citizens with stride-matched walking and jogging leg/arm cycles (no sliding), district-authentic wardrobes (Aurelia office attire, La Ribera resortwear and joggers, Porto Ferro safety vests and hardhats), legal zebra-crosswalk waiting and crossing, seated café patrons along Canale Verde, beachgoers, and chatting plaza pairs — with spatial queries and `fleeFrom()` hooks ready for Stage 3 gameplay.
- **Harbor, Sky & Landmark Vignettes (`src/life/livingWorld.js`)**: Twin-deck *Solmara Express* bay ferries, active sailboats and speedboats with animated foam wakes, wooden Canale Verde water taxis gliding beneath the four arched bridges, working Porto Ferro gantry cranes hoisting shipping containers above *MV Solmara Star*, animated fountain spray plumes at Plaza del Sol and Solvana Piazza, draped café and pier festoon string lights, 28 flapping coastal seagulls, and a patrolling coastal sightseeing helicopter with a volumetric night searchlight.
- **Upgraded Cinematic Tour, HUD & Soundscape**: The opening aerial tour sweeps through the living districts across a complete day-and-night loop, accompanied by a live 24-hour clock in the HUD and an optional time-aware Web Audio soundscape.

## Running

Serve this folder with any static HTTP server, for example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Controls

- **Left-drag**: Orbit camera (pauses the automatic tour) / look around in Free Flight and Street modes
- **Right-drag** (or **Shift + Left-drag**): Pan camera in Orbit mode
- **Scroll wheel**: Zoom in Orbit mode / adjust flight speed in Free Flight
- **1**: Resume Cinematic Aerial Tour (passes smoothly through day & night)
- **2**: Free Flight mode (`WASD` move, `E`/`Space` up, `Q`/`C` down, `Shift` boost)
- **3**: Street-Level Explorer (`WASD` walk, `Shift` sprint, `Space` hop)
- **V** (or **[** / **]**): Cycle curated aerial and street viewpoints
- **T**: Cycle time-of-day presets (Noon → Golden Hour → Sunset → Night → Dawn)
- **-** / **=** (or **,** / **.**): Hold to smoothly scrub time backward or forward
- **P**: Pause / resume automatic day-night clock
- **M**: Toggle procedural coastal & living-city soundscape
- **H**: Hide / show on-screen HUD
