// Factions Phase 3b: feuds between rivals, contracts on a rival's patrols, Allied help against raids.
const H = require('./harness.js');
const { $, q, tab, click, loadSave, captureSave, settle, sleep, baseSave, makeChecker } = H;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
const F = (w) => w.__zpFactions;
const inCombat = (w) => !$(w, 'combatOverlay').classList.contains('hidden');
const logText = (w) => $(w, 'logFeed').textContent;
const near = (a, b) => Math.abs(a - b) < 0.5;
const GUN = { inventory: { 'Precision Rifle': 1, 'Ammo': 500 }, equippedWeapon: 'Precision Rifle', hp: 20000, baseMaxHp: 20000, level: 18, xpToNext: 1e9, attributes: { str: 5, agi: 8, end: 10, per: 10, lck: 5 } };
const atHq = (w, id) => { const f = F(w).all()[id]; F(w).teleport(f.x, f.y); };

(async () => {
  const c = makeChecker('FACTIONS 3B');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w, sv;

  // --- Feuds.
  s = await session(Object.assign(baseSave(), { factions: { authority: { standing: 0, discovered: true, strength: 60 }, jackals: { standing: -30, discovered: true, strength: 30 } } })); w = s.window;
  {
    const pairs = F(w).feudPairs();
    c.ok(pairs.length >= 1 && pairs.some(p => p.join() === 'authority,jackals'), `rival pairs on the map include Authority vs Jackals (${pairs.map(p => p.join('-')).join(' ')})`);
    F(w).clash('authority', 'jackals', 'authority');
    const A = F(w).all();
    c.ok(near(A.authority.strength, 56) && near(A.jackals.strength, 18), `winner -4, loser -12 (got ${A.authority.strength.toFixed(1)} / ${A.jackals.strength.toFixed(1)})`);
    c.ok(A.authority.lastClash.won === true && A.jackals.lastClash.won === false && A.jackals.lastClash.vs === 'authority', 'last clash recorded on both sides');
    c.ok(/clashed with the Rust Jackals and came out on top/.test(logText(w)), 'feud logged when the factions are known');
    F(w).clash('authority', 'jackals', 'authority');
    c.ok(near(F(w).all().jackals.strength, 15), 'a clash never takes a faction below 15');
    F(w).setStrength('jackals', 10); F(w).clash('authority', 'jackals', 'authority');
    c.ok(near(F(w).all().jackals.strength, 10), 'a faction already under 15 is not pushed back up');
    tab(w, 'squad'); await settle(w);
    const lc = q(w, '[data-last-clash="jackals"]');
    c.ok(lc && /Last clash with the Continuity Authority: lost/.test(lc.textContent), 'Squad card shows the last clash');
    // Odds follow strength: 95 vs 15 over many clashes
    let wins = 0;
    for (let i = 0; i < 400; i++) { F(w).setStrength('authority', 95); F(w).setStrength('jackals', 15); if (w.__zpFactions.clash('authority', 'jackals') === 'authority') wins++; }
    c.ok(wins > 300 && wins < 380, `stronger side wins about 86% (${(wins / 4).toFixed(0)}%)`);
    // Broken factions don't feud
    F(w).all().jackals.brokenMs = 1000000; F(w).setStrength('authority', 60);
    const rnd = w.Math.random; w.Math.random = () => 0;
    F(w).rollFeuds();
    w.Math.random = rnd;
    c.ok(near(F(w).all().authority.strength, 60), 'no clash while either side is broken');
    F(w).all().jackals.brokenMs = 0; F(w).setStrength('jackals', 40);
    // Hourly timer
    w.Math.random = () => 0.1;
    F(w).all().authority.lastClash = null; F(w).all().jackals.lastClash = null;
    F(w).advance(60 * 60 * 1000 - 5000);
    const early = F(w).all().authority.lastClash;
    F(w).advance(5000);
    w.Math.random = rnd;
    c.ok(F(w).all().authority.lastClash && F(w).all().jackals.lastClash, `one hour of play rolls the feud (forced roll: clash ${early ? 'came early' : 'on the hour'})`);
    sv = await captureSave(w);
    c.ok(sv.factions.jackals.lastClash && sv.factions.jackals.lastClash.vs === 'authority' && typeof sv.feudMs === 'number', 'last clash and feud timer are saved');
  }
  done(s);
  s = await session(sv); w = s.window;
  c.ok(F(w).all().jackals.lastClash && F(w).all().jackals.lastClash.vs === 'authority', 'last clash survives a reload');
  done(s);

  // --- Old save: no feud fields.
  s = await session(Object.assign(baseSave(), { factions: { authority: { standing: 0 } } })); w = s.window;
  c.ok(F(w).all().authority.lastClash === null && (await captureSave(w)).contractsDone === 0, 'old saves load with no clashes and no contracts');
  done(s);

  // --- Contracts.
  s = await session(Object.assign(baseSave(GUN), { factions: { authority: { standing: 40, discovered: true }, jackals: { standing: 0, discovered: true, strength: 60 } } })); w = s.window;
  {
    c.ok(F(w).contractEligible('authority'), 'Friendly faction with a known, unbroken rival can offer contracts');
    F(w).setStanding('authority', 10);
    c.ok(!F(w).contractEligible('authority'), 'Neutral: no contracts');
    F(w).setStanding('authority', 40);
    atHq(w, 'authority');
    F(w).offerContract('authority');
    tab(w, 'shop'); await settle(w);
    c.ok(/contract: wipe out [12] Rust Jackals patrol/.test($(w, 'tab-shop') ? $(w, 'tab-shop').textContent : w.document.body.textContent), 'shop shows the contract offer');
    click(w, 'btnAcceptQuest'); await settle(w);
    // Neutral rival patrol now stops you
    const jf = F(w).all().jackals; F(w).teleport(jf.x + 1, jf.y);
    F(w).meet('jackals'); await settle(w);
    c.ok(q(w, '[data-patrol-contract="jackals"]') && $(w, 'btnLetPatrolGo'), 'a Neutral target patrol stops you with Fight / Let them go');
    click(w, 'btnLetPatrolGo'); await settle(w);
    c.ok(!q(w, '[data-patrol-contract="jackals"]') && !inCombat(w) && /let the Rust Jackals patrol walk on/.test(logText(w)), 'letting them go clears the standoff');
    F(w).meet('jackals'); await settle(w);
    const stBefore = F(w).all().jackals.standing;
    click(w, 'btnFightPatrol'); await sleep(30);
    c.ok(inCombat(w) && near(F(w).all().jackals.standing, stBefore - 5), 'fighting a non-hostile target costs 5 extra standing and starts the fight');
    for (let i = 0; i < 400 && inCombat(w); i++) click(w, 'btnFire');
    await settle(w);
    c.ok(!inCombat(w), 'patrol wiped out');
    const stash = await captureSave(w);
    const quest = Object.values(stash.vendorQuests).find(qq => qq.type === 'contract');
    c.ok(quest && quest.progress === 1, `contract progress counts the wiped patrol (${quest && quest.progress}/${quest && quest.countNeeded})`);
    if (quest.countNeeded === 2) { F(w).patrolWiped('jackals'); }
    c.ok(/Contract for the Continuity Authority fulfilled/.test(logText(w)), 'fulfilled contract tells you to return');
    // Hand in
    atHq(w, 'authority'); tab(w, 'shop'); await settle(w);
    const stA = F(w).all().authority.standing, xp0 = (await captureSave(w)).xp, cash0 = (await captureSave(w)).cash;
    click(w, 'btnTurnInQuest'); await settle(w);
    const after = await captureSave(w);
    const gainA = F(w).all().authority.standing - stA;
    c.ok(gainA >= 10 && gainA <= 14, `hand-in: standing +10 to +14 (got +${gainA.toFixed(1)})`);
    c.ok(after.cash - cash0 === 120 * quest.countNeeded, `hand-in pays $120 per patrol (+$${after.cash - cash0})`);
    c.ok(after.contractsDone === 1, 'contracts done counted and saved');
    // Proxy War
    for (let i = 0; i < 2; i++) {
      F(w).setStanding('authority', 40); F(w).offerContract('authority'); tab(w, 'field'); tab(w, 'shop'); await settle(w);
      click(w, 'btnAcceptQuest'); await settle(w);
      F(w).patrolWiped('jackals'); F(w).patrolWiped('jackals');
      tab(w, 'field'); tab(w, 'shop'); await settle(w);
      click(w, 'btnTurnInQuest'); await settle(w);
    }
    const ach = await captureSave(w);
    c.ok(ach.contractsDone === 3 && (ach.achievements || []).includes('proxy_war'), 'Proxy War unlocks after 3 contracts');
    // No contract: Neutral patrol passes as before
    F(w).setStanding('jackals', 0);
    F(w).meet('jackals'); await settle(w);
    c.ok(!q(w, '[data-patrol-contract]') && !inCombat(w), 'without a contract a Neutral patrol just passes');
  }
  done(s);

  // --- Breaking the target fulfils the contract.
  s = await session(Object.assign(baseSave(GUN), { factions: { authority: { standing: 40, discovered: true }, jackals: { standing: -80, discovered: true, strength: 30 } } })); w = s.window;
  {
    atHq(w, 'authority'); F(w).offerContract('authority'); tab(w, 'shop'); await settle(w);
    click(w, 'btnAcceptQuest'); await settle(w);
    F(w).winAssault('jackals'); await settle(w);
    const qq = Object.values((await captureSave(w)).vendorQuests).find(x => x.type === 'contract');
    c.ok(qq.progress === qq.countNeeded, 'breaking the target faction fulfils the contract');
    c.ok(!F(w).contractEligible('authority'), 'no new contracts while the rival is broken');
  }
  done(s);

  // --- Allied help against raids.
  s = await session(Object.assign(baseSave(GUN), { factions: { authority: { standing: 70, discovered: true }, jackals: { standing: -80, discovered: true, strength: 60, knowsBase: true } } })); w = s.window;
  {
    c.ok(F(w).alliedAgainst('jackals') === 'authority', 'Allied with the Authority: they help against Jackal raids');
    c.ok(F(w).raidSize('jackals') === 2, 'home raid brings 2 raiders instead of 3');
    F(w).launchRaid('jackals'); await sleep(30);
    c.ok(inCombat(w) && /RAID! 2 Rust Jackals fighters/.test($(w, 'combatOverlay').textContent) && /guards cut one down/.test($(w, 'combatOverlay').textContent), 'raid at home starts with 2 raiders and says why');
    for (let i = 0; i < 400 && inCombat(w); i++) click(w, 'btnFire');
    await settle(w);
    F(w).setStanding('authority', 40);
    c.ok(F(w).alliedAgainst('jackals') === null && F(w).raidSize('jackals') === 3, 'Friendly is not enough: normal 3 raiders');
  }
  done(s);
  // Away: +20 defense decides a close raid
  s = await session(Object.assign(baseSave(), { factions: { authority: { standing: 70, discovered: true }, jackals: { standing: -80, discovered: true, strength: 60, knowsBase: true } } })); w = s.window;
  {
    const def = F(w).defense();
    F(w).setStrength('jackals', (def + 10) / 1.2);   // threat = defense + 10: short without help
    F(w).setStanding('authority', 40);
    const o1 = F(w).autoRaid('jackals');
    F(w).setStanding('authority', 70); F(w).setStrength('jackals', (def + 10) / 1.2);
    const o2 = F(w).autoRaid('jackals');
    c.ok(o1 !== 'repelled' && o2 === 'repelled' && /guards stand with your defenders.*\+20 defense/.test(logText(w)), `away raid, threat = defense + 10: ${o1} without the Allied guards, ${o2} with them`);
    tab(w, 'squad'); await settle(w);
    c.ok(q(w, '[data-allied-help="authority"]'), 'Squad card shows the Allied help line');
  }
  done(s);

  c.done(errors);
})();
