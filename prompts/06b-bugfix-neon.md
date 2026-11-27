# Bug fix: black flickering

This folder holds the open-world crime game you built in stages 1 to 6. Start by reading your `README.md` and your code, then open the game in a browser and play it.

The player has played the latest version and likes it. One bug is left, and it is the only thing to fix in this session.

## The bug

While driving, big black rectangles flash over the 3D view for a moment and then disappear. The HUD on top stays fine; only the 3D picture goes black in a rectangular area (sometimes almost half of the screen). The player calls it "black blinking". It happens often enough to ruin a recording.

Two screenshots from the player's screen recording are in `_bugreport/`:
- `black_46m18s.png`: free mode, night, driving fast next to tall buildings right after a hill-crest jump ("AIR TIME!" message on screen); the left half of the 3D view is black.
- `black_47m04s.png`: free mode, dusk, at the docks right after a jump; a big black rectangle covers the upper middle and right of the 3D view.

Both happened in free mode with nitro and jumps, but do not assume it only happens there.

## What to do

1. Reproduce it yourself. Drive the browser with scripted input in the same situations (free mode, night and dusk, nitro, hill-crest jumps, close to buildings, the docks), and in the story mode during a chase. Capture frames often enough to catch a flash that lasts only a few frames, and detect black regions automatically instead of only looking at a few screenshots.
2. Find the real cause and fix it at the root. Do not hide it with a workaround that makes the picture worse.
3. Prove it is gone: run the same reproduction again, long enough to be sure, and show that no black regions appear any more.

## The bar

- No black rectangles or black flashes in the 3D view, in any mode, at any time of day.
- Nothing else changes: the look, the city, the missions, the police, the free mode, the map, both languages, the title screen and the trailer all stay exactly as they are. Do not add features and do not restyle anything.
- It still runs at 50+ fps on an ordinary laptop with integrated graphics during a chase.
- No errors in the console.

## Delivery

- Keep `index.html` in this folder working with a simple static server (`python -m http.server`).
- Add a short "Stage 7: bug fix" section to `README.md`: what caused the black flashes and what you changed.

## How to work

- Do not ask questions. Nobody will answer. Work autonomously until you are done.
- You have about 40 minutes. Fix it first, then spend the remaining time proving the fix and checking that nothing else broke.
- Finish with one line: what caused the black flashes.
