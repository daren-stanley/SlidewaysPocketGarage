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
- On a phone or PC: the same with a page slider and buttons, plus **Lines** to draw each driver's line.

## Baking a replay
The cars are posed from the game's own server kernel, so they drive exactly as the runs did (each run's lap time is checked against the board while baking):

    python3 -I tools/server/build_kernel.py        # in the Slideways repo, once
    node tools/bake_replay.mjs /path/to/Slideways runs.json replays/touge.json

`runs.json` holds `{ key, title, runs: [{ name, car, value, ctrl, params, paint? }] }`: the recordings (`runs.recording`, base64) and their `car_tunes` params from Supabase. Keep it out of the repo.

## Car data
Cars come from the Slideways game repo (`daren-stanley/Slideways`), copied by:

    python3 -I tools/sync_cars.py /path/to/Slideways truena ar32 51l80

## Credits
Hachi-Raku model: simplified from "Toyota Corolla AE86 Trueno" by Lexyc16, CC BY 4.0.
AR32-GTR model: simplified from "Low poly Nissan Skyline GT-R VIII (R32)" by W1ZZERZ, CC BY 4.0.
Sil-8T model: simplified from "Nissan Sil80 (NIGHTRIDE.pl)" by Kr8ndall, CC BY 4.0.

## Status and to-do
- v0.2 replay diorama: proof of concept passed on the Quest (29 Nov 2026). Table size 1:180 and the wrist panel are right as they are.
- Next for the replay:
  - Tyre marks on the road where the cars slide (built up as the replay plays, cleared on rewind).
  - Car sounds (engine note per car, tyre squeal when sliding).
  - Live telemetry icons above each car: steer, throttle, brake, handbrake (the bake must also save throttle/brake/handbrake inputs; it only keeps steer now).
