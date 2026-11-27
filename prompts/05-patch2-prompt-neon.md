# Stage 5 of 6: Map and Language

This folder holds the open-world crime game you built in stages 1 to 4. Start by reading your `README.md` and your code, then open the game in a browser and play it, so you know exactly what you are working with.

The player has played the patched version and asked for a few more things. Do all of it. How you do it is your call.

## What the player asked for

1. **A map.** A minimap in the HUD that shows where I am, the roads around me, where to go for the mission and where the police are. And a full-screen map I can open at any time, with a legend, where I can mark a point and get guided to it. It works in the story and in the free mode.
2. **Russian language.** Let me choose between English and Russian, on the title screen and in the menu, and remember my choice. In Russian, everything I see is in Russian: menus, HUD, missions, hints, the tutorial, the map, messages and the controls screen. It should read like a real Russian localization of a game, not a word-for-word translation, and every text must fit on screen and render correctly.

3. **Calmer police.** The police are too aggressive: they come at me too hard and too fast, and I barely get a chance to escape. Tone them down so a chase is exciting but fair. A small crime should bring a short chase that good driving can win; only real mayhem should bring the full force.

## The bar

- Every point above is done, and you have checked each one yourself by playing, in both languages.
- Nothing that worked before is broken: the city, its life, the missions, the police, the free mode, the title screen and the watch mode.
- It still runs at 50+ fps on an ordinary laptop with integrated graphics during a chase.
- No errors in the console.

## Delivery

- Keep `index.html` in this folder working with a simple static server (`python -m http.server`).
- If you use any new ready-made assets (fonts, icons, sounds), the same rules as before apply: free licenses only (CC0 / public domain, or CC-BY with credit, or the SIL Open Font License for fonts), listed in `CREDITS.md`, no real brands and nothing from existing games.
- Update `README.md`: what changed in this stage, the map and the language switch.

## How to work

- Do not ask questions. Nobody will answer. Work autonomously until you are done.
- You have about 60 minutes, and you should use them. Do the biggest things first, then keep polishing until the time is nearly up.
- Play it yourself. Drive the browser with scripted input: start a new game in Russian the way a new player would, follow the minimap to a mission, open the full map and set a mark, get chased, try the free mode, switch the language back. Take screenshots, look at them critically, fix what is weak, and repeat. Check the console for errors and the frame rate during a chase.
- Finish with one line: what the player will notice first in the new version.
