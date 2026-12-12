// Patrol portraits: each faction's patrol members (and raiders) show that faction's portrait in the combat face-off.
const H = require('./harness.js');
const { $, loadSave, sleep, baseSave, makeChecker } = H;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
const hidden = (w, id) => $(w, id).classList.contains('hidden');
const NAMES = { authority: 'Authority Trooper', union: 'Union Guard', jackals: 'Jackal Raider', bloom: 'Bloom Warden' };

(async () => {
  const c = makeChecker('PATROL ART');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w;
  const save = Object.assign(baseSave({ settings: { severity: 'Medium', infection: 'Normal', armedPct: 'Medium', factions: 'Many' } }), {});

  s = await session(save); w = s.window;
  c.ok(Object.keys(NAMES).every(id => /^data:image\/webp;base64,/.test((w.ZP_ART.enemies || {})['patrol_' + id] || '')), 'all four patrol portraits are embedded');
  done(s);

  for (const id of Object.keys(NAMES)) {
    s = await session(save); w = s.window;
    w.__zpFactions.startPatrol(id, 3, 2); await sleep(30);
    const fo = $(w, 'faceoff');
    const el = fo.querySelector('[data-enemy-art]');
    if (id === 'bloom') c.ok(/>The Bloom patrol of 2 opens fire!/.test($(w, 'combatOverlay').textContent.replace(/\s+/g, ' ').replace(/›/g, '>')) || /(^|[^A])The Bloom patrol of 2 opens fire!/.test($(w, 'combatOverlay').textContent) && !/A The Bloom/.test($(w, 'combatOverlay').textContent), 'The Bloom reads "The Bloom patrol", not "A The Bloom patrol"');
    c.ok(!hidden(w, 'faceoff') && hidden(w, 'crosshairWrap') && el && el.getAttribute('data-enemy-art') === 'patrol_' + id && fo.textContent.includes(NAMES[id]), `${NAMES[id]}: the patrol fight shows their portrait and name`);
    done(s);
  }

  // Raiders use the same portrait.
  s = await session(Object.assign(baseSave(), { factions: { jackals: { standing: -80, discovered: true, knowsBase: true } } })); w = s.window;
  w.__zpFactions.launchRaid('jackals'); await sleep(30);
  c.ok(/RAID/.test($(w, 'combatOverlay').textContent) && $(w, 'faceoff').querySelector('[data-enemy-art="patrol_jackals"]'), 'a raid at home shows the raiding faction\'s portrait');
  done(s);

  // Zombies are unaffected.
  s = await session(baseSave()); w = s.window;
  c.ok(w.__zpEnemyArt.key({ startX: 0, startY: 1, level: 2, queue: [] }) !== null && !/^patrol_/.test(w.__zpEnemyArt.key({ startX: 0, startY: 1, level: 2, queue: [] })), 'zombie fights still pick a zombie type');
  c.ok(w.__zpEnemyArt.art({ patrol: 'nobody', startX: 0, startY: 0, level: 2, queue: [] }) === null, 'a patrol with no portrait falls back to the plain crosshair');
  done(s);

  c.done(errors);
})();
