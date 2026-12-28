// Factions Phase 3a: HQ assaults, leader fights, broken factions that regroup after 3 hours of play.
const H = require('./harness.js');
const { $, q, tab, click, loadSave, captureSave, settle, sleep, baseSave, makeChecker } = H;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
const F = (w) => w.__zpFactions;
const inCombat = (w) => !$(w, 'combatOverlay').classList.contains('hidden');
const combatText = (w) => $(w, 'combatOverlay').textContent;
const logText = (w) => $(w, 'logFeed').textContent;
const GUN = { inventory: { 'Baseball Bat': 1, 'Precision Rifle': 1, 'Ammo': 500, 'Scrap Metal': 100 }, equippedWeapon: 'Precision Rifle', hp: 20000, baseMaxHp: 20000, level: 18, xpToNext: 1e9, attributes: { str: 5, agi: 8, end: 10, per: 10, lck: 5 } };
const fac = (o) => Object.assign({ jackals: Object.assign({ standing: -80, discovered: true, strength: 30 }, o || {}), authority: { standing: 0, discovered: true } });
const atHq = (w, id) => { const f = F(w).all()[id]; F(w).teleport(f.x, f.y); };

(async () => {
  const c = makeChecker('FACTIONS 3A');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w, sv;

  // --- When you can assault.
  s = await session(Object.assign(baseSave(), { factions: fac() })); w = s.window;
  {
    c.ok(/at their HQ/.test(F(w).assaultBlock('jackals')), 'away from the HQ: no assault');
    atHq(w, 'jackals');
    c.ok(F(w).assaultBlock('jackals') === '', 'Hostile, strength 30, at the HQ: assault allowed');
    F(w).setStrength('jackals', 41);
    c.ok(/Too strong to storm \(strength 41\)/.test(F(w).assaultBlock('jackals')), 'strength above 40: too strong');
    F(w).setStrength('jackals', 40);
    c.ok(F(w).assaultBlock('jackals') === '', 'strength 40 exactly: allowed');
    F(w).setStanding('jackals', -50);
    c.ok(/Only a Hostile faction/.test(F(w).assaultBlock('jackals')), 'Wary: not allowed');
    F(w).setStanding('jackals', -80);
    const L = F(w).assaultLevels('jackals'), r = F(w).assaultLevel('jackals');
    c.ok(F(w).leaderHp('jackals') === 370, 'leader HP 250 + 3 x strength = 370 at strength 40');
    c.ok(L.waves[0] === r - 3 && L.waves[1] === r - 2 && L.guard === r - 2 && L.leader === r - 1, `levels from the danger around the HQ (${r}): waves ${L.waves.join('/')}, guards ${L.guard}, leader ${L.leader}`);
    tab(w, 'shop'); await settle(w);
    const card = q(w, '[data-assault-card="jackals"]');
    c.ok(card && /ASSAULT THE TIRE YARD FORT/.test(card.textContent) && !$(w, 'btnAssault').disabled, 'the Hostile HQ shop shows the assault card with an active button');
    F(w).setStrength('jackals', 60); await settle(w);
    c.ok($(w, 'btnAssault').disabled && /Too strong to storm/.test(q(w, '[data-assault-card="jackals"]').textContent), 'when too strong the button is disabled and says why');
  }
  done(s);

  // --- A full assault, won.
  s = await session(Object.assign(baseSave(GUN), { factions: fac() })); w = s.window;
  {
    atHq(w, 'jackals');
    const L = F(w).assaultLevels('jackals');
    tab(w, 'shop'); await settle(w);
    click(w, 'btnAssault'); await sleep(30);
    c.ok(inCombat(w) && /ASSAULT: TIRE YARD FORT/.test(combatText(w)) && /8 more before it's over/.test($(w, 'queueLine').textContent), 'assault starts: 1 defender up, 8 more (two waves of 3, 2 bodyguards, the leader)');
    c.ok($(w, 'zLevel').textContent === String(L.waves[0]), `the first wave fights at level ${L.waves[0]}`);
    c.ok(/Too soon|dug in/.test(F(w).assaultBlock('jackals')) || /still dug in/.test(F(w).assaultBlock('jackals')), 'starting an assault sets the 1-hour cooldown');
    let sawWave2 = false, sawGuards = false, sawLeader = false, leaderArt = false;
    for (let i = 0; i < 800 && inCombat(w); i++) {
      click(w, 'btnFire');
      const t = combatText(w);
      if (/Wave 2: fresh defenders/.test(t)) sawWave2 = true;
      if (/bodyguards move up/.test(t)) sawGuards = true;
      if (/^LEADER /.test($(w, 'zLevel').textContent)) {
        if (!sawLeader) { sawLeader = true; leaderArt = !!$(w, 'faceoff').querySelector('[data-leader-art="jackals"]') && /Kade/.test($(w, 'faceoff').textContent); c.ok($(w, 'zLevel').textContent === `LEADER ${L.leader}`, `the leader fights at level ${L.leader}`); }
      }
      if (i % 25 === 0) await sleep(2);
    }
    await sleep(30);
    if (inCombat(w)) console.log('DEBUG still in combat:', $(w, 'zLevel').textContent, $(w, 'queueLine').textContent, combatText(w).slice(-300));
    c.ok(sawWave2 && sawGuards && sawLeader, 'wave 2, the bodyguards and the leader each come in turn');
    c.ok(leaderArt, 'the leader shows their shop portrait in the face-off');
    sv = await captureSave(w);
    const j = sv.factions.jackals;
    c.ok(!inCombat(w) && /THE TIRE YARD FORT HAS FALLEN/.test(logText(w)), 'beating the leader breaks the faction');
    c.ok(j.brokenMs > 3 * 3600000 - 60000 && j.timesBroken === 1 && j.strength === 0, 'broken for 3 hours of play, counted, strength 0');
    c.ok(sv.cash >= 1400 && sv.inventory['Scrap Metal'] >= 150 && sv.inventory['Molotov Cocktail'] >= 5, `loot: +$400, +50 scrap, the Allied-tier item (5 Molotovs) (cash ${sv.cash})`);
    c.ok(sv.factions.authority.standing === 20, `their rival gains 20 standing (${sv.factions.authority.standing})`);
    c.ok(sv.achievements.includes('regime_change') && !sv.achievements.includes('kingmaker'), 'Regime Change unlocks; Kingmaker needs every faction');
  }
  // Broken effects.
  {
    const j = F(w).all().jackals;
    c.ok(F(w).territoryAt(j.x + 1, j.y) === null && F(w).patrolAt(j.x + 1, j.y) === null, 'no territory and no patrols while broken');
    j.knowsBase = true;
    c.ok(F(w).raidCandidates().length === 0, 'no raids while broken, even if they know your base');
    const sec = F(w).sector(j.x, j.y);
    c.ok(sec.fallen && !sec.hasShop && /Tire Yard Fort \(fallen\)/.test(sec.name), 'the HQ sector reads "(fallen)" and has no shop');
    c.ok(/Their HQ has already fallen/.test(F(w).assaultBlock('jackals')), 'a fallen HQ cannot be assaulted again');
    F(w).advance(1000);
    tab(w, 'squad'); await settle(w);
    c.ok(/BROKEN: their HQ has fallen\. They regroup in 180 min/.test(q(w, '[data-faction-card="jackals"]').textContent), 'the Squad card shows BROKEN and the regroup time');
    const st0 = j.strength;
    F(w).advance(3600000);
    c.ok(j.strength === st0 && j.radius >= 2, 'no strength recovery while broken');
    const rnd3h = w.Math.random; w.Math.random = () => 0.999;   // keep the hourly feud roll out of the strength check
    F(w).advance(2 * 3600000);
    w.Math.random = rnd3h;
    c.ok(j.brokenMs === 0 && Math.abs(j.strength - 20) < 0.05 && j.standing === -30 && F(w).stateOf('jackals') === 'Wary' && j.radius === 2, 'after 3 hours of play they regroup: strength 20, Wary, territory 2');
    c.ok(/have regrouped at the Tire Yard Fort/.test(logText(w)) && F(w).territoryAt(j.x + 1, j.y) !== null, 'with a log line, and their territory is back');
  }
  done(s);

  // --- Fleeing an assault.
  s = await session(Object.assign(baseSave(), { factions: fac() })); w = s.window;
  {
    atHq(w, 'jackals');
    F(w).assault('jackals'); await sleep(30);
    w.Math.random = () => 0;
    click(w, 'btnFlee'); await sleep(30);
    const j = F(w).all().jackals;
    c.ok(!inCombat(w) && Math.abs(j.strength - 40) < 0.05 && j.standing === -90 && j.knowsBase === true, `fleeing: strength +10 (${j.strength}), standing -10 (${j.standing}), they learn your base`);
    c.ok(/The Rust Jackals hold the Tire Yard Fort/.test(logText(w)) && /still dug in/.test(F(w).assaultBlock('jackals')), 'with a log line, and no retry for an hour');
    F(w).advance(3600000); F(w).setStrength('jackals', 40);   // (they also recovered 5 strength over that hour)
    c.ok(F(w).assaultBlock('jackals') === '', 'after an hour of play the cooldown is over');
  }
  done(s);

  // --- Kingmaker.
  s = await session(Object.assign(baseSave(), { factions: { jackals: { discovered: true }, authority: { discovered: true }, union: { discovered: true } } })); w = s.window;
  ['jackals', 'authority', 'union'].forEach(id => F(w).winAssault(id));
  sv = await captureSave(w);
  c.ok(sv.achievements.includes('regime_change') && sv.achievements.includes('kingmaker'), 'breaking every faction in the world unlocks Kingmaker');
  done(s);

  // --- Save round trip, clamping, old saves.
  s = await session(Object.assign(baseSave(), { factions: { union: { discovered: true, brokenMs: 600000, assaultCdMs: 120000, timesBroken: 2 } } })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.factions.union.brokenMs > 500000 && sv.factions.union.brokenMs <= 600000 && sv.factions.union.assaultCdMs > 100000 && sv.factions.union.timesBroken === 2, 'broken time, assault cooldown and times broken are saved');
  done(s);
  s = await session(Object.assign(baseSave(), { factions: { union: { brokenMs: 9e12, assaultCdMs: -5, timesBroken: 'x' } } })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.factions.union.brokenMs === 3 * 3600000 && sv.factions.union.assaultCdMs === 0 && sv.factions.union.timesBroken === 0, 'bad values are clamped');
  done(s);
  s = await session(Object.assign(baseSave(), { factions: { union: { standing: 10, discovered: true, strength: 50 } } })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.factions.union.brokenMs === 0 && sv.factions.union.assaultCdMs === 0 && sv.factions.union.timesBroken === 0, 'a 2b save loads with no broken state');
  done(s);

  c.done(errors);
})();
