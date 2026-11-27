# Solmara — The Sun-Terraced Harbor City

**Solmara** is a golden-hour Mediterranean coastal metropolis built around a turquoise bay, an arched grand canal, and sun-baked hillside terraces. Seven distinct districts span from the Art-Deco glass skyline of **Aurelia Core** and the terracotta villas of **Solvana Alta** to the palm boardwalk and Ferris wheel pier of **La Ribera**, the market quays of **Canale Verde**, the gantry cranes of **Porto Ferro**, the botanical terraces of **Jardines de Mirador**, and the cliffside **Observatorio Helios** linked across the bay by the twin-pylon **Puente del Sol** suspension bridge. Everything — terrain, road graph, architecture, PBR textures, GLSL water and sky, and optional coastal ambience — is generated purely in code and structured around a reusable street/city data model ready for traffic, pedestrians, and gameplay.

## Running

Serve this folder with any static HTTP server, for example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Controls

- **Left-drag**: Orbit camera (pauses the automatic tour) / look around in Fly and Street modes
- **Right-drag** (or **Shift + Left-drag**): Pan camera in Orbit mode
- **Scroll wheel**: Zoom in Orbit mode / adjust flight speed in Free Flight
- **1**: Resume Cinematic Aerial Tour
- **2**: Free Flight mode (`WASD` move, `E`/`Space` up, `Q`/`C` down, `Shift` boost)
- **3**: Street-Level Explorer (`WASD` walk, `Shift` sprint, `Space` hop)
- **V** (or **[** / **]**): Cycle curated aerial and street viewpoints
- **M**: Toggle procedural coastal soundscape
- **H**: Hide / show on-screen HUD
