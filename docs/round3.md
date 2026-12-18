# Round 3: what changed and where to tune it

All numbers below live in `src/game/config.js` unless noted. Text lives in `src/game/i18n.js` (EN and RU).

## Performance

- The game decides its own frame rate: 60 FPS while playing, 30 FPS when paused or sitting in the menu with no input. It used to draw on every display refresh, which is 120 Hz on a ProMotion Mac (`FPS_PLAY` / `FPS_STILL` in `src/game/app.js`).
- Fire shadows are computed once per fire into a small visibility map instead of per pixel per frame (`src/render/lighting.js`).
- Backdrop blur is removed from the UI panels. On Retina screens (pixel ratio ≥ 1.75), MSAA uses 2 samples instead of 4.
- Measure on your Mac (Chrome or Brave):

```bash
git worktree add ../backpunk-r2 b94cd2b
```

```bash
node scripts/perf-compare.js --before=../backpunk-r2
```

This writes FPS, GPU % and CPU % for both builds in three views, plus side-by-side screenshots, to `docs/round3/perf/`.

## Self-managing squad

People pick up food, building, salvage, haul and explore work by themselves, then eat at meals and rest when tired. The camp panel sets priorities per work type (off, low, normal or high), offers presets (Balanced, Food first, Building first) and a range (Near 30 m, Wide 60 m, Any). Person orders are food trip (E), search (Q), rescue (R), rest (T), defend (F) and back to camp work (G).

- Trips longer than `CAMP_RADIUS*2` only start when the person is fresh (tiredness < 50 and hunger < 50).
- In alert mode (a warning is up or a creature is out), people only build and salvage near camp.
- When nothing is left in range, one person scouts beyond it.

## Buildings (B, then click to place; R rotates, Shift keeps placing, right-click cancels)

`BUILDINGS` in config.js. They go within `CAMP_RADIUS` (11 m) of the fire, and the squad builds them.

| Building | Cost | Effect |
|---|---|---|
| Barricade | 2 wood | Wall, 90 HP |
| Crate wall | 3 wood, 1 metal | Wall, 160 HP |
| Locker wall | 3 metal, 1 parts | Wall, 260 HP |
| Cot | 2 wood, 1 plastic | 1 bed, sleep 1.6× faster |
| Shelter | 3 wood, 2 metal | 2 beds, 2.0×, morale |
| Bunks | 5 wood, 2 metal, 1 plastic | 4 beds, 2.2×, morale |
| Workbench | 3 wood, 1 metal | Dismantling about 2× faster, +1 of the main material |
| Pantry | 2 wood, 2 plastic | +15 food storage |
| Kitchen | 3 wood, 2 metal, 1 parts | A cook makes about 6 rations per worked day (+15% per Hands level). Meals fill more (80 instead of 70), small morale boost. More than one allowed |
| Lamp | 1 metal, 1 parts | 5 m of light: full work pace, slows creatures |
| Noise jammer | 2 metal, 2 parts | Slows and hurts creatures within 9.5 m |
| Radio post | 2 metal, 3 parts | Clear radio at any distance; only one allowed |

## Skills

`SKILLS`, `SKILL_EFFECT`, `SKILL_MAX` (3), and `XP_PER_LEVEL = 90 + 60·level`. Each level gives one point, spent on the person card.

- Hands: +15% work speed per level.
- Back: +12% speed while carrying per level.
- Eyes: a third less darkness slowdown per level, and +2 m of sight.
- Nerve: 25% less morale loss per level. At level 1 the person keeps working near a creature.

## Creatures

`CREATURE`:

- The first attack comes 2.5 to 3.5 days after the camp is founded, then one every 3.5 to 5 days.
- Each attack is preceded by sounds and a radio warning about 90 in-game minutes ahead.
- The creature gives up after 75 s if it cannot reach the fire.
- It has 48 HP, plus 14 HP for each earlier attack.
- In a 15-day hands-off run that is 3 to 4 attacks.

## Food

`FOOD`:

- Meals are at 07:00 and 19:00, which comes to about one ration per person per day.
- Storage holds 10, plus 15 per pantry.
- The top bar shows `rations/cap` and "≈N days".
- Food trips (E) bring back crates from far rooms, but take people away from camp.

## Kitchen

`kitchen` in `BUILDINGS` (`cook: 6` rations per in-game day of work) and `FOOD.COOK_SHIFT` (60 s).

- Each kitchen takes one cook. Cooking counts as Food work: people take it on their own when Food is on, and it usually beats walking off for crates. An auto cook re-checks the camp's needs after each 60-second shift.
- A cook stops to eat, sleep, when the stock is full, or at shift end. Ordered cooks stay until tired or hungry.
- To send someone by hand, select the person, click the kitchen, then press "Send … to cook". This takes over from an auto cook.
- Status shows on a chip above every kitchen, on hover, and in the kitchen panel: Cooking · name, name is on the way, No cook, or Idle · stock full. The burner under the pot glows while someone cooks. The low-food hint tells you when a kitchen has no cook.
- Old saves drop any grow beds and stoves.

Hands-off run on echo-91 (`node scripts/handsoff.js`; it places a kitchen once affordable and touches nothing else):

seed echo-91, 1 kitchen(s) wanted, placed on day 0.45
| Day | People | Rations | Morale | Cooked so far | Attacks | Starving | Kitchens |
|---|---|---|---|---|---|---|---|
| 1 | 5 | 7/10 | 100 | 1 | 0 | 0 | cooking |
| 2 | 5 | 7/10 | 100 | 3 | 0 | 0 | cooking |
| 3 | 5 | 7/10 | 100 | 7 | 0 | 0 | cooking |
| 4 | 5 | 9/10 | 100 | 11 | 1 | 0 | cooking |
| 5 | 5 | 8/10 | 100 | 14 | 1 | 0 | cooking |
| 6 | 5 | 8/10 | 100 | 19 | 1 | 0 | cooking |
| 7 | 5 | 9/10 | 100 | 25 | 1 | 0 | cooking |
| 8 | 5 | 8/10 | 100 | 30 | 2 | 0 | cooking |
| 9 | 5 | 6/10 | 100 | 34 | 2 | 0 | cooking |
| 10 | 5 | 8/10 | 100 | 41 | 2 | 0 | cooking |
| 11 | 5 | 10/10 | 100 | 44 | 2 | 0 | full |
| 12 | 5 | 9/10 | 99 | 47 | 3 | 0 | cooking |
| 13 | 5 | 9/10 | 99 | 49 | 3 | 0 | coming |
| 14 | 5 | 8/10 | 100 | 52 | 3 | 0 | cooking |
SURVIVED 14 days

The same run with no kitchen (`--kitchens=0`): game over on day 8.7, morale hit 0 with all 5 starving. The tests now include a 14-day echo-91 run with a kitchen.

## Radio

`RADIO`: people more than 28 m (by route) from the fire report by radio. Each report plays muttering and static (made with earshot, `assets/audio/radio_*.ogg`), shows a subtitle and a toast. Past 80 m without a radio post, the subtitle is garbled and the static gets louder.

## Languages

English and Russian, switched from the menu. The choice is stored in `localStorage['backpunk.lang']`, and the default follows the browser language.

## Cloudflare Pages

Build command `npm run build`, output folder `dist`. The README has the details.

## Screenshots

- Build menu: `docs/round3/build-menu.jpg`, `docs/round3/build-menu-ru.jpg`
- Radio notification: `docs/round3/radio-notification.jpg`, `docs/round3/radio-notification-ru.jpg`
- Kitchen with its cook: `docs/round3/kitchen.jpg`, `docs/round3/kitchen-ru.jpg`. A second kitchen with no cook, and the Send button: `docs/round3/kitchen-send.jpg`

## Perf measured in the cloud container (software GPU, not your Mac)

`docs/round3/perf-container/`. SwiftShader renders at about 1–2 FPS, so the absolute numbers mean nothing. What does carry over: the game now asks for at most 60 draws a second while playing and 29 when paused (it was 58 when paused), and the side-by-side views look the same.
