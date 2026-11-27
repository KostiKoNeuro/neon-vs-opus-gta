# Stage 4 of 5: The Patch

This folder holds the open-world crime game you built in stages 1 to 3. Start by reading your `README.md` and your code, then open the game in a browser and play it, so you know exactly what you are working with.

The first player has now played your game for real, on his own computer. This stage is the patch that answers his feedback. Below is what he asked for, what he noticed in your game, and what we saw when we played it ourselves. Fix all of it. How you fix it is your call.

## What the player asked for

1. **Real models.** The cars, the people and the city props should look like a real game, not like boxes. Find good ready-made 3D models for the vehicles, the characters (the hero, pedestrians and police) and the street props, and use them. Characters should be animated: walk, run, get in and out of cars.
2. **A good camera, especially in the car.** I want to drive, not keep fixing the camera. In a car the camera follows behind on its own, smoothly, and swings into the turns and drifts. The mouse can look around, but the camera always comes back by itself. On foot it is a comfortable third-person camera that never gets stuck in walls.
3. **Driving that feels like a game.** Arcade handling like in the games people love: responsive steering, easy and controllable drifts on the handbrake, jumps off ramps and hills, a real sense of speed. Turning and getting away must be easy and fun, not a struggle.
4. **A more modern look.** Glossy car paint with reflections, real headlights and tail lights at night, roads with markings, kerbs and wear, gentle post-processing (bloom, color grading) and effects that sell speed and crashes: sparks, smoke, debris, camera shake.
5. **A free mode.** Add a mode where I can just drive around and mess about in the city: no police, no missions, no pressure. Make it fun to play with: any car, anywhere, and whatever toys you think make it fun.

## What we noticed in your game

- **The frame rate is very low.** On the player's computer the game stutters badly. We measured about 19 fps in an ordinary browser with about 200 cars and 1,500 people around. It has to be smooth.
- **The player did not understand how to play.** As soon as he took his first car, he was in a police chase he could not escape. We tried it too: right after the first theft a police car was already next to us, and we were being arrested within seconds, before the car had even moved. The first minutes must teach the game, and the first chase must be one a new player can win.
- **The hero is made of boxes.** The city looks great; the hero and the people next to it do not.

## The bar

- Every point above is fixed, and you have checked each one yourself by playing.
- It looks clearly better than before: models, materials, light, effects.
- Nothing that worked before is broken: the city, its life, the missions, the police, the title screen and the watch mode.
- It runs at 50+ fps on an ordinary laptop with integrated graphics during a chase. If the game is too heavy for that, make it lighter.
- No errors in the console.

## Delivery

- Keep `index.html` in this folder working with a simple static server (`python -m http.server`).
- In this stage you may use ready-made assets: 3D models, textures and sounds. Use only assets whose license allows free use in a published video and a free web game (CC0 / public domain is best; CC-BY is fine with credit). Download them into an `assets/` folder in this project, or load them from a stable public CDN. List every asset with its source and license in `CREDITS.md`. No paid assets, no keys, no real car brands or logos, and nothing from existing games.
- Update `README.md`: what changed in this stage, the free mode and the full list of controls.

## How to work

- Do not ask questions. Nobody will answer. Work autonomously until you are done.
- You have about 80 minutes, and you should use them. Fix the biggest problems first, then keep polishing until the time is nearly up.
- Play it yourself. Drive the browser with scripted input: start a new game the way a new player would, take a car, drive, drift, jump, get chased and escape, try the free mode. Take screenshots, look at them critically against the list above, fix what is weak, and repeat. Check the console for errors, and check the frame rate during a chase.
- Finish with one line: what the player will notice first in the new version.
