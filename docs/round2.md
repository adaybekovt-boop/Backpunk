# Round 2: look, interface and sound

Screenshots of the main menu and the first minutes of play are in [docs/round2/](round2/). `node scripts/playthrough.js` plays that sequence in a real browser, fails on any console error, and retakes them.

## What changed

| Area | Now |
|---|---|
| Camera | Perspective camera tilted 40° from straight down. The angle is `VIEW.TILT_DEG` in [src/game/config.js](../src/game/config.js). |
| Walls | Cut at 1.45 m (`VIEW.WALL_CUT_HEIGHT`), so rooms read like an open model. Whatever still stands between the camera and a person, creature or the cursor is dissolved in a circle around them. |
| Main menu | New game, Continue (greyed out with "No saved expedition yet" until there is a save), Settings. Esc opens the same menu in play. |
| Saving | Automatic, every 8 seconds and when the menu opens or the tab is hidden; one slot in the browser's localStorage. A lost expedition deletes its save. |
| Top bar | Day and clock, pause and three speeds, morale, people, five resources, back to the squad, map, zoom, sound. Always visible. |
| Bottom panel | Five orders and three structures as large buttons with icon, name, hotkey and cost. A lit button is the selected person's current order; a dashed grey one is unavailable and its tooltip says why. |
| Person card | Name, trait, hunger, tiredness, current activity. The squad row above it shows everyone's two bars and a red mark when someone is hungry or tired. |
| Icons | 57 icons drawn for this game in one style ([src/game/icons.js](../src/game/icons.js)); every resource, order, structure and status uses one. |
| People | Hazmat suits made for this game in Blender (hood, mask, filters, tape, gloves, boots, backpacks, tanks, lamps), about 15,000 triangles each, with clips idle, run, carry, work, plant-flag, plus sit, rest and defend. Six variants differ in suit tint, size and kit. Survivors sit hugging their knees beside a chem-light. |
| Creature | A tall, starved, wire-limbed figure, also made in Blender, with idle, stalk and attack clips. |
| Grade | Olive-yellow tint and denser haze toward the edge of the view, to match the reference frames; the whole-map view stays clear. |
| Sound | Tube hum, room tone, distant noises, footsteps per floor type, campfire, interface clicks, creature cues. Four volume sliders in Settings. |

## Controls

| Action | Input |
|---|---|
| Select a person | Click them, click their chip, or Tab |
| Send the selected person | Click a spot, an item, a survivor or a creature |
| Orders | Q scavenge, E food run, R rescue, T rest, F defend |
| Build | Z barricade, X shelter, C jammer |
| Move the view | Two fingers on the trackpad, W A S D, or right-drag |
| Zoom | Pinch, mouse wheel, + and − |
| Back to the squad | H, or the tent button |
| Whole map | M |
| Pause, speed | Space, 1 2 3 |
| Menu | Esc |

## Frame rate

Measured with `node scripts/fps.js` on this MacBook Pro (Apple M5 Pro, 24 GB) in Brave on Metal, at 1512 × 945 with pixel ratio 2 (3024 × 1890 pixels, the built-in display's default), seed `threshold`, camp set up and three people out scavenging. Each view ran for 6 seconds.

| View | Display-limited | Limit removed (`--uncapped`) | Draw calls | Triangles |
|---|---|---|---|---|
| Camp close-up | 60 | 141 | 235 | 0.57 M |
| Normal play zoom | 60 | 151 | 423 | 1.03 M |
| Whole map | 60 | 93 | 3,561 | 9.3 M |

The display-limited column is what you see on the MacBook's display (60 Hz in this browser); the worst 1 % of frames took 16.8 ms in every view, so no frame was dropped. The other column shows the headroom. The whole-map view is the heaviest because it draws every room at once; it is only used for a glance at the map. The numbers come from a browser without a visible window. They were not measured on battery or with other apps loading the GPU.

## What was cut to keep it smooth

- **No real-time lights or shadows.** Lamp light and its soft shadows are baked once per world into a light map on the GPU. The campfire is the only moving light and is computed in the material, without a shadow map.
- **No ceilings in play.** With the walls cut, ceilings, door lintels and ceiling lamps are not drawn; wall lamps are lowered to sit on the cut walls.
- **1K textures.** Every Poly Haven texture and model is the 1K version, not 2K or 4K.
- **One post-processing chain.** Bloom at half resolution, tone mapping, colour grade, vignette and grain share one final pass. There is no ambient-occlusion pass, depth of field or volumetric fog; haze is a distance and height term in the material.
- **Pixel ratio capped at 2.** Settings offer Medium (1.5) and Low (1) for slower machines, and bloom and grain can be turned off.
- **Fog of war is one small texture** read by every material, not geometry.
- **Items are instanced per kind**, so a room of 20 desks is one draw per material.
- **People share one model and four materials.** Each person is one skinned mesh with 17 bones; kit pieces are switched on per variant, not separate models. Textures are baked into the model at 1K.

## Not done, or not verified

- **Nobody has listened to the sound.** The files were checked with earshot's own listening models and level meters, and the mix was measured (menu about −35 dBFS, play peaks near −10 dBFS). Whether it feels quiet and unsettling needs your ears. Carpet footsteps and the short interface clicks scored weakest; details are in [CREDITS.md](../CREDITS.md) and the sound section of the hand-over.
- **Safari and Firefox were not tested.** Everything was run in Brave. The sound files are Ogg Vorbis.
- **Building spots are still chosen automatically**, as in round 1. Neighbouring structures can overlap, because the new models are wider than the old placeholders.
- **No screen recording.** There is no ffmpeg on this machine; the screenshots cover the same sequence.
