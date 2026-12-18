// Every word the player reads, in English and Russian. t(key, params) looks a key up in the current
// language (English when a key is missing), fills {param}s and picks plural forms written {n|one|few|many}
// (English uses the first two). Names, items, buildings and areas in params are translated too.
// The choice is kept in localStorage.

const LANG_KEY = 'backpunk.lang'
export const LANGS = ['en', 'ru']

const EN = {
  // Resources
  'res.rations': 'Food', 'res.wood': 'Wood', 'res.metal': 'Metal', 'res.plastic': 'Plastic', 'res.parts': 'Parts',
  'res.rations.tip': 'Rations in stock. Everyone eats about one a day, at breakfast or supper. A pantry holds more.',
  'res.wood.tip': 'From furniture. Walls, beds, benches.',
  'res.metal.tip': 'From furniture and equipment. Most buildings need some.',
  'res.plastic.tip': 'From plastic blocks and gear. Beds and the pantry.',
  'res.parts.tip': 'From equipment. Lamps, jammers, the radio post.',
  'food.days': '≈{n} {n|day|days}', 'food.less': 'under a day',

  // Top bar
  'ui.menu': 'Menu', 'ui.menu.tip': 'Pause and open the menu.',
  'ui.day': 'Day {n}', 'ui.time': 'Time', 'ui.time.tip': 'One day lasts four minutes at normal speed.',
  'ui.pause': 'Pause', 'ui.pause.tip': 'Stop time. You can still look around and give orders.',
  'ui.speed1': 'Normal speed', 'ui.speed2': 'Fast', 'ui.speed2.tip': 'Twice as fast.', 'ui.speed4': 'Very fast', 'ui.speed4.tip': 'Four times as fast.',
  'ui.morale': 'Morale', 'ui.morale.tip': 'Rises by the fire and in good shelter. Falls with hunger, exhaustion and creatures. At zero the expedition is lost.',
  'ui.people': 'People', 'ui.people.tip': 'Everyone in the squad. Rescue survivors to grow it.',
  'ui.food.tip': 'Rations in stock / room in the stock. The second line says how long it lasts.',
  'ui.home': 'Back to camp', 'ui.home.tip': 'Centre the view on the camp.',
  'ui.map': 'Map', 'ui.map.tip': 'See the whole Complex from above.',
  'ui.zoomOut': 'Zoom out', 'ui.zoomIn': 'Zoom in', 'ui.zoom.tip': 'Or pinch on the trackpad.',
  'ui.sound': 'Sound', 'ui.sound.tip': 'Turn all sound on or off.',

  // Person card
  'card.empty': 'Click a person to select them.',
  'card.find': 'Find', 'card.find.tip': 'Centre the view on {who}.',
  'card.hunger': 'Hunger', 'card.hunger.tip': 'People eat at breakfast and supper, or when very hungry. Starving people lose morale.',
  'card.tired': 'Tiredness', 'card.tired.tip': 'Grows with work and walking. People sleep in beds or by the fire when they need to.',
  'card.auto': 'Camp work', 'card.auto.tip': 'Picks up whatever the camp needs most.',
  'card.order': 'On an order', 'card.order.tip': 'Busy with your order. Back to camp work when it is done.',
  'card.level': 'Level {n}', 'card.points': '{n} {n|point|points} to spend',
  'card.xp.tip': 'Experience from work, carrying, trips and fights. Each level gives a point for a skill.',
  'card.orders': 'Orders for {who}',
  'hunger.0': 'Fed', 'hunger.1': 'Peckish', 'hunger.2': 'Hungry', 'hunger.3': 'Starving',
  'tired.0': 'Rested', 'tired.1': 'Weary', 'tired.2': 'Tired', 'tired.3': 'Exhausted',

  // Skills
  'skill.work': 'Hands', 'skill.work.tip': 'Builds and breaks down {n}% faster.',
  'skill.carry': 'Back', 'skill.carry.tip': 'Walks {n}% faster with a load.',
  'skill.dark': 'Eyes', 'skill.dark.tip': 'Slowed {n}% less in the dark, away from fire and lamps.',
  'skill.nerve': 'Nerve', 'skill.nerve.tip': 'Loses {n}% less morale and fights harder. With any nerve, stands up to creatures.',
  'skill.add': 'Spend a point on {skill}',

  // Orders
  'order.food': 'Food trip', 'order.food.tip': 'Go for the known food crate that pays best for the walk, however far. With none known, search for one.',
  'order.search': 'Search', 'order.search.tip': 'Walk into unexplored rooms far out, look around and report by radio.',
  'order.rescue': 'Rescue', 'order.rescue.tip': 'Bring in the nearest survivor you know about.',
  'order.rest': 'Rest', 'order.rest.tip': 'Drop everything and sleep until rested.',
  'order.defend': 'Defend', 'order.defend.tip': 'Go and fight the creature.',
  'order.auto': 'Camp work', 'order.auto.tip': 'Drop the order and go back to whatever the camp needs.',
  'order.why.select': 'Select a person first.',
  'order.why.carrying': '{who} is carrying something. It goes to the stash first.',
  'order.why.noFood': 'The food stock is full.',
  'order.why.noRooms': 'Everything reachable has been explored.',
  'order.why.noSurvivor': 'Nobody is known to be out there. Search, or build a radio post.',
  'order.why.noCreature': 'No creature near.',
  'order.why.auto': 'Already on camp work.',
  'order.click': 'Click the world to send {who}: a spot, an item, a survivor or a creature.',

  // Camp panel
  'camp.title': 'Camp', 'camp.priorities': 'Priorities', 'camp.range': 'Range',
  'camp.priorities.tip': 'What the squad does first when nobody gives orders. Click a level: off, low, normal, high.',
  'camp.range.tip': 'How far people walk for work on their own. Longer trips are orders. Short of food, they go as far as it takes.',
  'camp.now': 'Now', 'camp.stash': 'Stash: {n}',
  'camp.stash.tip': 'Things carried home, waiting to be broken down into materials.',
  'camp.nothing': 'Nothing left within range. Widen it, or send someone further.',
  'work.food': 'Food', 'work.food.tip': 'Fetch rations and food from fridges and kitchens.',
  'work.build': 'Build', 'work.build.tip': 'Put up the buildings you place.',
  'work.salvage': 'Salvage', 'work.salvage.tip': 'Break down what is in the stash into materials.',
  'work.haul': 'Haul', 'work.haul.tip': 'Carry furniture and gear home for materials. Slows down by itself when stock is high.',
  'work.explore': 'Explore', 'work.explore.tip': 'Look into the next unexplored rooms nearby.',
  'level.0': 'Off', 'level.1': 'Low', 'level.2': 'Normal', 'level.3': 'High',
  'preset.balanced': 'Balanced', 'preset.food': 'Food first', 'preset.build': 'Building first',
  'preset.balanced.tip': 'Everything at normal; exploring low.',
  'preset.food.tip': 'Food high, everything else low.',
  'preset.build.tip': 'Building and salvage high, food low, no exploring.',
  'range.near': 'Near', 'range.wide': 'Wide', 'range.any': 'Any',
  'range.near.tip': 'Up to {n} m from the fire.', 'range.wide.tip': 'Up to {n} m from the fire.', 'range.any.tip': 'As far as anything is known.',

  // Activities (card line and camp summary)
  'act.idle': 'Idle by the fire', 'act.hide': 'Hiding by the fire', 'act.setup': 'Setting up camp',
  'act.haul': 'Hauling', 'act.food': 'Fetching food', 'act.salvage': 'Breaking down', 'act.build': 'Building',
  'act.explore': 'Exploring', 'act.search': 'Searching', 'act.rescue': 'Rescuing', 'act.rest': 'Sleeping',
  'act.eat': 'Eating', 'act.cook': 'Cooking', 'act.defend': 'Fighting', 'act.move': 'Moving',
  'act.d.haul': 'Going for {item}', 'act.d.carry': 'Carrying {item} home', 'act.d.salvage': 'Breaking down {item}', 'act.d.cook': 'Cooking in the kitchen', 'act.d.toKitchen': 'Going to the kitchen',
  'act.d.build': 'Building: {kind}', 'act.d.explore': 'Exploring: {area}', 'act.d.search': 'Searching far out',
  'act.d.rescue': 'Going for {name}', 'act.d.rescueBack': 'Bringing {name} home', 'act.d.rest': 'Sleeping',
  'act.d.restBed': 'Sleeping in a bed', 'act.d.eat': 'Eating', 'act.d.defend': 'Fighting the creature',
  'act.d.move': 'Moving', 'act.d.idle': 'Resting by the fire', 'act.d.hide': 'Hiding by the fire',
  'act.d.flag': 'Planting the flag', 'act.d.fire': 'Lighting the fire', 'act.d.toCamp': 'Running to camp',
  'act.far': 'far · radio',

  // Building
  'build.open': 'Build', 'build.open.tip': 'Choose something to build, then place it near the fire.',
  'build.title': 'Build', 'build.place': 'Click to place · R rotate · Shift-click place more · Esc cancel',
  'build.unique': 'Only one', 'build.hp': '{n} strength',
  'build.remove': 'Remove', 'build.remove.tip': 'Take it down. Unbuilt: all materials back. Built: half back.',
  'build.progress': 'Being built {n}%', 'build.waiting': 'Waiting for a builder', 'build.done': 'Built',
  'cat.defense': 'Defence', 'cat.rest': 'Shelter', 'cat.work': 'Work', 'cat.food': 'Food', 'cat.light': 'Signal & light',
  'b.wall': 'Barricade', 'b.wall.desc': 'Cheap wall. The creature has to tear through it first. Can stand in a doorway.',
  'b.cratewall': 'Crate wall', 'b.cratewall.desc': 'Stronger wall of packed crates. Can stand in a doorway.',
  'b.scrapwall': 'Locker wall', 'b.scrapwall.desc': 'The strongest wall: steel lockers and scrap. Can stand in a doorway.',
  'b.cot': 'Cot', 'b.cot.desc': 'A bed for one. Sleep is {n}× faster than by the fire.',
  'b.den': 'Crate den', 'b.den.desc': 'Two beds behind a wall of crates. Cheap, wood only. Sleep {n}× faster.',
  'b.lounge': 'Sofa corner', 'b.lounge.desc': 'Two places on a sofa and an armchair. Sleep {n}× faster. Lifts morale the most.',
  'b.dorm': 'Dormitory', 'b.dorm.desc': 'Eight beds on two bunk beds. Sleep {n}× faster. Lifts morale.',
  'b.house': 'Shelter', 'b.house.desc': 'Two beds under a roof. Sleep {n}× faster. Lifts morale.',
  'b.bunks': 'Bunks', 'b.bunks.desc': 'Four beds. Sleep {n}× faster. Lifts morale.',
  'b.bench': 'Workbench', 'b.bench.desc': 'Breaking down is about twice as fast and gives one more of the main material.',
  'b.pantry': 'Pantry', 'b.pantry.desc': 'The stock holds {n} more rations.',
  'b.kitchen': 'Kitchen', 'b.kitchen.desc': 'One cook makes about {n} rations a day, more with better Hands. Hot meals keep people full longer and lift morale a little.',
  'kitchen.cooking': 'Cooking · {who}', 'kitchen.coming': '{who} is on the way', 'kitchen.noCook': 'No cook', 'kitchen.full': 'Idle · stock full', 'kitchen.building': 'Being built',
  'kitchen.rate': '≈{n} {n|ration|rations} a day', 'kitchen.send': 'Send {who} to cook', 'kitchen.send.tip': 'Cook here until tired or hungry, then back to camp work.',
  'kitchen.take': 'Takes over from {who}.', 'kitchen.hint': 'Someone picks this up when food work is on. Select a person to send them.',
  'b.lamp': 'Lamp', 'b.lamp.desc': 'Lights {n} m around it: people work at full pace and creatures slow down.',
  'b.jammer': 'Noise jammer', 'b.jammer.desc': 'Slows and hurts creatures within {n} m.',
  'b.radio': 'Radio post', 'b.radio.desc': 'Clear contact at any distance. Picks up calls from survivors nobody has found.',
  'reason.notYet': 'Make camp first.', 'reason.unique': 'There is one already.', 'reason.cost': 'Not enough materials.',
  'reason.far': 'Too far from the fire.', 'reason.wall': 'Blocked by a wall.', 'reason.door': 'Would block a doorway.',
  'reason.fire': 'Too close to the fire.', 'reason.blocked': 'Something is in the way.',

  // Log (event feed)
  'log.entered': 'The squad has entered the Complex.',
  'log.moving': 'Heading for a camp site in the {area}.',
  'log.founded': 'Camp made. {rations} rations unpacked.',
  'log.survivorFound': '{who} has found {name}.',
  'log.food': '{who} brings {n} {n|ration|rations}.',
  'log.foodFull': '{who} brings {n} {n|ration|rations}; the stock is full.',
  'log.stashed': '{who} brings home a {item}.',
  'log.dismantled': '{who} breaks down a {item}.',
  'log.built': '{who} finishes the {kind}.',
  'log.rescued': '{name} joins the squad.',
  'log.meal': 'Meal: {n} {n|ration|rations} eaten.',
  'log.mealShort': 'Meal: only {n} of {need} rations.',
  'log.mealNone': 'Meal time, and nothing to eat.',
  'log.foodOut': 'The food is gone.',
  'log.levelUp': '{who} is getting better at this.',
  'log.warning': 'Something big is moving out there.',
  'log.creature': 'A creature is coming for the camp.',
  'log.repelled': 'The creature is driven off.',
  'log.creatureLeft': 'The creature gives up and leaves.',
  'log.destroyed': 'The {kind} is torn down.',
  'log.radioCall': 'Radio: {name} is calling for help.',
  'log.gameover': 'The squad gives up.',

  // Notifications
  'note.survivorFound': 'New survivor found: {name}',
  'note.foodFound': '{who} found food: {n} {n|ration|rations}',
  'note.rescued': '{name} is on the way to camp with {who}',
  'note.levelUp': '{who} can learn a skill',
  'note.foodOut': 'Out of food',
  'note.creature': 'Creature attack',
  'note.repelled': 'Creature driven off',
  'note.warning': '{who} hears something big out there',
  'note.warningCamp': 'Something is coming. People stay close to camp.',
  'note.radioPost': 'Radio post on air',
  'note.radioCall': 'Radio call from {name}',
  'note.searchFood': '{who} found food: {n} {n|crate|crates} out there',
  'note.radio': 'Radio · {who}', 'note.weak': 'weak signal',

  // Radio lines (subtitles)
  'radio.far': 'Out of sight of the fire now. Keep the line open.',
  'radio.outFood': 'Going for the food. Long walk.',
  'radio.outSearch': 'Going in. I\'ll call what I find.',
  'radio.outRescue': 'Heading for {name}. Hold on.',
  'radio.foundFood': 'Food here. {n} {n|ration|rations}. Bringing it.',
  'radio.gotItem': 'Got the {item}. Coming back.',
  'radio.foundSurvivor': 'Someone\'s here. Alive. Says the name is {name}.',
  'radio.rescued': 'Got {name}. We\'re coming home.',
  'radio.returning': 'Turning back.',
  'radio.hungry': 'Running on empty out here.',
  'radio.tired': 'Need to sit down soon.',
  'radio.creatureNear': 'Hear that? Something heavy. Moving your way.',
  'radio.searchFood': 'Found food out here. {n} {n|crate|crates}. Marking it.',
  'radio.searchDone': 'Nothing more this way. Coming back.',
  'radio.call': '…anyone? …{name}… still here… please…',

  // Hover tooltips in the world
  'tip.site': 'Camp site {n}', 'tip.site.body': '{area}, about {d} m from the squad.', 'tip.site.hint': 'Click to make camp here',
  'tip.select': 'Click to select', 'tip.creature': 'Creature', 'tip.creature.body': 'Tears down walls and frightens the camp.',
  'tip.creature.hint': 'Click to send {who} to fight it', 'tip.survivor': 'Survivor: {name}',
  'tip.survivor.hint': 'Click to send {who} to bring them in', 'tip.item.hint': 'Click to send {who} to carry it home',
  'tip.building.hint': 'Click for details',

  // Objective banner
  'obj.choose': 'Choose a room for the camp: click one of the marked sites.',
  'obj.founding': 'The squad is running to the site to plant the flag and light a fire.',
  'obj.creature': 'A creature is at the camp. Brave people fight it; walls and jammers help.',
  'obj.warning': 'Something is coming. People are staying close to camp.',
  'obj.build': 'The squad works by itself. Press B to build: a kitchen first.',
  'obj.food': 'Food is running low. Set "Food first", send someone on a food trip, or build a kitchen.',
  'obj.foodNoCook': 'Food is running low and a kitchen has no cook. Click it to send someone.',
  'obj.foodKitchen': 'Food is running low. Set "Food first", send someone on a food trip, or build a second kitchen.',

  // Menu and settings
  'menu.resume': 'Resume', 'menu.resume.sub': 'Back to the expedition',
  'menu.continue': 'Continue', 'menu.new': 'New game', 'menu.new.sub': 'Enter a new part of the Complex',
  'menu.new.subPause': 'Abandon this expedition and enter a new Complex',
  'menu.settings': 'Settings', 'menu.settings.sub': 'Language, sound, graphics, controls',
  'menu.save': 'Day {day} · {time} · {n} {n|person|people}', 'menu.noSave': 'No saved expedition yet',
  'menu.sub.over': 'Expedition lost', 'menu.sub.pause': 'Paused', 'menu.sub.boot': 'The Complex',
  'menu.foot.pause': 'Progress is saved automatically.',
  'menu.foot.boot': 'Lead five people in hazmat suits. Make camp, keep them fed and together; they will do the rest.',
  'menu.over': 'The expedition lasted until day {day}, {time}. {items} things carried home, {built} buildings, {n} {n|person|people} at the end.',
  'set.language': 'Language', 'set.sound': 'Sound', 'set.overall': 'Overall', 'set.ambience': 'Ambience', 'set.effects': 'Effects', 'set.interface': 'Interface',
  'set.graphics': 'Graphics', 'set.resolution': 'Resolution', 'set.low': 'Low', 'set.medium': 'Medium', 'set.full': 'Full',
  'set.bloom': 'Light glow', 'set.grain': 'Film grain', 'set.fpsCap': 'Frame rate', 'set.fps': 'FPS counter', 'set.off': 'Off', 'set.on': 'On',
  'set.controls': 'Controls', 'set.done': 'Done',
  'keys.click': 'Select a person, or send them to a spot, item, survivor or creature',
  'keys.pan': 'Move the view (or W A S D, or right-drag)', 'keys.zoom': 'Zoom (or + and −, or the mouse wheel)',
  'keys.home': 'Back to camp', 'keys.tab': 'Next person', 'keys.build': 'Build · R rotate · Esc cancel',
  'keys.orders': 'Orders: Q search · E food trip · F defend · T rest · G camp work',
  'keys.space': 'Pause · 1 2 3 speed · M map',
  'kbd.click': 'Click', 'kbd.pan': 'Two fingers', 'kbd.zoom': 'Pinch',
  'title.doc': 'Backpunk · The Complex',

  // Areas
  'area.chamber': 'chamber', 'area.red': 'red hall', 'area.common': 'common room', 'area.gallery': 'gallery',
  'area.classroom': 'classroom', 'area.showroom': 'showroom', 'area.pool': 'pool hall', 'area.playroom': 'playroom',
  'area.speaker': 'speaker hall', 'area.residence': 'residence', 'area.household': 'household',

  // Items
  'item.chair': 'chair', 'item.table': 'table', 'item.desk': 'desk', 'item.bench': 'bench', 'item.sofa': 'sofa', 'item.lounge': 'lounge sofa',
  'item.armchair': 'armchair', 'item.coffee': 'coffee table', 'item.bed': 'bed', 'item.bunk': 'bunk bed', 'item.cabinet': 'cabinet',
  'item.shelf': 'shelf', 'item.locker': 'locker', 'item.rack': 'storage rack', 'item.kitchen': 'kitchen counter', 'item.dining': 'dining set',
  'item.pupil': 'school desk', 'item.teacher': 'teacher\'s desk', 'item.board': 'chalkboard', 'item.landscape': 'framed print',
  'item.plinth': 'display plinth', 'item.block': 'plastic block', 'item.rations': 'ration crate', 'item.gearCase': 'gear case',
  'item.camera': 'camera rig', 'item.cylinder': 'metal cylinder', 'item.speaker': 'speaker stack', 'item.tripod': 'tripod lamp',
  'item.television': 'CRT monitor', 'item.fridge': 'fridge',

  // Traits
  'trait.Steady': 'Steady', 'trait.Brisk': 'Brisk', 'trait.Resourceful': 'Resourceful', 'trait.Stalwart': 'Stalwart', 'trait.Observant': 'Observant',
  'trait.Quiet': 'Quiet', 'trait.Handy': 'Handy', 'trait.Scout': 'Scout', 'trait.Resilient': 'Resilient', 'trait.Watchful': 'Watchful',
  'trait.Practical': 'Practical', 'trait.Enduring': 'Enduring', 'trait.Nimble': 'Nimble', 'trait.Calm': 'Calm', 'trait.Sharp': 'Sharp',
  'trait.Sturdy': 'Sturdy', 'trait.Crafty': 'Crafty',
  'traitDesc.morale': 'Keeps calm: loses {n}% less morale', 'traitDesc.speed': 'Quick on their feet: {n}% faster',
  'traitDesc.work': 'Quick hands: works {n}% faster', 'traitDesc.fatigue': 'Tires {n}% slower', 'traitDesc.sight': 'Keen eyes: sees {n} m further'
}

const RU = {
  'res.rations': 'Еда', 'res.wood': 'Дерево', 'res.metal': 'Металл', 'res.plastic': 'Пластик', 'res.parts': 'Детали',
  'res.rations.tip': 'Пайки на складе. Каждый съедает примерно один в день, за завтраком или ужином. Кладовая вмещает больше.',
  'res.wood.tip': 'Из мебели. Стены, кровати, верстак.',
  'res.metal.tip': 'Из мебели и техники. Нужен почти для всех построек.',
  'res.plastic.tip': 'Из пластиковых блоков и техники. Кровати и кладовая.',
  'res.parts.tip': 'Из техники. Лампы, глушилки, радиоточка.',
  'food.days': '≈{n} {n|день|дня|дней}', 'food.less': 'меньше дня',

  'ui.menu': 'Меню', 'ui.menu.tip': 'Пауза и меню.',
  'ui.day': 'День {n}', 'ui.time': 'Время', 'ui.time.tip': 'Сутки длятся четыре минуты на обычной скорости.',
  'ui.pause': 'Пауза', 'ui.pause.tip': 'Остановить время. Осматриваться и отдавать приказы можно.',
  'ui.speed1': 'Обычная скорость', 'ui.speed2': 'Быстро', 'ui.speed2.tip': 'Вдвое быстрее.', 'ui.speed4': 'Очень быстро', 'ui.speed4.tip': 'В четыре раза быстрее.',
  'ui.morale': 'Дух', 'ui.morale.tip': 'Растёт у костра и в хорошем укрытии. Падает от голода, усталости и тварей. На нуле экспедиция проиграна.',
  'ui.people': 'Люди', 'ui.people.tip': 'Весь отряд. Спасайте выживших, чтобы он рос.',
  'ui.food.tip': 'Пайков на складе / вместимость склада. Ниже — на сколько хватит.',
  'ui.home': 'К лагерю', 'ui.home.tip': 'Показать лагерь.',
  'ui.map': 'Карта', 'ui.map.tip': 'Весь Комплекс сверху.',
  'ui.zoomOut': 'Отдалить', 'ui.zoomIn': 'Приблизить', 'ui.zoom.tip': 'Или щипком на трекпаде.',
  'ui.sound': 'Звук', 'ui.sound.tip': 'Включить или выключить весь звук.',

  'card.empty': 'Нажмите на человека, чтобы выбрать.',
  'card.find': 'Найти', 'card.find.tip': 'Показать: {who}.',
  'card.hunger': 'Голод', 'card.hunger.tip': 'Едят за завтраком и ужином или когда очень голодны. Голодающие теряют дух.',
  'card.tired': 'Усталость', 'card.tired.tip': 'Растёт от работы и ходьбы. Спят в кроватях или у костра, когда нужно.',
  'card.auto': 'Работа лагеря', 'card.auto.tip': 'Берётся за то, что лагерю нужнее всего.',
  'card.order': 'По приказу', 'card.order.tip': 'Выполняет ваш приказ. Потом вернётся к работе лагеря.',
  'card.level': 'Уровень {n}', 'card.points': '{n} {n|очко|очка|очков} навыков',
  'card.xp.tip': 'Опыт за работу, переноску, вылазки и драки. Каждый уровень даёт очко навыка.',
  'card.orders': 'Приказы: {who}',
  'hunger.0': 'Сыт', 'hunger.1': 'Не прочь поесть', 'hunger.2': 'Голоден', 'hunger.3': 'Голодает',
  'tired.0': 'Бодр', 'tired.1': 'Подустал', 'tired.2': 'Устал', 'tired.3': 'Без сил',

  'skill.work': 'Руки', 'skill.work.tip': 'Строит и разбирает на {n}% быстрее.',
  'skill.carry': 'Спина', 'skill.carry.tip': 'С грузом идёт на {n}% быстрее.',
  'skill.dark': 'Глаза', 'skill.dark.tip': 'В темноте, вдали от огня и ламп, замедляется на {n}% меньше.',
  'skill.nerve': 'Нервы', 'skill.nerve.tip': 'Теряет на {n}% меньше духа и сильнее дерётся. С любыми нервами встаёт против тварей.',
  'skill.add': 'Вложить очко: {skill}',

  'order.food': 'Еда', 'order.food.tip': 'Сходить к известному ящику с едой, выгодному по пути, как бы далеко он ни был. Если таких нет — искать.',
  'order.search': 'Поиск', 'order.search.tip': 'Уйти в неизведанные комнаты подальше, осмотреться и доложить по рации.',
  'order.rescue': 'Спасти', 'order.rescue.tip': 'Привести ближайшего известного выжившего.',
  'order.rest': 'Отдых', 'order.rest.tip': 'Бросить всё и спать, пока не отдохнёт.',
  'order.defend': 'Защита', 'order.defend.tip': 'Идти драться с тварью.',
  'order.auto': 'Лагерь', 'order.auto.tip': 'Бросить приказ и вернуться к работе лагеря.',
  'order.why.select': 'Сначала выберите человека.',
  'order.why.carrying': '{who} что-то несёт. Сначала на склад.',
  'order.why.noFood': 'Склад еды полон.',
  'order.why.noRooms': 'Всё доступное уже разведано.',
  'order.why.noSurvivor': 'Ни о ком не известно. Разведайте или постройте радиоточку.',
  'order.why.noCreature': 'Тварей рядом нет.',
  'order.why.auto': 'Уже на работе лагеря.',
  'order.click': 'Нажмите в мире, куда отправить: {who} — место, вещь, выживший или тварь.',

  'camp.title': 'Лагерь', 'camp.priorities': 'Приоритеты', 'camp.range': 'Радиус',
  'camp.priorities.tip': 'Чем отряд занимается в первую очередь без приказов. Нажмите уровень: выкл., низкий, обычный, высокий.',
  'camp.range.tip': 'Как далеко люди ходят за работой сами. Дальние вылазки — по приказу. Без еды идут сколько нужно.',
  'camp.now': 'Сейчас', 'camp.stash': 'На складе: {n}',
  'camp.stash.tip': 'Принесённые вещи, которые ждут разборки на материалы.',
  'camp.nothing': 'В радиусе ничего не осталось. Расширьте его или отправьте кого-то дальше.',
  'work.food': 'Еда', 'work.food.tip': 'Носить пайки и еду из холодильников и кухонь.',
  'work.build': 'Стройка', 'work.build.tip': 'Возводить то, что вы разместили.',
  'work.salvage': 'Разборка', 'work.salvage.tip': 'Разбирать принесённое на материалы.',
  'work.haul': 'Носка', 'work.haul.tip': 'Носить мебель и технику на материалы. Сама замедляется, когда запасов много.',
  'work.explore': 'Разведка', 'work.explore.tip': 'Заглядывать в ближайшие неизведанные комнаты.',
  'level.0': 'Выкл.', 'level.1': 'Низкий', 'level.2': 'Обычный', 'level.3': 'Высокий',
  'preset.balanced': 'Поровну', 'preset.food': 'Сперва еда', 'preset.build': 'Сперва стройка',
  'preset.balanced.tip': 'Всё на обычном, разведка низкая.',
  'preset.food.tip': 'Еда высокая, остальное низкое.',
  'preset.build.tip': 'Стройка и разборка высокие, еда низкая, без разведки.',
  'range.near': 'Близко', 'range.wide': 'Широко', 'range.any': 'Везде',
  'range.near.tip': 'До {n} м от костра.', 'range.wide.tip': 'До {n} м от костра.', 'range.any.tip': 'Куда угодно, где что-то известно.',

  'act.idle': 'Отдыхает у костра', 'act.hide': 'Прячется у костра', 'act.setup': 'Разбивает лагерь',
  'act.haul': 'Носит', 'act.food': 'За едой', 'act.salvage': 'Разбирает', 'act.build': 'Строит',
  'act.explore': 'Разведка', 'act.search': 'Поиск', 'act.rescue': 'Спасение', 'act.rest': 'Спит',
  'act.eat': 'Ест', 'act.cook': 'Готовит', 'act.defend': 'Дерётся', 'act.move': 'Идёт',
  'act.d.haul': 'Идёт за вещью: {item}', 'act.d.carry': 'Несёт в лагерь: {item}', 'act.d.salvage': 'Разбирает: {item}', 'act.d.cook': 'Готовит на кухне', 'act.d.toKitchen': 'Идёт на кухню',
  'act.d.build': 'Строит: {kind}', 'act.d.explore': 'Разведка: {area}', 'act.d.search': 'Ищет далеко от лагеря',
  'act.d.rescue': 'Идёт к: {name}', 'act.d.rescueBack': 'Ведёт в лагерь: {name}', 'act.d.rest': 'Спит',
  'act.d.restBed': 'Спит в кровати', 'act.d.eat': 'Ест', 'act.d.defend': 'Дерётся с тварью',
  'act.d.move': 'Идёт', 'act.d.idle': 'Отдыхает у костра', 'act.d.hide': 'Прячется у костра',
  'act.d.flag': 'Ставит флаг', 'act.d.fire': 'Разжигает костёр', 'act.d.toCamp': 'Бежит к лагерю',
  'act.far': 'далеко · рация',

  'build.open': 'Стройка', 'build.open.tip': 'Выберите постройку и поставьте её у костра.',
  'build.title': 'Стройка', 'build.place': 'Клик — поставить · R — повернуть · Shift-клик — ещё · Esc — отмена',
  'build.unique': 'Одна на лагерь', 'build.hp': 'прочность {n}',
  'build.remove': 'Убрать', 'build.remove.tip': 'Разобрать. Недостроенное — все материалы назад, готовое — половина.',
  'build.progress': 'Строится: {n}%', 'build.waiting': 'Ждёт строителя', 'build.done': 'Готово',
  'cat.defense': 'Оборона', 'cat.rest': 'Укрытие', 'cat.work': 'Работа', 'cat.food': 'Еда', 'cat.light': 'Связь и свет',
  'b.wall': 'Баррикада', 'b.wall.desc': 'Дешёвая стена. Тварь сначала рвёт её. Можно ставить в проёме.',
  'b.cratewall': 'Стена из ящиков', 'b.cratewall.desc': 'Прочнее: плотно сложенные ящики. Можно ставить в проёме.',
  'b.scrapwall': 'Стена из шкафчиков', 'b.scrapwall.desc': 'Самая прочная: стальные шкафчики и лом. Можно ставить в проёме.',
  'b.cot': 'Раскладушка', 'b.cot.desc': 'Кровать на одного. Сон в {n} раза быстрее, чем у костра.',
  'b.den': 'Логово из ящиков', 'b.den.desc': 'Две кровати за стеной из ящиков. Дёшево, только дерево. Сон в {n} раза быстрее.',
  'b.lounge': 'Диванный угол', 'b.lounge.desc': 'Два места на диване и в кресле. Сон в {n} раза быстрее. Сильнее всего поднимает дух.',
  'b.dorm': 'Общежитие', 'b.dorm.desc': 'Восемь кроватей на двух двухъярусных нарах. Сон в {n} раза быстрее. Поднимает дух.',
  'b.house': 'Укрытие', 'b.house.desc': 'Две кровати под крышей. Сон в {n} раза быстрее. Поднимает дух.',
  'b.bunks': 'Нары', 'b.bunks.desc': 'Четыре кровати. Сон в {n} раза быстрее. Поднимает дух.',
  'b.bench': 'Верстак', 'b.bench.desc': 'Разборка почти вдвое быстрее и даёт на единицу больше основного материала.',
  'b.pantry': 'Кладовая', 'b.pantry.desc': 'Склад вмещает на {n} пайков больше.',
  'b.kitchen': 'Кухня', 'b.kitchen.desc': 'Один повар готовит около {n} пайков в день, с хорошими Руками — больше. Горячая еда дольше держит сытость и немного поднимает дух.',
  'kitchen.cooking': 'Готовит · {who}', 'kitchen.coming': '{who} идёт на кухню', 'kitchen.noCook': 'Нет повара', 'kitchen.full': 'Простой · склад полон', 'kitchen.building': 'Строится',
  'kitchen.rate': '≈{n} {n|паёк|пайка|пайков} в день', 'kitchen.send': 'Поставить к плите: {who}', 'kitchen.send.tip': 'Готовить здесь, пока не устанет или не проголодается, потом — обратно к работе лагеря.',
  'kitchen.take': 'Сменит: {who}.', 'kitchen.hint': 'Кто-нибудь встанет к плите сам, если работа с едой включена. Выберите человека, чтобы отправить его.',
  'b.lamp': 'Лампа', 'b.lamp.desc': 'Светит на {n} м: люди работают в полную силу, твари замедляются.',
  'b.jammer': 'Глушилка', 'b.jammer.desc': 'Замедляет и ранит тварей в радиусе {n} м.',
  'b.radio': 'Радиоточка', 'b.radio.desc': 'Чистая связь на любом расстоянии. Ловит позывы выживших, которых ещё не нашли.',
  'reason.notYet': 'Сначала разбейте лагерь.', 'reason.unique': 'Такая уже есть.', 'reason.cost': 'Не хватает материалов.',
  'reason.far': 'Слишком далеко от костра.', 'reason.wall': 'Мешает стена.', 'reason.door': 'Перекроет проход.',
  'reason.fire': 'Слишком близко к костру.', 'reason.blocked': 'Что-то мешает.',

  'log.entered': 'Отряд вошёл в Комплекс.',
  'log.moving': 'Идём к месту для лагеря: {area}.',
  'log.founded': 'Лагерь разбит. Распаковано пайков: {rations}.',
  'log.survivorFound': '{who}: найден выживший — {name}.',
  'log.food': '{who} приносит {n} {n|паёк|пайка|пайков}.',
  'log.foodFull': '{who} приносит {n} {n|паёк|пайка|пайков}, склад полон.',
  'log.stashed': '{who} приносит в лагерь: {item}.',
  'log.dismantled': '{who} разбирает: {item}.',
  'log.built': '{who} заканчивает: {kind}.',
  'log.rescued': '{name} теперь в отряде.',
  'log.meal': 'Еда: съедено {n} {n|паёк|пайка|пайков}.',
  'log.mealShort': 'Еда: только {n} из {need} пайков.',
  'log.mealNone': 'Время есть, а есть нечего.',
  'log.foodOut': 'Еда кончилась.',
  'log.levelUp': '{who} набирается опыта.',
  'log.warning': 'Там, снаружи, движется что-то большое.',
  'log.creature': 'Тварь идёт к лагерю.',
  'log.repelled': 'Тварь отогнали.',
  'log.creatureLeft': 'Тварь сдаётся и уходит.',
  'log.destroyed': 'Разрушено: {kind}.',
  'log.radioCall': 'Рация: {name} зовёт на помощь.',
  'log.gameover': 'Отряд сдаётся.',

  'note.survivorFound': 'Найден выживший: {name}',
  'note.foodFound': '{who}: найдена еда — {n} {n|паёк|пайка|пайков}',
  'note.rescued': '{name} идёт в лагерь вместе с {who}',
  'note.levelUp': '{who}: можно выучить навык',
  'note.foodOut': 'Еда кончилась',
  'note.creature': 'Нападение твари',
  'note.repelled': 'Тварь отогнали',
  'note.warning': '{who} слышит что-то большое',
  'note.warningCamp': 'Что-то приближается. Люди держатся у лагеря.',
  'note.radioPost': 'Радиоточка в эфире',
  'note.radioCall': 'Позыв по рации: {name}',
  'note.searchFood': '{who}: найдена еда — {n} {n|ящик|ящика|ящиков}',
  'note.radio': 'Рация · {who}', 'note.weak': 'слабый сигнал',

  'radio.far': 'Костра уже не видно. Не отключайтесь.',
  'radio.outFood': 'Иду за едой. Путь неблизкий.',
  'radio.outSearch': 'Захожу. Сообщу, что найду.',
  'radio.outRescue': 'Иду к {name}. Держитесь.',
  'radio.foundFood': 'Тут еда. {n} {n|паёк|пайка|пайков}. Несу.',
  'radio.gotItem': 'Взяли: {item}. Возвращаюсь.',
  'radio.foundSurvivor': 'Тут кто-то есть. Живой. Говорит, зовут {name}.',
  'radio.rescued': '{name} со мной. Идём домой.',
  'radio.returning': 'Поворачиваю назад.',
  'radio.hungry': 'Сил почти не осталось, есть хочется.',
  'radio.tired': 'Надо бы скоро присесть.',
  'radio.creatureNear': 'Слышите? Что-то тяжёлое. Идёт в вашу сторону.',
  'radio.searchFood': 'Нашёл тут еду. {n} {n|ящик|ящика|ящиков}. Отмечаю.',
  'radio.searchDone': 'Дальше пусто. Возвращаюсь.',
  'radio.call': '…кто-нибудь? …{name}… я ещё здесь… пожалуйста…',

  'tip.site': 'Место для лагеря {n}', 'tip.site.body': '{area}, примерно {d} м от отряда.', 'tip.site.hint': 'Нажмите, чтобы разбить лагерь здесь',
  'tip.select': 'Нажмите, чтобы выбрать', 'tip.creature': 'Тварь', 'tip.creature.body': 'Ломает стены и пугает лагерь.',
  'tip.creature.hint': 'Нажмите — {who} пойдёт драться', 'tip.survivor': 'Выживший: {name}',
  'tip.survivor.hint': 'Нажмите — {who} приведёт в лагерь', 'tip.item.hint': 'Нажмите — {who} принесёт в лагерь',
  'tip.building.hint': 'Нажмите, чтобы посмотреть',

  'obj.choose': 'Выберите комнату для лагеря: нажмите на отмеченное место.',
  'obj.founding': 'Отряд бежит к месту, чтобы поставить флаг и разжечь костёр.',
  'obj.creature': 'Тварь в лагере. Смелые дерутся, стены и глушилки помогают.',
  'obj.warning': 'Что-то приближается. Люди держатся у лагеря.',
  'obj.build': 'Отряд работает сам. Нажмите B, чтобы строить: сначала кухню.',
  'obj.food': 'Еда на исходе. Включите «Сперва еда», отправьте кого-то за едой или постройте кухню.',
  'obj.foodNoCook': 'Еда на исходе, а на кухне нет повара. Нажмите на неё, чтобы кого-то отправить.',
  'obj.foodKitchen': 'Еда на исходе. Включите «Сперва еда», отправьте кого-то за едой или постройте вторую кухню.',

  'menu.resume': 'Продолжить', 'menu.resume.sub': 'Назад в экспедицию',
  'menu.continue': 'Продолжить', 'menu.new': 'Новая игра', 'menu.new.sub': 'Войти в новую часть Комплекса',
  'menu.new.subPause': 'Бросить эту экспедицию и войти в новый Комплекс',
  'menu.settings': 'Настройки', 'menu.settings.sub': 'Язык, звук, графика, управление',
  'menu.save': 'День {day} · {time} · {n} {n|человек|человека|человек}', 'menu.noSave': 'Сохранённой экспедиции нет',
  'menu.sub.over': 'Экспедиция проиграна', 'menu.sub.pause': 'Пауза', 'menu.sub.boot': 'Комплекс',
  'menu.foot.pause': 'Игра сохраняется сама.',
  'menu.foot.boot': 'Ведите пятерых в защитных костюмах. Разбейте лагерь, держите их сытыми и вместе — остальное они сделают сами.',
  'menu.over': 'Экспедиция продержалась до дня {day}, {time}. Принесено вещей: {items}, построек: {built}, в конце людей: {n}.',
  'set.language': 'Язык', 'set.sound': 'Звук', 'set.overall': 'Общий', 'set.ambience': 'Фон', 'set.effects': 'Эффекты', 'set.interface': 'Интерфейс',
  'set.graphics': 'Графика', 'set.resolution': 'Разрешение', 'set.low': 'Низкое', 'set.medium': 'Среднее', 'set.full': 'Полное',
  'set.bloom': 'Свечение', 'set.grain': 'Зерно', 'set.fpsCap': 'Частота кадров', 'set.fps': 'Счётчик FPS', 'set.off': 'Выкл', 'set.on': 'Вкл',
  'set.controls': 'Управление', 'set.done': 'Готово',
  'keys.click': 'Выбрать человека или отправить его к месту, вещи, выжившему или твари',
  'keys.pan': 'Двигать вид (или W A S D, или правой кнопкой)', 'keys.zoom': 'Масштаб (или + и −, или колесо мыши)',
  'keys.home': 'К лагерю', 'keys.tab': 'Следующий человек', 'keys.build': 'Стройка · R повернуть · Esc отмена',
  'keys.orders': 'Приказы: Q разведка · E за едой · F защита · T отдых · G в лагерь',
  'keys.space': 'Пауза · 1 2 3 скорость · M карта',
  'kbd.click': 'Клик', 'kbd.pan': 'Два пальца', 'kbd.zoom': 'Щипок',
  'title.doc': 'Backpunk · Комплекс',

  'area.chamber': 'зал', 'area.red': 'красный зал', 'area.common': 'общая комната', 'area.gallery': 'галерея',
  'area.classroom': 'класс', 'area.showroom': 'выставочный зал', 'area.pool': 'бассейн', 'area.playroom': 'игровая',
  'area.speaker': 'зал с колонками', 'area.residence': 'жилой блок', 'area.household': 'хозблок',

  'item.chair': 'стул', 'item.table': 'стол', 'item.desk': 'письменный стол', 'item.bench': 'скамейка', 'item.sofa': 'диван', 'item.lounge': 'большой диван',
  'item.armchair': 'кресло', 'item.coffee': 'журнальный столик', 'item.bed': 'кровать', 'item.bunk': 'двухъярусная кровать', 'item.cabinet': 'комод',
  'item.shelf': 'книжный шкаф', 'item.locker': 'шкафчик', 'item.rack': 'стеллаж', 'item.kitchen': 'кухонный гарнитур', 'item.dining': 'обеденный стол',
  'item.pupil': 'парта', 'item.teacher': 'учительский стол', 'item.board': 'доска', 'item.landscape': 'картина',
  'item.plinth': 'постамент', 'item.block': 'пластиковый блок', 'item.rations': 'ящик пайков', 'item.gearCase': 'кейс',
  'item.camera': 'камера', 'item.cylinder': 'баллон', 'item.speaker': 'колонка', 'item.tripod': 'прожектор',
  'item.television': 'монитор', 'item.fridge': 'холодильник',

  'trait.Steady': 'Невозмутимый', 'trait.Brisk': 'Быстрый', 'trait.Resourceful': 'Находчивый', 'trait.Stalwart': 'Стойкий', 'trait.Observant': 'Зоркий',
  'trait.Quiet': 'Тихий', 'trait.Handy': 'Рукастый', 'trait.Scout': 'Следопыт', 'trait.Resilient': 'Выносливый', 'trait.Watchful': 'Бдительный',
  'trait.Practical': 'Практичный', 'trait.Enduring': 'Двужильный', 'trait.Nimble': 'Ловкий', 'trait.Calm': 'Спокойный', 'trait.Sharp': 'Глазастый',
  'trait.Sturdy': 'Крепкий', 'trait.Crafty': 'Мастеровитый',
  'traitDesc.morale': 'Спокоен: теряет на {n}% меньше духа', 'traitDesc.speed': 'Скор на ногу: на {n}% быстрее',
  'traitDesc.work': 'Ловкие руки: работает на {n}% быстрее', 'traitDesc.fatigue': 'Устаёт на {n}% медленнее', 'traitDesc.sight': 'Зоркий глаз: видит на {n} м дальше',

  'name.Maren': 'Марен', 'name.Tomas': 'Томас', 'name.Nadia': 'Надя', 'name.Ilya': 'Илья', 'name.Kira': 'Кира', 'name.Soren': 'Сёрен',
  'name.Vera': 'Вера', 'name.Dante': 'Данте', 'name.Hana': 'Хана', 'name.Bram': 'Брам', 'name.Lina': 'Лина', 'name.Oleg': 'Олег',
  'name.Tessa': 'Тесса', 'name.Farid': 'Фарид', 'name.Mina': 'Мина', 'name.Rolf': 'Рольф', 'name.Yara': 'Яра'
}

const DICT = { en: EN, ru: RU }
let lang = 'en'
try {
  const saved = globalThis.localStorage?.getItem(LANG_KEY)
  if (LANGS.includes(saved)) lang = saved
  else if (/^ru\b/i.test(globalThis.navigator?.language ?? '')) lang = 'ru'
} catch {}

const listeners = new Set()
export const getLang = () => lang
export function setLang(next) {
  if (!LANGS.includes(next) || next === lang) return
  lang = next
  try { globalThis.localStorage?.setItem(LANG_KEY, next) } catch {}
  if (globalThis.document) document.documentElement.lang = next
  for (const f of listeners) f(next)
}
export const onLang = f => { listeners.add(f); return () => listeners.delete(f) }

function pluralIndex(n, forms) {
  n = Math.abs(Math.floor(Number(n) || 0))
  if (lang === 'ru' && forms.length >= 3) {
    const a = n % 10, b = n % 100
    if (a === 1 && b !== 11) return 0
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 1
    return 2
  }
  return n === 1 ? 0 : 1
}

// A person's name in the current language.
export const tName = name => (lang === 'ru' && RU['name.' + name]) || name

const PARAM = {
  who: tName, name: tName,
  item: v => t('item.' + v), kind: v => t('b.' + v), area: v => t('area.' + v),
  skill: v => t('skill.' + v)
}
export function t(key, params = {}) {
  let s = DICT[lang][key] ?? EN[key]
  if (s === undefined) return key
  s = s.replace(/\{(\w+)\|([^}]*)\}/g, (_, p, forms) => {
    const list = forms.split('|')
    return list[Math.min(list.length - 1, pluralIndex(params[p], list))]
  })
  return s.replace(/\{(\w+)\}/g, (_, p) => {
    const v = params[p]
    if (v === undefined || v === null) return ''
    return PARAM[p] ? PARAM[p](v) : String(v)
  })
}
export const has = key => key in EN

// Trait description from the person's numbers, so it reads the same in both languages.
export function traitText(u) {
  if (u.moraleResist) return t('traitDesc.morale', { n: Math.round(u.moraleResist * 100) })
  if (u.speedMult && u.speedMult !== 1) return t('traitDesc.speed', { n: Math.round((u.speedMult - 1) * 100) })
  if (u.workMult && u.workMult !== 1) return t('traitDesc.work', { n: Math.round((u.workMult - 1) * 100) })
  if (u.fatigueMult && u.fatigueMult !== 1) return t('traitDesc.fatigue', { n: Math.round((1 - u.fatigueMult) * 100) })
  if (u.sightBonus) return t('traitDesc.sight', { n: u.sightBonus })
  return ''
}
