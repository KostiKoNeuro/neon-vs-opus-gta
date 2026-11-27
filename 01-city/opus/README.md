# Vesperra — city of the long evening

**Concept.** Vesperra is a Mediterranean-style harbour city that sits in a basin of dry hills on Vesper Bay, frozen at golden hour. The sun hangs low over the sea, windows and street lamps are just coming on, and every district has its own face. There is a terracotta old town around a green-domed basilica, an art-deco downtown crowned by the gilded Sunspire, palm-lined hotels on Coral Strand with the Sun Wheel on its pier, jacaranda-purple garden streets, the cranes of Ironwharf, villas on Cresthill, and the vermilion Gull Span bridge out to a lighthouse island.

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
| `1` / `T` | Cinematic tour |
| `2` / `O` | Orbit |
| `3` / `F` | Free flight: `WASD` to move, click and move the mouse to look, `E`/`Space` up, `Q`/`C` down, `Shift` faster, wheel changes speed |
| `4` / `G` | Street level: drops you on the nearest sidewalk. `WASD` to walk, `Shift` to run, mouse to look |
| `H` | Hide or show the HUD |
| `M` | Ambient sound on or off (starts after the first click) |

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
src/sky.js          sky shader, sun/hemisphere light, sky-matched haze, environment map
src/camera.js       tour / orbit / fly / street camera modes
```

### City data for later stages (`window.VESPERRA.city`)

- `nodes[]`: `{id, x, z, edges[], hx, hz, junction, degree}`. These are road junctions; `hx` and `hz` are the half-size of the junction box.
- `edges[]`: `{id, a, b, axis, type, name, width, sidewalk, lanesPerDir, speed, x0, z0, x1, z1, length, bridge, trimA, trimB, district}`. These are axis-aligned road segments, oriented a→b towards +x or +z. `bridge` is `'river'` or `'suspension'`; use `city.bridgeDeck(t)` for the height of the Gull Span.
- `grid`: 2 m occupancy grid (`T.ROAD`, `T.SIDEWALK`, `T.BUILDING`, `T.PARK`, `T.PLAZA`, `T.WATER`, …). Query it with `city.cellAt(x, z)`.
- `city.groundHeight(x, z)` gives the walkable surface height, and `city.terrainHeight(x, z)` gives the natural terrain.
- `buildings[]`: footprints with height, style and district. `trees[]` and `lamps[]` are positions, usable for collisions.
- `city.districtAt(x, z)` and `city.districts` give district names.

Units are metres. +x is east, +z is south (towards the sea), and y is up. Roads are at y = 0 and sidewalks at y = 0.15.
