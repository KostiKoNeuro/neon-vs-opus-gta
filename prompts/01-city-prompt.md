# Stage 1 of 4: The City

You are building a 3D city from scratch that runs in the browser.

This is the first stage of a long project. In the next stages the same city will come alive, and then it will become the setting of an open-world game. Each stage starts a fresh session in this folder, so whatever you build now is what you will inherit and extend later. Build it to grow.

## The task

Build a 3D city that makes people want to fly over it and then look closer.

You decide what the city is: the era, a real-world region or a world of your own, the climate, the time of day, the districts, the mood and the landmarks. Invent a place with its own character, not a generic grid of grey boxes. Surprise me.

## The bar

Judge the result the way a viewer judges a screenshot from a modern stylized game, not a programming demo:

- **It reads as a real place.** It has a street network you could imagine driving on. Its districts feel different from each other. It has a few landmarks you would remember. It looks good from the sky and from street level alike.
- **It has atmosphere.** Lighting, shadows, sky, depth and color all work together, so the city feels like it has a mood.
- **It is big enough to explore** for several minutes without seeing the same block twice.
- **It is clean.** No flickering or overlapping surfaces, no floating or sunken objects, no holes, no stretched textures, no errors in the console.
- **It is smooth.** It runs at 50+ fps on an ordinary laptop with integrated graphics and is on screen within about 10 seconds.
- **It is ready to grow.** Keep the road layout and the city data in a form that the next stage can use for traffic, people and a player. Keep the code organized so that you can extend it later.

## Delivery

- Put `index.html` in this folder, with any other files next to it. It must work when this folder is served by a simple static server (`python -m http.server`). You may load libraries from a CDN (for example three.js).
- Make everything in code: geometry, textures, materials, sky and any sound. Do not download images, models or fonts from the internet. Do not use paid APIs or keys.
- Keep it original. Invent your own names, and use no real brands and no names or characters from existing games.
- When the page opens, a cinematic camera tour of the city starts by itself. The mouse orbits and zooms. Keys switch to free flight and to a street-level view. Show a small hint with the controls and the city's name on screen.
- Write `README.md` with the city's name, the concept in 2–3 sentences and the controls.

## How to work

- Do not ask questions. Nobody will answer. Work autonomously until you are done.
- You have about 80 minutes. Get a complete city working early, then spend the rest of the time making it better.
- Check the result with your own eyes. Open it in a browser and take screenshots from the sky, from mid-height and from street level, in several different places. Look at them critically against the bar above, fix what is weak, and repeat. Check the console for errors, and check the frame rate.
- Finish with one line: the city's name and what makes it special.
