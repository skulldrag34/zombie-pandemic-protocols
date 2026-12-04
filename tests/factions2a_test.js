// Factions Phase 2a: patrols (by standing), armed shooters in combat, territory growth, the Bunkhouse.
const H = require('./harness.js');
const { $, q, tab, click, clickEl, loadSave, captureSave, fastForward, settle, sleep, baseSave, makeChecker } = H;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
const F = (w) => w.__zpFactions;
const hpOf = (w) => Number($(w, 'hpNum').textContent.split('/')[0]);
const inCombat = (w) => !$(w, 'combatOverlay').classList.contains('hidden');
const combatText = (w) => $(w, 'combatOverlay').textContent;
const withFactions = (fac, o) => Object.assign(baseSave(o || {}), { factions: fac });
// A territory cell next to a faction's HQ (never the HQ itself).
const nearHq = (w, id) => { const f = F(w).all()[id]; return { x: f.x + 1, y: f.y }; };

(async () => {
  const c = makeChecker('FACTIONS 2A');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w, sv;

  // --- Where patrols can find you.
  s = await session(baseSave()); w = s.window;
  {
    const a = F(w).all().authority;
    c.ok(F(w).patrolAt(a.x + 1, a.y) === 'authority' && F(w).patrolAt(a.x + 4, a.y) === 'authority', 'patrols cover the territory and 2 blocks beyond it');
    c.ok(F(w).patrolAt(a.x + 5, a.y) !== 'authority', 'but not further out');
    c.ok(F(w).patrolAt(a.x, a.y) === null && F(w).patrolAt(0, 0) === null, 'never on the HQ sector itself or at home');
  }
  done(s);
  s = await session(baseSave({ claimedBlocks: {} })); w = s.window;
  {
    const a = F(w).all().authority;
    done(s);
    s = await session(baseSave({ claimedBlocks: { [`${a.x + 1},${a.y}`]: { postedCompanionId: null } } })); w = s.window;
    c.ok(F(w).patrolAt(a.x + 1, a.y) === null && F(w).territoryAt(a.x + 1, a.y) === null, 'a claimed block is nobody\'s territory and patrols skip it');
  }
  done(s);

  // --- Hostile: attack on sight.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    w.Math.random = () => 0.1;   // shooter first, size 2
    F(w).meet('jackals'); await sleep(50);
    c.ok(inCombat(w) && /RUST JACKALS PATROL/.test(combatText(w)), 'Hostile: the patrol attacks on sight');
    c.ok(/Jackal raider/.test($(w, 'queueLine').textContent) && /shooter, \d+ shots left/.test($(w, 'queueLine').textContent) && /1 more in the patrol/.test($(w, 'queueLine').textContent), 'the fight shows the member, their role and ammo, and how many are left');
    c.ok($(w, 'crosshairLabel').textContent === 'S', 'a shooter is marked S');
    c.ok($(w, 'foeHpLabel').textContent === 'FOE', 'the enemy HP bar reads FOE, not Z-HP');
  }
  done(s);

  // --- Shooter mechanics: they hold at range and fire; then charge when out of ammo.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    w.Math.random = () => 0.1;
    F(w).startPatrol('jackals', 4, 2); await sleep(30);
    c.ok($(w, 'zDist').textContent === '8', `a level 4 shooter opens at distance 8 (${$(w, 'zDist').textContent})`);
    c.ok(F(w).shotChance(4) === 74 && F(w).shotChance(9) === 80, 'shot chance: 62 + 3 per level, capped at 80 (no AGI)');
    const hp0 = hpOf(w);
    click(w, 'btnAdvance'); await sleep(30);
    // advance 3 -> 5; shooter steps 2 -> 3 and fires: round(4*13*0.84) = 44, no armor.
    c.ok($(w, 'zDist').textContent === '3', `the shooter steps in but stops short (distance ${$(w, 'zDist').textContent})`);
    c.ok(hp0 - hpOf(w) === 44 && /shoots you for 44 damage/.test(combatText(w)), `a hit does level x 13 (x0.8-1.2) minus 40% of armor (${hp0 - hpOf(w)})`);
    c.ok(/7 shots left/.test($(w, 'queueLine').textContent), 'each shot uses their ammo (8 -> 7)');
    w.Math.random = () => 0.99;   // every shot misses from here
    for (let i = 0; i < 7; i++) click(w, 'btnRetreat');
    c.ok(/Out of ammo, they charge!/.test(combatText(w)) && /out of ammo, charging/.test($(w, 'queueLine').textContent) && $(w, 'crosshairLabel').textContent === 'H', 'out of ammo, the shooter charges like a melee fighter');
    const d0 = Number($(w, 'zDist').textContent);
    click(w, 'btnRetreat');
    c.ok(Number($(w, 'zDist').textContent) < d0 + 3, `and now closes faster than you retreat (${d0} -> ${$(w, 'zDist').textContent})`);
  }
  done(s);

  // Armor counts for 40% against bullets.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true } }, { inventory: { 'Baseball Bat': 1, 'Riot Armor': 1 }, equipment: { head: null, torso: 'Riot Armor', hands: null, pants: null, feet: null } })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    w.Math.random = () => 0.1;
    F(w).startPatrol('jackals', 4, 2); await sleep(30);
    const def = Number(($(w, 'gearLine').textContent.match(/DEF (\d+)/) || [])[1]);
    const hp0 = hpOf(w); click(w, 'btnAdvance'); await sleep(30);
    c.ok(def > 0 && hp0 - hpOf(w) === Math.max(1, 44 - Math.floor(def * 0.4)), `with ${def} armor the same shot does ${hp0 - hpOf(w)}`);
  }
  done(s);

  // --- Winning: rewards, standing, follow-up members step in close.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true }, authority: { standing: 0, discovered: true } }, { level: 10, inventory: { 'Precision Rifle': 1, 'Ammo': 50 }, equippedWeapon: 'Precision Rifle' })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    const before = await captureSave(w);
    w.Math.random = () => 0.1;
    F(w).startPatrol('jackals', 1, 2); await sleep(30);
    click(w, 'btnFire');
    c.ok(inCombat(w) && Number($(w, 'zDist').textContent) <= 4, `the second member steps in close (distance ${$(w, 'zDist').textContent})`);
    for (let i = 0; i < 10 && inCombat(w); i++) click(w, 'btnFire');
    c.ok(!inCombat(w), 'the patrol goes down');
    const after = await captureSave(w);
    c.ok(F(w).all().jackals.standing === -90 && F(w).all().authority.standing === 3, `standing: Jackals -10, their rival Authority +3 (${F(w).all().jackals.standing}, ${F(w).all().authority.standing})`);
    c.ok(after.kills === before.kills && after.patrolKills === 2, 'patrol kills are counted apart from zombie kills');
    c.ok(after.inventory.Ammo > before.inventory.Ammo - 3 && /wiped out. You strip \d+ Ammo/.test($(w, 'logFeed').textContent), 'loot: ammo (and sometimes an item from their stock)');
  }
  done(s);

  // --- Wary: toll standoff.
  s = await session(withFactions({ jackals: { standing: -30, discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    const lvl = Math.max(1, F(w).sector(p.x, p.y).danger);
    w.Math.random = () => 0.5;
    F(w).meet('jackals'); await sleep(30);
    c.ok(!inCombat(w) && !!q(w, '[data-patrol-standoff="jackals"]') && new RegExp(`PAY \\$${lvl * 10}`).test($(w, 'btnPayToll').textContent), `Wary: a checkpoint asks $${lvl * 10} (10 x danger ${lvl})`);
    const cash0 = (await captureSave(w)).cash;
    click(w, 'btnF');
    c.ok(/Not with a patrol watching you/.test($(w, 'logFeed').textContent), 'you can\'t scavenge during a standoff');
    click(w, 'btnPayToll'); await sleep(30);
    c.ok((await captureSave(w)).cash === cash0 - lvl * 10 && !q(w, '[data-patrol-standoff]') && !inCombat(w), 'paying lets you through');
    F(w).meet('jackals'); await sleep(30);
    click(w, 'btnFightPatrol'); await sleep(30);
    c.ok(inCombat(w) && /refuse the toll/.test(combatText(w)), 'refusing starts the fight');
  }
  done(s);
  s = await session(withFactions({ jackals: { standing: -30, discovered: true } }, { cash: 5 })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x, p.y);
    w.Math.random = () => 0.5;
    F(w).meet('jackals'); await sleep(30);
    c.ok($(w, 'btnPayToll').disabled && /don't have/.test($(w, 'patrolCardWrap').textContent), 'can\'t pay without the cash');
    click(w, 'btnN'); await sleep(30);
    c.ok(inCombat(w) && /slip past/.test(combatText(w)), 'walking away counts as refusing');
    const sv2 = await captureSave(w);
    done(s);
    s = await session(Object.assign(sv2, { pendingPatrol: { faction: 'jackals', level: 3, size: 2, toll: 30 } })); w = s.window;
    c.ok(!q(w, '[data-patrol-standoff]'), 'a standoff never survives a load');
  }
  done(s);

  // --- Neutral and Friendly: pass by, rumours.
  s = await session(withFactions({ union: { standing: 0, discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'union'); F(w).teleport(p.x, p.y);
    w.Math.random = () => 0.9;
    F(w).meet('union'); await sleep(30);
    c.ok(!inCombat(w) && /patrol of \d passes by, watching you/.test($(w, 'logFeed').textContent) && Object.values(F(w).all()).filter(f => f.discovered).length === 1, 'Neutral: passes by (no rumour at 70%)');
    w.Math.random = () => 0.1;
    F(w).meet('union'); await sleep(30);
    c.ok(Object.values(F(w).all()).filter(f => f.discovered).length === 2 && /The patrol mentions/.test($(w, 'logFeed').textContent), 'Neutral: 30% rumour reveals another faction');
  }
  done(s);
  s = await session(withFactions({ union: { standing: 30, discovered: true }, authority: { discovered: true }, jackals: { discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'union'); F(w).teleport(p.x, p.y);
    w.Math.random = () => 0.9;
    F(w).meet('union'); await sleep(30);
    c.ok(/passes by with a nod/.test($(w, 'logFeed').textContent) && /(marks a supply cache at \[-?\d+,-?\d+\]|nothing new to share)/.test($(w, 'logFeed').textContent), 'Friendly: always shares a rumour (a nearby cache once every faction is known)');
  }
  done(s);

  // --- Allied: escort skips ambushes for 3 moves.
  s = await session(withFactions({ union: { standing: 70, discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'union'); F(w).teleport(p.x, p.y);
    w.Math.random = () => 0.5;
    F(w).meet('union'); await sleep(30);
    c.ok(/falls in beside you/.test($(w, 'logFeed').textContent), 'Allied: the patrol escorts you');
    w.Math.random = () => 0.0;   // would always ambush
    let fights = 0;
    for (const d of ['btnE', 'btnW', 'btnE']) { click(w, d); await sleep(20); if (inCombat(w)) fights++; }
    c.ok(fights === 0 && /escort peels off/.test($(w, 'logFeed').textContent), 'three moves with no ambush, then they leave');
    click(w, 'btnW'); await sleep(20);
    c.ok(($(w, 'logFeed').textContent.match(/falls in beside you/g) || []).length === 2, 'the fourth move rolls encounters again (here: another Allied patrol)');
  }
  done(s);

  // --- move(): a patrol roll replaces the ambush roll inside their reach.
  s = await session(withFactions({ jackals: { standing: -80, discovered: true } })); w = s.window;
  {
    const p = nearHq(w, 'jackals'); F(w).teleport(p.x + 1, p.y + 1);   // step south onto HQ+2, inside their territory
    w.Math.random = () => 0.05;   // under 12%
    click(w, 'btnS'); await sleep(30);
    c.ok(inCombat(w) && /PATROL/.test(combatText(w)), 'moving inside their reach can meet a patrol instead of zombies');
  }
  done(s);

  // --- Territory growth.
  s = await session(withFactions({ union: { discovered: true, growMs: 45 * 60000 - 3000 } })); w = s.window;
  {
    c.ok(F(w).all().union.radius === 2, 'territory starts at radius 2');
    fastForward(w, 6000); await settle(w);
    c.ok(F(w).all().union.radius === 3 && /push their territory out to 3 blocks/.test($(w, 'logFeed').textContent), 'after 45 minutes of play it grows to 3');
    const u = F(w).all().union;
    c.ok(F(w).territoryAt(u.x + 3, u.y) && F(w).territoryAt(u.x + 3, u.y).id === 'union', 'the new ring is theirs');
    tab(w, 'squad'); await settle(w);
    c.ok(/territory 3 blocks \(growing\)/.test(q(w, '[data-faction-card="union"]').textContent), 'the Squad tab shows the territory size');
  }
  done(s);
  s = await session(withFactions({ union: { radius: 4, growMs: 45 * 60000 - 1000 } })); w = s.window;
  {
    fastForward(w, 6000); await settle(w);
    c.ok(F(w).all().union.radius === 4 && F(w).canGrow('union') === false, 'it stops at 4');
  }
  done(s);
  {
    // Find a seed where two HQs are close enough that their territories would meet.
    s = await session(baseSave()); w = s.window;
    let seed = null, pair = null;
    for (let sd = 1; sd < 3000 && !seed; sd++) {
      const st = F(w).sites(sd, 'Normal'); const ids = Object.keys(st);
      for (let i = 0; i < ids.length && !seed; i++) for (let j = i + 1; j < ids.length; j++) {
        const d = Math.abs(st[ids[i]].x - st[ids[j]].x) + Math.abs(st[ids[i]].y - st[ids[j]].y);
        if (d >= 5 && d <= 8) { seed = sd; pair = [ids[i], ids[j], d]; break; }
      }
    }
    done(s);
    c.ok(!!seed, `found a layout with HQs ${pair && pair[2]} apart (seed ${seed})`);
    s = await session(withFactions({ [pair[0]]: { radius: 4 }, [pair[1]]: { radius: 4 } }, { seed })); w = s.window;
    const r0 = F(w).all()[pair[0]].radius, r1 = F(w).all()[pair[1]].radius;
    c.ok(r0 + r1 < pair[2], `a save claiming overlapping territories is trimmed on load (${r0} + ${r1} < ${pair[2]})`);
    c.ok(F(w).canGrow(pair[0]) === (r0 + 1 + r1 < pair[2]) && F(w).canGrow(pair[1]) === (r1 + 1 + r0 < pair[2]), 'growth never makes two territories touch');
    done(s);
  }

  // --- Bunkhouse.
  s = await session(baseSave({ level: 7 })); w = s.window;
  tab(w, 'safehouse'); await settle(w);
  c.ok(!!q(w, '[data-room-locked="bunkhouse"]') && q(w, '[data-build="bunkhouse"]').disabled, 'Bunkhouse: locked below level 8');
  done(s);
  s = await session(baseSave({ level: 8 })); w = s.window;
  tab(w, 'safehouse'); await settle(w);
  {
    const btn = q(w, '[data-build="bunkhouse"]');
    c.ok(btn && !btn.disabled && /Bunks for two more/.test(btn.closest('.room-card').textContent) && /40 Scrap Metal, \$150/.test(btn.closest('.room-card').textContent), 'at level 8 it can be built for 40 scrap and $150');
    clickEl(w, btn);
    fastForward(w, 61000); await settle(w);
    tab(w, 'squad'); await settle(w);
    c.ok(/\(0\/7\)/.test($(w, 'rosterCountLabel').textContent), 'built: the squad cap is 7');
  }
  done(s);
  const comp = (i) => ({ id: 100 + i, name: 'C' + i, portraitSeed: 100 + i, hp: 40, maxHp: 40, mode: i === 0 ? 'travel' : 'guard', level: 1, xp: 0, equipment: { weapon: null, armor: null } });
  s = await session(baseSave({ roster: [0, 1, 2, 3, 4, 5].map(comp) })); w = s.window;
  c.ok((await captureSave(w)).roster.length === 5, 'without a Bunkhouse a 6-person save is trimmed to 5');
  done(s);
  s = await session(baseSave({ builtRooms: ['bunkhouse'], roster: [0, 1, 2, 3, 4, 5, 6, 7].map(comp) })); w = s.window;
  c.ok((await captureSave(w)).roster.length === 7, 'with one, up to 7 are kept');
  done(s);
  s = await session(baseSave({ builtRooms: ['armory', 'sickbay', 'range', 'garden', 'gym', 'workshop', 'lab'] })); w = s.window;
  c.ok((await captureSave(w)).achievements.includes('home_improvement'), 'Home Improvement still needs only the original seven rooms');
  done(s);

  // --- Save round trip.
  s = await session(withFactions({ union: { standing: 70, discovered: true, radius: 3, growMs: 1234 } }, { escortMoves: 2, patrolKills: 5 })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.escortMoves === 2 && sv.patrolKills === 5 && sv.factions.union.radius === 3 && sv.factions.union.growMs >= 1234, 'escort, patrol kills, territory size and growth are saved');
  done(s);
  s = await session(withFactions({ union: { radius: 99, growMs: -5 } }, { escortMoves: 50, patrolKills: -3 })); w = s.window;
  sv = await captureSave(w);
  c.ok(sv.factions.union.radius === 4 && sv.factions.union.growMs === 0 && sv.escortMoves === 3 && sv.patrolKills === 0, 'bad values are clamped');
  done(s);

  c.done(errors);
})();
