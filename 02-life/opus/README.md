# Vesperra — city of the long evening

**Concept.** Vesperra is a Mediterranean-style harbour city that sits in a basin of dry hills on Vesper Bay. It opens at golden hour and now lives through a whole day and night: traffic, crowds, lights coming on, fireworks over the bay. Every district has its own face. There is a terracotta old town around a green-domed basilica, an art-deco downtown crowned by the gilded Sunspire, palm-lined hotels on Coral Strand with the Sun Wheel on its pier, jacaranda-purple garden streets, the cranes of Ironwharf, villas on Cresthill, and the vermilion Gull Span bridge out to a lighthouse island.

Everything is generated in code: geometry, textures, sky and lighting. No downloaded assets are used. three.js is loaded from a CDN.

## Run

```
python -m http.server
```
Then open `http://localhost:8000/`. A cinematic tour starts by itself.

## Controls

| Key / input | Action |
|---|---|
| Mouse drag / wheel | Orbit and zoom (any mouse input leaves the tour) |
| `1` / `T` | Cinematic tour (a time-lapse through a whole day) |
| `2` / `O` | Orbit |
| `3` / `F` | Free flight: `WASD` to move, click and move the mouse to look, `E`/`Space` up, `Q`/`C` down, `Shift` faster, wheel changes speed |
| `4` / `G` | Street level: drops you on the nearest sidewalk. `WASD` to walk, `Shift` to run, mouse to look |
| `N` | Jump to the next moment of the day: sunrise, morning rush, noon, golden hour, dusk, night, small hours |
| `[` / `]` (or `-` / `=`) | One hour back / forward |
| `P` | Pause or resume the clock (a day lasts 12 minutes) |
| `H` | Hide or show the HUD |
| `M` | Ambient sound on or off (starts after the first click) |

The clock in the top right shows the time of day. The counter in the bottom right shows fps, vehicles and people.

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
