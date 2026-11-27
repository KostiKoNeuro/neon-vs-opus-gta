// Localisation: English and Russian. t('key', a, b) returns the string for the
// current language with {0} {1} filled in (or calls the entry if it is a function).
// The choice is remembered in localStorage; the first run follows the browser.
const KEY = 'vesperra.lang';
const listeners = [];
let lang = 'en';
try { const v = localStorage.getItem(KEY); if (v === 'en' || v === 'ru') lang = v; else if (/^(ru|be|uk|kk)\b/i.test(navigator.language || '')) lang = 'ru'; } catch (_) { /* no storage */ }

export const getLang = () => lang;
export function setLang(l) {
  if (l !== 'en' && l !== 'ru') return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch (_) { /* private mode */ }
  document.documentElement.lang = l;
  document.body && document.body.classList.toggle('lang-ru', l === 'ru');
  applyStatic();
  for (const f of listeners) { try { f(l); } catch (e) { console.error(e); } }
}
export const onLang = (f) => listeners.push(f);

// Russian plural: plural(5, 'машина', 'машины', 'машин')
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
const money = (n) => lang === 'ru' ? Math.round(n).toLocaleString('ru-RU').replace(/ | /g, ' ') + ' $' : '$' + Math.round(n).toLocaleString('en-US');
export const fmtMoney = money;
export const fmtDist = (m) => m >= 1000 ? (m / 1000).toFixed(1).replace('.', lang === 'ru' ? ',' : '.') + (lang === 'ru' ? ' км' : ' km') : (Math.round(m / 10) * 10) + (lang === 'ru' ? ' м' : ' m');

const K = (k) => `<kbd>${k}</kbd>`;

const EN = {
  // loading / boot
  'load.title': 'LAST LIGHT', 'load.sub': 'a Vesperra story', 'load.wake': 'Waking up…',
  'load.streets': 'Laying out streets…', 'load.paint': 'Mixing paint…', 'load.buildings': 'Raising buildings…', 'load.roads': 'Paving roads…',
  'load.hills': 'Shaping hills and sea…', 'load.trees': 'Planting trees…', 'load.landmarks': 'Building landmarks…', 'load.city': 'Waking the city…',
  'load.cars': 'Rolling cars off the line…', 'load.people': 'Calling in the locals…', 'load.error': 'Error: {0}',
  'doc.title': 'Last Light — a Vesperra story',
  // city overlay (watch mode)
  'city.name': 'VESPERRA', 'city.sub': 'city of the long evening',
  'mode.tour': 'Cinematic tour', 'mode.orbit': 'Orbit', 'mode.fly': 'Free flight', 'mode.walk': 'Street level',
  'help.tabs': '<span data-mode="tour">1 Tour</span><span data-mode="orbit">2 Orbit</span><span data-mode="fly">3 Fly</span><span data-mode="walk">4 Street</span>',
  'help.tip': `hover for controls · ${K('H')} hides the HUD`,
  'help.more': `<div><b>Orbit</b>: drag to rotate, right-drag to pan, wheel to zoom</div>
    <div><b>Fly / Street</b>: ${K('W')}${K('A')}${K('S')}${K('D')} move, click &amp; mouse to look, ${K('Shift')} faster, ${K('E')}/${K('Q')} up/down, wheel = fly speed</div>
    <div><b>Time</b>: ${K('N')} next time of day, ${K('[')} ${K(']')} one hour back / forward, ${K('P')} pause the clock</div>
    <div>${K('T')} tour · ${K('O')} orbit · ${K('F')} fly · ${K('G')} street · ${K('H')} hide HUD · ${K('M')} sound</div>`,
  'fps': '{0} fps', 'fps.res': '{0}% res', 'fps.cars': '{0} vehicles', 'fps.people': '{0} people',
  'time.paused': 'Time paused · {0}', 'time.flow': 'Time flowing',
  'tod.Sunrise': 'Sunrise', 'tod.Morning rush': 'Morning rush', 'tod.Noon': 'Noon', 'tod.Golden hour': 'Golden hour', 'tod.Dusk': 'Dusk', 'tod.Night': 'Night', 'tod.Small hours': 'Small hours',
  // districts
  'd.meridian': 'Meridian', 'dd.meridian': 'Downtown towers', 'd.lantern': 'Lantern Quarter', 'dd.lantern': 'Old town',
  'd.ironwharf': 'Ironwharf', 'dd.ironwharf': 'Docklands', 'd.strand': 'Coral Strand', 'dd.strand': 'Beachfront',
  'd.jacaranda': 'Jacaranda Heights', 'dd.jacaranda': 'Garden district', 'd.cresthill': 'Cresthill', 'dd.cresthill': 'Hillside villas',
  'd.gull': 'Gull Island', 'dd.gull': 'Lighthouse', 'd.river': 'Vesper River', 'dd.river': '', 'd.sea': 'Vesper Bay', 'dd.sea': '',
  // title screen
  'title.kicker': 'VESPERRA', 'title.name': 'LAST LIGHT',
  'title.pitch': 'One long evening. One stolen car. Every cop in the city on your tail before the sun goes down.',
  'title.start': 'CLICK OR PRESS ENTER TO PLAY', 'title.continue': 'CLICK OR PRESS ENTER TO CONTINUE',
  'title.free': 'FREE MODE &middot; no police, no missions, just play',
  'title.watch': 'Watch the city (tour)', 'title.fly': 'Free flight', 'title.lang': 'Language', 'title.trailer': '▶ TRAILER',
  'tr.c0k': 'Welcome to', 'tr.c0': 'Vesperra', 'tr.c1': 'One long evening.', 'tr.c2': 'One last job.', 'tr.c3': 'A city that never stops.', 'tr.c4': 'Then the sirens start.',
  'tr.c5': 'Lose them. If you can.', 'tr.c6': 'Or forget the rules.', 'tr.c7': 'The whole city is yours.', 'tr.feat': 'Story &nbsp;·&nbsp; Free mode &nbsp;·&nbsp; Open city', 'tr.cta': 'Play now in your browser',
  'tr.play': 'Play the trailer', 'tr.skip': 'Esc — skip',
  'ctl.grid': `<div><b>WASD</b>walk / drive</div><div><b>Mouse</b>look around</div><div><b>F</b>enter / steal / exit car</div>
    <div><b>Shift</b>sprint</div><div><b>Space</b>jump / handbrake</div><div><b>Left click</b>punch / shoot</div>
    <div><b>Right click</b>aim pistol</div><div><b>Shift</b> in a car: nitro</div><div><b>R</b>flip / reset the car</div>
    <div><b>M</b>map &amp; waypoint</div><div><b>Esc</b> or <b>P</b>pause &amp; menu</div><div><b>V</b>sound on / off</div>`,
  // pause
  'pause.title': 'PAUSED', 'pause.resume': 'Resume', 'pause.map': 'Map (M)', 'pause.toFree': 'Switch to free mode', 'pause.toStory': 'Back to story mode',
  'pause.gfx': 'Graphics: {0}', 'gfx.0': 'Low', 'gfx.1': 'Medium', 'gfx.2': 'High',
  'pause.watch': 'Watch the city (cinematic tour)', 'pause.fly': 'Free flight over the city', 'pause.skip': 'Skip to next time of day',
  'pause.lang': 'Language: English', 'pause.sound': 'Sound: {0}', 'on': 'on', 'off': 'off',
  'pause.keys': '<b>WASD</b> walk / drive · <b>Mouse</b> look · <b>F</b> car · <b>Shift</b> sprint / nitro · <b>Space</b> jump / handbrake · <b>R</b> flip car · <b>C</b> camera · <b>LMB</b> punch / shoot · <b>RMB</b> aim · <b>M</b> map · <b>V</b> sound',
  'watch.back': '◂ Back to the game (Enter)',
  'skip.to': 'Time skips to {0}',
  // HUD
  'hud.kmh': 'KM/H', 'hud.cuffing': 'GETTING CUFFED', 'hud.sunstones': 'Sunstones {0}/{1}', 'hud.nitro': 'Nitro (Shift)',
  'hud.wp': 'Waypoint', 'hud.north': 'N', 'hud.mapHint': 'M map',
  // free mode
  'free.banner': 'FREE MODE', 'free.bannerSub': 'No police, no missions. Any car, anywhere.',
  'free.toys': `<b>TOY BOX</b> <span>(Tab hides)</span>
        <div>${K('1')} sports coupe ${K('2')} track racer ${K('3')} luxury SUV ${K('4')} SUV ${K('5')} sedan</div>
        <div>${K('6')} hatchback ${K('7')} taxi ${K('8')} police cruiser ${K('9')} van ${K('0')} bus / truck</div>
        <div>${K('Shift')} nitro &middot; ${K('K')} drop a ramp &middot; ${K('J')} cone wall &middot; ${K('G')} low gravity &middot; ${K('X')} slow motion</div>
        <div>${K('T')} teleport (stunt beach, piazza, bridge, docks) &middot; ${K('R')} flip car &middot; ${K('N')} next time of day</div>
        <div>${K('M')} map: mark a point, then ${K('Enter')} on the map to teleport there</div>`,
  'free.obj': `<b style="color:#6be3c8">FREE MODE</b> &middot; drive anywhere &middot; ${K('1')}&ndash;${K('0')} spawn cars &middot; ${K('K')} ramp &middot; ${K('T')} teleport &middot; ${K('M')} map &middot; ${K('Tab')} toy box`,
  'free.ramp': 'Ramp dropped', 'free.cones': 'Cone wall!', 'free.lowg1': 'Low gravity ON', 'free.lowg0': 'Low gravity off',
  'free.slow1': 'Slow motion ON', 'free.slow0': 'Slow motion off', 'free.tp': 'Teleported: <b>{0}</b>',
  'tp.beach': 'Stunt beach', 'tp.piazza': 'Basilica piazza', 'tp.bridge': 'Gull Span bridge', 'tp.jacaranda': 'Jacaranda Heights', 'tp.docks': 'Ironwharf docks', 'tp.mark': 'your waypoint',
  'free.noCar': 'No free {0} right now', 'free.spawned': 'Spawned: <b>{0}</b>',
  'story.back': 'Story mode: jobs and the police are back',
  'cam.0': 'Camera: normal', 'cam.1': 'Camera: far', 'cam.2': 'Camera: close',
  'sound.on': 'Sound on', 'sound.off': 'Sound off',
  // player
  'car.hint': '{0} {1} the {2}', 'car.getIn': 'Get in', 'car.steal': 'Steal',
  'car.stole': 'Stole a <b>{0}</b>', 'car.reset': 'Car reset', 'car.noRoom': 'No room to get out here', 'car.fire': '<b style="color:#ff8a5c">Your car is on fire — get out!</b>',
  'car.air': 'Big air: <b>{0} s</b>',
  'dead.big': 'LIGHTS OUT', 'dead.sub': 'You were taken to St. Alba Clinic · −$200', 'dead.why': 'You went down.',
  'bust.big': 'CUFFED', 'bust.sub': 'Released from Meridian Precinct · bail −$300', 'bust.why': 'You were arrested.',
  'money.plus': '<b style="color:#b8f5a0">+{0}</b> {1}',
  // car names (nominative, and the form used after "steal the …")
  'cn.sedan': 'Sedan', 'cn.compact': 'Hatchback', 'cn.sport': 'Sport coupe', 'cn.taxi': 'Taxi', 'cn.police': 'Police cruiser', 'cn.van': 'Delivery van',
  'cn.suv': 'SUV', 'cn.luxury': 'Luxury SUV', 'cn.race': 'Track racer', 'cn.bus': 'City bus', 'cn.truck': 'Box truck',
  // tutorial
  'tut.foot': `<b>ON FOOT</b><div>${K('W')}${K('A')}${K('S')}${K('D')} walk &middot; ${K('Shift')} run &middot; mouse to look (click to lock it)</div><div>Walk up to any car and press ${K('F')} to take it.</div>`,
  'tut.drive': `<b>DRIVING</b><div>${K('W')} gas &middot; ${K('S')} brake / reverse &middot; ${K('A')}${K('D')} steer</div><div>${K('Space')} handbrake: tap it in a turn to <b>drift</b> &middot; ${K('Shift')} nitro &middot; ${K('R')} flip the car</div><div>The camera follows by itself. ${K('F')} gets you out.</div>`,
  'tut.cops': `<b>THE POLICE ARE AFTER YOU</b><div>Get out of their sight: turn corners, put buildings between you.</div><div>While they can't see you the stars blink and a <span style="color:#7fd8ff">blue bar</span> fills &mdash; fill it to escape.</div><div>Don't stop next to a cruiser, or you get cuffed.</div>`,
  'tut.free': `<b>YOU LOST THEM</b><div>Follow the <span style="color:#ffd23a">yellow line</span> on the minimap to the marker. ${K('M')} opens the big map. Want to just mess about? <b>Esc</b> &rarr; <b>Free mode</b>.</div>`,
  'tut.map': `<b>THE MAP</b><div>The <span style="color:#ffd23a">yellow line</span> on the minimap leads to your goal. ${K('M')} opens the full map: click anywhere to set a <span style="color:#d58cff">waypoint</span> and get a route to it.</div>`,
  // police
  'cr.assault': 'Assault reported', 'cr.hitped': 'Hit-and-run reported', 'cr.jack': 'Car theft reported', 'cr.copcar': 'Ramming a police car', 'cr.cop': 'Assaulting an officer',
  'cr.shoot': 'Shots fired', 'cr.wreck': 'Reckless driving', 'cr.killcop': 'Police vehicle destroyed', 'cr.heat': 'Heat rising — more units',
  'cop.lost': 'You lost the police. <b style="color:#7fd8ff">Wanted level cleared</b>',
  'cop.rookie': '<b style="color:#ffb36b">Brisa:</b> The owner called it in. One cruiser is coming &mdash; lose it!',
  'cop.heli': 'A police helicopter joins the chase',
  // missions
  'brisa': '<b style="color:#ffb36b">Brisa:</b> {0}',
  'job.done': 'JOB DONE', 'job.doneMoney': 'Job done', 'job.failed': 'JOB FAILED', 'job.failToast': '<b style="color:#ff6a5a">Job failed:</b> {0} Head back to the beacon to retry.',
  'job.next': 'Next job: <b>{0}</b> — drive to the <span style="color:#ffd23a">yellow beacon</span>', 'job.loseFirst': 'Lose the police before starting a job',
  'job.timeout': 'Out of time.', 'job.free': 'Free mode.',
  'sum.cur': 'Current job: {0}', 'sum.next': 'Next job: {0} — find the yellow beacon', 'sum.all': 'All jobs done — the city is yours',
  'sum.line': 'Jobs {0}/{1} · Sunstones {2}/{3} · {4}',
  'tok.got': 'Sunstone {0}/{1}', 'tok.all': 'Every Sunstone in Vesperra!', 'tok.allBig': 'ALL SUNSTONES',
  'gar.cost': 'Paint &amp; Patch: a respray costs $250', 'gar.done': 'Paint &amp; Patch: car repaired and resprayed{0} · −$250', 'gar.lost': ' — <b style="color:#7fd8ff">the police lost you</b>',
  'm0.name': 'Welcome Home', 'm0.tag': 'Marlo Vey is back in Vesperra',
  'm0.intro': 'Marlo! You made it. Grab some wheels and come see me at the Basilica. Any wheels.',
  'm0.outro': 'Still the best driver this side of the bay. I have real work for you.',
  'm0.s0': 'Steal a car: walk up to any car (<b>WASD</b>, <b>Shift</b> to run) and press <b>F</b>',
  'm0.s1a': 'The owner called the cops! <b>Lose the police</b>: get out of their sight until the blue bar fills',
  'm0.s1b': 'Drive to <b>Brisa</b> at the Basilica piazza (yellow marker)', 'm0.lose': 'Lose the police first',
  'm1.name': 'Hot Cargo', 'm1.tag': 'A crate from the Ironwharf docks',
  'm1.intro': 'A crate is waiting at the Ironwharf docks. Bring it to my garage in Jacaranda Heights. Quick and clean.',
  'm1.outro': 'The crate is safe. You are worth every coin.',
  'm1.s0': 'Get a car and drive to the <b>Ironwharf docks</b>',
  'm1.s1': 'Harbour patrol spotted the pickup! <b>Lose the police</b> and get the crate to the <b>Jacaranda garage</b>',
  'm1.timeout': 'The buyer left.', 'm1.loaded': 'Crate loaded. Sirens in the docks!', 'm1.lose': 'Do not lead the police to the garage — lose them first',
  'm2.name': 'Rival Wheels', 'm2.tag': 'Dario Fenn wants your job',
  'm2.intro': 'Dario Fenn has been bragging that he is the fastest wheelman in town. His gold coupe is out on the streets. Wreck it.',
  'm2.outro': 'Dario is walking home tonight. Nobody will doubt you now.',
  'm2.s0': 'Find Dario\'s <b style="color:#ff4fd8">gold coupe</b> (pink square on the map) and <b>wreck it</b>',
  'm2.timeout': 'Dario got away.', 'm2.vanished': 'Dario vanished.', 'm2.taunt': '<b style="color:#ff4fd8">Dario:</b> You want a race? Catch me!',
  'm3.name': 'Sunset Run', 'm3.tag': 'A street race to the lighthouse',
  'm3.intro': 'Some rich kids race from the Strand to the lighthouse every evening. Beat their time and the prize is yours.',
  'm3.outro': 'New record on the Gull Span! The kids want your autograph.',
  'm3.car': 'Get in a car for the race', 'm3.final': 'Final stretch! Cross the <b>Gull Span</b> to the <b>lighthouse</b>', 'm3.cp': 'Race checkpoint <b>{0}/{1}</b>',
  'm3.timeout': 'Too slow — the racers are gone.', 'm3.go': '3… 2… 1… <b>GO!</b> Hit the blue checkpoints before the clock runs out.',
  'm4.name': 'Last Light', 'm4.tag': 'One last job before the sun goes down',
  'm4.intro': 'The Sunspire Exchange moves its takings in an armoured truck tonight. Stop it, take the money, and meet me at the lighthouse. This is the big one.',
  'm4.outro': 'We did it, Marlo. Vesperra is ours. Enjoy the evening.',
  'm4.s0': 'Get a car, find the <b style="color:#ff4fd8">armoured truck</b> and <b>ram it</b> until it stops',
  'm4.timeout': 'The truck reached the vault.', 'm4.none': 'No truck tonight.', 'm4.away': 'The truck got away.', 'm4.radio': 'The guards radioed for help!',
  'm4.s1': 'The truck is disabled. <b>Grab the cash</b> from the back — on foot',
  'm4.s2a': 'Every cop in Vesperra wants that money. <b>Escape</b>, then reach the <b>lighthouse on Gull Island</b>',
  'm4.s2b': 'Bring the money to Brisa at the <b>lighthouse on Gull Island</b>',
  'm4.cash': '<b style="color:#ffd23a">$$$</b> Cash bags grabbed! The whole city is coming for you.', 'm4.lose': 'Shake off the police before you meet Brisa',
  // map
  'map.title': 'MAP OF VESPERRA', 'map.legend': 'LEGEND',
  'map.help': `<b>Click</b> set / remove waypoint · <b>Drag</b> move · <b>Wheel</b> zoom · ${K('Space')} centre on me · ${K('M')}/${K('Esc')} close`,
  'map.helpFree': `${K('Enter')} teleport to the waypoint`,
  'map.you': 'You', 'map.goal': 'Mission goal', 'map.job': 'Job beacon', 'map.target': 'Target vehicle', 'map.wp': 'Your waypoint', 'map.route': 'Route',
  'map.police': 'Police', 'map.heli': 'Police helicopter', 'map.search': 'Search area', 'map.garage': 'Paint & Patch (respray)', 'map.sunstone': 'Sunstone (nearby)',
  'map.wpSet': 'Waypoint set · {0}', 'map.wpNone': 'No waypoint · click the map to set one', 'map.wpArrive': 'You reached your waypoint', 'map.wpCleared': 'Waypoint removed',
  'map.goalDist': 'Goal · {0}',
  'lm.sunspire': 'Sunspire', 'lm.basilica': 'Basilica', 'lm.wheel': 'Sun Wheel', 'lm.lighthouse': 'Lighthouse', 'lm.span': 'Gull Span', 'lm.observatory': 'Observatory',
  'lm.clinic': 'St. Alba Clinic', 'lm.precinct': 'Precinct', 'lm.gardens': 'Meridian Gardens',
};

const RU = {
  'load.title': 'ПОСЛЕДНИЙ ЛУЧ', 'load.sub': 'история Весперры', 'load.wake': 'Город просыпается…',
  'load.streets': 'Прокладываем улицы…', 'load.paint': 'Смешиваем краски…', 'load.buildings': 'Возводим дома…', 'load.roads': 'Кладём асфальт…',
  'load.hills': 'Насыпаем холмы и наливаем море…', 'load.trees': 'Сажаем деревья…', 'load.landmarks': 'Строим достопримечательности…', 'load.city': 'Будим город…',
  'load.cars': 'Выкатываем машины с конвейера…', 'load.people': 'Зовём горожан…', 'load.error': 'Ошибка: {0}',
  'doc.title': 'Последний луч — история Весперры',
  'city.name': 'ВЕСПЕРРА', 'city.sub': 'город долгого вечера',
  'mode.tour': 'Кинотур', 'mode.orbit': 'Обзор', 'mode.fly': 'Свободный полёт', 'mode.walk': 'На улице',
  'help.tabs': '<span data-mode="tour">1 Тур</span><span data-mode="orbit">2 Обзор</span><span data-mode="fly">3 Полёт</span><span data-mode="walk">4 Улица</span>',
  'help.tip': `наведите, чтобы увидеть управление · ${K('H')} скрыть интерфейс`,
  'help.more': `<div><b>Обзор</b>: тяните мышью — вращение, правой кнопкой — сдвиг, колесо — масштаб</div>
    <div><b>Полёт / Улица</b>: ${K('W')}${K('A')}${K('S')}${K('D')} движение, щелчок и мышь — взгляд, ${K('Shift')} быстрее, ${K('E')}/${K('Q')} вверх/вниз, колесо — скорость</div>
    <div><b>Время</b>: ${K('N')} следующее время суток, ${K('[')} ${K(']')} на час назад / вперёд, ${K('P')} остановить часы</div>
    <div>${K('T')} тур · ${K('O')} обзор · ${K('F')} полёт · ${K('G')} улица · ${K('H')} интерфейс · ${K('M')} звук</div>`,
  'fps': '{0} FPS', 'fps.res': 'разрешение {0}%', 'fps.cars': (n) => `${n} ${plural(n, 'машина', 'машины', 'машин')}`, 'fps.people': (n) => `${n} ${plural(n, 'прохожий', 'прохожих', 'прохожих')}`,
  'time.paused': 'Время остановлено · {0}', 'time.flow': 'Время идёт',
  'tod.Sunrise': 'Рассвет', 'tod.Morning rush': 'Утренний час пик', 'tod.Noon': 'Полдень', 'tod.Golden hour': 'Золотой час', 'tod.Dusk': 'Сумерки', 'tod.Night': 'Ночь', 'tod.Small hours': 'Глубокая ночь',
  'd.meridian': 'Меридиан', 'dd.meridian': 'Деловой центр', 'd.lantern': 'Квартал Фонарей', 'dd.lantern': 'Старый город',
  'd.ironwharf': 'Железный причал', 'dd.ironwharf': 'Порт и доки', 'd.strand': 'Коралловый берег', 'dd.strand': 'Пляжи и набережная',
  'd.jacaranda': 'Жакаранда-Хайтс', 'dd.jacaranda': 'Район садов', 'd.cresthill': 'Крестхилл', 'dd.cresthill': 'Виллы на склонах',
  'd.gull': 'Чаячий остров', 'dd.gull': 'Маяк', 'd.river': 'Река Веспер', 'dd.river': '', 'd.sea': 'Залив Веспер', 'dd.sea': '',
  'title.kicker': 'ВЕСПЕРРА', 'title.name': 'ПОСЛЕДНИЙ ЛУЧ',
  'title.pitch': 'Один долгий вечер. Одна угнанная машина.<br>И вся полиция города на хвосте — до заката.',
  'title.start': 'ЩЁЛКНИТЕ ИЛИ НАЖМИТЕ ENTER, ЧТОБЫ НАЧАТЬ', 'title.continue': 'ЩЁЛКНИТЕ ИЛИ НАЖМИТЕ ENTER, ЧТОБЫ ПРОДОЛЖИТЬ',
  'title.free': 'СВОБОДНЫЙ РЕЖИМ &middot; без полиции и заданий, просто катайтесь',
  'title.watch': 'Смотреть город (тур)', 'title.fly': 'Свободный полёт', 'title.lang': 'Язык', 'title.trailer': '▶ ТРЕЙЛЕР',
  'tr.c0k': 'Добро пожаловать в', 'tr.c0': 'Весперру', 'tr.c1': 'Один долгий вечер.', 'tr.c2': 'Одно последнее дело.', 'tr.c3': 'Город, который не останавливается.', 'tr.c4': 'А потом завоют сирены.',
  'tr.c5': 'Оторвись. Если сможешь.', 'tr.c6': 'Или забудь о правилах.', 'tr.c7': 'Весь город — твой.', 'tr.feat': 'Сюжет &nbsp;·&nbsp; Свободный режим &nbsp;·&nbsp; Открытый город', 'tr.cta': 'Играй прямо в браузере',
  'tr.play': 'Смотреть трейлер', 'tr.skip': 'Esc — пропустить',
  'ctl.grid': `<div><b>WASD</b>ходьба / езда</div><div><b>Мышь</b>обзор</div><div><b>F</b>сесть / угнать / выйти</div>
    <div><b>Shift</b>бег</div><div><b>Пробел</b>прыжок / ручник</div><div><b>ЛКМ</b>удар / выстрел</div>
    <div><b>ПКМ</b>прицелиться</div><div><b>Shift</b> в машине: нитро</div><div><b>R</b>перевернуть машину</div>
    <div><b>M</b>карта и метка</div><div><b>Esc</b> или <b>P</b>пауза и меню</div><div><b>V</b>звук вкл. / выкл.</div>`,
  'pause.title': 'ПАУЗА', 'pause.resume': 'Продолжить', 'pause.map': 'Карта (M)', 'pause.toFree': 'Свободный режим', 'pause.toStory': 'Вернуться к сюжету',
  'pause.gfx': 'Графика: {0}', 'gfx.0': 'низкая', 'gfx.1': 'средняя', 'gfx.2': 'высокая',
  'pause.watch': 'Смотреть город (кинотур)', 'pause.fly': 'Свободный полёт над городом', 'pause.skip': 'Перемотать к следующему времени суток',
  'pause.lang': 'Язык: русский', 'pause.sound': 'Звук: {0}', 'on': 'вкл.', 'off': 'выкл.',
  'pause.keys': '<b>WASD</b> ходьба / езда · <b>Мышь</b> обзор · <b>F</b> машина · <b>Shift</b> бег / нитро · <b>Пробел</b> прыжок / ручник · <b>R</b> перевернуть · <b>C</b> камера · <b>ЛКМ</b> удар / выстрел · <b>ПКМ</b> прицел · <b>M</b> карта · <b>V</b> звук',
  'watch.back': '◂ Вернуться в игру (Enter)',
  'skip.to': 'Время: {0}',
  'hud.kmh': 'КМ/Ч', 'hud.cuffing': 'ВАС ЗАДЕРЖИВАЮТ', 'hud.sunstones': 'Солнечные камни {0}/{1}', 'hud.nitro': 'Нитро (Shift)',
  'hud.wp': 'Метка', 'hud.north': 'С', 'hud.mapHint': 'M карта',
  'free.banner': 'СВОБОДНЫЙ РЕЖИМ', 'free.bannerSub': 'Ни полиции, ни заданий. Любая машина, любая улица.',
  'free.toys': `<b>ИГРУШКИ</b> <span>(Tab — скрыть)</span>
        <div>${K('1')} спорткупе ${K('2')} болид ${K('3')} люкс-внедорожник ${K('4')} внедорожник ${K('5')} седан</div>
        <div>${K('6')} хэтчбек ${K('7')} такси ${K('8')} полиция ${K('9')} фургон ${K('0')} автобус / грузовик</div>
        <div>${K('Shift')} нитро &middot; ${K('K')} трамплин &middot; ${K('J')} стена из конусов &middot; ${K('G')} низкая гравитация &middot; ${K('X')} замедление</div>
        <div>${K('T')} телепорт (пляж, площадь, мост, доки) &middot; ${K('R')} перевернуть &middot; ${K('N')} время суток</div>
        <div>${K('M')} карта: поставьте метку и нажмите ${K('Enter')}, чтобы перенестись туда</div>`,
  'free.obj': `<b style="color:#6be3c8">СВОБОДНЫЙ РЕЖИМ</b> &middot; ${K('1')}&ndash;${K('0')} машины &middot; ${K('K')} трамплин &middot; ${K('T')} телепорт &middot; ${K('M')} карта &middot; ${K('Tab')} игрушки`,
  'free.ramp': 'Трамплин готов', 'free.cones': 'Стена из конусов!', 'free.lowg1': 'Низкая гравитация: ВКЛ.', 'free.lowg0': 'Низкая гравитация: выкл.',
  'free.slow1': 'Замедление: ВКЛ.', 'free.slow0': 'Замедление: выкл.', 'free.tp': 'Телепорт: <b>{0}</b>',
  'tp.beach': 'пляж с трамплинами', 'tp.piazza': 'площадь у базилики', 'tp.bridge': 'Чаячий мост', 'tp.jacaranda': 'Жакаранда-Хайтс', 'tp.docks': 'доки Железного причала', 'tp.mark': 'ваша метка',
  'free.noCar': 'Сейчас нет свободной машины: {0}', 'free.spawned': 'Машина подана: <b>{0}</b>',
  'story.back': 'Сюжет: задания и полиция вернулись',
  'cam.0': 'Камера: обычная', 'cam.1': 'Камера: дальняя', 'cam.2': 'Камера: ближняя',
  'sound.on': 'Звук включён', 'sound.off': 'Звук выключен',
  'car.hint': '{0} {1}: {2}', 'car.getIn': 'Сесть в машину', 'car.steal': 'Угнать машину',
  'car.stole': 'Угнано: <b>{0}</b>', 'car.reset': 'Машина на колёсах', 'car.noRoom': 'Здесь не выйти — мешает стена', 'car.fire': '<b style="color:#ff8a5c">Машина горит — выбирайтесь!</b>',
  'car.air': 'Полёт: <b>{0} с</b>',
  'dead.big': 'ВЫ ОТКЛЮЧИЛИСЬ', 'dead.sub': 'Вас доставили в клинику Святой Альбы · −200 $', 'dead.why': 'Вы потеряли сознание.',
  'bust.big': 'АРЕСТОВАН', 'bust.sub': 'Вас выпустили из участка Меридиана · залог −300 $', 'bust.why': 'Вас арестовали.',
  'money.plus': '<b style="color:#b8f5a0">+{0}</b> {1}',
  'cn.sedan': 'седан', 'cn.compact': 'хэтчбек', 'cn.sport': 'спорткупе', 'cn.taxi': 'такси', 'cn.police': 'полицейская машина', 'cn.van': 'фургон',
  'cn.suv': 'внедорожник', 'cn.luxury': 'люкс-внедорожник', 'cn.race': 'трековый болид', 'cn.bus': 'автобус', 'cn.truck': 'грузовик',
  'tut.foot': `<b>ПЕШКОМ</b><div>${K('W')}${K('A')}${K('S')}${K('D')} — идти, ${K('Shift')} — бежать, мышь — осмотреться (щёлкните, чтобы захватить курсор)</div><div>Подойдите к любой машине и нажмите ${K('F')}, чтобы её угнать.</div>`,
  'tut.drive': `<b>ЗА РУЛЁМ</b><div>${K('W')} газ &middot; ${K('S')} тормоз / задний ход &middot; ${K('A')}${K('D')} руль</div><div>${K('Пробел')} ручник: дёрните его в повороте, чтобы уйти в <b>занос</b> &middot; ${K('Shift')} нитро &middot; ${K('R')} перевернуть</div><div>Камера следует за машиной сама. ${K('F')} — выйти.</div>`,
  'tut.cops': `<b>ЗА ВАМИ ПОГОНЯ</b><div>Уйдите из поля зрения: сворачивайте за углы, прячьтесь за домами.</div><div>Пока вас не видят, звёзды мигают и заполняется <span style="color:#7fd8ff">синяя полоса</span> — заполните её, чтобы скрыться.</div><div>Не останавливайтесь рядом с патрульной машиной, иначе вас скрутят.</div>`,
  'tut.free': `<b>ОТОРВАЛИСЬ</b><div>Езжайте по <span style="color:#ffd23a">жёлтой линии</span> на мини-карте к маркеру. ${K('M')} — большая карта. Хотите просто покататься? <b>Esc</b> &rarr; <b>Свободный режим</b>.</div>`,
  'tut.map': `<b>КАРТА</b><div><span style="color:#ffd23a">Жёлтая линия</span> на мини-карте ведёт к цели. ${K('M')} — большая карта: щёлкните в любом месте, чтобы поставить <span style="color:#d58cff">метку</span> и проложить к ней маршрут.</div>`,
  'cr.assault': 'Нападение на прохожего', 'cr.hitped': 'Наезд на пешехода', 'cr.jack': 'Сообщение об угоне', 'cr.copcar': 'Таран полицейской машины', 'cr.cop': 'Нападение на полицейского',
  'cr.shoot': 'Стрельба на улице', 'cr.wreck': 'Опасное вождение', 'cr.killcop': 'Уничтожена полицейская машина', 'cr.heat': 'Погоня разгорается — подкрепление',
  'cop.lost': 'Вы оторвались от полиции. <b style="color:#7fd8ff">Розыск снят</b>',
  'cop.rookie': '<b style="color:#ffb36b">Бриза:</b> Хозяин позвонил в полицию. За тобой одна патрульная машина — сбрось её!',
  'cop.heli': 'К погоне подключился полицейский вертолёт',
  'brisa': '<b style="color:#ffb36b">Бриза:</b> {0}',
  'job.done': 'ДЕЛО СДЕЛАНО', 'job.doneMoney': 'Задание выполнено', 'job.failed': 'ПРОВАЛ', 'job.failToast': '<b style="color:#ff6a5a">Задание провалено.</b> {0} Вернитесь к жёлтому маркеру, чтобы попробовать снова.',
  'job.next': 'Следующее задание: <b>{0}</b> — езжайте к <span style="color:#ffd23a">жёлтому маркеру</span>', 'job.loseFirst': 'Сначала оторвитесь от полиции',
  'job.timeout': 'Время вышло.', 'job.free': 'Включён свободный режим.',
  'sum.cur': 'Текущее задание: {0}', 'sum.next': 'Следующее задание: {0} — ищите жёлтый маркер', 'sum.all': 'Все задания выполнены — город ваш',
  'sum.line': 'Задания {0}/{1} · Солнечные камни {2}/{3} · {4}',
  'tok.got': 'Солнечный камень {0}/{1}', 'tok.all': 'Все Солнечные камни Весперры!', 'tok.allBig': 'ВСЕ СОЛНЕЧНЫЕ КАМНИ',
  'gar.cost': '«Краска и рихтовка»: перекраска стоит 250 $', 'gar.done': '«Краска и рихтовка»: машину починили и перекрасили{0} · −250 $', 'gar.lost': ' — <b style="color:#7fd8ff">полиция потеряла след</b>',
  'm0.name': 'С возвращением', 'm0.tag': 'Марло Вэй снова в Весперре',
  'm0.intro': 'Марло! Ты всё-таки приехал. Раздобудь колёса и подъезжай ко мне к базилике. Любые колёса.',
  'm0.outro': 'Всё ещё лучший водила по эту сторону залива. Есть для тебя настоящая работа.',
  'm0.s0': 'Угоните машину: подойдите к любой (<b>WASD</b>, <b>Shift</b> — бег) и нажмите <b>F</b>',
  'm0.s1a': 'Хозяин вызвал полицию! <b>Оторвитесь</b>: скройтесь из виду, пока не заполнится синяя полоса',
  'm0.s1b': 'Езжайте к <b>Бризе</b> на площадь у базилики (жёлтый маркер)', 'm0.lose': 'Сначала оторвитесь от полиции',
  'm1.name': 'Горячий груз', 'm1.tag': 'Ящик из доков Железного причала',
  'm1.intro': 'В доках Железного причала ждёт ящик. Привези его в мой гараж в Жакаранда-Хайтс. Быстро и чисто.',
  'm1.outro': 'Ящик на месте. Ты стоишь каждой монеты.',
  'm1.s0': 'Садитесь за руль и езжайте в <b>доки Железного причала</b>',
  'm1.s1': 'Портовый патруль засёк погрузку! <b>Оторвитесь от полиции</b> и доставьте ящик в <b>гараж в Жакаранде</b>',
  'm1.timeout': 'Покупатель не дождался.', 'm1.loaded': 'Ящик погружен. В доках воют сирены!', 'm1.lose': 'Не приводите полицию в гараж — сначала оторвитесь',
  'm2.name': 'Соперник', 'm2.tag': 'Дарио Фенн метит на ваше место',
  'm2.intro': 'Дарио Фенн хвастается, что он лучший водила в городе. Его золотое купе где-то на улицах. Разбей его.',
  'm2.outro': 'Сегодня Дарио пойдёт домой пешком. Теперь в тебе никто не сомневается.',
  'm2.s0': 'Найдите <b style="color:#ff4fd8">золотое купе</b> Дарио (розовый квадрат на карте) и <b>разбейте его</b>',
  'm2.timeout': 'Дарио ушёл.', 'm2.vanished': 'Дарио пропал.', 'm2.taunt': '<b style="color:#ff4fd8">Дарио:</b> Погоняться захотел? Догони!',
  'm3.name': 'Гонка на закате', 'm3.tag': 'Уличная гонка до маяка',
  'm3.intro': 'Каждый вечер богатенькие детки гоняют от Берега до маяка. Побей их время — и приз твой.',
  'm3.outro': 'Новый рекорд Чаячьего моста! Детки просят автограф.',
  'm3.car': 'Сядьте в машину — гонка вот-вот начнётся', 'm3.final': 'Финишная прямая! Через <b>Чаячий мост</b> к <b>маяку</b>', 'm3.cp': 'Контрольная точка <b>{0}/{1}</b>',
  'm3.timeout': 'Слишком медленно — гонщики уехали.', 'm3.go': '3… 2… 1… <b>ПОЕХАЛИ!</b> Проходите синие контрольные точки, пока не вышло время.',
  'm4.name': 'Последний луч', 'm4.tag': 'Последнее дело до заката',
  'm4.intro': 'Сегодня биржа «Солнечный шпиль» везёт выручку в инкассаторском грузовике. Останови его, забери деньги и жди меня у маяка. Это наше главное дело.',
  'm4.outro': 'Мы сделали это, Марло. Весперра наша. Наслаждайся вечером.',
  'm4.s0': 'Найдите машину, догоните <b style="color:#ff4fd8">инкассаторский грузовик</b> и <b>тараньте его</b>, пока он не встанет',
  'm4.timeout': 'Грузовик доехал до хранилища.', 'm4.none': 'Сегодня грузовика не будет.', 'm4.away': 'Грузовик ушёл.', 'm4.radio': 'Охрана вызвала подмогу по рации!',
  'm4.s1': 'Грузовик обездвижен. <b>Заберите деньги</b> из кузова — пешком',
  'm4.s2a': 'Эти деньги нужны всей полиции Весперры. <b>Оторвитесь</b> и доберитесь до <b>маяка на Чаячьем острове</b>',
  'm4.s2b': 'Отвезите деньги Бризе к <b>маяку на Чаячьем острове</b>',
  'm4.cash': '<b style="color:#ffd23a">$$$</b> Мешки с деньгами у вас! Теперь за вами весь город.', 'm4.lose': 'Сбросьте хвост, прежде чем встречаться с Бризой',
  'map.title': 'КАРТА ВЕСПЕРРЫ', 'map.legend': 'ЛЕГЕНДА',
  'map.help': `<b>Щелчок</b> — метка · <b>Тянуть</b> — сдвиг · <b>Колесо</b> — масштаб · ${K('Пробел')} — ко мне · ${K('M')}/${K('Esc')} — закрыть`,
  'map.helpFree': `${K('Enter')} — телепорт к метке`,
  'map.you': 'Вы', 'map.goal': 'Цель задания', 'map.job': 'Начало задания', 'map.target': 'Машина-цель', 'map.wp': 'Ваша метка', 'map.route': 'Маршрут',
  'map.police': 'Полиция', 'map.heli': 'Полицейский вертолёт', 'map.search': 'Зона поиска', 'map.garage': '«Краска и рихтовка»', 'map.sunstone': 'Солнечный камень (рядом)',
  'map.wpSet': 'Метка поставлена · {0}', 'map.wpNone': 'Метки нет · щёлкните по карте, чтобы поставить', 'map.wpArrive': 'Вы на месте', 'map.wpCleared': 'Метка снята',
  'map.goalDist': 'Цель · {0}',
  'lm.sunspire': 'Солнечный шпиль', 'lm.basilica': 'Базилика', 'lm.wheel': 'Солнечное колесо', 'lm.lighthouse': 'Маяк', 'lm.span': 'Чаячий мост', 'lm.observatory': 'Обсерватория',
  'lm.clinic': 'Клиника Св. Альбы', 'lm.precinct': 'Полицейский участок', 'lm.gardens': 'Сады Меридиана',
};

const DICT = { en: EN, ru: RU };
export function t(key, ...a) {
  let s = DICT[lang][key];
  if (s === undefined) { s = EN[key]; if (s === undefined) return key; }
  if (typeof s === 'function') return s(...a);
  return a.length ? s.replace(/\{(\d)\}/g, (_, i) => a[+i] ?? '') : s;
}
// a car's display name, capitalised for HUD labels
export const carName = (type) => t('cn.' + type);
export const capName = (type) => { const s = carName(type); return s.charAt(0).toUpperCase() + s.slice(1); };

// keep each "key + label" pair on one line: <kbd>K</kbd> ramp -> <span class="nw">…</span>
export const nowrapKeys = (html) => html.replace(/((?:<kbd>[^<]*<\/kbd>(?:&ndash;)?)+\s*[^<&·]*?)(?=\s*(?:<kbd>|&middot;|·|<\/div>|$))/g, '<span style="white-space:nowrap">$1</span>');
// static page elements marked with data-i18n="key" (innerHTML)
export function applyStatic() {
  for (const el of document.querySelectorAll('[data-i18n]')) el.innerHTML = t(el.dataset.i18n);
  document.title = t('doc.title');
}
document.documentElement.lang = lang;
if (document.body) document.body.classList.toggle('lang-ru', lang === 'ru');
