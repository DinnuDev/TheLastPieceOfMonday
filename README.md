# The Last Piece of Monday

A story-driven puzzle adventure, rendered as a lit 3D diorama. Eli wakes up in a Monday that keeps resetting at 7:42. He records what he does, rewinds the morning, and works alongside his own past selves (echoes) to get through each room.

**Status:** Chapters 1 and 2 of 10 are playable: 20 rooms, story scenes, 5 memory fragments, achievements, saving, and touch, keyboard and gamepad controls. Chapters 3–10 are planned in the design document and are not built yet. In the game's chapter map they show as "being written".

## What's new in 0.7

- **Touch controls fixed**: pressing ▼ used to knock it out of its slot (its layout and "pressed" styles shared a name), so the arrows rearranged themselves mid-climb. The arrows are now a fixed ▲ / ◀ ▼ ▶ cluster and the actions a fixed 2×2 block, both on one baseline and sized to the screen. Buttons that don't apply fade back instead of vanishing, so nothing ever moves under a thumb.
- **Bumps cost no time**: walking into a wall or pressing ▲ at the top of a ladder no longer uses up a tick (holding ▲ used to quietly shift every echo's timing). You get a bump sound instead; use Wait to let time pass.
- **Organic movement**: characters follow their steps with a smooth, critically damped motion, so they ease into a walk, keep their speed while a key is held and settle softly. Legs now alternate stride by stride and the body sways a little.
- **Real climbing**: Eli climbs on the front of the ladder with his back to you, reaching hand over hand with the opposite knee lifting in time with the climb, and turns onto and off the ladder the short way round.
- The room's floor stays clear of the touch controls on every phone.

## What's new in 0.6.3

- **Pauses when out of sight**: switching tabs, minimising the window, locking the phone or switching apps pauses the room and silences all music and sound. Coming back brings the sound back and leaves the pause menu up, so nothing happens without you.
- **Quieter timeline**: the timeline now sits small and translucent in the top-right corner under the buttons, out of the way of the play area. It brightens when you point at it or drag it.

## What's new in 0.6

- **Far more geometry**: walls, floors and back walls are finely subdivided and pushed out by each material's height map, so bricks, cobbles, stone, tiles and planks have real relief that catches light and casts shadows (fading out neatly at corners). Curved shapes are tessellated two to three times more finely.
- **More detailed characters**: shoes with soles, tongues and cuffs; mitten hands with thumbs; coat hems, pockets and cuffs; irises with highlights and eyelids that close when blinking; inner ears; fuller hair (a fringe and more tufts, more curls, a hair tie, a hat band); and the scarf is now one smooth knitted ribbon instead of blocks.
- **Better lighting**: soft image-based reflections, ambient occlusion in corners and under ledges (Ultra), multisampled edges through the post effects, and sharper shadows.
- **Lusher grass**: thousands of curved blades that darken toward the root, with wildflowers.
- **Graphics setting**: Auto (Ultra on computers, High on phones), Ultra, High or Low. The `tools/gen_textures.py` script now also writes a height map for every texture.

## What's new in 0.5

- **Fits every phone**: iPhone 17, iPhone Air, Pro Max, SE, iPads and Android phones. The game keeps clear of the Dynamic Island, notch and home bar whichever way the phone is held, follows Safari's toolbars as they appear and hide, and switches to a compact two-column menu on short screens. Nothing is cut off; long cards scroll.
- **Install the app** is in the main menu and the pause menu on every device. Android, Chrome and Edge open the browser's own install prompt. iPhone and iPad show illustrated Add to Home Screen steps (Safari, Chrome and other iOS browsers), with help for in-app browsers and other platforms.

## What's new in 0.4

- **Timeline bar**: every door, echo and neighbour gets a lane, so you can see when things open and who stands where. Drag it to scrub through time; the future you undid stays as a faint redo track.
- **Undo, redo and play**: `Z` / `Y` step back and forward, `F` plays time forward so you can watch your echoes work.
- **Tap or click a tile** to walk there.
- **Wires** run from each plate and lever to the doors it controls, and light up with a pulse when powered.
- **Rules card** on each new room says what every switch does, plus a step-by-step coach in the early rooms.
- **Stuck warning** when the room can no longer be solved from where you are.
- **Stars**: solve it, beat the tick target, and finish without hints. Hints now come in steps, with a "Show me" path on the floor.
- Confetti and a camera move when you solve a room; an arrow points to the exit when it is off screen.

## What's new in 0.3

- **Closer camera:** by default the camera frames about six tiles around Eli and follows him. Each room opens with a short establishing shot of the whole space. Press **O** (or the eye button) for the overview, or zoom with the mouse wheel or a two-finger pinch. The choice is remembered.
- **Chapter 2 — The House of Forgotten Hours:** 10 new rooms in the hall, the study, the attic and the cellar. New mechanic: **memory orbs**. Only the present Eli can take one. Taking it makes pencil-drawn floors (`~`) solid and makes faded ones (`=`) vanish, which can drop crates onto plates or drop Eli through the floor. Echoes depend on *when* the present Eli remembers. There are new story scenes (Dad's study, the calendar, Felix and the notebook), two new memory fragments and four new achievements.

## What's new in 0.2

- **3D presentation (three.js):** each level is a cut-away diorama with physically based textures (brick, cobbles, roof tiles, wood, wallpaper, kitchen tile, grass, soil, cardboard, brass, knit and woven fabric). It has soft shadows, a warm low sun, haze, bloom, a colour grade, and a time-warp shader for rewinds. The textures are generated by `tools/gen_textures.py` (tileable colour, surface-detail and roughness maps). If a device has no WebGL, the game falls back to the hand-drawn 2D renderer.
- **Cartoon characters:** big-headed 3D characters with procedural animation: hop-walk, climbing, fall-stretch and land-squash, push lean, breathing, blinking, glancing around, talking mouths and a celebration jump. Eli's scarf is simulated with verlet physics. Echoes are glowing, see-through and numbered.
- **Physics and effects:** dust that falls and bounces, sparks, gold bursts, chimney smoke, floating motes and falling leaves. Doors, plates, levers and boxes move on springs (boxes squash on landing and wobble when pushed). Hanging lamps swing as you pass, bunting sways in the wind, grass bends away from people, and the camera shakes on heavy landings.
- **Always landscape:** the installed app opens in landscape. On a phone held upright, the whole game is drawn landscape with no rotate prompt. On Android, the first tap also asks the browser for full-screen landscape.
- **Contextual, non-blocking controls:** touch buttons float over the scene and appear only when they do something (climb only on ladders, Use only at a lever, Rewind only when a recording can become an echo). They fade when idle. A small prompt above Eli shows what can be done there.
- **Cinematic dialogue:** letterbox bars, the camera turns to whoever is speaking, and the card points at them. Portraits are live 3D and talk and blink. Auto-play (A), History (L) and Skip (Esc) are available.
- **Installable everywhere, self-updating:** the manifest has maskable icons and a screenshot. There's an in-game Install button, with steps for iOS. The service worker is stamped with a new version on every deploy, precaches all files for offline play, and swaps to new versions automatically between rooms.

## Run it

No dependencies to install (three.js is vendored in `vendor/three`). The game uses ES modules, so serve the folder over HTTP rather than opening the file directly. `npm run build` re-stamps the service worker after you change files:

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
| Undo / redo | Z / Y | timeline ‹‹ ›› | B / RT |
| Play time forward | F | timeline ▶ | LT |
| Walk to a tile | — | tap or click the tile | — |
| Restart room | T | Pause menu | — |
| Rules and hints | H | ? | Back |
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
src/engine/           2D fallback renderer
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
- Tested in Chromium with software WebGL (desktop, upright and sideways phone sizes). Firefox, Safari and real iOS/Android devices have not been tested yet. Low-end phones should use Settings → Graphics → Low (no shadows or bloom).
- iOS does not allow web apps to lock orientation, so an upright iPhone shows the game turned sideways rather than locked.

## Deploy on Render

The repo includes `render.yaml`. In Render, create a **Static Site** from this repository with build command `node tools/build-sw.mjs` and publish directory `.`. Every push to `main` redeploys, and the build stamps the service worker with the commit, so installed apps update themselves.
