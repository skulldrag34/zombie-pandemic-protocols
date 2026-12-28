// Late-game Safehouse threat: attack level by claimed blocks, Alpha sieges, in-person damage, fleeing, forecast.
const H = require('./harness.js');
const { $, tab, click, loadSave, captureSave, settle, sleep, baseSave, makeChecker } = H;
const MIN = 60000;
const blocks = (n) => { const o = {}; [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].slice(0, n).forEach(([x,y]) => o[`${x},${y}`] = { postedCompanionId: null }); return o; };
const ALPHA = { name: 'The Iron Deacon', quietMs: 0 };
const guard = (i, weapon) => ({ id: 'g' + i, name: 'Guard' + i, mode: 'guard', level: 6, xp: 0, hp: 200, maxHp: 200, portraitSeed: i, equipment: { weapon, armor: null } });
const guards = (n, weapon) => Array.from({ length: n }, (_, i) => guard(i, weapon));
const GUN = { inventory: { 'Precision Rifle': 1, 'Ammo': 500, 'Scrap Metal': 200 }, equippedWeapon: 'Precision Rifle', hp: 20000, baseMaxHp: 20000, level: 18, xpToNext: 1e9, attributes: { str: 5, agi: 8, end: 10, per: 10, lck: 5 } };
const AWAY = { x: 5, y: 5, visited: ['0,0', '5,5'], turns: 5 };   // turns 5: inside the grace period, so no random attacks
const base = (n, o) => baseSave(Object.assign({ claimedBlocks: blocks(n), alpha: Object.assign({}, ALPHA), turns: 5 }, o));
const near = (ms, want) => ms <= want && ms > want - 5000;   // the live 1s tick also counts down
const inCombat = (w) => !$(w, 'combatOverlay').classList.contains('hidden');
const logText = (w) => $(w, 'logFeed').textContent;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
function win(w) { for (let i = 0; i < 400 && inCombat(w); i++) click(w, 'btnFire'); }

(async () => {
  const c = makeChecker('SAFEHOUSE THREAT');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w, sv, Z;

  console.log('Attack levels');
  const want = { 1: 2, 2: 3, 4: 3, 5: 4, 6: 4, 7: 5, 8: 7 };
  for (const n of Object.keys(want)) {
    s = await session(base(Number(n))); Z = s.window.__zpHome;
    c.ok(Z.level(2, true) === want[n] && Z.level(3, true) === want[n] + 1, `Medium, ${n} block(s): level ${want[n]}-${want[n] + 1} (got ${Z.level(2, true)}-${Z.level(3, true)})`);
    if (n === '8') {
      c.ok(Z.level(5, true) === 8, 'home attacks stop at level 8');
      c.ok(Z.level(2, false) === 5, 'without an active Alpha only the compound bonus applies');
      Z.state().alpha.leak = 1; c.ok(Z.level(5, true) === 9, 'leaked intel pushes past 8');
      Z.state().alpha.leak = 5; c.ok(Z.level(5, true) === 10, 'but never past 10');
      const hz = Z.roll(true, false);
      c.ok(hz.level === 10 && Z.state().alpha.leak === 0, 'the attack uses up the leak');
    }
    done(s);
  }

  console.log('Forecast');
  s = await session(base(8, { barricadeLevel: 5, builtRooms: ['armory'], roster: guards(4, 'Pistol') })); w = s.window; Z = w.__zpHome;
  for (const siege of [false, true]) {
    const f = Z.forecast(siege), def = w.__zpFactions.defense(); let held = 0, ok = true;
    const [lo, hi] = f.count.split('-').map(Number), [l1, l2] = f.levels.split('-').map(Number);
    for (let i = 0; i < 6000; i++) { const h = Z.roll(true, siege); if (def >= h.level * 10 * h.count) held++; if (h.count < lo || h.count > hi || h.level < l1 || h.level > l2) ok = false; }
    c.ok(ok && Math.abs(held / 60 - f.hold) < 4, `${siege ? 'siege' : 'ordinary'} forecast matches the real rolls (${f.hold}% forecast, ${(held / 60).toFixed(1)}% rolled, level ${f.levels}, ${f.count} zombies)`);
  }
  tab(w, 'safehouse'); await settle(w);
  c.ok(/level 7-8/.test($(w, 'homeForecast').textContent) && /Siege in 60 min/.test($(w, 'siegeForecast').textContent), 'Safehouse card shows both forecasts');
  done(s);
  s = await session(base(5)); w = s.window; tab(w, 'safehouse');
  c.ok($(w, 'homeForecast') && !$(w, 'siegeForecast'), 'no siege line under 6 blocks');
  w.__zpHome.tickSiege(90 * MIN);
  c.ok(w.__zpHome.state().siegeMs === 60 * MIN && !/siege/i.test(logText(w)), 'no sieges under 6 blocks');
  done(s);

  console.log('Siege timer');
  s = await session(base(6, Object.assign({}, AWAY, { barricadeLevel: 5, builtRooms: ['armory'], roster: guards(4, 'Precision Rifle') }))); w = s.window; Z = w.__zpHome;
  c.ok(Z.state().siegeMs > 59.9 * MIN, 'an older save starts with a full hour');
  Z.tickSiege(56 * MIN);
  c.ok(!/SIEGE WARNING/.test(logText(w)), 'no warning before the last 3 minutes');
  Z.tickSiege(1.5 * MIN);
  c.ok(/SIEGE WARNING: The Iron Deacon/.test(logText(w)) && Z.state().siegeWarned, 'warning at 3 minutes');
  tab(w, 'safehouse'); c.ok(/SIEGE in 3 min/.test($(w, 'siegeForecast').textContent), 'card counts the siege down');
  sv = await captureSave(w);
  c.ok(sv.siegeWarned === true && sv.siegeMs > 2 * MIN && sv.siegeMs <= 2.5 * MIN, `timer and warning are saved (${sv.siegeMs}ms)`);
  let s2 = await session(sv);
  c.ok(s2.window.__zpHome.state().siegeWarned && s2.window.__zpHome.state().siegeMs <= 2.5 * MIN, 'and survive a reload');
  done(s2);
  const st = Z.state(), xp0 = st.xp, scrap0 = st.inventory['Scrap Metal'], cash0 = st.cash, lvl0 = st.level;
  Z.tickSiege(3 * MIN);
  c.ok(/Siege report/.test(logText(w)) && /THE SIEGE IS BROKEN/.test(logText(w)), 'away: strong defenses break the siege');
  const gain = st.inventory['Scrap Metal'] - scrap0;
  c.ok(st.alpha.intel === 1 && gain >= 10 && gain <= 28 && st.cash === cash0, `reward: 1 intel and double salvage (+${gain})`);
  c.ok(st.level > lvl0 || st.xp - xp0 >= 100, `XP of 25 x level (+${st.xp - xp0})`);
  c.ok(near(st.siegeMs, 60 * MIN) && !st.siegeWarned, 'the hour starts over');
  // Delays and cancellation
  Z.tickSiege(58 * MIN);
  Z.raid('jackals');
  c.ok(near(st.siegeMs, 10 * MIN) && !st.siegeWarned, 'a faction raid pushes a close siege back to 10 minutes');
  st.siegeMs = 40 * MIN; Z.raid('jackals');
  c.ok(near(st.siegeMs, 40 * MIN), 'a distant siege is not affected');
  Z.tickSiege(38 * MIN); st.alpha = null; Z.tickSiege(1000);
  c.ok(/siege is called off/.test(logText(w)) && st.siegeMs === 60 * MIN && !st.siegeWarned, 'killing the Alpha calls the siege off');
  done(s);

  s = await session(base(8, Object.assign({}, AWAY, { cash: 1000 }))); w = s.window; Z = w.__zpHome;
  Z.tickSiege(60 * MIN);
  c.ok(Z.state().safehouseIntegrity < 100 && Z.state().cash < 1000 && Z.state().alpha.intel === 0, 'away: a weak base loses integrity and cash, no reward');
  done(s);
  s = await session(base(8, { settings: { severity: 'Nightmare', infection: 'Normal', armedPct: 'Medium' } }));
  c.ok(s.window.__zpHome.forecast(true).count === '3-5' && s.window.__zpHome.forecast(true).levels === '8', 'Nightmare sieges: one extra zombie, level 8, never more than 5');
  done(s);
  s = await session(base(8, { siegeMs: 'x', siegeWarned: 'yes' }));
  c.ok(s.window.__zpHome.state().siegeMs > 59.9 * MIN && s.window.__zpHome.state().siegeWarned === false, 'malformed siege fields fall back to defaults');
  done(s);

  console.log('In person');
  s = await session(base(8, GUN)); w = s.window; Z = w.__zpHome;   // defense 40
  Z.tickSiege(60 * MIN);
  c.ok(inCombat(w) && /SIEGE!/.test($(w, 'combatLog').textContent), 'at home the siege is fought in person');
  Z.tickSiege(60 * MIN); c.ok(Z.state().siegeMs === 0 && Z.state().combat, 'a siege due during a fight waits');
  Z.state().siegeMs = 60 * MIN; Z.state().siegeWarned = false;
  win(w);
  c.ok(!inCombat(w) && Z.state().alpha.intel === 1 && /THE SIEGE IS BROKEN/.test(logText(w)), 'winning it pays the siege reward, exactly 1 intel');
  c.ok(Z.state().safehouseIntegrity === 90, 'defenses under half the threat: -10 integrity');
  const dmg = async (l, n) => { Z.state().safehouseIntegrity = 100; const cash = Z.state().cash; Z.fight(l, n, true, false); win(w); return [100 - Z.state().safehouseIntegrity, Z.state().cash >= cash]   /* kills pay cash */; };
  let r = await dmg(2, 2); c.ok(r[0] === 0 && r[1], 'defense meets the threat: no damage');
  r = await dmg(3, 2); c.ok(r[0] === 5 && r[1], 'defense falls short: -5, no loot lost');
  r = await dmg(5, 2); c.ok(r[0] === 10 && r[1], 'defense under half: -10');
  Z.state().safehouseIntegrity = 100; Z.state().cash = 1000;
  const fleeOut = () => { const rnd = w.Math.random; w.Math.random = () => 0; Z.flee(); w.Math.random = rnd; };
  Z.fight(8, 3, true, false); fleeOut();
  c.ok(!inCombat(w) && /remaining 3 zombies turn on the Safehouse/.test(logText(w)) && Z.state().safehouseIntegrity < 100 && Z.state().cash < 1000, 'fleeing lets the horde hit the base');
  Z.state().safehouseIntegrity = 100; const cashB = Z.state().cash;
  Z.fight(2, 3, false, false); Z.state().combat.queue.length = 1; fleeOut();
  c.ok(/remaining 2 zombies/.test(logText(w)) && Z.state().safehouseIntegrity === 100 && Z.state().cash === cashB, 'only the zombies still standing attack (level 2 x 2 is held)');
  done(s);

  c.done(errors);
})();
