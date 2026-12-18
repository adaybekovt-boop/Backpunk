# Round 4: control, real building, a calmer interface

## 1. You always see and control what people do

- Over every person floats a small status: what they do, coloured by why. Blue means your order, green means Auto-work, amber means a need (eating, sleeping), grey means waiting.
- The squad sidebar and the inspector show the same status, plus the reason ("Your order · holds until done or cancelled", "Auto-work · Food", "Hungry, so eating").
- An order holds until it is done or you cancel it. Nobody leaves an order for camp work. The only things that break into one are:
  - mealtime and real tiredness for orders that have no end, such as Stay or Cook;
  - a carried item is always taken home first.
  If someone starves on your order you get a notice instead.
- **Stay here** (H) parks a person. A left-click on the ground does the same at that spot. **Cancel order** (X) drops it.
- **Auto-work** has one switch per person (inspector, right-click menu) and one for the whole camp (toolbar, Camp sheet). It only ever takes people who have no order from you. With it off, a person eats, sleeps and waits.

Headless check, `node scripts/order-check.js`, also part of `npm test`. It covers 2 days with a creature attack and two mealtimes a day.

| Person | Direction | Steps checked | Steps off their order | Result |
|---|---|---|---|---|
| Maren | bring a gearCase home from 140 m | 1240 | 0 | delivered |
| Tomas | go to a spot and stay | 4801 | 0 | max drift 0.05 m |
| Nadia | cook in the kitchen | 4801 | 0 | stock full for 237 s of it, hunger now 100 |
| Ilya | none, Auto-work off | 4801 | 0 | ate, otherwise waited |

After the cancel, Tomas picked up camp work 3.3 s later.

![order](round4/order.jpg) ![order ru](round4/order-ru.jpg)

## 2. Real building

You pick a piece in the palette, a ghost follows the cursor (green fits, red doesn't, with the reason), you place it and the squad builds it. R rotates, Shift-click places more.

**Houses.** There are six house types. They differ in size, look and cost:

| House | Beds | Cost | Size | Sleep | Morale |
|---|---|---|---|---|---|
| Cot | 1 | 2 wood, 1 plastic | 2.0×1.0 | 1.6× | – |
| Crate den (new) | 2 | 4 wood | 2.5×1.9 | 1.7× | small |
| Sofa corner (new) | 2 | 2 wood, 4 plastic | 2.8×2.0 | 1.8× | most |
| Shelter | 2 | 3 wood, 2 metal | 2.2×1.9 | 2.0× | yes |
| Bunks | 4 | 5 wood, 2 metal, 1 plastic | 2.4×1.2 | 2.2× | yes |
| Dormitory (new) | 8 | 8 wood, 5 metal, 2 plastic | 3.8×2.6 | 2.2× | yes |

**Take down.**
- A plan that isn't built yet is removed at once and every material comes back.
- A built piece (walls included) is marked instead. Someone from the squad takes it apart in half its build time and brings back every material. You can also order one person to do it.
- To take things down, use the "Take down" tool in the palette, Delete, the inspector or the right-click menu. Clicking a marked piece again keeps it.

**Move.** A built piece can be moved anywhere it fits. Moving costs nothing, and it goes up again at the new spot in half its build time.

**Furniture.** Furniture out in the world still goes the old way: carry it home (click it, or right-click), then it gets broken down into materials.

The Complex's own walls belong to the map generator and stay fixed. Every wall you build is yours to place and remove.

![palette](round4/pal.jpg) ![palette ru](round4/pal-ru.jpg)
![take down](round4/rm.jpg) ![take down ru](round4/rm-ru.jpg)

## 3. Interface

- **Toolbar.** Time and speed, stock, the Auto-work switch, then Build, Camp and Help.
- **Squad sidebar on the left.** Each person shows a status and an Auto / Order / Manual badge.
- **One inspector on the right**, for the selected person or building.
- **Sheets that open only when asked:** the build palette (B), Camp (C: Auto-work for everyone, priorities, range, recent events) and Help (?).
- **Right-click menu** for a person, a building, an item, a survivor, a creature or the ground. Right-drag still pans the view.
- **Shortcuts:**

  | Key | Action |
  |---|---|
  | Space | pause |
  | 1 2 3 | speed |
  | B | build |
  | C | camp |
  | H | stay here |
  | X | cancel order |
  | Delete | take down |
  | Tab | next person |
  | R | rotate |
  | M | map |
  | Home | back to camp |
  | Esc | close, deselect, then the menu |
  | ? | help |

- **Removed:** the always-on event feed, the bottom camp panel, the zoom buttons and the six order hotkeys. Orders are buttons in the inspector and the right-click menu.

English and Russian have the same keys. A test checks this.

![menu](round4/ctx.jpg) ![menu ru](round4/ctx-ru.jpg)
![camp](round4/camp.jpg) ![camp ru](round4/camp-ru.jpg)
