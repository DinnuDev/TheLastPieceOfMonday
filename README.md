# The Last Piece of Monday

A story-driven 2D puzzle adventure. Eli wakes up in a Monday that keeps resetting at 7:42. He records what he does, rewinds the morning, and works alongside his own past selves (echoes) to get through each room.

**Status: vertical slice.** Chapter 1 of 10 is complete and playable: 10 rooms, story scenes, 3 memory fragments, achievements, saving, and touch, keyboard and gamepad controls. Chapters 2–10 (about 190 more rooms) are planned in the design document and are not built yet. In the game's chapter map they show as "being written".

## Run it

No build step and no dependencies. The game uses ES modules, so serve the folder over HTTP rather than opening the file directly:

```bash
python3 -m http.server 8080     # or: npm start
# open http://localhost:8080/
```

Install it as an app (PWA) from the browser menu once it is served. After the first visit, the service worker caches the game so it starts and plays offline.

## Test it

```bash
node tests/run-tests.mjs         # 31 unit tests: level validation, solvability, echo playback, determinism, save migration
python3 tests/browser_test.py    # end-to-end in Chromium (needs: pip install playwright && playwright install chromium)
```

The browser test plays every level through the real game, checks save and resume across a reload, and checks offline start. It also tests portrait (390×844, 320×568) and landscape (844×390) phone layouts with touch controls. Screenshots go to `tests/shots/`.

## How to play

| Action | Keyboard | Touch | Gamepad |
|---|---|---|---|
| Walk | ← → / A D | ◀ ▶ | D-pad / stick |
| Climb ladders | ↑ ↓ / W S | ▲ ▼ | D-pad / stick |
| Wait one tick | Space | Wait | X |
| Use a lever | E | Use | A |
| Rewind (make an echo) | R | Rewind | Y / RB |
| Undo | Z | Undo | B |
| Restart room | T | Pause menu | — |
| Hint | H | ? | Back |
| Pause | Esc | II | Start |

Time only moves when you do: each step, wait or lever pull is one tick. When you rewind, your last attempt becomes an echo, and it repeats your actions on the same ticks. Undo with nothing left to undo takes back the last echo. All keys can be changed in Settings.

## Project layout

```
index.html              screens and HUD markup
styles/game.css         interface styles, portrait and landscape layouts
manifest.json, sw.js    PWA install and offline cache
assets/                 app icons
src/main.js             entry point
src/core/Game.js        loop, screens, level flow, winning, progress
src/gameplay/
  Simulation.js         deterministic turn-based world (no DOM, no randomness)
  Timeline.js           recording, rewind, echoes, undo, save/load of a room in progress
src/engine/
  Art.js                all illustrations, drawn in code with seeded "hand-drawn" ink
  Renderer.js           camera framing, cached layers, interpolation, rewind effect, paper finish
src/levels/
  chapter1.js           level data and known solutions
  LevelValidator.js     static checks + solution replay
src/narrative/          story scenes, cast, memory fragments, dialogue player
src/systems/            input, synthesised audio, IndexedDB save with migration, achievements
src/ui/Screens.js       HUD, chapter map, settings, controls, result cards
tests/                  unit tests and the browser test
```

## Design notes

- **Deterministic by design.** The world is a grid stepped one tick at a time. Echoes store only their action strings, and replaying them always gives the same world. This is tested with 1,000 random runs. Undo and resume replay from tick 0.
- **Levels are data.** Each room is an ASCII map plus metadata (objective, hints, echo limit, townspeople schedules). The validator checks borders, start/exit, channel wiring and townspeople. The tests also replay each room's known solution, and use a breadth-first search to prove that each room really needs its echoes.
- **Never asks you to rotate.** On an upright phone the camera zooms in and follows Eli. You can drag to look around, and the touch pad sits under the scene. On a landscape phone the pad floats over the scene's corners.
- **No external assets.** Art is drawn at runtime on canvas and music is synthesised with Web Audio. Fonts come from Google Fonts, with system fallbacks when offline.
- **Accessibility.** Text size, text speed, reduced motion, high contrast and remappable keys. Plates, doors and levers use shapes (circle, triangle, square), not just colour. There are optional echo path previews and a two-step hint per room, and status messages for screen readers.

## Known limits

- Only Chapter 1 is built. The story bible and the plan for all 10 chapters and 200+ rooms are in the design document.
- English only; text is in data files, ready for translation.
- When the game runs inside the claude.ai artifact viewer, the viewer blocks service workers, so offline play needs the game to be served normally or installed. Saving falls back to local storage, or to memory for the session, if a host blocks IndexedDB.
- Tested in Chromium (desktop and mobile emulation). Firefox, Safari and real iOS/Android devices have not been tested yet.

## Deploy on Render

The repo includes `render.yaml`. In Render, choose **New → Static Site** (or **Blueprint**), connect this repository, leave the build command empty (or `echo "No build needed"`), and set the publish directory to `.`. Every push to `main` redeploys.
