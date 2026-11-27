# Credits

Everything not listed here (the city, buildings, roads, sky, traffic and crowd simulation, effects, sounds, ramps and HUD) is generated in code.

All downloaded assets are **CC0 1.0 (public domain)**: free to use in a published video and a free web game, no attribution required (credit given anyway). No real car brands or logos, nothing from existing games.

## 3D models

| Asset | Files in this project | Author | License | Source |
|---|---|---|---|---|
| **Car Kit 3.1** (vehicles, traffic cone, crate, crash debris, colour atlas) | `assets/cars/*.glb`, `assets/cars/Textures/colormap.png`, `assets/cars/License.txt` | Kenney (www.kenney.nl) | CC0 1.0 | https://kenney.nl/assets/car-kit (files taken from the mirror https://github.com/Arslan12216775/kenney_car-kit, which includes Kenney's `License.txt`) |
| **Ultimate Modular Men / Women** (animated characters: hero, police, pedestrians; clips Idle, Walk, Run, Punch, Gun, Death, Interact, Wave…) | `assets/people/*.glb`, `assets/people/LICENSE-Quaternius.txt` | Quaternius (quaternius.com) | CC0 1.0 | https://quaternius.com/packs/ultimatemodularcharacters.html and https://quaternius.com/packs/ultimatemodularwomen.html (GLB exports taken from https://github.com/LuanDucate/Ducz.CharacterCreator, `public/models/`, which ships Quaternius' license file) |
| **Modular Streets Pack** (stop sign, no-parking sign) | `assets/props/Sign_*.glb` | Quaternius | CC0 1.0 | https://quaternius.com/packs/modularstreets.html (GLB exports taken from https://github.com/trebeljahr/quaternius-showcase, `public/glb/street_pack/`; its `LICENSES.md` lists the pack as CC0-1.0) |

Which file is used for what:

- Vehicles: `sedan` (sedan), `hatchback-sports` (hatchback), `sedan-sports` (sport coupe), `suv`, `suv-luxury` (luxury SUV, free mode), `race` (track racer, free mode), `taxi`, `police`, `van`, `delivery` (box truck). The city bus is still the built-in model.
- Characters: `Male_Casual_Hoodie` is Marlo (the hero), `Male_Swat` is the police, the other eight are pedestrians.
- Props: `cone`, `box` (crates), `debris-*` (parts that break off in crashes), `Sign_Stop`, `Sign_NoParking`.

## Stage 5

No new downloaded assets. The map, its icons and the GPS routes are drawn in code on a canvas; the legend icons are inline SVG written by hand. The Russian localisation was written for this project. Text uses the system fonts (Segoe UI / Georgia or the platform's fallbacks), which include Cyrillic.

## Stage 6

No new downloaded assets. The trailer's music and sound effects are composed and synthesised in code (`src/game/score.js`); its shots, title cards and logo are made in the engine and in HTML/CSS.

## Libraries

- three.js r165 (MIT), loaded from the jsDelivr CDN: renderer, GLTFLoader, SkeletonUtils, EffectComposer, UnrealBloomPass, OutputPass.
