# Gemini 4 Neon vs Claude Opus 5.5: a GTA of their own

Two AI models got the same six-stage job: build a 3D city in the browser from scratch, bring it to life, turn it into a crime game, patch it after a player's complaints, add a map and Russian, and cut a trailer inside the game. One prompt per stage, no hints, and each model keeps building on its own project.

**▶ Play in your browser:** https://kostikoneuro.github.io/neon-vs-opus-gta/
**🎬 Video (Russian):** [part 1](https://youtu.be/JVoZYqQu85Y) · [part 2](https://youtu.be/9x-t-vwGkB0)
**💬 Telegram:** https://t.me/kostik_neuro

> Русский: обе игры и каждый из шести этапов открываются прямо в браузере по ссылке выше (нужен компьютер с клавиатурой). Промпты в папке [`prompts/`](prompts/), русские карточки промптов — файлы `*-prompt-card.ru.md`.

## The games (final versions)

| | Gemini 4 Neon | Claude Opus 5.5 |
|---|---|---|
| Game | **Solmara: Sun & Sirens** | **Last Light: a Vesperra story** |
| Play | [play](06-trailer/neon/) · [trailer](06-trailer/neon/?trailer=1) | [play](06-trailer/opus/) · [trailer](06-trailer/opus/?trailer) |
| Controls | [README](06-trailer/neon/README.md) | [README](06-trailer/opus/README.md) |

## Every stage

Time is how long the model worked on the stage; the price is what it would have cost via the API. Both actually ran on a subscription ($0), each in its own native coding agent.

| # | Stage | Neon | Opus | Prompt |
|---|---|---|---|---|
| 1 | The city, from scratch | [open](01-city/neon/) · 35:31 · $6.7 | [open](01-city/opus/) · 37:07 · $10.2 | [prompt](prompts/01-city-prompt.md) |
| 2 | City life: people, traffic, day and night | [open](02-life/neon/) · 80:47 · $10.0 | [open](02-life/opus/) · 23:39 · $7.2 | [prompt](prompts/02-life-prompt.md) |
| 3 | The crime game | [open](03-game/neon/) · 35:29 · $7.5 | [open](03-game/opus/) · 33:36 · $8.6 | [prompt](prompts/03-game-prompt.md) |
| 4 | The patch: models, camera, driving, free mode | [open](04-patch/neon/) · 50:52 · $13.6 | [open](04-patch/opus/) · 39:02 · $17.9 | [neon](prompts/04-patch-prompt-neon.md) · [opus](prompts/04-patch-prompt-opus.md) |
| 5 | Map and Russian | [open](05-patch2/neon/) · 31:00 · $6.7 | [open](05-patch2/opus/) · 26:14 · $8.0 | [neon](prompts/05-patch2-prompt-neon.md) · [opus](prompts/05-patch2-prompt.md) |
| 6 | Trailer inside the game | [open](06-trailer/neon/) · 48:18 · $12.4 | [open](06-trailer/opus/) · 32:39 · $9.3 | [prompt](prompts/06-trailer-prompt.md) |
| | **Total** | **4 h 42 min · $56.9** | **3 h 12 min · $61.2** | |

Stage 4 and 5 prompts differ slightly per model: each one lists that player's own complaints about that model's game.
After stage 6 Neon got one more short prompt to fix black flashes over the 3D view while driving (28 minutes, that bug only): [prompt](prompts/06b-bugfix-neon.md). The fix is included in its stage 6 folder.

## Run locally

Every folder is a static page. From any game folder:

```
python -m http.server
```

then open `http://localhost:8000/`. three.js loads from a CDN.

## Credits

The city, its life, the effects and the sound are generated in code by the models. Since stage 4 the cars, people and street props are ready-made CC0 models: [Neon credits](06-trailer/neon/CREDITS.md), [Opus credits](06-trailer/opus/CREDITS.md).

Fan-made experiments, not affiliated with Rockstar Games; "GTA" only describes the genre.
