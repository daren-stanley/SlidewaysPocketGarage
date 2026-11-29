# Slideways Pocket Garage

A Slideways spin-off for Meta Quest (WebXR, runs in the Quest browser).

- **Toy mode (1:18):** the car appears in front of you. Point at a table and press the trigger (or pinch) to put it down. Grab it (trigger, grip or pinch near the car) to pick it up, turn it over and drop it.
- **Life size:** walk round the full-size car. Grab it to turn it, point at the floor to move it.
- **Wrist panel** (above your left hand or controller): Life size / Toy, Lights, Paint. Point at it with the other hand.
- **Controller buttons:** A/X switches size, B/Y toggles lights.
- On a phone or PC it opens as a simple 3D preview.

## Replay diorama (`replay.html`)
Mountain Pass as a model-railway-style board with the top 3 lap records driving round it, re-driven from their real recordings.

- **Placing:** it starts at table size (1:180) floating in front of you. Point at a table or the floor and press to put it down. Grip (or pinch) the base to move it; turn your wrist to turn it.
- **Wrist panel:** Rewind (plays backwards; press again to go forwards), Play/Pause, Speed (¼× to 4×), Size (Table 1:180 / Floor 1:80), Exit. The bar underneath is the **time slider**: point at it and hold the trigger to scrub. Coloured ticks mark each driver's lap time.
- **Controllers:** thumbstick left/right scrubs, A/X play/pause, B/Y rewind.
- A timing tower by the line shows the running order with live gaps. Name tags float over the cars; smoke comes off the tyres when they slide.
- **Tyre marks** are laid exactly where the game lays them (rear wheels, all four on AWD cars) and build up as the replay plays; rewind or scrub back and they disappear again.
- **Sound:** each car has the game's own engine and tyre synth (its engine note, gearbox and rev limit from its handling version, gearshift bangs), placed where the car is, so the car nearest your head is loudest. Plays while the replay runs forward; silent when paused, rewinding or scrubbing. The pill at the top of the wrist panel (or the Sound button) mutes it.
- **Telemetry** under each name tag: a steering wheel that turns with the steer input, and GAS, BRK and HB that light when pressed. Tags of cars running close together stack instead of overlapping.
- On a phone or PC: the same with a page slider and buttons, plus **Lines** to draw each driver's line.

## Baking a replay
The cars are posed from the game's own server kernel, so they drive exactly as the runs did (each run's lap time is checked against the board while baking):

    python3 -I tools/server/build_kernel.py        # in the Slideways repo, once
    node tools/bake_replay.mjs /path/to/Slideways runs.json replays/touge.json

`runs.json` holds `{ key, title, runs: [{ name, car, value, ctrl, params, paint? }] }`: the recordings (`runs.recording`, base64) and their `car_tunes` params from Supabase. Keep it out of the repo.

Per car the bake keeps (at 30 Hz) the pose, speed, steer and a flags byte `fl` (1 throttle, 2 brake, 4 handbrake, 8 laying skid marks, 16 straight-line braking skid), the tyre-mark strips (`marks`: x, z, y, time every ~0.9 m) and the engine sound settings (`snd`).

## Car data
Cars come from the Slideways game repo (`daren-stanley/Slideways`), copied by:

    python3 -I tools/sync_cars.py /path/to/Slideways truena ar32 51l80

## Credits
Hachi-Raku model: simplified from "Toyota Corolla AE86 Trueno" by Lexyc16, CC BY 4.0.
AR32-GTR model: simplified from "Low poly Nissan Skyline GT-R VIII (R32)" by W1ZZERZ, CC BY 4.0.
Sil-8T model: simplified from "Nissan Sil80 (NIGHTRIDE.pl)" by Kr8ndall, CC BY 4.0.

## Status and to-do
- v0.2 replay diorama: proof of concept passed on the Quest (29 Nov 2026). Table size 1:180 and the wrist panel are right as they are.
- v0.3 (29 Nov 2026): tyre marks, car sounds and telemetry icons. Re-baked Mountain Pass from the same three board runs (all three still match their board times).
- `lib/sfx.js` is a copy of the game's `src/game/04_sound.js` (engine, gearbox, tyres, bang): re-copy it when the game's sound changes.
- Next: connect to live data (time trial records, Daily Challenge, Pursuit).
