/**
 * Solmara: Sun & Sirens — English & Russian Localization System (Stage 5).
 * Persists player language preference in localStorage ('solmara_lang') and supports
 * instant live switching across every screen, HUD element, mission, map, tutorial,
 * controls reference, toast, and Watch Mode without reloading the page.
 */

const STORAGE_KEY = 'solmara_lang';

const STRINGS = {
  en: {
    // Document & Loading
    'doc.title': 'Solmara: Sun & Sirens — Open-World Riviera Crime Action',
    'loading.title': 'SOLMARA',
    'loading.subtitle': 'Sun & Sirens · Loading 3D models & PBR textures…',
    'loading.progress': 'Loading 3D models & PBR textures… {pct}%',
    'loading.building': 'Building Solmara harbor city…',

    // Language toggle
    'lang.label': 'Language',
    'lang.en': 'EN',
    'lang.ru': 'РУС',
    'lang.name.en': 'English',
    'lang.name.ru': 'Русский',

    // Title Screen
    'title.kicker': 'OPEN-WORLD RIVIERA CRIME ACTION',
    'title.main': 'SOLMARA',
    'title.sub': 'SUN & SIRENS',
    'title.pitch': 'Explore seven living coastal districts in Story Mode — five syndicate heists and 5-star Policia chases — or launch <b>Free Mode</b> with zero police, instant car spawning, stunt ramps, low gravity, and unlimited nitro.',
    'title.btn.story': 'PLAY STORY',
    'title.btn.free': 'FREE MODE',
    'title.btn.trailer': 'TRAILER',
    'title.btn.tour': 'Watch Tour',
    'title.btn.fly': 'Free Flight',
    'title.btn.controls': 'Controls',

    // Stage 6 Launch Trailer Title Cards & End Logo
    'trailer.exit': 'Exit Trailer [Esc]',
    'trailer.c1.kicker': 'WELCOME TO THE COAST',
    'trailer.c1.line1': 'SEVEN DISTRICTS.',
    'trailer.c1.line2': 'ONE SUNLIT METROPOLIS.',
    'trailer.c2.kicker': 'STORY MODE · 5 HEISTS',
    'trailer.c2.line1': 'EVERY PARADISE',
    'trailer.c2.line2': 'HAS A PRICE.',
    'trailer.c3.kicker': '5-STAR POLICIA PURSUIT',
    'trailer.c3.line1': 'OWN THE STREETS.',
    'trailer.c3.line2': 'OUTRUN THE SIRENS.',
    'trailer.c4.kicker': 'FREE MODE SANDBOX',
    'trailer.c4.line1': 'NO POLICE. NO LIMITS.',
    'trailer.c4.line2': 'SPAWN. JUMP. BREAK EVERY RULE.',
    'trailer.c5.line1': 'DRIVE. DRIFT. DEFY.',
    'trailer.c5.line2': '',
    'trailer.logo.title': 'SOLMARA',
    'trailer.logo.sub': 'SUN & SIRENS',
    'trailer.logo.tagline': 'STORY MODE  ·  FREE MODE  ·  PLAY NOW',
    'title.hint': 'Click <b>PLAY STORY</b> (or press <b>Enter</b>) · Open the city map anytime with <b>M</b>',
    'title.ctrl.move': '<span>WASD</span> Walk / Drive',
    'title.ctrl.car': '<span>F / E</span> Enter &amp; Exit Any Car',
    'title.ctrl.map': '<span>M</span> Full City Map &amp; Waypoint',
    'title.ctrl.drift': '<span>Space</span> Jump / Handbrake Drift',
    'title.ctrl.boost': '<span>Shift</span> Sprint / Nitro Turbo',
    'title.ctrl.weapons': '<span>1–3 / Q</span> Weapon · <span>LMB</span> Fire',
    'title.ctrl.free': '<span>V / B / X</span> Free Mode: Cars · Ramp · Hop',
    'title.ctrl.menu': '<span>Esc / T</span> Menu · Time of Day',

    // Controls Screen
    'controls.kicker': 'SOLMARA: SUN & SIRENS',
    'controls.title': 'CONTROLS',
    'controls.close': 'Close [Esc]',
    'controls.sec.foot': 'On Foot',
    'controls.sec.drive': 'Driving',
    'controls.sec.map': 'Map, Missions & Menus',
    'controls.sec.free': 'Free Mode Sandbox',
    'controls.foot.move': 'Walk & move',
    'controls.foot.look': 'Look & aim (click to lock)',
    'controls.foot.sprint': 'Sprint',
    'controls.foot.jump': 'Jump',
    'controls.foot.enter': 'Enter / hijack nearest vehicle',
    'controls.foot.fire': 'Shoot / melee punch',
    'controls.foot.aim': 'Over-the-shoulder aim zoom',
    'controls.foot.weapons': 'Switch weapon (Melee / 9mm / SMG)',
    'controls.drive.accel': 'Accelerate / Brake & Reverse',
    'controls.drive.steer': 'Steer',
    'controls.drive.drift': 'Handbrake drift (charges Nitro)',
    'controls.drive.nitro': 'Nitro Turbo boost',
    'controls.drive.look': 'Free look around car (auto-centers)',
    'controls.drive.exit': 'Exit / bail out of vehicle',
    'controls.drive.shoot': 'Drive-by shot',
    'controls.drive.horn': 'Horn / toggle police siren',
    'controls.drive.cam': 'Cycle chase camera distance',
    'controls.drive.reset': 'Reset vehicle onto nearest road',
    'controls.map.open': 'Open / close Full-Screen City Map',
    'controls.map.mark': 'Left-click map to set GPS waypoint · Right-click to clear',
    'controls.map.menu': 'Pause Menu (Missions, Mode, Language)',
    'controls.map.mission': 'Quick-start next Story Mission',
    'controls.map.time': 'Cycle Time of Day · - / = scrub smoothly',
    'controls.map.mute': 'Mute / unmute audio',
    'controls.map.hud': 'Hide / show HUD',
    'controls.free.cars': 'Spawn any vehicle anywhere',
    'controls.free.ramp': 'Drop portable stunt ramp ahead',
    'controls.free.hop': 'Hydraulics stunt hop',
    'controls.free.paint': 'Instant metallic respray & repair',
    'controls.free.nitro': 'Toggle Infinite Nitro',
    'controls.free.grav': 'Toggle Low Gravity',
    'controls.key.mouse': 'Mouse',
    'controls.key.lmb': 'LMB',
    'controls.key.rmb': 'RMB',
    'controls.key.space': 'Space',
    'controls.key.scroll': 'Scroll',
    'controls.key.mapclick': 'Map Click',

    // Tutorial (New-Player Story Onboarding)
    'tut.kicker': 'QUICK GUIDE',
    'tut.skip': 'Dismiss',
    'tut.step1.title': '1/3 · Grab Your Ride',
    'tut.step1.body': 'Walk toward the red Riviera Spider GT ahead and press <b>[F]</b> to get in.',
    'tut.step2.title': '2/3 · Follow the Minimap',
    'tut.step2.body': 'Follow the gold GPS line on the minimap to the Gold Beacon — or press <b>[M]</b> to open the full city map and set your own mark.',
    'tut.step3.title': '3/3 · Drive, Drift & Escape',
    'tut.step3.body': 'Hold <b>[Space]</b> to drift, <b>[Shift]</b> for Nitro, and <b>[LMB]</b> to fire. If Policia spot you, break line of sight to clear your stars!',

    // HUD
    'hud.freeRoam': 'FREE ROAM',
    'hud.freeMode': 'FREE MODE',
    'hud.freeModeBadge': 'FREE MODE · NO POLICE',
    'hud.progress': 'Missions {done}/5 · Stashes {stashes}/12',
    'hud.freeProgress': 'Top {speed} km/h · Jump {jump} m',
    'hud.freeGoal': 'Open City Sandbox — Zero Police, Zero Pressure',
    'hud.freeSub': '[M] City Map · [V] Cars · [B] Ramp · [X] Hop · [O] Respray',
    'hud.freeGoalWp': 'GPS Route Active — Follow the magenta line to your mark',
    'hud.freeSubWp': '{dist} · Press [M] to move or clear waypoint',
    'hud.spotted': 'SPOTTED',
    'hud.evading': 'EVADING',
    'hud.fpsUnit': 'FPS',
    'hud.vital.hp': 'HP',
    'hud.vital.ar': 'AR',
    'hud.vital.st': 'ST',
    'hud.speedo.unit': 'KM/H',
    'hud.speedo.car': 'CAR',
    'hud.speedo.nos': 'NOS',
    'hud.speedo.hintsStory': '<b>SPACE</b> Drift · <b>SHIFT</b> Nitro · <b>M</b> Map · <b>F</b> Exit',
    'hud.speedo.hintsFree': '<b>SPACE</b> Drift · <b>SHIFT</b> Nitro · <b>M</b> Map · <b>X</b> Hop · <b>V</b> Cars',
    'hud.arrestTitle': 'POLICIA DETAINING — ESCAPE!',
    'hud.north': 'N',
    'hud.minimapHint': '[M] Map',
    'hud.distM': '{n} m',
    'hud.distKm': '{n} km',
    'hud.onfoot.car': '<b>F</b> Car',
    'hud.onfoot.shoot': '<b>LMB</b> Shoot',
    'hud.onfoot.aim': '<b>RMB</b> Aim',
    'hud.onfoot.weapons': '<b>1–3</b> Weapons',
    'hud.onfoot.map': '<b>M</b> Map',
    'hud.onfoot.mission': '<b>N</b> Mission',
    'hud.onfoot.menu': '<b>Esc</b> Menu',
    'hud.ctx.take': 'Take',
    'hud.ctx.hijack': 'Hijack',
    'hud.ctx.drive': 'Drive',
    'hud.ctx.vehicle': '<b>[F]</b> {action} {label}',
    'hud.ctx.garage': '<b>{name}</b> · Respray &amp; Repair Ready',

    // Free Mode Sandbox Bar & Drawers
    'fm.cars': '<b>V</b> Cars',
    'fm.ramp': '<b>B</b> Ramp',
    'fm.hop': '<b>X</b> Hop',
    'fm.paint': '<b>O</b> Respray',
    'fm.nitro': '<b>I</b> Inf. Nitro',
    'fm.grav': '<b>L</b> Low Grav',
    'fm.map': '<b>M</b> Map',
    'fm.tp': 'Teleport ▾',
    'fm.clear': 'Clear Ramps',
    'spawner.kicker': 'SOLMARA GARAGE · FREE MODE',
    'spawner.title': 'SPAWN ANY VEHICLE',
    'spawner.close': 'Close [V]',
    'tp.title': 'JUMP TO PLAYGROUND',

    // Pause / Game Menu
    'pause.kicker': 'SOLMARA: SUN & SIRENS',
    'pause.title': 'GAME MENU',
    'pause.resume': 'Resume [Esc]',
    'pause.sec.missions': 'Story Missions',
    'pause.sec.mode': 'Game Mode',
    'pause.sec.watch': 'Watch the Living City',
    'pause.sec.time': 'Time of Day',
    'pause.sec.options': 'Options & Language',
    'pause.sec.stats': 'Career Stats',
    'pause.btn.story': 'Story Mode',
    'pause.btn.free': 'Free Mode',
    'pause.btn.map': 'Full Map [M]',
    'pause.btn.controls': 'Controls',
    'pause.btn.tour': 'Cinematic Tour',
    'pause.btn.fly': 'Free Flight',
    'pause.btn.orbit': 'Orbit View',
    'pause.time.noon': 'Noon',
    'pause.time.golden': 'Golden',
    'pause.time.sunset': 'Sunset',
    'pause.time.night': 'Night',
    'pause.time.dawn': 'Dawn',
    'pause.opt.soundOn': 'Sound: ON',
    'pause.opt.soundOff': 'Sound: OFF',
    'pause.opt.gfxHigh': 'Graphics: High',
    'pause.opt.gfxPerf': 'Graphics: Performance',
    'pause.badge.active': 'ACTIVE',
    'pause.badge.done': 'DONE',
    'pause.stat.mode': 'Mode',
    'pause.stat.modeStory': 'Story',
    'pause.stat.modeFree': 'Free Sandbox',
    'pause.stat.cash': 'Cash',
    'pause.stat.missions': 'Missions',
    'pause.stat.stashes': 'Gold Stashes',
    'pause.stat.topSpeed': 'Top Speed',
    'pause.stat.bestJump': 'Best Jump',
    'pause.unit.kmh': '{n} km/h',
    'pause.unit.m': '{n} m',

    // Watch Mode HUD
    'watch.return': 'Return to Game [Enter]',
    'watch.cityName': 'SOLMARA',
    'watch.mode.tour': 'CINEMATIC TOUR',
    'watch.mode.orbit': 'ORBIT',
    'watch.mode.fly': 'FREE FLIGHT',
    'watch.mode.street': 'STREET LEVEL',
    'watch.bayLine': 'Bay of Solmara · Living Harbor & Suspension Bridge',
    'watch.ctrl.orbit': '<b>Drag</b> Orbit',
    'watch.ctrl.zoom': '<b>Scroll</b> Zoom',
    'watch.ctrl.tour': '<b>1</b> Tour',
    'watch.ctrl.fly': '<b>2</b> Free Fly',
    'watch.ctrl.street': '<b>3</b> Street',
    'watch.ctrl.views': '<b>V</b> Views',
    'watch.ctrl.time': '<b>T</b> Time',
    'watch.ctrl.scrub': '<b>-/=</b> Scrub',
    'watch.ctrl.clock': '<b>P</b> Clock',
    'watch.ctrl.sound': '<b>U</b> Sound',
    'watch.ctrl.hud': '<b>H</b> Hide HUD',

    // Full-Screen Map
    'map.kicker': 'SOLMARA NAVIGATION',
    'map.title': 'CITY MAP',
    'map.close': 'Close [M]',
    'map.backMenu': 'Menu',
    'map.center': 'Center',
    'map.reset': 'Reset',
    'map.clearMark': 'Clear Mark',
    'map.teleportMark': 'Teleport to Mark',
    'map.legendTitle': 'LEGEND',
    'map.legend.player': 'You (Marco Vega)',
    'map.legend.waypoint': 'Your Mark & GPS Route',
    'map.legend.mission': 'Mission Objective',
    'map.legend.missionStart': 'Available Story Mission',
    'map.legend.police': 'Policia & Vision Cone',
    'map.legend.heli': 'Police Helicopter',
    'map.legend.garage': 'Costa Auto Bay (Repair)',
    'map.legend.garageFree': 'Costa Auto Bay (Repair & Paint)',
    'map.legend.ramp': 'Stunt Jump Ramp',
    'map.legend.stash': 'Gold Stash',
    'map.legend.medkit': 'First-Aid Medkit',
    'map.legend.landmark': 'City Landmark',
    'map.statusTitle': 'GPS & LOCATION',
    'map.curDistrict': 'Current District',
    'map.curMode': 'Mode',
    'map.waypointNone': 'No mark placed',
    'map.waypointNoneHint': 'Left-click anywhere on land to set a GPS route.',
    'map.waypointActive': 'Mark in {district}',
    'map.waypointDist': 'Route distance: {dist}',
    'map.footerHint': '<b>Left-Click</b> Set Mark · <b>Right-Click</b> Clear Mark · <b>Drag</b> Pan · <b>Scroll</b> Zoom · <b>M / Esc</b> Close',
    'map.hover.player': 'Marco Vega (You)',
    'map.hover.waypoint': 'Custom Mark',
    'map.hover.police': 'Policia Patrol',
    'map.hover.policePursuit': 'Pursuing Policia',
    'map.hover.heli': 'Policia Helicopter',
    'map.hover.roadblock': 'Police Roadblock',
    'map.hover.medkit': 'Tactical Medkit',
    'map.hover.stash': 'Gold Stash: {name}',
    'map.hover.missionGoal': 'Objective: {label}',
    'map.hover.missionStart': '{code}: {title} (${reward})',
    'map.toast.markSet': 'GPS MARK SET — {district} ({dist})',
    'map.toast.markSnapped': 'GPS MARK SNAPPED TO NEAREST ROAD — {district}',
    'map.toast.markCleared': 'GPS MARK CLEARED',
    'map.toast.markReached': 'WAYPOINT REACHED!',

    // Outcomes
    'outcome.detained': 'DETAINED',
    'outcome.flatlined': 'FLATLINED',
    'outcome.detainedDetail': 'Bail Paid: ${penalty} · Released outside Aurelia Central Precinct',
    'outcome.flatlinedDetail': 'Clinic Fee: ${penalty} · Discharged at Hospital Solmara Plaza',
    'outcome.continue': 'Continue [Space]',

    // Toasts & System Messages
    'toast.freeModeRestored': 'FREE MODE — HEALTH RESTORED',
    'toast.copWrecked': 'POLICIA CRUISER WRECKED!',
    'toast.needGarageCash': 'NEED $250 FOR COSTA AUTO BAY',
    'toast.garageHeatCleared': '{name} — REPAIRED & HEAT CLEARED!',
    'toast.garageRepaired': '{name} — REPAIRED & RESPRAYED!',
    'toast.wanted.1': 'PATROL ALERT',
    'toast.wanted.2': 'ACTIVE PURSUIT',
    'toast.wanted.3': 'ROADBLOCKS & CHOPPER',
    'toast.wanted.4': 'HARBOR LOCKDOWN',
    'toast.wanted.5': 'CITYWIDE SIEGE',
    'toast.escaped': 'ESCAPED {stars}★ PURSUIT! +${bonus}',
    'toast.heatCleared': 'HEAT CLEARED!',
    'toast.roadblockAhead': 'POLICE ROADBLOCK AHEAD!',
    'toast.roadblockSmashed': 'ROADBLOCK SMASHED! +$100',
    'toast.rampsCleared': 'CUSTOM STUNT RAMPS CLEARED',
    'toast.activeMission': 'ACTIVE: {title}',
    'toast.audioOn': 'AUDIO ON',
    'toast.audioMuted': 'AUDIO MUTED',
    'toast.freeStart': 'FREE MODE · [V] CARS · [B] RAMP · [M] MAP',
    'toast.storyStart': 'SOLMARA · GRAB THE SPIDER [F]!',
    'toast.storyRadioStart': 'Elena: "Marco — grab the red Riviera Spider right ahead [F] and roll into the Gold Beacon. A Directorate courier is moving dirty cash across the bay!"',
    'toast.modeFree': 'FREE MODE — NO POLICE · [V] CARS · [M] MAP',
    'toast.modeStory': 'STORY MODE — MISSIONS & POLICIA ACTIVE',
    'toast.spawned': 'SPAWNED: {label}',
    'toast.rampDropped': 'STUNT RAMP DROPPED AHEAD [B]!',
    'toast.stuntHop': 'STUNT HOP!',
    'toast.needCarRespray': 'GET IN OR NEAR A CAR TO RESPRAY',
    'toast.resprayed': '{label} — FRESH PAINT & REPAIRED!',
    'toast.infNitroOn': 'INFINITE NITRO: ON',
    'toast.infNitroOff': 'INFINITE NITRO: OFF',
    'toast.lowGravOn': 'LOW GRAVITY: ON — BIG AIR!',
    'toast.lowGravOff': 'LOW GRAVITY: OFF',
    'toast.teleported': 'TELEPORTED: {name}',
    'toast.backOnStreets': 'BACK ON THE STREETS OF SOLMARA',
    'toast.stolenCop': 'STOLEN POLICE INTERCEPTOR!',
    'toast.bailout': 'TUCK & ROLL BAILOUT!',
    'toast.vehFlipped': 'VEHICLE FLIPPED & REPAIRED!',
    'toast.vehReset': 'VEHICLE RESET TO ROAD',
    'toast.engineCrit': 'ENGINE CRITICAL — BAIL OUT [F]!',
    'toast.driftBonus': 'DRIFT! +${bonus}',
    'toast.carLostBay': 'CAR LOST IN THE BAY!',
    'toast.airTime': 'AIR TIME! {dist} m ({ramp}) +${reward}',
    'toast.nearMiss': 'NEAR MISS! +$40',
    'toast.enforcerDown': 'SYNDICATE ENFORCER DOWN +$150',
    'toast.stashFound': 'GOLD STASH ({found}/12): {name} +$500',
    'toast.medkit': 'MEDKIT COLLECTED · +55 HP / +35 ARMOR',

    // Missions (Dynamic Objectives & Toasts)
    'mission.started': 'MISSION STARTED: {title}',
    'mission.allComplete': 'KING OF SOLMARA! ALL 5 MISSIONS COMPLETE (+${reward})',
    'mission.complete': 'MISSION COMPLETE: {title} (+${reward})',
    'mission.radioAllDone': 'Elena: "Unbelievable, Marco — the Directorate is finished and Solmara is yours! Enjoy the coast."',
    'mission.radioDone': 'Elena: "Clean work on {title}! ${reward} wired. Head to the next gold beacon whenever you\'re ready."',
    'mission.freeRoamKing': 'KING OF SOLMARA — Hunt remaining Gold Stashes ({found}/12)',
    'mission.freeRoamKingSub': 'Nearest Stash: {name} · Replay any mission via [Esc]',
    'mission.legend': '100% SOLMARA LEGEND — All Missions & Gold Stashes Completed!',
    'mission.legendSub': 'Press [Esc] to replay any heist or [M] to explore the coast',
    'mission.beaconGoal': 'Drive into the Gold Beacon: {title} ({district})',
    'mission.beaconSub': 'Press [N] to quick-start · [M] to open full city map',

    'm1.s1.goal': 'Intercept & disable the Gold Courier Sedan (ram or shoot!)',
    'm1.s1.sub': 'Courier Condition: {pct}%',
    'm1.s1.label': 'Gold Courier',
    'm1.s1.disabled': 'COURIER DISABLED — GRAB THE GOLD LEDGER!',
    'm1.s2.goal': 'Pick up the dropped Gold Ledger Case!',
    'm1.s2.sub': 'Watch out for responding Policia!',
    'm1.s2.label': 'Gold Ledger',
    'm1.s2.secured': 'LEDGER SECURED — DELIVER TO FARO SOLMARA!',
    'm1.s3.goal': 'Cross Puente del Sol & deliver the ledger to Faro Solmara!',
    'm1.s3.subChase': 'Outrun the police across the harbor bridge!',
    'm1.s3.subCalm': 'Approach the green beacon at the lighthouse',
    'm1.s3.label': 'Faro Solmara Drop',

    'm2.s1.goal': 'Collect all 3 Syndicate Crates along Canale Verde',
    'm2.s1.sub': 'Crates Collected: {done} / 3',
    'm2.s1.label': 'Contraband Crate',
    'm2.s1.crate': 'CONTRABAND CRATE {done}/3 SECURED!',
    'm2.s1.allCrates': 'ALL CRATES STASHED — ESCAPE TO SOLVANA ALTA!',
    'm2.s2.goal': 'Climb Solvana Alta & drop the haul at Piazza Campana!',
    'm2.s2.sub': 'Take the terracotta hillside switchbacks',
    'm2.s2.label': 'Solvana Piazza Drop',

    'm3.failed': 'PROTOTYPE DESTROYED — MISSION FAILED ([R] to Retry)',
    'm3.s1.goal': 'Infiltrate Porto Ferro & steal the Turquoise V12 Prototype [F]',
    'm3.s1.sub': 'Eliminate or slip past the dock guards',
    'm3.s1.label': 'V12 Prototype',
    'm3.s1.boosted': 'PROTOTYPE BOOSTED — DELIVER TO MUSEO SOLMARA!',
    'm3.s1.radio': 'Elena: "Alarms are tripping across the port! 3-star lockdown — punch it to Museo Solmara!"',
    'm3.s2.goalIn': 'Deliver the V12 Prototype intact to Museo Solmara!',
    'm3.s2.goalOut': 'Get back inside the Turquoise V12 Prototype!',
    'm3.s2.sub': 'Prototype Integrity: {pct}%',
    'm3.s2.label': 'Museo Solmara Buyer',

    'm4.s1.goal': 'Destroy all 3 Directorate Signal Relay Vans near Observatorio Helios',
    'm4.s1.sub': 'Signal Vans Remaining: {alive} / 3',
    'm4.s1.label': 'Signal Relay Van',
    'm4.s1.done': 'ALL RELAYS DESTROYED — RENDEZVOUS AT LA RIBERA PIER!',
    'm4.s1.radio': 'Elena: "Signals are dead! Police chopper is airborne — get down to the Ferris Wheel pier!"',
    'm4.s2.goal': 'Rendezvous with Elena at Muelle del Sol Ferris Wheel Pier!',
    'm4.s2.sub': 'Head west down Avenida del Sol to La Ribera',
    'm4.s2.label': 'La Ribera Pier Rendezvous',

    'm5.s1.goalIn': 'HOLD THE VAULT PERIMETER — CRACKING LOCKS!',
    'm5.s1.goalOut': 'Return to the Torre Solmara Vault Zone!',
    'm5.s1.sub': 'Vault Breach: {pct}% ({sec}s)',
    'm5.s1.label': 'Torre Solmara Vault',
    'm5.s1.cracked': 'VAULT CRACKED — 4-STAR LOCKDOWN! HIT THE ESCAPE ROUTE!',
    'm5.s1.radio': 'Elena: "We have the gold! Full harbor lockdown — tear through the 3 escape checkpoints to the Marina!"',
    'm5.s2.goal': 'Hit Escape Checkpoint {idx}/3: {name}',
    'm5.s2.sub': 'Full 4-Star Pursuit — Keep Moving!',
    'm5.s2.cleared': 'CHECKPOINT {idx}/3 CLEARED!',
    'm5.s2.finalDash': 'FINAL DASH — EXTRACT AT LA RIBERA MARINA!',
    'm5.s3.goal': 'Reach the La Ribera Marina Extraction Slip!',
    'm5.s3.sub': 'Final getaway — bring the Solmara Score home!',
    'm5.s3.label': 'Marina Extraction',
    'm5.cp.0': 'Puente Central (Grand Canal)',
    'm5.cp.1': 'Avenida del Sol Boulevard',
    'm5.cp.2': 'Puente del Sol Mid-Span',

    // Time Phases
    'phase.Dawn': 'Dawn',
    'phase.Morning': 'Morning',
    'phase.Noon': 'Noon',
    'phase.Afternoon': 'Afternoon',
    'phase.Golden Hour': 'Golden Hour',
    'phase.Sunset': 'Sunset',
    'phase.Blue Hour': 'Blue Hour',
    'phase.Night': 'Night',

    // Weapons
    'weapon.fists': 'Melee',
    'weapon.pistol': '9mm Sidearm',
    'weapon.smg': 'Micro-SMG',

    // Vehicles & Tags
    'veh.hyper': 'Solmara V12 Proto',
    'veh.conv': 'Riviera Spider GT',
    'veh.sedan': 'Aurelia Saloon',
    'veh.compact': 'Coastal Urban SUV',
    'veh.taxi': 'Solmara Taxi',
    'veh.police': 'Policia Interceptor',
    'veh.ambulance': 'Solmara Med-Response',
    'veh.truck': 'Porto Heavy Hauler',
    'veh.firetruck': 'Solmara Fire Engine',
    'veh.bus': 'Solmara Transit Bus',
    'veh.courier': 'Directorate Gold Sedan',
    'veh.signal_van': 'Signal Relay Truck',

    'vehTag.SUPERCAR': 'SUPERCAR',
    'vehTag.SPORTS': 'SPORTS',
    'vehTag.COUPE': 'COUPE',
    'vehTag.SUV': 'SUV',
    'vehTag.CAB': 'CAB',
    'vehTag.PURSUIT': 'PURSUIT',
    'vehTag.RESCUE': 'RESCUE',
    'vehTag.TRUCK': 'TRUCK',
    'vehTag.HEAVY': 'HEAVY',
    'vehTag.TRANSIT': 'TRANSIT',

    // Districts
    'dist.aurelia.name': 'Aurelia Core',
    'dist.aurelia.tag': 'Art-Deco Financial Towers & Civic Plazas',
    'dist.solvana.name': 'Solvana Alta',
    'dist.solvana.tag': 'Sun-Baked Terraced Old Quarter',
    'dist.ribera.name': 'La Ribera',
    'dist.ribera.tag': 'Palm Boardwalk, Golden Cove & Marina',
    'dist.canale.name': 'Canale Verde',
    'dist.canale.tag': 'Waterside Markets, Lofts & Arched Bridges',
    'dist.porto.name': 'Porto Ferro',
    'dist.porto.tag': 'Deep-Water Container Terminal & Gantry Cranes',
    'dist.jardines.name': 'Jardines de Mirador',
    'dist.jardines.tag': 'Terraced Botanical Park & Museo Solmara',
    'dist.helios.name': 'Cabo Helios & Punta Faro',
    'dist.helios.tag': 'Observatory Headland, Bay Bridge & Lighthouse Spit',
    'dist.helios_short': 'Cabo Helios',
    'dist.faro_short': 'Punta Faro',

    // Landmarks
    'lm.torre_solmara': 'Torre Solmara',
    'lm.plaza_del_sol': 'Plaza del Sol',
    'lm.puente_del_sol': 'Puente del Sol',
    'lm.helios_observatory': 'Observatorio Helios',
    'lm.torre_campana': 'Torre Campana',
    'lm.museo_solmara': 'Museo Solmara',
    'lm.rueda_del_mar': 'Muelle del Sol Pier',
    'lm.faro_solmara': 'Faro Solmara',
    'lm.porto_ferro_berth': 'Porto Ferro Terminal',

    // Garages
    'garage.garage_aurelia': 'Aurelia Auto Bay',
    'garage.garage_ribera': 'La Ribera Paintworks',
    'garage.garage_porto': 'Porto Ferro Bodyshop',

    // Ramps & Jump Labels
    'ramp.ramp_marina': 'Marina Leap',
    'ramp.ramp_ribera': 'Boardwalk Launch',
    'ramp.ramp_porto': 'Crane Yard Vault',
    'ramp.ramp_faro': 'Breakwater Jump',
    'ramp.ramp_park': 'Museo Flight',
    'ramp.ramp_canale': 'Canal Promenade Hop',
    'ramp.custom': 'Custom Stunt Ramp',
    'ramp.hydraulics': 'Hydraulics Hop',
    'ramp.hillCrest': 'Hill Crest Jump',

    // Teleport Spots
    'tp.plaza': 'Avenida Aurelia',
    'tp.marina': 'Marina Leap Ramp',
    'tp.bridge': 'Puente del Sol',
    'tp.cliff': 'Cabo Helios Cliff',
    'tp.harbor': 'Porto Ferro Yard',
    'tp.hills': 'Solvana Switchbacks',

    // Gold Stashes
    'stash.st_1': 'Plaza del Sol Terrace',
    'stash.st_2': 'Torre Solmara Colonnade',
    'stash.st_3': 'Canale Market Quay',
    'stash.st_4': 'Grand Canal Basin',
    'stash.st_5': 'Muelle del Sol Pier Tip',
    'stash.st_6': 'La Ribera Golden Cove',
    'stash.st_7': 'Solvana Fountain Piazza',
    'stash.st_8': 'Torre Campana Overlook',
    'stash.st_9': 'Museo Solmara Pergola',
    'stash.st_10': 'Observatorio Helios Rim',
    'stash.st_11': 'Porto Ferro Crane Quay',
    'stash.st_12': 'Faro Solmara Lighthouse',

    // Missions Metadata
    'mdef.0.title': 'SUNLIT INTERCEPT',
    'mdef.0.district': 'Aurelia Core → Punta Faro',
    'mdef.0.briefing': 'Elena: "A Directorate courier is speeding down Avenida del Sol in a gold sedan. Intercept him, grab the ledger, and drop it at Faro Solmara!"',
    'mdef.1.title': 'CANALE CONTRABAND',
    'mdef.1.district': 'Canale Verde → Solvana Alta',
    'mdef.1.briefing': 'Elena: "Three syndicate crates are hidden along the Canale Verde market quays. Watch out for armed enforcers — haul all three up to Solvana Alta!"',
    'mdef.2.title': 'CRANE YARD HEIST',
    'mdef.2.district': 'Porto Ferro → Museo Solmara',
    'mdef.2.briefing': 'Elena: "A custom V12 prototype roadster just unloaded under the Porto Ferro gantry cranes. Steal it, punch through the cops, and deliver it to Museo Solmara!"',
    'mdef.3.title': 'OBSERVATORY BLACKOUT',
    'mdef.3.district': 'Cabo Helios → La Ribera Pier',
    'mdef.3.briefing': 'Elena: "Three Directorate Signal Vans are transmitting from Observatorio Helios. Smash or shoot all three into wrecks, lose the chopper, and meet me at the Ferris Wheel pier!"',
    'mdef.4.title': 'THE SOLMARA SCORE',
    'mdef.4.district': 'Torre Solmara → Citywide Escape',
    'mdef.4.briefing': 'Elena: "This is the big one, Marco. Breach the Directorate Vault beneath Torre Solmara, survive the lockdown, blast through the escape route, and extract at La Ribera Marina!"',
  },

  ru: {
    // Document & Loading
    'doc.title': 'Сольмара: Солнце и сирены — Криминальный экшен в открытом мире',
    'loading.title': 'СОЛЬМАРА',
    'loading.subtitle': 'Солнце и сирены · Загрузка 3D-моделей и текстур…',
    'loading.progress': 'Загрузка 3D-моделей и текстур… {pct}%',
    'loading.building': 'Строим прибрежный город Сольмара…',

    // Language toggle
    'lang.label': 'Язык',
    'lang.en': 'EN',
    'lang.ru': 'РУС',
    'lang.name.en': 'English',
    'lang.name.ru': 'Русский',

    // Title Screen
    'title.kicker': 'ОТКРЫТЫЙ МИР · КРИМИНАЛЬНЫЙ ЭКШЕН',
    'title.main': 'СОЛЬМАРА',
    'title.sub': 'СОЛНЦЕ И СИРЕНЫ',
    'title.pitch': 'Семь живых районов у моря: пройдите пять налётов против синдиката и уйдите от погонь полиции в <b>сюжете</b> или запустите <b>Свободный режим</b> — без полиции, с любыми авто, трамплинами, низкой гравитацией и бесконечным нитро.',
    'title.btn.story': 'СЮЖЕТ',
    'title.btn.free': 'СВОБОДНЫЙ РЕЖИМ',
    'title.btn.trailer': 'ТРЕЙЛЕР',
    'title.btn.tour': 'Обзорный тур',
    'title.btn.fly': 'Свободный полёт',
    'title.btn.controls': 'Управление',

    // Stage 6 Launch Trailer Title Cards & End Logo
    'trailer.exit': 'Выйти [Esc]',
    'trailer.c1.kicker': 'ДОБРО ПОЖАЛОВАТЬ НА ПОБЕРЕЖЬЕ',
    'trailer.c1.line1': 'СЕМЬ РАЙОНОВ.',
    'trailer.c1.line2': 'ОДИН СОЛНЕЧНЫЙ ГОРОД.',
    'trailer.c2.kicker': 'СЮЖЕТ · 5 НАЛЁТОВ',
    'trailer.c2.line1': 'У КАЖДОГО РАЯ',
    'trailer.c2.line2': 'ЕСТЬ СВОЯ ЦЕНА.',
    'trailer.c3.kicker': 'ПОГОНЯ ПОЛИЦИИ · 5 ЗВЁЗД',
    'trailer.c3.line1': 'ЗАХВАТИ УЛИЦЫ.',
    'trailer.c3.line2': 'УЙДИ ОТ СИРЕН.',
    'trailer.c4.kicker': 'СВОБОДНЫЙ РЕЖИМ',
    'trailer.c4.line1': 'БЕЗ ПОЛИЦИИ. БЕЗ ГРАНИЦ.',
    'trailer.c4.line2': 'ЛЮБЫЕ АВТО. ТРАМПЛИНЫ. ПОЛНЫЙ ОТРЫВ.',
    'trailer.c5.line1': 'СКОРОСТЬ. ДРИФТ. СВОБОДА.',
    'trailer.c5.line2': '',
    'trailer.logo.title': 'СОЛЬМАРА',
    'trailer.logo.sub': 'СОЛНЦЕ И СИРЕНЫ',
    'trailer.logo.tagline': 'СЮЖЕТ  ·  СВОБОДНЫЙ РЕЖИМ  ·  ИГРАТЬ СЕЙЧАС',
    'title.hint': 'Нажмите <b>СЮЖЕТ</b> (или <b>Enter</b>) · Полная карта города всегда по клавише <b>M</b>',
    'title.ctrl.move': '<span>WASD</span> Ходьба / Езда',
    'title.ctrl.car': '<span>F / E</span> Сесть / Выйти из авто',
    'title.ctrl.map': '<span>M</span> Карта города и метка',
    'title.ctrl.drift': '<span>Пробел</span> Прыжок / Дрифт',
    'title.ctrl.boost': '<span>Shift</span> Бег / Нитро',
    'title.ctrl.weapons': '<span>1–3 / Q</span> Оружие · <span>ЛКМ</span> Огонь',
    'title.ctrl.free': '<span>V / B / X</span> Песочница: Авто · Рампа · Прыжок',
    'title.ctrl.menu': '<span>Esc / T</span> Меню · Время суток',

    // Controls Screen
    'controls.kicker': 'СОЛЬМАРА: СОЛНЦЕ И СИРЕНЫ',
    'controls.title': 'УПРАВЛЕНИЕ',
    'controls.close': 'Закрыть [Esc]',
    'controls.sec.foot': 'Пешком',
    'controls.sec.drive': 'За рулём',
    'controls.sec.map': 'Карта, задания и меню',
    'controls.sec.free': 'Свободный режим',
    'controls.foot.move': 'Передвижение',
    'controls.foot.look': 'Обзор и прицел (клик — захват мыши)',
    'controls.foot.sprint': 'Бег',
    'controls.foot.jump': 'Прыжок',
    'controls.foot.enter': 'Сесть в ближайшую машину / угнать',
    'controls.foot.fire': 'Стрельба / удар в ближнем бою',
    'controls.foot.aim': 'Прицеливание через плечо',
    'controls.foot.weapons': 'Смена оружия (кулаки / пистолет / ПП)',
    'controls.drive.accel': 'Газ / Тормоз и задний ход',
    'controls.drive.steer': 'Поворот',
    'controls.drive.drift': 'Ручник и дрифт (заряжает нитро)',
    'controls.drive.nitro': 'Ускорение нитро',
    'controls.drive.look': 'Свободный обзор (камера сама выровняется)',
    'controls.drive.exit': 'Выйти / выпрыгнуть на ходу',
    'controls.drive.shoot': 'Стрельба из машины',
    'controls.drive.horn': 'Сигнал / сирена спецтранспорта',
    'controls.drive.cam': 'Дистанция камеры',
    'controls.drive.reset': 'Вернуть машину на дорогу',
    'controls.map.open': 'Открыть / закрыть полную карту города',
    'controls.map.mark': 'ЛКМ по карте — поставить метку · ПКМ — убрать',
    'controls.map.menu': 'Меню паузы (задания, режим, язык)',
    'controls.map.mission': 'Быстрый старт следующего задания',
    'controls.map.time': 'Смена времени суток · - / = плавная прокрутка',
    'controls.map.mute': 'Включить / выключить звук',
    'controls.map.hud': 'Скрыть / показать интерфейс',
    'controls.free.cars': 'Вызвать любую машину в любом месте',
    'controls.free.ramp': 'Поставить переносной трамплин впереди',
    'controls.free.hop': 'Гидравлический прыжок',
    'controls.free.paint': 'Мгновенный ремонт и перекраска',
    'controls.free.nitro': 'Бесконечное нитро вкл/выкл',
    'controls.free.grav': 'Низкая гравитация вкл/выкл',
    'controls.key.mouse': 'Мышь',
    'controls.key.lmb': 'ЛКМ',
    'controls.key.rmb': 'ПКМ',
    'controls.key.space': 'Пробел',
    'controls.key.scroll': 'Колёсико',
    'controls.key.mapclick': 'Клик по карте',

    // Tutorial (New-Player Story Onboarding)
    'tut.kicker': 'ОБУЧЕНИЕ',
    'tut.skip': 'Скрыть',
    'tut.step1.title': '1/3 · Садитесь в машину',
    'tut.step1.body': 'Подойдите к красному спорткару Riviera GT впереди и нажмите <b>[F]</b>, чтобы сесть за руль.',
    'tut.step2.title': '2/3 · Ориентируйтесь по карте',
    'tut.step2.body': 'Езжайте по золотой линии на мини-карте к жёлтому маяку — или нажмите <b>[M]</b>, чтобы открыть карту города и поставить свою метку.',
    'tut.step3.title': '3/3 · Дрифт, нитро и уход от погони',
    'tut.step3.body': '<b>[Пробел]</b> — дрифт, <b>[Shift]</b> — нитро, <b>[ЛКМ]</b> — огонь. Засекла полиция? Скройтесь за домами, и звёзды розыска спадут!',

    // HUD
    'hud.freeRoam': 'ПРОГУЛКА',
    'hud.freeMode': 'СВОБОДНЫЙ РЕЖИМ',
    'hud.freeModeBadge': 'СВОБОДНЫЙ · БЕЗ ПОЛИЦИИ',
    'hud.progress': 'Задания {done}/5 · Тайники {stashes}/12',
    'hud.freeProgress': 'Макс. {speed} км/ч · Прыжок {jump} м',
    'hud.freeGoal': 'Песочница — без полиции и без спешки',
    'hud.freeSub': '[M] Карта · [V] Авто · [B] Рампа · [X] Прыжок · [O] Ремонт',
    'hud.freeGoalWp': 'Маршрут проложен — следуйте по фиолетовой линии к метке',
    'hud.freeSubWp': 'До метки: {dist} · [M] — изменить или убрать метку',
    'hud.spotted': 'ЗАМЕЧЕН',
    'hud.evading': 'УХОД ОТ ПОГОНИ',
    'hud.fpsUnit': 'к/с',
    'hud.vital.hp': 'ЗД',
    'hud.vital.ar': 'БР',
    'hud.vital.st': 'ВН',
    'hud.speedo.unit': 'КМ/Ч',
    'hud.speedo.car': 'АВТО',
    'hud.speedo.nos': 'НИТРО',
    'hud.speedo.hintsStory': '<b>ПРОБЕЛ</b> Дрифт · <b>SHIFT</b> Нитро · <b>M</b> Карта · <b>F</b> Выйти',
    'hud.speedo.hintsFree': '<b>ПРОБЕЛ</b> Дрифт · <b>SHIFT</b> Нитро · <b>M</b> Карта · <b>X</b> Прыжок',
    'hud.arrestTitle': 'ПОЛИЦИЯ ЗАДЕРЖИВАЕТ — УХОДИТЕ!',
    'hud.north': 'С',
    'hud.minimapHint': '[M] Карта',
    'hud.distM': '{n} м',
    'hud.distKm': '{n} км',
    'hud.onfoot.car': '<b>F</b> Авто',
    'hud.onfoot.shoot': '<b>ЛКМ</b> Огонь',
    'hud.onfoot.aim': '<b>ПКМ</b> Прицел',
    'hud.onfoot.weapons': '<b>1–3</b> Оружие',
    'hud.onfoot.map': '<b>M</b> Карта',
    'hud.onfoot.mission': '<b>N</b> Задание',
    'hud.onfoot.menu': '<b>Esc</b> Меню',
    'hud.ctx.take': 'Взять',
    'hud.ctx.hijack': 'Угнать',
    'hud.ctx.drive': 'Сесть',
    'hud.ctx.vehicle': '<b>[F]</b> {action}: {label}',
    'hud.ctx.garage': '<b>{name}</b> · Ремонт и покраска',

    // Free Mode Sandbox Bar & Drawers
    'fm.cars': '<b>V</b> Авто',
    'fm.ramp': '<b>B</b> Рампа',
    'fm.hop': '<b>X</b> Прыжок',
    'fm.paint': '<b>O</b> Покраска',
    'fm.nitro': '<b>I</b> Нитро',
    'fm.grav': '<b>L</b> Гравит.',
    'fm.map': '<b>M</b> Карта',
    'fm.tp': 'Телепорт ▾',
    'fm.clear': 'Убрать рампы',
    'spawner.kicker': 'ГАРАЖ СОЛЬМАРЫ · СВОБОДНЫЙ РЕЖИМ',
    'spawner.title': 'ВЫЗВАТЬ ЛЮБУЮ МАШИНУ',
    'spawner.close': 'Закрыть [V]',
    'tp.title': 'ПЕРЕМЕСТИТЬСЯ НА ПЛОЩАДКУ',

    // Pause / Game Menu
    'pause.kicker': 'СОЛЬМАРА: СОЛНЦЕ И СИРЕНЫ',
    'pause.title': 'МЕНЮ ИГРЫ',
    'pause.resume': 'Продолжить [Esc]',
    'pause.sec.missions': 'Сюжетные задания',
    'pause.sec.mode': 'Режим игры',
    'pause.sec.watch': 'Наблюдение за городом',
    'pause.sec.time': 'Время суток',
    'pause.sec.options': 'Настройки и язык',
    'pause.sec.stats': 'Статистика',
    'pause.btn.story': 'Сюжет',
    'pause.btn.free': 'Свободный режим',
    'pause.btn.map': 'Карта [M]',
    'pause.btn.controls': 'Управление',
    'pause.btn.tour': 'Обзорный тур',
    'pause.btn.fly': 'Свободный полёт',
    'pause.btn.orbit': 'Камера-орбита',
    'pause.time.noon': 'Полдень',
    'pause.time.golden': 'Золотой час',
    'pause.time.sunset': 'Закат',
    'pause.time.night': 'Ночь',
    'pause.time.dawn': 'Рассвет',
    'pause.opt.soundOn': 'Звук: ВКЛ',
    'pause.opt.soundOff': 'Звук: ВЫКЛ',
    'pause.opt.gfxHigh': 'Графика: Высокая',
    'pause.opt.gfxPerf': 'Графика: Быстрая',
    'pause.badge.active': 'В ПРОЦЕССЕ',
    'pause.badge.done': 'ПРОЙДЕНО',
    'pause.stat.mode': 'Режим',
    'pause.stat.modeStory': 'Сюжет',
    'pause.stat.modeFree': 'Свободный',
    'pause.stat.cash': 'Деньги',
    'pause.stat.missions': 'Задания',
    'pause.stat.stashes': 'Тайники',
    'pause.stat.topSpeed': 'Макс. скорость',
    'pause.stat.bestJump': 'Лучший прыжок',
    'pause.unit.kmh': '{n} км/ч',
    'pause.unit.m': '{n} м',

    // Watch Mode HUD
    'watch.return': 'Вернуться в игру [Enter]',
    'watch.cityName': 'СОЛЬМАРА',
    'watch.mode.tour': 'ОБЗОРНЫЙ ТУР',
    'watch.mode.orbit': 'ОРБИТА',
    'watch.mode.fly': 'СВОБОДНЫЙ ПОЛЁТ',
    'watch.mode.street': 'ПРОГУЛКА ПО УЛИЦАМ',
    'watch.bayLine': 'Бухта Сольмары · Живая гавань и подвесной мост',
    'watch.ctrl.orbit': '<b>ЛКМ</b> Обзор',
    'watch.ctrl.zoom': '<b>Колёсико</b> Зум',
    'watch.ctrl.tour': '<b>1</b> Тур',
    'watch.ctrl.fly': '<b>2</b> Полёт',
    'watch.ctrl.street': '<b>3</b> Улицы',
    'watch.ctrl.views': '<b>V</b> Ракурсы',
    'watch.ctrl.time': '<b>T</b> Время',
    'watch.ctrl.scrub': '<b>-/=</b> Часы',
    'watch.ctrl.clock': '<b>P</b> Пауза дня',
    'watch.ctrl.sound': '<b>U</b> Звук',
    'watch.ctrl.hud': '<b>H</b> Скрыть HUD',

    // Full-Screen Map
    'map.kicker': 'НАВИГАЦИЯ СОЛЬМАРЫ',
    'map.title': 'КАРТА ГОРОДА',
    'map.close': 'Закрыть [M]',
    'map.backMenu': 'Меню',
    'map.center': 'На игрока',
    'map.reset': 'Весь город',
    'map.clearMark': 'Убрать метку',
    'map.teleportMark': 'Переместиться к метке',
    'map.legendTitle': 'УСЛОВНЫЕ ОБОЗНАЧЕНИЯ',
    'map.legend.player': 'Вы (Марко Вега)',
    'map.legend.waypoint': 'Ваша метка и маршрут',
    'map.legend.mission': 'Цель задания',
    'map.legend.missionStart': 'Старт сюжетного задания',
    'map.legend.police': 'Полиция и сектор обзора',
    'map.legend.heli': 'Полицейский вертолёт',
    'map.legend.garage': 'Автосервис (ремонт и сброс розыска)',
    'map.legend.garageFree': 'Автосервис (ремонт и покраска)',
    'map.legend.ramp': 'Трамплин для прыжков',
    'map.legend.stash': 'Золотой тайник',
    'map.legend.medkit': 'Аптечка',
    'map.legend.landmark': 'Достопримечательность',
    'map.statusTitle': 'МАРШРУТ И РАЙОН',
    'map.curDistrict': 'Текущий район',
    'map.curMode': 'Режим',
    'map.waypointNone': 'Метка не установлена',
    'map.waypointNoneHint': 'Нажмите ЛКМ по городу, чтобы проложить маршрут.',
    'map.waypointActive': 'Метка: {district}',
    'map.waypointDist': 'По дорогам: {dist}',
    'map.footerHint': '<b>ЛКМ</b> Поставить метку · <b>ПКМ</b> Убрать метку · <b>Тянуть</b> Двигать карту · <b>Колёсико</b> Масштаб · <b>M / Esc</b> Закрыть',
    'map.hover.player': 'Марко Вега (Вы)',
    'map.hover.waypoint': 'Ваша метка',
    'map.hover.police': 'Патруль полиции',
    'map.hover.policePursuit': 'Полиция в погоне',
    'map.hover.heli': 'Вертолёт полиции',
    'map.hover.roadblock': 'Полицейский кордон',
    'map.hover.medkit': 'Аптечка',
    'map.hover.stash': 'Тайник: {name}',
    'map.hover.missionGoal': 'Цель: {label}',
    'map.hover.missionStart': '{code}: {title} (${reward})',
    'map.toast.markSet': 'МЕТКА ПОСТАВЛЕНА — {district} ({dist})',
    'map.toast.markSnapped': 'МЕТКА ПРИВЯЗАНА К БЛИЖАЙШЕЙ ДОРОГЕ — {district}',
    'map.toast.markCleared': 'МЕТКА УБРАНА',
    'map.toast.markReached': 'ВЫ ПРИБЫЛИ К МЕТКЕ!',

    // Outcomes
    'outcome.detained': 'ЗАДЕРЖАН',
    'outcome.flatlined': 'РЕАНИМАЦИЯ',
    'outcome.detainedDetail': 'Залог: ${penalty} · Вы вышли из центрального участка Аурелии',
    'outcome.flatlinedDetail': 'Счёт клиники: ${penalty} · Выписка из госпиталя Сольмары',
    'outcome.continue': 'Продолжить [Пробел]',

    // Toasts & System Messages
    'toast.freeModeRestored': 'СВОБОДНЫЙ РЕЖИМ — ЗДОРОВЬЕ ВОССТАНОВЛЕНО',
    'toast.copWrecked': 'ПАТРУЛЬНАЯ МАШИНА УНИЧТОЖЕНА!',
    'toast.needGarageCash': 'ДЛЯ АВТОСЕРВИСА НУЖНО $250',
    'toast.garageHeatCleared': '{name} — РЕМОНТ И РОЗЫСК СНЯТ!',
    'toast.garageRepaired': '{name} — РЕМОНТ И НОВАЯ ПОКРАСКА!',
    'toast.wanted.1': 'ВЫЗОВ ПАТРУЛЯ',
    'toast.wanted.2': 'АКТИВНАЯ ПОГОНЯ',
    'toast.wanted.3': 'КОРДОНЫ И ВЕРТОЛЁТ',
    'toast.wanted.4': 'БЛОКАДА ГАВАНИ',
    'toast.wanted.5': 'ПЛАН «ПЕРЕХВАТ»',
    'toast.escaped': 'УШЛИ ОТ ПОГОНИ ({stars}★)! +${bonus}',
    'toast.heatCleared': 'РОЗЫСК СНЯТ!',
    'toast.roadblockAhead': 'ВПЕРЕДИ ПОЛИЦЕЙСКИЙ КОРДОН!',
    'toast.roadblockSmashed': 'КОРДОН ПРОРВАН! +$100',
    'toast.rampsCleared': 'ВСЕ ПЕРЕНОСНЫЕ ТРАМПЛИНЫ УБРАНЫ',
    'toast.activeMission': 'ТЕКУЩЕЕ ЗАДАНИЕ: {title}',
    'toast.audioOn': 'ЗВУК ВКЛЮЧЁН',
    'toast.audioMuted': 'ЗВУК ОТКЛЮЧЁН',
    'toast.freeStart': 'СВОБОДНЫЙ РЕЖИМ · [V] АВТО · [B] РАМПА · [M] КАРТА',
    'toast.storyStart': 'СОЛЬМАРА · САДИТЕСЬ В СПОРТКАР [F]!',
    'toast.storyRadioStart': 'Елена: «Марко, бери красный спорткар прямо впереди [F] и кати к жёлтому маяку. Курьер Директората везёт чёрную кассу через залив!»',
    'toast.modeFree': 'СВОБОДНЫЙ РЕЖИМ — БЕЗ ПОЛИЦИИ',
    'toast.modeStory': 'СЮЖЕТНЫЙ РЕЖИМ — ЗАДАНИЯ И ПОЛИЦИЯ АКТИВНЫ',
    'toast.spawned': 'ПОДАНО АВТО: {label}',
    'toast.rampDropped': 'ТРАМПЛИН УСТАНОВЛЕН ВПЕРЕДИ [B]!',
    'toast.stuntHop': 'ГИДРОПРЫЖОК!',
    'toast.needCarRespray': 'СЯДЬТЕ В МАШИНУ ИЛИ ПОДОЙДИТЕ БЛИЖЕ',
    'toast.resprayed': '{label} — РЕМОНТ И СВЕЖАЯ КРАСКА!',
    'toast.infNitroOn': 'БЕСКОНЕЧНОЕ НИТРО: ВКЛ',
    'toast.infNitroOff': 'БЕСКОНЕЧНОЕ НИТРО: ВЫКЛ',
    'toast.lowGravOn': 'НИЗКАЯ ГРАВИТАЦИЯ: ВКЛ — ВЫСОКИЙ ПОЛЁТ!',
    'toast.lowGravOff': 'НИЗКАЯ ГРАВИТАЦИЯ: ВЫКЛ',
    'toast.teleported': 'ПЕРЕМЕЩЕНИЕ: {name}',
    'toast.backOnStreets': 'СНОВА НА УЛИЦАХ СОЛЬМАРЫ',
    'toast.stolenCop': 'УГНАН ПОЛИЦЕЙСКИЙ ПЕРЕХВАТЧИК!',
    'toast.bailout': 'ПРЫЖОК НА ХОДУ!',
    'toast.vehFlipped': 'МАШИНА ПЕРЕВЁРНУТА И ОТРЕМОНТИРОВАНА!',
    'toast.vehReset': 'МАШИНА ВОЗВРАЩЕНА НА ДОРОГУ',
    'toast.engineCrit': 'ДВИГАТЕЛЬ ГОРИТ — ВЫПРЫГИВАЙТЕ [F]!',
    'toast.driftBonus': 'ДРИФТ! +${bonus}',
    'toast.carLostBay': 'МАШИНА УТОНУЛА В БУХТЕ!',
    'toast.airTime': 'ПРЫЖОК! {dist} м ({ramp}) +${reward}',
    'toast.nearMiss': 'ОПАСНЫЙ ОБГОН! +$40',
    'toast.enforcerDown': 'БОЕВИК СИНДИКАТА УСТРАНЁН +$150',
    'toast.stashFound': 'ТАЙНИК ({found}/12): {name} +$500',
    'toast.medkit': 'АПТЕЧКА · +55 ЗДОРОВЬЯ / +35 БРОНИ',

    // Missions (Dynamic Objectives & Toasts)
    'mission.started': 'ЗАДАНИЕ НАЧАТО: {title}',
    'mission.allComplete': 'КОРОЛЬ СОЛЬМАРЫ! ВСЕ 5 ЗАДАНИЙ ПРОЙДЕНЫ (+${reward})',
    'mission.complete': 'ЗАДАНИЕ ВЫПОЛНЕНО: {title} (+${reward})',
    'mission.radioAllDone': 'Елена: «Невероятно, Марко — с Директоратом покончено, и вся Сольмара твоя! Наслаждайся побережьем.»',
    'mission.radioDone': 'Елена: «Чистая работа: «{title}»! Перевела ${reward}. Как будешь готов — езжай к следующему жёлтому маяку.»',
    'mission.freeRoamKing': 'КОРОЛЬ СОЛЬМАРЫ — Соберите оставшиеся тайники ({found}/12)',
    'mission.freeRoamKingSub': 'Ближайший тайник: {name} · Повтор заданий в [Esc]',
    'mission.legend': 'ЛЕГЕНДА СОЛЬМАРЫ (100%) — Все задания и тайники пройдены!',
    'mission.legendSub': '[Esc] — переиграть налёт · [M] — карта побережья',
    'mission.beaconGoal': 'Езжайте к жёлтому маяку: {title} ({district})',
    'mission.beaconSub': '[N] — быстрый старт · [M] — открыть полную карту',

    'm1.s1.goal': 'Догоните и остановите золотой седан курьера (таран или огонь!)',
    'm1.s1.sub': 'Прочность седана: {pct}%',
    'm1.s1.label': 'Золотой курьер',
    'm1.s1.disabled': 'КУРЬЕР ОСТАНОВЛЕН — ЗАБЕРИТЕ ГРОССБУХ!',
    'm1.s2.goal': 'Подберите выпавший золотой гроссбух!',
    'm1.s2.sub': 'Осторожно — полиция уже в пути!',
    'm1.s2.label': 'Золотой гроссбух',
    'm1.s2.secured': 'ГРОССБУХ У ВАС — ВЕЗИТЕ К МАЯКУ СОЛЬМАРЫ!',
    'm1.s3.goal': 'Пересеките Мост Солнца и доставьте гроссбух к маяку!',
    'm1.s3.subChase': 'Оторвитесь от погони через главный мост!',
    'm1.s3.subCalm': 'Заезжайте в зелёный маяк у основания башни',
    'm1.s3.label': 'Сдача у Маяка Сольмары',

    'm2.s1.goal': 'Соберите все 3 ящика контрабанды вдоль Канале-Верде',
    'm2.s1.sub': 'Ящиков собрано: {done} / 3',
    'm2.s1.label': 'Ящик контрабанды',
    'm2.s1.crate': 'ЯЩИК КОНТРАБАНДЫ {done}/3 ЗАБРАН!',
    'm2.s1.allCrates': 'ВЕСЬ ГРУЗ В БАГАЖНИКЕ — УХОДИТЕ В СОЛЬВАНУ-АЛЬТУ!',
    'm2.s2.goal': 'Поднимитесь в Сольвану-Альту и сбросьте груз на площади Кампана!',
    'm2.s2.sub': 'Держите курс по горному серпантину старого города',
    'm2.s2.label': 'Площадь Кампана',

    'm3.failed': 'ПРОТОТИП УНИЧТОЖЕН — ПРОВАЛ ([R] — повторить)',
    'm3.s1.goal': 'Проберитесь в Порто-Ферро и угоните бирюзовый прототип V12 [F]',
    'm3.s1.sub': 'Уберите охрану порта или проскочите мимо',
    'm3.s1.label': 'Прототип V12',
    'm3.s1.boosted': 'ПРОТОТИП УГНАН — ДОСТАВЬТЕ В МУЗЕЙ СОЛЬМАРЫ!',
    'm3.s1.radio': 'Елена: «По всему порту сработала тревога! Розыск 3 звезды — жми в пол до Музея Сольмары!»',
    'm3.s2.goalIn': 'Доставьте прототип V12 целым к Музею Сольмары!',
    'm3.s2.goalOut': 'Вернитесь за руль бирюзового прототипа V12!',
    'm3.s2.sub': 'Состояние прототипа: {pct}%',
    'm3.s2.label': 'Покупатель у Музея Сольмары',

    'm4.s1.goal': 'Уничтожьте все 3 фургона связи Директората у обсерватории Гелиос',
    'm4.s1.sub': 'Осталось фургонов: {alive} / 3',
    'm4.s1.label': 'Фургон связи',
    'm4.s1.done': 'ВСЕ РЕТРАНСЛЯТОРЫ УНИЧТОЖЕНЫ — ВСТРЕЧА НА ПИРСЕ ЛА-РИБЕРА!',
    'm4.s1.radio': 'Елена: «Сигнал заглушен! В воздухе полицейский вертолёт — спускайся к пирсу с колесом обозрения!»',
    'm4.s2.goal': 'Встретьтесь с Еленой на пирсе Солнца у колеса обозрения!',
    'm4.s2.sub': 'Двигайтесь на запад по проспекту Солнца в Ла-Риберу',
    'm4.s2.label': 'Встреча на пирсе Ла-Рибера',

    'm5.s1.goalIn': 'УДЕРЖИВАЙТЕ ПЕРИМЕТР ХРАНИЛИЩА — ИДЁТ ВЗЛОМ!',
    'm5.s1.goalOut': 'Вернитесь в зону взлома у башни Сольмара!',
    'm5.s1.sub': 'Взлом хранилища: {pct}% ({sec} с)',
    'm5.s1.label': 'Хранилище башни Сольмара',
    'm5.s1.cracked': 'ХРАНИЛИЩЕ ВСКРЫТО — БЛОКАДА 4★! УХОДИТЕ ПО ТОЧКАМ!',
    'm5.s1.radio': 'Елена: «Золото у нас! Полная блокада порта — прорывайся через 3 точки отхода к марине Ла-Рибера!»',
    'm5.s2.goal': 'Пройдите точку отхода {idx}/3: {name}',
    'm5.s2.sub': 'Погоня 4★ — не сбавляйте скорость!',
    'm5.s2.cleared': 'ТОЧКА ОТХОДА {idx}/3 ПРОЙДЕНА!',
    'm5.s2.finalDash': 'ФИНАЛЬНЫЙ РЫВОК — ЭВАКУАЦИЯ В МАРИНЕ ЛА-РИБЕРА!',
    'm5.s3.goal': 'Доберитесь до причала эвакуации в марине Ла-Рибера!',
    'm5.s3.sub': 'Последний рывок — завершите главное дело Сольмары!',
    'm5.s3.label': 'Эвакуация в марине',
    'm5.cp.0': 'Центральный мост (Гранд-Канал)',
    'm5.cp.1': 'Проспект Солнца',
    'm5.cp.2': 'Середина Моста Солнца',

    // Time Phases
    'phase.Dawn': 'Рассвет',
    'phase.Morning': 'Утро',
    'phase.Noon': 'Полдень',
    'phase.Afternoon': 'День',
    'phase.Golden Hour': 'Золотой час',
    'phase.Sunset': 'Закат',
    'phase.Blue Hour': 'Сумерки',
    'phase.Night': 'Ночь',

    // Weapons
    'weapon.fists': 'Рукопашная',
    'weapon.pistol': 'Пистолет 9 мм',
    'weapon.smg': 'Микро-ПП',

    // Vehicles & Tags
    'veh.hyper': 'Прототип Solmara V12',
    'veh.conv': 'Спорткар Riviera GT',
    'veh.sedan': 'Седан «Аурелия»',
    'veh.compact': 'Кроссовер «Коста»',
    'veh.taxi': 'Такси Сольмары',
    'veh.police': 'Полицейский перехватчик',
    'veh.ambulance': 'Скорая помощь',
    'veh.truck': 'Портовый тягач',
    'veh.firetruck': 'Пожарная машина',
    'veh.bus': 'Городской автобус',
    'veh.courier': 'Золотой седан курьера',
    'veh.signal_van': 'Фургон связи Директората',

    'vehTag.SUPERCAR': 'СУПЕРКАР',
    'vehTag.SPORTS': 'СПОРТ',
    'vehTag.COUPE': 'СЕДАН',
    'vehTag.SUV': 'КРОССОВЕР',
    'vehTag.CAB': 'ТАКСИ',
    'vehTag.PURSUIT': 'ПОЛИЦИЯ',
    'vehTag.RESCUE': 'МЕДИКИ',
    'vehTag.TRUCK': 'ГРУЗОВИК',
    'vehTag.HEAVY': 'ПОЖАРНАЯ',
    'vehTag.TRANSIT': 'АВТОБУС',

    // Districts
    'dist.aurelia.name': 'Центр Аурелии',
    'dist.aurelia.tag': 'Небоскрёбы ар-деко и деловые площади',
    'dist.solvana.name': 'Сольвана-Альта',
    'dist.solvana.tag': 'Старый город на солнечном склоне',
    'dist.ribera.name': 'Ла-Рибера',
    'dist.ribera.tag': 'Пальмовая набережная, пляж и марина',
    'dist.canale.name': 'Канале-Верде',
    'dist.canale.tag': 'Рынки у воды, лофты и арочные мосты',
    'dist.porto.name': 'Порто-Ферро',
    'dist.porto.tag': 'Контейнерный порт и портовые краны',
    'dist.jardines.name': 'Сады Мирадор',
    'dist.jardines.tag': 'Ботанический парк и Музей Сольмары',
    'dist.helios.name': 'Кабо-Гелиос и Пунта-Фаро',
    'dist.helios.tag': 'Мыс с обсерваторией, мост и маяк',
    'dist.helios_short': 'Кабо-Гелиос',
    'dist.faro_short': 'Пунта-Фаро',

    // Landmarks
    'lm.torre_solmara': 'Башня Сольмара',
    'lm.plaza_del_sol': 'Площадь Солнца',
    'lm.puente_del_sol': 'Мост Солнца',
    'lm.helios_observatory': 'Обсерватория Гелиос',
    'lm.torre_campana': 'Колокольня Кампана',
    'lm.museo_solmara': 'Музей Сольмары',
    'lm.rueda_del_mar': 'Пирс Солнца',
    'lm.faro_solmara': 'Маяк Сольмары',
    'lm.porto_ferro_berth': 'Терминал Порто-Ферро',

    // Garages
    'garage.garage_aurelia': 'Автосервис «Аурелия»',
    'garage.garage_ribera': 'Покрасочная «Ла-Рибера»',
    'garage.garage_porto': 'Кузовной цех «Порто-Ферро»',

    // Ramps & Jump Labels
    'ramp.ramp_marina': 'Прыжок у марины',
    'ramp.ramp_ribera': 'Запуск с набережной',
    'ramp.ramp_porto': 'Прыжок в порту',
    'ramp.ramp_faro': 'Прыжок у волнореза',
    'ramp.ramp_park': 'Полёт у музея',
    'ramp.ramp_canale': 'Трамплин у канала',
    'ramp.custom': 'Переносной трамплин',
    'ramp.hydraulics': 'Гидропрыжок',
    'ramp.hillCrest': 'Трамплин с холма',

    // Teleport Spots
    'tp.plaza': 'Проспект Аурелии',
    'tp.marina': 'Трамплин у марины',
    'tp.bridge': 'Мост Солнца',
    'tp.cliff': 'Утёс Кабо-Гелиос',
    'tp.harbor': 'Доки Порто-Ферро',
    'tp.hills': 'Серпантин Сольваны',

    // Gold Stashes
    'stash.st_1': 'Терраса площади Солнца',
    'stash.st_2': 'Колоннада башни Сольмара',
    'stash.st_3': 'Рыночный причал канала',
    'stash.st_4': 'Бассейн Гранд-Канала',
    'stash.st_5': 'Край пирса Солнца',
    'stash.st_6': 'Золотая бухта Ла-Рибера',
    'stash.st_7': 'Фонтанная площадь Сольваны',
    'stash.st_8': 'Смотровая у колокольни',
    'stash.st_9': 'Пергола Музея Сольмары',
    'stash.st_10': 'Край утёса обсерватории',
    'stash.st_11': 'Крановый причал Порто-Ферро',
    'stash.st_12': 'Маяк Сольмары',

    // Missions Metadata
    'mdef.0.title': 'ПЕРЕХВАТ НА СОЛНЦЕ',
    'mdef.0.district': 'Центр Аурелии → Пунта-Фаро',
    'mdef.0.briefing': 'Елена: «По проспекту Солнца мчится курьер Директората на золотом седане. Останови его, забери гроссбух и доставь к маяку Сольмары!»',
    'mdef.1.title': 'КОНТРАБАНДА НА КАНАЛЕ',
    'mdef.1.district': 'Канале-Верде → Сольвана-Альта',
    'mdef.1.briefing': 'Елена: «Вдоль набережной Канале-Верде спрятаны три ящика синдиката. Осторожно, там вооружённая охрана — забери груз и уходи наверх, в Сольвану-Альту!»',
    'mdef.2.title': 'УГОН У КРАНОВ',
    'mdef.2.district': 'Порто-Ферро → Музей Сольмары',
    'mdef.2.briefing': 'Елена: «Под портовыми кранами Порто-Ферро только что выгрузили прототип V12. Угони его, прорвись через полицию и доставь к Музею Сольмары!»',
    'mdef.3.title': 'ТИШИНА НА МЫСЕ',
    'mdef.3.district': 'Кабо-Гелиос → Пирс Ла-Рибера',
    'mdef.3.briefing': 'Елена: «Три фургона связи Директората ведут трансляцию у обсерватории Гелиос. Разнеси все три, сбрось вертолёт и встретимся на пирсе у колеса обозрения!»',
    'mdef.4.title': 'ДЕЛО ВСЕЙ СОЛЬМАРЫ',
    'mdef.4.district': 'Башня Сольмара → Побег через город',
    'mdef.4.briefing': 'Елена: «Вот оно, Марко, главное дело. Взломай хранилище Директората под башней Сольмара, выдержи натиск, прорвись по точкам отхода и уходи в марину Ла-Рибера!»',
  },
};

let currentLang = 'en';
const listeners = new Set();

function loadInitialLang() {
  try {
    const params = new URLSearchParams(window.location.search);
    const urlLang = (params.get('lang') || '').toLowerCase();
    if (urlLang === 'ru' || urlLang === 'en') {
      window.localStorage?.setItem(STORAGE_KEY, urlLang);
      return urlLang;
    }
    const saved = window.localStorage?.getItem(STORAGE_KEY);
    if (saved === 'ru' || saved === 'en') return saved;
  } catch (_) {}
  return 'en';
}

currentLang = loadInitialLang();

function syncDocumentLang() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLang;
  if (document.body) {
    document.body.dataset.lang = currentLang;
  }
  document.title = t('doc.title');
}

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  const next = lang === 'ru' ? 'ru' : 'en';
  const changed = next !== currentLang;
  currentLang = next;
  try {
    window.localStorage?.setItem(STORAGE_KEY, next);
  } catch (_) {}
  syncDocumentLang();
  if (changed) {
    for (const cb of listeners) {
      try { cb(currentLang); } catch (err) { console.error(err); }
    }
  }
  return currentLang;
}

export function onLangChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function t(key, vars = null) {
  const dict = STRINGS[currentLang] || STRINGS.en;
  let str = dict[key] ?? STRINGS.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function formatDistance(meters) {
  const m = Math.max(0, Math.round(meters));
  if (m >= 1000) {
    const km = (m / 1000).toFixed(1);
    return t('hud.distKm', { n: km });
  }
  return t('hud.distM', { n: m });
}

export function formatCash(amount) {
  const n = Math.round(amount);
  const sep = currentLang === 'ru' ? ' ' : ',';
  const s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return `${n < 0 ? '-' : ''}$${s}`;
}

export function tDistrictName(id) {
  return t(`dist.${id}.name`);
}

export function tDistrictTagline(id) {
  return t(`dist.${id}.tag`);
}

export function tLandmarkName(id) {
  return t(`lm.${id}`);
}

export function tGarageName(id) {
  return t(`garage.${id}`);
}

export function tRampName(idOrKey) {
  const key = `ramp.${idOrKey}`;
  const dict = STRINGS[currentLang] || STRINGS.en;
  if (dict[key] || STRINGS.en[key]) return t(key);
  return idOrKey;
}

export function tStashName(id) {
  return t(`stash.${id}`);
}

export function tTeleportName(id) {
  return t(`tp.${id}`);
}

export function tWeaponName(id) {
  return t(`weapon.${id}`);
}

export function tPhaseName(phase) {
  return t(`phase.${phase}`);
}

export function tVehicleName(vOrKey) {
  if (!vOrKey) return '';
  if (typeof vOrKey === 'string') return t(`veh.${vOrKey}`);
  if (vOrKey.missionTag === 'hyper') return t('veh.hyper');
  if (vOrKey.missionTag === 'courier') return t('veh.courier');
  if (vOrKey.missionTag === 'signal_van') return t('veh.signal_van');
  return t(`veh.${vOrKey.type || 'sedan'}`);
}

export function tVehicleTag(tag) {
  return t(`vehTag.${tag}`);
}

export function tMissionTitle(id) {
  return t(`mdef.${id}.title`);
}

export function tMissionDistrict(id) {
  return t(`mdef.${id}.district`);
}

export function tMissionBriefing(id) {
  return t(`mdef.${id}.briefing`);
}

// Initialize document lang immediately on module load
syncDocumentLang();
