// Factions Phase 2b: faction strength, factions finding your base, raids on the Safehouse.
const H = require('./harness.js');
const { $, q, tab, click, loadSave, captureSave, settle, sleep, baseSave, makeChecker } = H;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
const F = (w) => w.__zpFactions;
const inCombat = (w) => !$(w, 'combatOverlay').classList.contains('hidden');
const combatText = (w) => $(w, 'combatOverlay').textContent;
const logText = (w) => $(w, 'logFeed').textContent;
const withFactions = (fac, o) => Object.assign(baseSave(o || {}), { factions: fac });
const HOSTILE = { jackals: { standing: -80, discovered: true } };
const nearHq = (w, id) => { const f = F(w).all()[id]; return { x: f.x + 1, y: f.y }; };
const GUN = { inventory: { 'Baseball Bat': 1, 'Hunting Rifle': 1, 'Ammo': 300, 'Scrap Metal': 500, 'Cloth Strips': 20 }, equippedWeapon: 'Hunting Rifle', hp: 400, baseMaxHp: 400, attributes: { str: 5, agi: 5, end: 5, per: 10, lck: 5 } };
// Fire until the fight ends (or give up after 400 shots).
async function fightToEnd(w) {
  for (let i = 0; i < 400 && inCombat(w); i++) { click(w, 'btnFire'); if (i % 20 === 0) await sleep(5); }
  await sleep(30);
}

(async () => {
  const c = makeChecker('FACTIONS 2B');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w, sv;

  // --- Strength basics.
  s = await session(baseSave()); w = s.window;
  {
    const all = F(w).all();
    c.ok(Object.keys(all).every(id => all[id].strength === 60 && all[id].knowsBase === false), 'every faction starts at strength 60 and does not know your base');
    const rnd = w.Math.random; w.Math.random = () => 0.99;   // Phase 3b: keep the hourly feud roll out of the regen check
    F(w).setStrength('authority', 40); F(w).advance(3600000);
    c.ok(Math.abs(all.authority.strength - 45) < 0.01, `strength recovers 5 per hour of play (${all.authority.strength})`);
    F(w).setStrength('authority', 99); F(w).advance(3600000);
    w.Math.random = rnd;
    c.ok(all.authority.strength === 100, 'and caps at 100');
  }
  done(s);

  // Wiping out a patrol costs 5 strength.
  s = await session(withFactions(HOSTILE, GUN)); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    F(w).startPatrol('jackals', 1, 2); await sleep(30);
    await fightToEnd(w);
    c.ok(!inCombat(w) && /patrol is wiped out/.test(logText(w)), 'patrol fight won');
    c.ok(Math.abs(F(w).all().jackals.strength - 55) < 0.05, `wiping out a patrol costs 5 strength (${F(w).all().jackals.strength})`);
  }
  done(s);

  // Weak factions (strength under 30): patrols of 2-3, slower growth.
  s = await session(withFactions(HOSTILE)); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    F(w).setStrength('jackals', 20);
    w.Math.random = () => 0.99;
    F(w).meet('jackals'); await sleep(30);
    c.ok(/patrol of 3/.test(combatText(w)), 'a weakened faction sends at most 3 (top roll gives 3, not 4)');
  }
  done(s);
  s = await session(withFactions(HOSTILE)); w = s.window;
  {
    F(w).setStrength('jackals', 20);
    F(w).advance(46 * 60000);
    const weakR = F(w).all().jackals.radius, normalR = F(w).all().authority.radius;
    c.ok(weakR === 2 && normalR === 3, `after 46 minutes a weak faction has not grown (${weakR}) but a normal one has (${normalR})`);
    F(w).advance(22 * 60000);
    c.ok(F(w).all().jackals.radius === 3, 'the weak faction grows after 67.5 minutes (1.5x slower)');
  }
  done(s);

  // --- Finding your base: a Hostile patrol you flee from.
  s = await session(withFactions(HOSTILE)); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    F(w).startPatrol('jackals', 2, 2); await sleep(30);
    w.Math.random = () => 0;
    click(w, 'btnFlee'); await sleep(30);
    c.ok(!inCombat(w) && F(w).all().jackals.knowsBase === true && /know where your Safehouse is now/.test(logText(w)), 'a Hostile patrol that survives (you flee) learns where your base is');
  }
  done(s);
  s = await session(withFactions({ jackals: { standing: -30, discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    c.ok(F(w).stateOf('jackals') === 'Wary', 'setup: Wary');
    F(w).startPatrol('jackals', 2, 2); await sleep(30);
    w.Math.random = () => 0;
    click(w, 'btnFlee'); await sleep(30);
    c.ok(F(w).all().jackals.knowsBase === false, 'a Wary patrol you slip away from does not');
  }
  done(s);
  s = await session(withFactions(HOSTILE, GUN)); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    F(w).startPatrol('jackals', 1, 2); await sleep(30);
    await fightToEnd(w);
    c.ok(F(w).all().jackals.knowsBase === false, 'a patrol you wipe out reports nothing');
  }
  done(s);

  // Finding your base: Hostile territory within 2 blocks of a claimed block.
  {
    s = await session(baseSave()); w = s.window;
    const j = F(w).all().jackals; const blk = `${j.x + 4},${j.y}`;   // radius 2 + 2
    const far = `${j.x + 5},${j.y}`;
    done(s);
    s = await session(withFactions(HOSTILE, { claimedBlocks: { [far]: { postedCompanionId: null } } })); w = s.window;
    F(w).advance(1000);
    c.ok(F(w).all().jackals.knowsBase === false, 'a claimed block 3 blocks outside their territory is not found');
    done(s);
    s = await session(withFactions({ jackals: { standing: 0, discovered: true } }, { claimedBlocks: { [blk]: { postedCompanionId: null } } })); w = s.window;
    F(w).advance(1000);
    c.ok(F(w).all().jackals.knowsBase === false, 'a Neutral faction near your compound does not count');
    F(w).setStanding('jackals', -80); F(w).advance(1000);
    c.ok(F(w).all().jackals.knowsBase === true && /territory now reaches your compound/.test(logText(w)), 'once Hostile, territory within 2 blocks of your compound finds it');
    done(s);
  }

  // --- Raid candidates, threat and level.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true, knowsBase: true }, authority: { standing: -80, discovered: true } })); w = s.window;
  {
    c.ok(JSON.stringify(F(w).raidCandidates()) === '["jackals"]', 'only Hostile factions that know your base can raid');
    F(w).setStanding('jackals', -30);
    c.ok(F(w).raidCandidates().length === 0, 'a faction that is no longer Hostile stops raiding');
    F(w).setStanding('jackals', -80);
    c.ok(F(w).raidThreat('jackals') === 72 && F(w).raidLevel('jackals') === 2, 'strength 60: threat 72, raiders of level 2');
    F(w).setStrength('jackals', 100);
    c.ok(F(w).raidThreat('jackals') === 120 && F(w).raidLevel('jackals') === 4, 'strength 100: threat 120, level 4');
    F(w).setStrength('jackals', 0);
    c.ok(F(w).raidLevel('jackals') === 1, 'never below level 1');
  }
  done(s);

  // The Safehouse check rolls raids at 6%, then a 1-hour cooldown.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true, knowsBase: true } }, { x: 1, y: 0, settings: { severity: 'Low', infection: 'Normal', armedPct: 'Medium' } })); w = s.window;
  {
    w.Math.random = () => 0.07;   // above 6% (and above Low's 5% zombie chance): nothing happens
    F(w).safehouseCheck();
    c.ok(!/raided|overran your Safehouse|drive off/.test(logText(w)), 'a roll of 7% does not raid');
    w.Math.random = () => 0.01;
    F(w).safehouseCheck();
    sv = await captureSave(w);
    c.ok(/overran your Safehouse/.test(logText(w)), 'a roll under 6% raids');
    c.ok(sv.cash === 750 && sv.inventory['Scrap Metal'] === 400 && sv.safehouseIntegrity === 80, `overrun (Defense 0 vs 72): -25% cash, -20% scrap, 20 damage (cash ${sv.cash}, scrap ${sv.inventory['Scrap Metal']}, integrity ${sv.safehouseIntegrity})`);
    c.ok(sv.raidCooldownMs > 3590000 && F(w).raidCandidates().length === 0, 'the next raid is at least an hour away');
    F(w).advance(3600000);
    c.ok(F(w).raidCandidates().length === 1, 'and possible again after an hour of play');
  }
  done(s);

  // Barely held: -10% cash and one unequipped item.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true, knowsBase: true } }, { x: 1, y: 0, barricadeLevel: 5 })); w = s.window;
  {
    const d = F(w).defense();
    F(w).setStrength('jackals', d * 1.5 / 1.2);   // threat = 1.5 x defense
    const out = F(w).autoRaid('jackals');
    sv = await captureSave(w);
    c.ok(out === 'barely' && sv.cash === 900, `barely held: -10% cash (${out}, cash ${sv.cash})`);
    c.ok(sv.inventory['Cloth Strips'] === 19 && sv.inventory['Baseball Bat'] === 1 && sv.inventory['Scrap Metal'] === 500, 'and one unequipped item (never the equipped bat, never scrap)');
    F(w).setStrength('jackals', d / 1.2 - 1);
    const xp0 = sv.xp, st0 = F(w).all().jackals.strength;
    c.ok(F(w).autoRaid('jackals') === 'repelled', 'Defense at or above the threat repels the raid');
    sv = await captureSave(w);
    c.ok(Math.abs(F(w).all().jackals.strength - (st0 - 15)) < 0.01 && sv.xp > xp0 && /Your defenders drive off/.test(logText(w)), 'repelled: the faction loses 15 strength and you gain XP');
  }
  done(s);

  // --- A raid while you're home: you fight it.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true, knowsBase: true } }, GUN)); w = s.window;
  {
    F(w).launchRaid('jackals'); await sleep(30);
    c.ok(inCombat(w) && /RUST JACKALS RAID/.test(combatText(w)) && /2 more in the raid/.test($(w, 'queueLine').textContent), 'at home the raid is a fight: 3 raiders, titled RAID');
    const standing0 = F(w).all().jackals.standing;
    await fightToEnd(w);
    sv = await captureSave(w);
    c.ok(!inCombat(w) && /You drive off the Rust Jackals raid/.test(logText(w)), 'beating all three repels it');
    c.ok(Math.abs(F(w).all().jackals.strength - 45) < 0.05 && F(w).all().jackals.standing === standing0 && sv.raidsRepelled === 1, 'strength -15, no standing change, counted as a repelled raid');
  }
  done(s);
  s = await session(withFactions({ jackals: { standing: -80, discovered: true, knowsBase: true } })); w = s.window;
  {
    F(w).launchRaid('jackals'); await sleep(30);
    w.Math.random = () => 0;
    click(w, 'btnFlee'); await sleep(30);
    sv = await captureSave(w);
    c.ok(!inCombat(w) && sv.x === 0 && sv.y === 0 && /raiders turn on the Safehouse defenses/.test(logText(w)) && sv.cash === 750, 'fleeing a raid leaves it to your defenses (Defense 0: overrun)');
  }
  done(s);

  // --- UI: Squad faction cards and the Safehouse card.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true, knowsBase: true, strength: 20 }, union: { discovered: true } })); w = s.window;
  {
    tab(w, 'squad'); await settle(w);
    const jc = q(w, '[data-faction-card="jackals"]').textContent, uc = q(w, '[data-faction-card="union"]').textContent;
    c.ok(/Strength: 20\/100/.test(jc) && /weakened/.test(jc) && /know where your Safehouse is\. Expect raids/.test(jc), 'faction card shows strength, weakness and that they know your base');
    c.ok(/Strength: 60\/100/.test(uc) && !/know where your Safehouse/.test(uc), 'other factions show strength only');
    tab(w, 'safehouse'); await settle(w);
    c.ok(/Raid risk: Rust Jackals \(threat 24\)/.test(($(w, 'raidRisk') || {}).textContent || ''), 'Safehouse card lists raid risk with threat');
  }
  done(s);
  s = await session(baseSave()); w = s.window;
  tab(w, 'safehouse'); await settle(w);
  c.ok(!$(w, 'raidRisk'), 'no raid line when nobody can raid');
  done(s);

  // --- Save round trip, clamping and old saves.
  s = await session(withFactions({ union: { discovered: true, strength: 33.5, knowsBase: true } }, { raidCooldownMs: 120000, raidsRepelled: 4 })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.factions.union.strength === 33.5 && sv.factions.union.knowsBase === true && sv.raidCooldownMs > 100000 && sv.raidCooldownMs <= 120000 && sv.raidsRepelled === 4, 'strength, base knowledge, raid cooldown and raids repelled are saved');
  done(s);
  s = await session(withFactions({ union: { strength: 500, knowsBase: 'yes' } }, { raidCooldownMs: 9e9, raidsRepelled: -2 })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.factions.union.strength === 100 && sv.factions.union.knowsBase === false && sv.raidCooldownMs === 3600000 && sv.raidsRepelled === 0, 'bad values are clamped');
  done(s);
  s = await session(withFactions({ union: { standing: 10, discovered: true } })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.factions.union.strength === 60 && sv.factions.union.knowsBase === false && sv.raidCooldownMs === 0, 'a 2a save loads with strength 60, no base knowledge, no cooldown');
  done(s);

  c.done(errors);
})();
