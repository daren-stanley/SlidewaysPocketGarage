# Slideways Pocket Garage

A Slideways spin-off for Meta Quest (WebXR, runs in the Quest browser).

- **Toy mode (1:18):** the car appears in front of you. Point at a table and press the trigger (or pinch) to put it down. Grab it (trigger, grip or pinch near the car) to pick it up, turn it over and drop it.
- **Life size:** walk round the full-size car. Grab it to turn it, point at the floor to move it.
- **Wrist panel** (above your left hand or controller): Life size / Toy, Lights, Paint. Point at it with the other hand.
- **Controller buttons:** A/X switches size, B/Y toggles lights.
- **Sizes (v0.9):** VR switches between a 1:18 toy and life size; MR between a 1:18 toy and a 1:64 toy for desk play (no life size in MR).
- **Tyre marks (v0.95)** in RC Drive (VR and MR), laid like the game: rear wheels (all four on AWD cars) while the tyres slide or lock, at the car's size, on the floor, the desk or the VR floor. They stay when you stop; CLEAR ALL on the wrist (Clear cones & marks on the page) wipes them with the cones; past 4,000 strips the oldest go.
- **Tyre smoke (v0.9)** in RC Drive, from the rear tyres while they slide (the game's skid test), at the car's size.
- **Desk driving (v0.9, MR):** RC Drive starts from where the car stands if it's within reach, so a car put on a desk drives on the desk. The desk's edge (its plane or furniture volume from the space setup) and anything standing on it are walls, so it stays on; B puts it back where the drive started. Without a space setup it can drive off the edge.
- **Decals on black trim (v1.2, game v10.31):** decals show on the black trim as well as the paint, and the 走り屋 decal draws (it was blank before).
- **Liveries (v1.1, game v10.3):** your garage cars and every driver in board, Daily and Pursuit replays wear their saved stripes and decals (`players.garage.lv`, the `diorama` reply's `look.lv`), drawn by the game's own paint shader and decal art (`lib/livery.js`; `lib/livery_art.js` is copied from the game: run `python3 -I tools/sync_livery.py /path/to/Slideways` after any decal or shader change there).
- **Synced with game v13.0 (v1.5, 28 Dec 2026):** arches + skirts, sports and race exhausts (pipes and their own engine voices), neon and the driver's code on the plates, in the garage and on every driver's car in the replays; spacers to 180 mm; new stickers (Exhaust Ted, Slideways, Funny Honey, Koi Carp, Spaced Out, Pythagoras, Glow Big or Glow Home); real rev limits; every track's scenery baked again (new Mountain Pass and Akihabara, Pigeon Corner without the tyre walls).
- **🎬 Movie mode (v1.5):** hides everything but the picture for recording clips: buttons, name tags, boards, BUSTED!, pins, wrist panel, pointers. Pick your view, speed and Display lines first. Phone / PC: 🎬 Movie, then drag and pinch still work and a tap (or Esc) brings it all back; the RC pads still work, unseen. Headset: MOVIE on the wrist panel; to finish, point at your left wrist and press. In replays the grip still moves the board, the thumbstick scrubs, A/X and B/Y play and rewind. `lib/movie.js`. Also shown when the page is open inside the game since 30 Dec 2026 (v1.51, Daren's go): all players.
- **Lamp glows (v1.5):** headlights and tail lights no longer show through scenery (`lampDepth` in `lib/car.js`).
- **ⓘ Credits (v1.5):** the licence credits are in a pop-up behind a button on both pages (`lib/credits.js`, from the game's own Credits list).
- **Synced with game v11.82 (v1.4):** every car's current body (new Prancer), colours and handling, the police car (+1 top speed and acceleration in catches driven since v11.82), all company stickers and their logo-only versions, the Hachi-Raku's factory stripes, the game's current driving physics in RC Drive, and every track’s scenery baked again. Fixed: the roof cam of the first car showed an empty sky.
- **Yokohama Bay and the Gismo R400 (v1.3, game v11.7):** the port baked for 3D replays, day and dusk (`tracks/yokohama3.json`, `scenery/yokohama3.bin`; the warehouse roof is left off so its hairpins show), and the R400 and the TwoThree Sylvie in the garage and replays.
- **Big Farmer and the Lancer d.Integral (v1.0, game v10.0):** the farm track baked for 3D replays (day and pre-dawn night: `tracks/farmer.json`, `scenery/farmer.bin`), and the d.Integral in the garage and replays (`cars/delta.json`).
- **Coilovers (v0.96, game v9.2; v0.97 fixed board replays showing no cars):** your garage cars sit at your ride height and rake (front/rear mm) and lean with your coilover stiffness; board replays show each driver's coilovers too (Pursuit replays later).
- **Drivers' own wheels in replays (v0.98, game v9.32):** board, Daily and Pursuit (target) replays build each car as its driver set it up: fitted wheel (style, size, colour) or sprayed stock rims, spacers, camber and body kit, plus paint and coilovers (the `diorama` reply's `look` and `coil`, read by `runLook` in `replay.html`). Before v0.98 every replay car had stock wheels.
- **Your garage (v0.95):** Sign in (top right of the page; the same session as the Replays page, read only) and the garage holds the cars you own in Slideways (wallet `get`), each with your set-up from the game's garage sync (profile `me`, `players.garage`): colour, fitted wheel (style, size, colour) or sprayed stock wheels, spacers and camber (if you own the kits), body kit (if owned and fitted), and its live handling (`car_tunes`). Kept in the browser, so it works offline; Refresh picks up changes made in the game. Signed out: every car, stock.
- **Car list (v0.95):** CARS ☰ on the wrist panel's second row opens the list in place of the panel: five cars a page with ▲ ▼, each with its colour swatch (ringed in its wheel colour), name and set-up (kit, wheel, spacers, camber); tap one to swap, ✕ BACK to close. The page has the same list as a drop-down. The last car picked comes back next time.
- **Cones (v0.85):** switch Cones on and each press (a click on the floor on a phone or PC) puts a traffic cone where you point, at the car's size, until you switch it off; CLEAR CONES removes them. Driving into them knocks them about: they fly off at the car's speed, spin, slide to a stop, bump into each other and the room's walls, and a hit over 5 m/s (at the car's scale) tips them over, with a plastic clack and a tap in the controllers.
- **RC Drive (v0.8)** (wrist panel, or the button on a phone or PC): drive the car at its size (a 1:18 toy or life size) with the game's own physics (`lib/phys.js`) and its own handling and engine sound. **Left stick** steers; up is gas, down brakes. **Right trigger** is gas too (right stick up/down as well), **either grip** brakes, and holding a brake once stopped reverses. **Left trigger or A** is the handbrake (v0.85). **B** brings the car back in front of you, **X** lights, **Y** stops driving. Crashes give a thud and a buzz in the controllers.
  - **VR:** an endless floor (the grid follows the car and fades into the distance); the plinth is solid.
  - **MR:** the car crashes into your real walls, doors and furniture, taken from the Quest's space setup (Settings › Physical space): walls and doors that reach the floor, low furniture (couch, bed: under 65 cm) and furniture volumes. Tables and desks high enough to drive under, windows and the scanned room mesh are left out. The walls it found show as faint red lines on the floor.
  - Phone / PC: arrow keys or WASD, Space handbrake, R back to the start; touch screens get pads.
- On a phone or PC it opens as a simple 3D preview.

## Replays (`replays.html`) and the replay diorama (`replay.html`)
Real Slideways runs on a model-railway-style board, re-driven from their recordings, so the cars move exactly as they did in the game.

- **Replays page:** sign in with your Slideways account (same email and password as the game; read only). **Time Trial**: every track, lap or drift, day or night (☾): the top 3 drivers on the all-time board plus your own best. **Daily**: the last 8 Daily Challenges; today's opens once you've driven it (same rule as the game). **Pursuit**: coming next. The offline demo (Mountain Pass) needs no sign-in.
- **Pursuit (v0.7):** your own Pursuits. **My bounties**: your whole target run (every lap) with every police car that caught you; **My captures**: the target's run with your police car. Everything starts from the grid: each police car waits out its head start (WAIT on its tag), then shows its live gap to the target. v0.8: at the first catch (by a police car on show) BUSTED! flashes over the target, the catcher's tag says CAUGHT and the chase is over: every car brakes to a halt there (the others' tags say ENDED). Hide the catcher with Show in the Display grid and the chase runs on to the next catch. The tower shows the target's clock and each police car's gap or catch. Escapes aren't recorded, so they can't be replayed, and runs from before the game's current physics (19 Nov 2026) can't be re-driven (shown greyed out).
- **Placing:** it starts at table size floating in front of you. Point at a table or the floor and press to put it down. Grip (or pinch) the base to move it; turn your wrist to turn it. Long stages are scaled down so they still fit (table about 1.3 m, floor about 4 m).
- **Wrist panel:** two rows: Rewind (plays backwards; press again to go forwards), Play/Pause, Speed (¼× to 4×), Size (Table / Floor); Display, **Loop** (on by default: the replay starts again 2.5 s after everyone has finished or been caught), **☰ Replays**, Exit. Sound at the top. The bar underneath is the **time slider**: point at it and hold the trigger to scrub. Coloured ticks mark each driver's lap time (a police car's tick is its catch).
- **☰ Replays (v0.7):** the replay picker on your wrist, in place of the panel: Time Trial, Daily and Pursuit, five a page (▲ ▼). Pick one and it loads straight onto the same spot at the same size without leaving VR (one track is loaded at a time). ✕ Back closes it.
- **Controllers:** thumbstick left/right scrubs, A/X play/pause, B/Y rewind.
- **💡 Lights (v0.8)** on the wrist panel's third row and the page: every car's headlights and tail lights on or off (on by default at night). **🚨 Siren** (Pursuit only): the police cars' lightbars and the game's siren, placed at each police car (on by default, remembered).
- **Display grid** (Display on the wrist panel; on a phone or PC the Display button shows or hides it): a column per replay and a row each for **Show** (car, tag, line, tyre marks, smoke), **Telem** (wheel and pedals under the name), **Delta** (time gap to the fastest run, hovering above the name: green ahead, red behind, REF on the fastest), **Sound** and **Lines** (the driver's line, dashed in their colour). On a phone or PC the grid sits top right under the timing board, open from the start. Green blob on, grey off; a row name switches the whole row. To add a row, add an entry to `DISP` in `replay.html` and read `P.d.<key>` where it matters.
- **Snow (v0.99):** on Lap-Land, snow falls over the board like a snow globe: soft flakes (Little Creatures' snowfall) drift down through the air above the track, at a snow-globe pace whatever the size, and stay over the board. In a life-size view (corner spots, Follow, Roof) it snows round you instead. **❄ Snow** on the wrist panel's third row and the page switches it (on by default, remembered). `lib/snowfall.js`; any board with the `snow` theme gets it, and `?snow=1` tries it on any track.
- **Stadium (v1.2, game v11.0):** the revamped Practice Oval, by day and on concert night, in 3D replays for the first time. The LED ribbon, pitch boards and screens change, and at night the crowd hops and the beams swing, all in real time whatever the replay is doing (`update` in `lib/scenery.js`; `bake_scenery.mjs` tags the moving parts `an` and lists the beams; lamp glows go out as sprites). The oval has no spline in the game, so `bake_track.mjs` makes its centreline (`capsule()`). The concert's music is not played here.
- **Scenery:** each track's real Slideways scenery (buildings, grandstands, trees, ad boards with one creative each, lamps at night), cut cleanly at the board's edge, with the game's own lighting for that track by day or night. `?scenery=0` shows the old simple board.
- A timing tower by the line shows the running order with live gaps (drift boards show the score at the finish). Name tags float over the cars; smoke comes off the tyres when they slide. Night boards are dark with the car lights on; Lap-Land is snow with icy-blue marks, Gravel Trap a quarry, Sakura Loop has blossom trees.
- **Tyre marks** are laid exactly where the game lays them (rear wheels, all four on AWD cars) and build up as the replay plays; rewind or scrub back and they disappear again.
- **Sound:** each car has the game's own engine and tyre synth (its engine note, gearbox and rev limit from its handling version, gearshift bangs), placed where the car is. Plays while the replay runs forward; silent when paused, rewinding or scrubbing.
- **Telemetry** under each name tag: a steering wheel that turns with the steer input, and GAS, BRK and HB that light when pressed. Tags stack on screen instead of overlapping.
- On a phone or PC: the same with a page slider and buttons.
- **In Slideways** (game v8.5): the 3D replay button on a board's top 50 and on the Daily board opens this page in the game (`?embed=1`).
- **Camera views** (phone / PC), buttons along the bottom: **⤢ Diorama**, **🚁 Follow**, **📷 Roof**, and **🎥 Views** for the corner pins.
  - **Corner spots:** Views puts pins on the board at every corner, on the inside of the bend: yellow at the entry (looking back at the cars coming in), red at the apex (looking across to the outside), green at the exit (looking back to the apex). Tap one and the board goes life size with you standing there at eye height: drag to look round, pinch (or the mouse wheel) to zoom, ◀ ▶ for the next spot. Corners are found from the centreline (tighter than 60 m radius, turning at least 26°), so new tracks get spots automatically; a spot that would land on another stretch of road is dropped.
  - **Follow:** tap a car (or its name tag, or its name in the Display box) for a drone camera that keeps its place relative to the car as it drives: drag to circle round it, pinch to zoom, ◀ ▶ changes car.
  - **Roof:** tap the followed car again (or its name again) to ride on its roof; drag to look round, pinch to zoom.
  - Tap the scenery in any view to go back to the diorama.

## Where the data comes from
- **Tracks** (`tracks/<track>.json`, `tracks/index.json`): ground, road with its real width each side, run-off, scenery spots and the centreline with distance along the lap, baked from the game's test harness:

      python3 -I tests/mkrun.py                                   # in the Slideways repo
      node tools/bake_track.mjs /path/to/Slideways [track ...]    # here; re-run when a track changes or a new one is released

- **Scenery** (`scenery/<track>.bin`, day and night in one file): the game builds its scenery in code, so this runs the game itself in headless Chrome, loads each track by day and night and exports what it built (meshes flattened and merged by material, cut at the board's edge, textures shrunk to WebP; rain, snow and petal particles left out). Needs playwright; re-run when a track's scenery changes:

      python3 -I tests/mkrun.py                                       # in the Slideways repo (for bake_track)
      node tools/bake_scenery.mjs /path/to/Slideways [track ...]      # here, after bake_track

- **Runs (live):** the game's `diorama` Edge Function (Slideways repo, `supabase/functions/diorama`) re-drives each run with the server kernel (`dioramaOf` in `_shared/check.js`) and caches it per run. The page works out heights from each frame's distance along the lap.
- **Runs (offline demo):** `node tools/bake_runs.mjs /path/to/Slideways runs.json replays/touge.json` (same re-drive; build the kernel first with `python3 -I tools/server/build_kernel.py` in the game repo). `runs.json` holds the recordings and `car_tunes` params; keep it out of the repo.

## After a game release
Run these with the Slideways repo next to this one, then check both pages:

    python3 -I tools/sync_cars.py /path/to/Slideways all && python3 -I tools/sync_cars.py /path/to/Slideways police
    python3 -I tools/sync_livery.py /path/to/Slideways     # paint shader and stickers
    python3 -I tools/sync_parts.py /path/to/Slideways      # lib/parts.js (arches, exhausts, neon, plates), lib/sfx.js, lib/credits.js

and the two bakes above for tracks that changed. The baker switches off the game's `gfxCut` and `groundLight` (it stops if either is renamed) and turns
lamp light painted by shader (`poolUv` / `poolMap`) back into sheets of light.

## Car data
Cars come from the Slideways game repo (`daren-stanley/Slideways`), copied by:

    python3 -I tools/sync_cars.py /path/to/Slideways all          # every car in the game (or name some)

## Credits
In `lib/credits.js`, shown by the ⓘ Credits button.

## Status and to-do
- v0.2 replay diorama: proof of concept passed on the Quest (29 Nov 2026). Table size 1:180 and the wrist panel are right as they are.
- v0.3 (29 Nov 2026): tyre marks, car sounds and telemetry icons.
- v0.4 (29 Nov 2026): live data. Replays page with sign-in, Time Trial boards and Daily Challenges from the game's `diorama` function (game v8.42); every track baked, every car synced, themes and night boards, long stages scaled to fit.
- v0.5 (30 Nov 2026): the game's real scenery on every track (scenery/), and the Display grid (Show / Telem / Delta / Sound per replay) on the wrist and the page.
- v0.51 (30 Nov 2026): scenery textures at full size (the ground and road had been shrunk), Lines moved into the grid and dashed, page grid top right.
- v0.53 (30 Nov 2026): the Replays menu in the game's leaderboard style: paper and ink look, filters (Board, Track type, Records, Light, Score), four buttons per track (Lap, Drift, Lap ☾, Drift ☾) each showing the record and its holder, greyed out where no record is set (needs a sign-in to know; signed out, all stay on).
- v0.54 (30 Nov 2026): trackside views: corner entry / apex / exit camera spots on every track, and a roof cam on any car you tap (phone / PC; not in the headset yet).
- v0.55 (30 Nov 2026): Views pins now show on the board (they were drawn 180 times too small).
- v0.56 (30 Nov 2026): pinch zoom at the corner spots and on the roof; tapping a car now follows it like a drone, tapping it again goes to its roof, tapping the scenery goes back to the diorama; Diorama / Follow / Roof buttons; names in the Display box pick the car.
- v0.6 (30 Nov 2026): in-game mode for Slideways (game v8.5): `replay.html?embed=1&key=..&measure=..&scope=board|daily[&day=..]` opens full screen inside the game's leaderboards; no VR or page links, a Close button that hands back to the game, the track found from the board key, and the game's own sign-in (it hands over a short-lived access token by postMessage, never its refresh token). This page is the one and only theatre: changes here reach the game straight away. A new track shows its 3D button in the game once it is baked into `tracks/index.json`.
- `lib/sfx.js` is written by `tools/sync_parts.py` from the game's sound files.
- v0.7 (1 Dec 2026): Pursuit replays (game v8.71 server: `diorama` action `pursuits`, scope `pursuit`), the police interceptor (`cars/police.json`, `sync_cars.py police`), the in-VR replay picker (the page now builds each replay in `load()` and swaps it in place; `lib/catalog.js` holds the lists for both pages), and Loop (on by default, remembered).
- v0.8 (1 Dec 2026): replay Lights and Siren switches; Pursuit fix: BUSTED! over the caught car (it was over the police car) and the chase stops at the catch (the target used to drive on). Garage RC Drive with the game's physics (`lib/phys.js`, a copy of the game's `src/phys.js` plus `setWalls` for the room's walls) and sound, VR endless floor, MR room walls; car JSONs now carry the built-in `handling` (`sync_cars.py`).
- v0.81: fix: every trigger/grip press failed in v0.8 (a local variable shadowed the drive state). v0.85 (2 Dec 2026): car picker, cones, right grip brakes (hold to reverse), left trigger handbrake.
- v0.9 (3 Dec 2026): tyre smoke in RC Drive; MR sizes 1:18 and 1:64 (VR keeps 1:18 and life size); RC Drive on a desk.
- v0.95 (3 Dec 2026): your garage (sign-in: owned cars with colours, wheels, spacers, camber, body kits, live handling), the CARS ☰ car list on the wrist, tyre marks in RC Drive. `sync_cars.py` now also writes `lib/wheels.js` (the game's wheel builder), each car's body kit model (`kit`) and `awd`, and no longer takes the kit's model as the standard body (Breezy and Curvette had shown their kits in the garage and the replays).
- `lib/wheels.js` is written by `sync_cars.py` from the game's `tools/wheels/wheels.js`: re-run it when the wheels change.
- `lib/phys.js` is a copy of the game's `src/phys.js` with one addition (search `XW`): re-copy it when the game's physics changes and re-apply that.
- v1.2 (16 Dec 2026): Stadium day and night in the replays; decals on black trim and the 走り屋 decal fixed.
- v1.3 (22 Dec 2026): Yokohama Bay, the R400 and the Sylvie. `bake_scenery.mjs` now reads byte (normalised) vertex colours, which came out white.
- v1.5 (28 Dec 2026): game v13.0 parts, stickers, sounds and scenery; movie mode; credits pop-up; lamps hidden behind scenery.
- v1.51 (30 Dec 2026): the Movie button is on in the game's 3D replays for all players.
