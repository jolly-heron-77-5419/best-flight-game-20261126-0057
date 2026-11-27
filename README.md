# Skylane Courier — Alpine Air Mail

A complete, original flight game that runs offline in a desktop browser from
static files. No libraries, no network requests, no build step: the whole game
is a 2D canvas with its own little perspective projector, a hand-drawn valley,
and a red-and-cream mail plane called SL-07.

## The game

Fly the mail run over a mountain valley with four airfields: Meadowfield,
Alpine Pass, Ridgeview and Summit Lake. A river winds the valley floor, fields
patchwork the low ground, ridges rise on both sides, and the sun sits in the
west all afternoon.

Three ways to fly, picked on the title screen:

- **Ring Run** — thread 12 gold rings down the valley against the clock.
  A dead-centre pass pays a bonus.
- **Mail Courier** — land at Alpine Pass, Ridgeview and Summit Lake in order.
  Each delivery refuels the plane. Landings have to be earned: gear down,
  slow, wings level, gentle descent.
- **Free Flight** — endless rings down the valley. Green rings refuel.
  Fly until the tank or the mountain wins.

The wing stalls below flying speed, the fuel gauge is always falling, and a
hard landing bends the aeroplane. The HUD shows altitude, speed, climb rate,
a compass strip, heading, score, time, throttle, fuel and damage — and the
cockpit camera (C) puts a full lit instrument panel under the windscreen.

## Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Pitch |
| ← / → (or A / D) | Bank and turn |
| W / S | Throttle up / down |
| Space | Airbrake |
| G | Landing gear |
| C | Chase / cockpit camera |
| Mouse drag | Steer toward the pointer |
| P | Pause · M: sound · R: restart · Esc: menu |

To land: lower the gear with G, slow below 100 knots, line up with the
runway, and touch down descending gently. Touch down too fast, too hard,
gear-up, or off the runway and you crash. Landings refuel the plane.

## Sound

All sound is synthesised with WebAudio — engine hum, wind, ring chimes,
landing fanfares. There are no audio files.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

## Playtesting and screenshots

Screenshots are taken from the real game with `?shot=start`, `?shot=play`
and `?shot=land`, which freeze three staged moments (title on the runway,
mid-flight through the rings, final approach). With Chrome:

```sh
node serve.ts --port 8123 &
chrome --headless --no-sandbox --window-size=1280,800 \
  --virtual-time-budget=9000 --screenshot=shot-play.png \
  "http://localhost:8123/?shot=play"
```

The flight model itself can be exercised without a browser: `physics.js`
and `missions.js` import only `config.js`, so a Node script can step a
scripted flight (takeoff, ring passes, landing) and check the events.

## Layout

- `game/index.html` — page, menus, overlays
- `game/src/config.js` — tuning, terrain math, airfields, missions
- `game/src/world.js` — sky, terrain, river, runway, trees, rings
- `game/src/plane.js` — the aeroplane and the cockpit instruments
- `game/src/physics.js` — the flight model, stalls, landings, crashes
- `game/src/missions.js` — Ring Run, Mail Courier, Free Flight
- `game/src/hud.js` — the lit instruments and warnings
- `game/src/input.js` — keyboard, mouse and touch steering
- `game/src/audio.js` — synthesised WebAudio sound
- `game/src/shots.js` — deterministic screenshot staging
- `game/src/main.js` — boot, frame loop, camera, menus, scoring
- `main.ts` — the hand-in program; copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see `LICENSE`.
