# Stage 3 of 4: The Game

This folder holds the living 3D city you built in stages 1 and 2. Start by reading your `README.md` and your code, then open the city in a browser and look at it again, so you know exactly what you are working with.

Today the city becomes a game.

## The task

Turn your city into an open-world crime action game.

I walk the streets on foot, get into any car and drive it, and break the law. When I do, the police come after me, and they get more serious the longer I keep it up. That is the core. The missions, the mechanics, the interface, the story, the hero and the name of the game are your call. Make it the kind of game a viewer wants to play the moment they see it. Surprise me.

The city you built is the setting. Keep its look, its districts and its life: the traffic, the people and the day and night should now be part of the gameplay.

## The bar

Judge it the way a player judges the first ten minutes of a new game:

- **It is fun right away.** Within a minute of pressing start I know what to do, and I am already doing something exciting.
- **It feels good to control.** Walking, running and the camera are responsive. Cars have weight, steer and drift believably, crash into things and get damaged. Getting in and out of a car is quick and clear.
- **Breaking the law has consequences.** People react when I do something wrong. The police notice, chase, try to stop me, and I can escape them. Being caught or killed is handled, and I can carry on.
- **There is something to do.** There are missions with a clear goal, and there is a reason to keep exploring the city. The interface shows what a player needs: health, wanted level, money or progress, a minimap or another way to find the way, and the current goal.
- **It is clean.** No getting stuck in walls, no falling through the world, no cars launching into the sky, no frozen screens and no errors in the console.
- **It is smooth.** It runs at 50+ fps on an ordinary laptop with integrated graphics during a chase, not only in a quiet street. A game that stutters is not playable, so make sure the whole game fits that budget.

## Delivery

- Keep `index.html` in this folder working with a simple static server (`python -m http.server`). Libraries from a CDN are fine.
- Everything is still made in code: no downloaded images, models, sounds or fonts, no paid APIs or keys. Keep names original, with no real brands and nothing from existing games.
- When the page opens, show a title screen with the game's name over a living view of the city, and a short list of controls. A click or a key starts the game. Keyboard and mouse controls.
- Keep a way to watch the city as before (the tour and free flight), for example from a menu.
- Update `README.md`: the game's name and pitch in 2–3 sentences, what is new in this stage, the full list of controls and the missions.

## How to work

- Do not ask questions. Nobody will answer. Work autonomously until you are done.
- You have about 80 minutes, and you should use them. Get a playable game early, then spend the remaining time making it more fun and more polished, until the time is nearly up.
- Play it yourself. Drive the browser with scripted input: walk, take a car, drive across the city, cause trouble, get chased, escape, get caught, and complete each mission from start to finish. Take screenshots along the way, look at them critically against the bar above, fix what is broken or weak, and repeat. Check the console for errors, and check the frame rate during a chase.
- Finish with one line: the game's name and why someone would want to play it.
