// Melee balance pass: STR melee damage (+8%/pt), melee accuracy (+3/pt), Brace (-3%/pt from claws and melee hits, not bullets), Fire Axe.
const fs = require('fs');
const H = require('./harness.js');
const { $, tab, click, loadSave, settle, sleep, baseSave, makeChecker } = H;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
const F = (w) => w.__zpFactions;
const hpOf = (w) => Number($(w, 'hpNum').textContent.split('/')[0]);
const combatText = (w) => $(w, 'combatOverlay').textContent;
const hitChance = (w) => Number((combatText(w).match(/HIT CHANCE: (\d+)%/) || [])[1]);
const STR7 = { str: 7, agi: 1, end: 1, per: 1, lck: 1 };
const kit = (weapon, attrs) => baseSave({ attributes: attrs || STR7, inventory: { 'Machete': 1, 'Fire Axe': 1, 'Pistol': 1, 'Ammo': 50 }, equippedWeapon: weapon });

(async () => {
  const c = makeChecker('MELEE BALANCE');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w;

  // Derived stats on the Survivor tab.
  s = await session(kit('Machete')); w = s.window;
  tab(w, 'survivor'); await settle(w);
  c.ok(/\+48% melee dmg, \+18 melee acc, Brace -18%/.test($(w, 'meleeDerived').textContent), `STR 7: +48% melee damage, +18 melee accuracy, Brace -18% (${$(w, 'meleeDerived').textContent})`);
  done(s);
  s = await session(kit('Machete', { str: 1, agi: 1, end: 1, per: 1, lck: 1 })); w = s.window;
  tab(w, 'survivor'); await settle(w);
  c.ok(/\+0% melee dmg, \+0 melee acc, Brace -0%/.test($(w, 'meleeDerived').textContent), 'STR 1: no melee bonuses');
  done(s);

  // Accuracy: melee gets +3 per STR point; guns are unchanged.
  s = await session(kit('Machete')); w = s.window;
  w.Math.random = () => 0.5;   // melee member first
  F(w).startPatrol('jackals', 5, 2); await sleep(30);
  click(w, 'btnAdvance'); click(w, 'btnAdvance'); await sleep(30);   // the hit chance shows once you're in reach
  c.ok(hitChance(w) === 58, `Machete vs level 5, STR 7: 55 + 5 + 18 - 20 = 58% (${hitChance(w)})`);
  done(s);
  s = await session(kit('Pistol')); w = s.window;
  F(w).startPatrol('jackals', 5, 2); await sleep(30);
  c.ok(hitChance(w) === 50, `Pistol vs level 5, STR 7: 55 + 15 - 20 = 50%, STR adds nothing to guns (${hitChance(w)})`);
  done(s);

  // Damage: Fire Axe 40 x 1.48 STR = 59 at a mid roll.
  s = await session(kit('Fire Axe')); w = s.window;
  {
    $(w, 'gearLine') && tab(w, 'survivor'); await settle(w);
    c.ok(/DMG 59/.test($(w, 'gearLine').textContent), `Fire Axe shows 59 damage at STR 7 (${($(w, 'gearLine').textContent.match(/DMG \d+/) || [])[0]})`);
    w.Math.random = () => 0.5;   // melee member first, mid rolls
    F(w).startPatrol('jackals', 1, 2); await sleep(30);
    for (let i = 0; i < 5 && Number($(w, 'zDist').textContent) > 0; i++) click(w, 'btnAdvance');
    click(w, 'btnFire'); await sleep(30);
    c.ok(/Fire Axe deals 59 damage/.test(combatText(w)), 'a Fire Axe hit deals 59 (40 x 1.48 x 1.0)');
  }
  done(s);

  // Brace: a level 5 melee hit (40 at a mid roll, no armor) is 33 with a melee weapon at STR 7, 40 with a gun.
  for (const [weapon, want] of [['Machete', 33], ['Pistol', 40]]) {
    s = await session(kit(weapon)); w = s.window;
    w.Math.random = () => 0.5;
    F(w).startPatrol('jackals', 5, 2); await sleep(30);
    const hp0 = hpOf(w);
    click(w, 'btnAdvance'); click(w, 'btnAdvance'); await sleep(30);
    c.ok(hp0 - hpOf(w) === want, `${weapon}: a level 5 melee hit costs ${hp0 - hpOf(w)} HP (expected ${want})`);
    done(s);
  }
  // Bullets ignore Brace: the 2a shot (44) is the same with a Machete at STR 7.
  s = await session(kit('Machete')); w = s.window;
  w.Math.random = () => 0.1;   // shooter first
  F(w).startPatrol('jackals', 4, 2); await sleep(30);
  {
    const hp0 = hpOf(w); click(w, 'btnAdvance'); await sleep(30);
    c.ok(hp0 - hpOf(w) === 44, `a shooter's bullet is not braced (${hp0 - hpOf(w)})`);
  }
  done(s);

  // Where the Fire Axe comes from.
  const src = fs.readFileSync(H.GAME_PATH, 'utf8');
  c.ok(/"Fire Axe":\s+\{ category: "Weapons", kind: "melee",\s+damage: 40, accuracy: 0 \}/.test(src), 'Fire Axe: melee, 40 damage, +0 accuracy');
  c.ok(/\{ name: "Fire Axe", price: 180, minLevel: 6 \}/.test(src.slice(src.indexOf('const SHOP_STOCK_POOL'), src.indexOf('const SHOP_STOCK_POOL') + 3000)), 'trading posts stock it from level 6 at $180');
  c.ok(/Industrial:\s+\[[^\]]*"Fire Axe"/.test(src), 'and it turns up in Industrial loot');
  s = await session(kit('Fire Axe')); w = s.window;
  c.ok(/^data:image\/webp;base64,/.test((w.ZP_ART.items || {})['Fire Axe'] || ''), 'the Fire Axe has its item art');
  done(s);

  c.done(errors);
})();
