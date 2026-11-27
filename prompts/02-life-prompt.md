# Stage 2 of 4: Life

This folder holds the 3D city you built in stage 1. Start by reading your `README.md` and your code, then open the city in a browser and look at it again, so you know exactly what you are working with.

In the next stage this city becomes the setting of an open-world game with a player, cars to drive and a police chase. Today it comes alive.

## The task

Bring your city to life: people, cars, traffic lights, a day and night cycle, and anything else you think a living city needs to be fascinating to watch.

What lives here, how it moves and what happens on the streets is your call. Think about what makes a viewer lean in and watch a city for a few minutes: rush hour, the evening when the lights come on, a busy square, the harbor, the small moments. Surprise me.

Do not break anything from stage 1. Everything that worked must still work and look at least as good.

## The bar

Judge it the way a viewer judges footage of a living city in a modern stylized game:

- **It feels alive.** Something interesting is happening wherever the camera looks, from the sky and from the street. Different districts live differently.
- **Movement is believable.** Cars drive on the roads in their lanes, follow the traffic lights, stop for each other and do not drive through buildings, people or other cars. People walk on sidewalks, cross at crossings and do not walk through walls or slide without moving their legs.
- **Day and night both look great.** The light changes smoothly through the day. At night the city glows: streets, windows and vehicles have lights, and the mood is different from the day.
- **It is clean.** No flickering, no popping, no objects stuck inside each other, no errors in the console.
- **It is smooth.** It still runs at 50+ fps on an ordinary laptop with integrated graphics, with all the life switched on.
- **It is ready for the game.** Keep the people, the vehicles and the traffic in a form the next stage can take over: a player who walks, gets into cars and drives among the traffic, and police cars that chase.

## Delivery

- Keep `index.html` in this folder working with a simple static server (`python -m http.server`). Libraries from a CDN are fine.
- Everything is still made in code: no downloaded images, models, sounds or fonts, no paid APIs or keys. Keep names original, with no real brands and nothing from existing games.
- The cinematic tour that starts on open should now show off the life of the city, and it should pass through both day and night.
- Keep the orbit, free flight and street-level view. Add a key that changes the time of day, so anyone can see the city at any hour.
- Update `README.md`: what is new in this stage and the full list of controls.

## How to work

- Do not ask questions. Nobody will answer. Work autonomously until you are done.
- You have about 80 minutes, and you should use them. Get the city living early, then spend the remaining time making it better and more alive, until the time is nearly up.
- Check the result with your own eyes. Open it in a browser and take screenshots from the sky and from street level, at noon, at sunset and at night, in several districts. Watch the traffic at an intersection and the people on a sidewalk close up. Look at them critically against the bar above, fix what is weak, and repeat. Check the console for errors, and check the frame rate.
- Finish with one line: what makes your city feel alive.
