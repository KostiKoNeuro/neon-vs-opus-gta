# LAST LIGHT — a Vesperra story

**Pitch.** Marlo Vey, the best getaway driver Vesperra ever had, comes home for one long evening and one last job. Steal anything with wheels, carve through living traffic as the sun sets over the bay, and outrun a police force that gets angrier the longer you keep it up, all the way to a 4-star helicopter chase across the Gull Span. Five jobs, twenty-four hidden Sunstones, and a city that keeps living around you. Or skip the story and play in **free mode**: any car, anywhere, no police.

The city, its life, the effects and the sounds are generated in code. Since stage 4 the cars, people and street props are ready-made CC0 models (Kenney, Quaternius), listed with sources in [`CREDITS.md`](CREDITS.md). three.js comes from a CDN.

## Run

```
python -m http.server
```
Open `http://localhost:8000/`. The title screen plays over a live time-lapse tour of the city. Click or press **Enter** to play the story, or click **FREE MODE**. **EN | RU** in the top-left corner switches the language. **Watch the city (tour)** and **Free flight** are on the title screen and in the pause menu. **▶ TRAILER** (or `?trailer` in the URL) plays the launch trailer.

## New in stage 6: the launch trailer

A 78-second launch trailer, directed and played in real time in the game engine. Start it with **▶ TRAILER** on the title screen, or open `http://localhost:8000/?trailer` to go straight into it (if the browser blocks sound until a click, the page asks for one click). `Esc`, `Enter` or `Space` skips it; at the end it fades out on the logo and returns to the title screen. Title cards follow the language chosen in the game (English or Russian).

**What it shows, on a 120 BPM score (every cut lands on a bar or a beat):**
- *The long evening* (0–16 s): a golden-hour flight over the bay and the Gull Span, the Sun Wheel, a crane up the Sunspire, a red coupe tearing past a kerb-level camera. Cards: *Welcome to Vesperra · One long evening · One last job.*
- *On the road* (16–30 s): drums come in; tracking shots on Marina Avenue, a handbrake drift with smoke and tyre marks, a time-lapse from dusk to night as the windows light up, a nitro run at night. *A city that never stops.*
- *The hush and the drop* (30–32 s): one beat of black, *Then the sirens start*, a light bar flashing in the dark, silence — and the drop.
- *The chase* (32–44 s): three cruisers with sirens on the hero's tail, the helicopter and its searchlight, a near miss past a kerb camera, a cruiser clipping a bus and tumbling, then exploding.
- *Bullet time* (44–50 s): a ramp jump on the night beach under the Sun Wheel in slow motion (the music goes under water), smash-cut to the landing. *Lose them. If you can.*
- *Free mode* (50–60 s): the music turns playful: smashing a wall of cones and crates, a low-gravity jump off the Sunspire plaza ramp, and a car carousel that pops a new car onto the street on every beat. *Or forget the rules.*
- *Finale* (60–78 s): a crane shot following the coupe over the Gull Span at sunset (*The whole city is yours.*), then the last hit and the **LAST LIGHT** logo with the feature line and *Play now in your browser*.

**How it works.**
- `src/game/score.js` composes and synthesises the whole soundtrack in code (pads, plucks, bass, drums, braams, risers, whooshes, plus the sound effects: engines, pass-bys, tyre squeal, sirens, helicopter, crash, explosion, landing, pops). It writes samples directly (oscillators, a state-variable filter, envelopes, a Freeverb-style reverb and a soft limiter) into one stereo buffer, about 3.4 M samples per channel, in a few seconds in the background while the title screen is up.
- `src/game/trailer.js` plays that buffer and uses its clock as the trailer's clock, so picture and sound cannot drift. The hero, police, bus and stunt cars follow keyframed paths (smooth splines with speed profiles, drift slip from the path's curvature, ballistic jumps), and every camera is directed per shot (dollies, cranes, tracking, orbiting bullet time, a helicopter view, locked-off kerb cameras with a slight operator lag). The city around them (traffic, people, crowds, effects, props, the explosion) runs on fixed 1/60 s steps with a seeded random source, from the same starting state every time, so the trailer plays the same on every run and can be recorded again.
- At each cut the traffic and pedestrians around the new camera are settled for a moment off-screen, and cars in the hero's lane are cleared, so every shot starts with a living street.
- Letterbox (2.39:1), title cards, flashes on the big hits and the logo are HTML over the canvas. Dynamic resolution and automatic quality steps are paused while it plays, so every frame is rendered at full resolution.

## New in stage 5: the map and Russian

**The map.**
- **Minimap** (bottom left, rotates with the camera): roads, buildings, parks and water; you (white arrow); a **yellow GPS line** along the streets to the current goal (job marker, job beacon, or the car you are hunting); a **purple line** to your own waypoint; police cars (flashing red / blue), officers on foot, the helicopter and the area they are searching; job beacons, Paint & Patch garages and nearby Sunstones. A north marker sits on the rim. Above it: the distance to your waypoint and to the goal by road. Click the minimap to open the big map.
- **Full-screen map** (`M`, or **Map** in the pause menu; works in the story and in free mode, the game pauses while it is open): the whole city with district names, landmarks (Sunspire, Basilica, Sun Wheel, Gull Span, lighthouse, observatory, clinic, precinct), a **legend**, your position and heading, the goal route, the police and the search area. **Click** anywhere to set a waypoint (click it again or right-click to remove it); a purple beam marks it in the world and the GPS line guides you there by road, and it clears itself when you arrive. Drag to pan, wheel or `+` `−` to zoom, `Space` centres on you, `M` / `Esc` closes. In free mode `Enter` on the map teleports you to the waypoint.
- Routing is a shortest-path tree over the street graph (multi-source Dijkstra from both ends of the goal's road), rebuilt only when the goal's road changes; following it is a few array lookups, about 0.4 ms per frame for the whole HUD.

**Russian.** A language switch (**EN | RU**) sits on the title screen and in the pause menu; the choice is saved in the browser, and the first run follows the browser's language. In Russian everything is localised: loading screen, title, menus, HUD, banners, toasts, missions and Brisa's lines, hints, tutorial cards, the controls screens, the toy box, the map and legend, district and landmark names, car names, time-of-day captions and the watch-mode help. It is written as a localisation, not a word-for-word translation (Brisa speaks informally to Marlo, the game speaks to the player politely; mission markers are "маркер", your own point is "метка", the lighthouse is "маяк"), with Russian plurals and money as "500 $". Longer Russian lines were checked to fit: the title logo, buttons and key lists use smaller sizes or keep "key + label" pairs together when wrapping. Switching language works mid-game and updates everything on screen at once.

**Controls changed:** `M` now opens the map in the game; sound on / off moved to `V` (and to a **Sound** button in the pause menu). In watch mode `M` still toggles the sound.

### Stage 5 code

- `src/game/i18n.js`: all English and Russian strings, `t(key, …)`, Russian plurals, money and distance formatting, the saved language, live switching.
- `src/game/map.js`: `GPS` (routing over the street graph), the full-screen `MapUI` (pan, zoom, waypoints, legend, labels) and the shared drawing of routes, pins, blips and the player arrow.
- `src/game/hud.js`: the minimap draws the routes, the waypoint pin and the north marker, shows distances, opens the map on click; the map image now covers the observatory and Gull Island.
- `src/game/game.js`, `missions.js`, `police.js`, `main.js`, `index.html`: every visible string goes through `t()`; menus are re-rendered on a language change; the `map` game state; waypoints.

## New in stage 4: the patch

What the first player asked for, and what changed:

- **Real models.** Traffic, police cars, taxis, vans and trucks are Kenney Car Kit models (CC0) with glossy clear-coat paint that reflects the sky. Marlo, the police and the pedestrians near you are Quaternius animated characters (CC0) with real clips: idle, walk, run, punch, aim, shoot, fall, and opening the car door when you get in or out. Stop signs, traffic cones, crates and car debris are models too. Far away, cars switch to a light shape and people to the GPU-animated crowd, so the city stays as busy as before.
- **A camera you never have to fix.** In a car the camera follows on its own: it trails the direction you are actually travelling, so it swings out in drifts and leans into turns, pulls back and widens as you speed up, and floats with the car in jumps. Mouse look works at any time and drifts back behind the car by itself. On foot it is a third-person camera that settles behind Marlo while walking and pulls in in front of walls, trees and lamp posts. `C` cycles normal / far / close.
- **Arcade driving.** Punchier acceleration and brakes, responsive steering, and handbrake drifts that hold: the back steps out, grip comes back gradually, throttle keeps your speed through the slide and counter-steer catches it. **Nitro** on `Shift` (it refills faster while drifting and in the air). Cars fly off **ramps** (on the beach, in the piazza, on the Sunspire plaza), crests and the bridge, and land with a thump. `R` resets a stuck or flipped car.
- **Modern look.** Clear-coat car paint, real headlights from your car at night (a spotlight that lights the road), tail and brake lights that bloom, half-resolution bloom, a colour grade (soft contrast, warm highlights, cool shadows, vignette), radial speed blur and speed streaks at high speed, sparks, dust, flying debris and camera shake on crashes and landings.
- **Free mode.** See below.
- **Frame rate.** The game was GPU-bound: it drew every tree, lamp, bench and person in the city every frame (1.2 M triangles) and rendered 1.5× the pixels on laptops with display scaling. Now it renders at one pixel per CSS pixel; trees, lamps, benches and other static props are only drawn within ~400 m of the camera, people within ~260 m, detailed cars within 90 m and only when in view (a light shape further out), props near you only, and the in-game crowd is lighter. In a 3-star chase the game view is about 0.58 M triangles (2.2 M with the raw models and no culling). On the test PC it holds the monitor's refresh rate (140 fps) in a 3-star chase with 5 cruisers, about 3.5 ms of CPU per frame. If a weaker GPU still drops below ~45 fps, the resolution scales down to 60 %, then bloom switches off, the shadow map halves and the crowd thins, then shadows switch off. The pause menu also has a **Graphics: High / Medium / Low** button to set this by hand.
- **The first minutes teach the game.** Short cards explain walking, stealing a car, driving and drifting, and how to lose the police. The first theft is not reported at once: Brisa warns you, then **one** slow cruiser comes from far away and you can shake it off in a few seconds out of sight. No patrol car is ever recruited right next to you, and you are never cuffed in a car in the first seconds after getting in, or while you are moving.

## Free mode

Start it from the title screen (**FREE MODE**) or from the pause menu (**Switch to free mode**, and back). No police, no missions, no pressure, and your car does not break. The toy box (`Tab` shows or hides it):

| Key | Toy |
|---|---|
| `1` … `0` | spawn a car and jump in (keeps your speed): 1 sports coupe, 2 track racer, 3 luxury SUV, 4 SUV, 5 sedan, 6 hatchback, 7 taxi, 8 police cruiser, 9 van, 0 bus (press again for the box truck) |
| `Shift` | nitro (lasts longer in free mode) |
| `K` | drop a stunt ramp ahead of you |
| `J` | build a wall of cones and crates ahead of you to smash |
| `G` | low gravity on / off |
| `X` | slow motion on / off |
| `T` | teleport: stunt beach (a row of ramps), Basilica piazza, Gull Span bridge, Jacaranda Heights, Ironwharf docks |
| `N` | next time of day |
| `R` | flip / reset the car |

## Controls

| Input | On foot | In a car |
|---|---|---|
| `W` `A` `S` `D` / arrows | walk | gas, brake / reverse, steer |
| `Shift` | sprint | nitro |
| `Space` | jump | handbrake (drift) |
| `F` or `Enter` | steal / get into the nearest car | get out (works at speed, but it hurts) |
| Mouse | look around (click to lock the pointer, or drag) | look around; the camera comes back behind the car by itself |
| Left click | punch (or shoot while aiming) | – |
| Right click (hold) | aim the pistol (over the shoulder, with a crosshair) | – |
| `H` | – | horn (people jump out of the way) |
| `R` | – | flip / reset the car |
| `C` | camera distance: normal / far / close | same |
| `Esc` or `P` | pause menu: resume, map, language, sound, switch story / free mode, graphics high / medium / low, watch the city (tour), free flight, skip to the next time of day | |
| `M` | full-screen map: click to set a waypoint | same |
| `V` | sound on / off | |
| `Tab`, `1`–`0`, `K` `J` `G` `X` `T` `N` | free mode toys (table above) | |

In watch mode the stage 1–2 camera controls work as before (`1`–`4`, `T` `O` `F` `G`, `N`, `[` `]`, `P`, `H`), and `Enter` returns to the game.

### Stage 4 code

- `src/game/models.js`: loads the GLB models; bakes each Kenney car into one vertex-coloured geometry (paint slot, head/tail lights and police light bar found by colour), and the `Character` class (skinned clone + animation mixer).
- `src/game/crowd.js`: the 10 pedestrians nearest to the camera become animated models.
- `src/game/props.js`: stop signs, cones, crates, crash debris (instanced, with simple physics) and stunt ramps.
- `src/game/post.js`: bloom, colour grade, vignette and speed blur.
- `src/game/cull.js`: distance culling for the city's static instanced meshes (trees, lamps, benches, crates) while playing.
- `src/textures.js`: the asphalt gained repair patches, cracks, oil stains and worn paint on the markings.
- `src/game/physics.js`: the new arcade handling, nitro, ramps and airtime.
- `src/game/game.js`: the chase camera, car entry/exit animation, free mode, tutorial cards, headlights, quality step-down.
- `src/traffic.js`: car LOD (model up close, simple shape far away) and per-car view culling.

## How it plays

- **The first minute.** You start on a Meridian sidewalk at golden hour. Brisa calls: grab any car. Walk up to one and press `F`. The driver bails out and runs; a few seconds later the owner calls the cops and one cruiser comes for you: your first, gentle chase before you reach the Basilica.
- **Cars.** Every car in traffic can be taken. Each type handles differently (sport coupe, sedan, hatchback, taxi, police cruiser, delivery van, box truck, city bus): weight, top speed, grip and toughness. Cars have momentum and body roll. They slide when you pull the handbrake, leave tyre marks and smoke, bounce off walls, shove traffic out of the way and take damage: smoke at half health, then fire, then an explosion that throws nearby cars and people. Get out in time.
- **People react.** Pedestrians scatter from crashes, gunfire and the horn. Hit someone and they go flying. Drivers of stolen cars run away. Fleeing people on the road make traffic stop.
- **The police.** Crimes are seen by cops or reported by witnesses a few seconds later: assault, hit-and-run, car theft, ramming a patrol car, shots fired, destroying a police car. Stars: 1 = two cruisers chase you; 2 = officers get out and shoot; 3 = more units, and they shoot from their cars; 4 = a helicopter with a searchlight joins; 5 = everyone. Every half minute of an active chase adds a star. Cruisers route through the real street graph to your last known position and ram you; at short range they drive straight at you.
- **Escaping.** Break line of sight (buildings block it, and at night they see less far). The stars blink and a blue bar fills up: stay unseen until it is full. The minimap shows the area they are searching. **Paint & Patch** garages (green R on the map, $250) repair and respray your car and make the police lose you.
- **Caught or killed.** Stop next to a cruiser for a couple of seconds, or let an officer reach you, and you are **CUFFED** (bail $300, you walk out of Meridian Precinct). Run out of health and it is **LIGHTS OUT** (clinic bill $200, you wake up at St. Alba Clinic). The current job fails and you can retry it from its beacon. Health comes back slowly when nobody is after you.
- **Day and night.** The evening turns into night as you play (a full day takes about 17 minutes). Traffic and crowds follow the hour, headlights and street lamps come on, the police see less far in the dark, and the helicopter's searchlight sweeps the streets.
- **Exploring.** 24 golden **Sunstones** are hidden on sidewalks, plazas, piers, the Sun Wheel pier and Gull Island ($250 each, $5,000 more for all of them). They appear on the minimap when you are close.

## The jobs

1. **Welcome Home**: steal a car, lose your first star and meet Brisa at the Basilica piazza. ($500)
2. **Hot Cargo**: pick up a crate at the Ironwharf docks. The harbour patrol puts two stars on you; lose them and deliver the crate to the Jacaranda garage within 3:30. ($1,500)
3. **Rival Wheels**: hunt down Dario Fenn's gold coupe (pink square on the map). He races off when he sees you; ram him until his car is wrecked. ($2,000)
4. **Sunset Run**: a timed street race from Coral Strand through Jacaranda and Meridian, then over the Gull Span to the lighthouse. Each checkpoint adds time. ($2,500)
5. **Last Light**: ram the Sunspire Exchange's armoured truck until it stops, grab the cash on foot, survive a 4-star chase with the helicopter and bring the money to Brisa at the lighthouse. ($10,000)

Each job starts at a yellow beacon (marked `!` on the minimap). The bottom of the screen always shows the current goal.

## Interface

Top right: money, wanted stars (blinking while they search for you, with the escape bar), health (red), car condition (blue) and Sunstones found. Bottom left: a rotating minimap of the real city (roads, buildings, parks, water) with the police (flashing red and blue), the helicopter, the objective (pinned to the edge when far away), job beacons, garages and nearby Sunstones. Bottom right: speed and car name. Bottom centre: the current objective and its timer. The district name appears when you enter a new district.

## New in stage 3: the game

- `src/game/game.js`: game states (title, play, pause, watch), the player on foot and driving, the third-person camera with wall avoidance, car entry and carjacking, collisions with cars and people, damage, fire and explosions, death and arrest, the HUD feed.
- `src/game/physics.js`: what is solid (buildings, water, bridge railings, tree trunks, lamp posts), ground height including the Gull Span deck, line of sight, Dijkstra routing over the road graph, arcade car physics (grip, handbrake drift, weight transfer, sub-stepped wall collision) and oriented-box car-to-car collisions.
- `src/game/police.js` (stage 4: the gentle first chase, a smoother helicopter): crimes, witnesses, wanted stars and escalation, escaping, pursuit AI, officers on foot who shoot and cuff, the helicopter with its searchlight.
- `src/game/missions.js`: the five jobs, AI drivers for jobs (the fleeing rival, the armoured truck), Sunstones and Paint & Patch garages.
- `src/game/hud.js`: title screen, pause menu, HUD and minimap (drawn once from the city grid, then rotated every frame).
- `src/game/actors.js`: the hero and the police officers, built from boxes and animated (walk, run, punch, aim, fall, hands up).
- `src/game/fx.js`: smoke, fire, sparks, explosions, tyre marks, tracers, beacons, and all game sounds made with WebAudio (engine, tyre squeal, siren, helicopter, crashes, gunshots, jingles).
- The stage 2 systems gained small hooks: traffic vehicles can be handed to game code (`traffic.claim`, `release`, `tint`), pedestrians can be knocked over and made to flee (`people.knock`, `people.scare`), and the free camera steps aside while the game owns the view.

Performance: the game logic adds about 1 ms per frame on the CPU during a 3-star chase. All cars are still instanced, the effects are two point clouds, and the stage 2 dynamic resolution keeps the frame rate up on weaker GPUs.

---

# The city: Vesperra, city of the long evening

**Concept.** Vesperra is a Mediterranean-style harbour city that sits in a basin of dry hills on Vesper Bay. It opens at golden hour and now lives through a whole day and night: traffic, crowds, lights coming on, fireworks over the bay. Every district has its own face. There is a terracotta old town around a green-domed basilica, an art-deco downtown crowned by the gilded Sunspire, palm-lined hotels on Coral Strand with the Sun Wheel on its pier, jacaranda-purple garden streets, the cranes of Ironwharf, villas on Cresthill, and the vermilion Gull Span bridge out to a lighthouse island.

The city itself is generated in code: geometry, textures, sky and lighting. (Since stage 4 the vehicles, people and small street props are CC0 models, see CREDITS.md.) three.js is loaded from a CDN.

Watch mode keeps the old camera controls: drag and wheel to orbit, `1`/`T` tour, `2`/`O` orbit, `3`/`F` free flight, `4`/`G` street level, `N` next time of day, `[` `]` one hour, `P` pause the clock, `H` hide the HUD.

## New in stage 2: the city is alive

- **Day and night.** The sun rises in the south-east and sets over the sea. The sky moves from a blue noon through the golden hour (still the default look at 17:30) to a deep-blue night with stars and a moon. The haze, sun and moon light, sky light, exposure and sea reflections all follow it, and the environment map is re-captured as the sky changes.
- **Lights come on.** In the evening, office and apartment windows switch on one by one, and from 23:00 they start going dark again. Shop fronts glow until late. Street lamps light up at dusk and cast warm pools on the pavement. Rooftop neon gets brighter at night.
- **Traffic.** Sedans, compacts, sports cars, taxis with roof signs, vans, buses (mostly on the avenues), delivery trucks and police cars. They drive in their lanes on the right, two lanes per direction on avenues. They turn through junctions on smooth curves and follow car ahead with a car-following model. They obey traffic lights (green, amber, all-red), stop for people on crosswalks, take turns at unsignalled junctions and do not block the box. They cross the Gull Span and U-turn on Gull Island. Headlights, tail lights, brake lights and light pools on the road switch on at night.
- **Rush hour.** The number of cars and people follows the hour. There are jams at 8:30 and 18:00 and empty streets at 3 a.m. Traffic and pedestrians are streamed around the camera, so the place you look at is always busy.
- **People.** Pedestrians walk the sidewalks around every block, wait at the kerb and cross on the walk phase. Their legs and arms swing as they walk; this is animated on the GPU. There are children among them. People stroll the Coral Strand promenade, the piazza by the Basilica, the Sunspire plaza, the gardens, the Sun Wheel pier and the quay. They sit on benches, chat in small groups and sunbathe on the beach in the daytime. The beach empties at night; the promenade and piazza stay busy.
- **Sky and bay.** Flocks of gulls circle over the docks, the beach and the lighthouse. An airliner crosses with blinking navigation lights. Every night from 21:00 to 23:00 there is a fireworks show over Vesper Bay, with a finale just before 23:00.
- **The tour.** It is now a 200-second time-lapse of a day. It starts at golden hour over the bay and runs down the promenade crowd, the Sun Wheel, and Sunspire Avenue as the lights come on. Then it shows the city at night from above, the piazza at night, dawn over the docks, the morning rush on Marina Avenue and the noon city.

### For the next stage (`window.VESPERRA`)

- `traffic.vehicles[]`: `{type, x, y, z, heading, speed, active, police, siren, e, dir, lane, ...}`. Set `vehicle.siren = true` to flash a police light bar.
- `traffic.lightState(node, axis)` returns `'G' | 'Y' | 'R'` for roads of that axis at a junction.
- `traffic.externals[]`: push `{x, z, heading, speed, len, wid}` (for example the player's car) and AI drivers will brake for it.
- `traffic.hash`: a spatial hash of vehicles and crossing pedestrians, for collision queries.
- `people.list[]`: `{x, y, z, heading, speed, mode}` where mode is `walk`, `wait`, `stroll`, `idle`, `sit` or `lie`. People in `crossing` are on the road.
- `timeOfDay`: `hour`, `night`, `setHour(h)`, `paused`, `rate`.

## Districts and landmarks

- **Meridian**: downtown towers. The **Sunspire** (300 m, tiered art deco with a gold crown and a red beacon) stands on its own plaza with a fountain. **Meridian Gardens** has a reflecting pool.
- **Lantern Quarter**: dense old town with cobbled lanes and pastel stucco under tile roofs. The **Basilica of the Tides** stands in the grand piazza.
- **Ironwharf**: docklands with warehouses, gantry cranes, container stacks, two piers and a moored freighter.
- **Coral Strand**: beachfront hotels, a palm promenade, beach umbrellas and the **Sun Wheel** on its pier.
- **Jacaranda Heights**: a garden district of houses on lawns under purple-blossom trees.
- **Cresthill**: hillside villas with glowing pools, stone pines and cypresses, and the **Cresthill Observatory** on the ridge.
- **Gull Island**: reached by the **Gull Span** suspension bridge. It has a striped lighthouse with rotating beams.
- **Vesper River** runs through the city under five stone bridges.

## Code layout (built to grow)

```
index.html          HUD, loading screen, import map
src/main.js         boot, render loop, shadows, dynamic resolution; exposes window.VESPERRA
src/citydata.js     PURE DATA: road graph, grid, districts, buildings, trees, lamps, terrain height
src/rng.js          seeded RNG + noise
src/textures.js     canvas textures (facades, roads, cobbles, water normals…)
src/geo.js          merged-geometry builder with spatial chunking
src/buildings.js    building specs -> chunked meshes (podiums, setbacks, roofs, crowns)
src/roads.js        roads, junctions, crosswalks, river bridges, street plates (greedy-meshed)
src/nature.js       terrain, sea, trees, street lamps, beach/docks props
src/landmarks.js    hand-built landmarks and their animations
src/sky.js          day/golden/night sky shader, stars, moon, sky-matched haze, environment capture
src/camera.js       tour (with its time-of-day track) / orbit / fly / street camera modes
src/daynight.js     clock, sun and moon, sky weights, lamps, windows, exposure
src/traffic.js      lanes, junction curves, traffic lights, car following, vehicle models
src/people.js       sidewalk graph, crossings, strollers, sitters, GPU-animated walkers
src/life.js         gulls, airliner, fireworks
```

### City data for later stages (`window.VESPERRA.city`)

- `nodes[]`: `{id, x, z, edges[], hx, hz, junction, degree}`. These are road junctions; `hx` and `hz` are the half-size of the junction box.
- `edges[]`: `{id, a, b, axis, type, name, width, sidewalk, lanesPerDir, speed, x0, z0, x1, z1, length, bridge, trimA, trimB, district}`. These are axis-aligned road segments, oriented a→b towards +x or +z. `bridge` is `'river'` or `'suspension'`; use `city.bridgeDeck(t)` for the height of the Gull Span.
- `grid`: 2 m occupancy grid (`T.ROAD`, `T.SIDEWALK`, `T.BUILDING`, `T.PARK`, `T.PLAZA`, `T.WATER`, …). Query it with `city.cellAt(x, z)`.
- `city.groundHeight(x, z)` gives the walkable surface height, and `city.terrainHeight(x, z)` gives the natural terrain.
- `buildings[]`: footprints with height, style and district. `trees[]` and `lamps[]` are positions, usable for collisions.
- `city.districtAt(x, z)` and `city.districts` give district names.

Units are metres. +x is east, +z is south (towards the sea), and y is up. Roads are at y = 0 and sidewalks at y = 0.15.
