// Raid balance simulation (not part of npm test): N home-raid fights per build, from full HP, no healing, no fleeing.
const H = require('./harness.js');
const { $, click, loadSave, sleep, baseSave } = H;
const N = Number(process.env.N || 60);
const EQ = (o) => Object.assign({ head: null, torso: null, hands: null, pants: null, feet: null }, o);
const BUILDS = {
  'L5 Pistol':        { level: 5,  baseMaxHp: 140, attributes: { str: 2, agi: 3, end: 3, per: 5, lck: 1 }, weapon: 'Pistol', equipment: EQ({ torso: 'Leather Jacket', pants: 'Cargo Pants' }) },
  'L10 Hunting Rifle':{ level: 10, baseMaxHp: 190, attributes: { str: 2, agi: 4, end: 4, per: 7, lck: 2 }, weapon: 'Hunting Rifle', equipment: EQ({ head: 'Bandana', torso: 'Padded Vest', pants: 'Padded Leg Guards', feet: 'Combat Boots' }) },
  'L18 Precision':    { level: 18, baseMaxHp: 270, attributes: { str: 3, agi: 6, end: 6, per: 9, lck: 3 }, weapon: 'Precision Rifle', equipment: EQ({ head: 'Motorcycle Helmet', torso: 'Riot Armor', hands: 'Reinforced Gauntlets', pants: 'Padded Leg Guards', feet: 'Combat Boots' }) },
  'L10 Machete':      { level: 10, baseMaxHp: 190, attributes: { str: 7, agi: 5, end: 5, per: 1, lck: 1 }, weapon: 'Machete', equipment: EQ({ head: 'Bandana', torso: 'Padded Vest', pants: 'Padded Leg Guards', feet: 'Combat Boots' }) },
};
const STRENGTHS = [60, 75, 100];   // raid level 2, 3, 4
(async () => {
  const sess = H.makeSession(); const w = sess.window;
  for (const [name, b] of Object.entries(BUILDS)) {
    for (const st of STRENGTHS) {
      let wins = 0, hpLeft = 0, lvl = 0;
      for (let i = 0; i < N; i++) {
        const inv = { 'Ammo': 500, 'Scrap Metal': 0, [b.weapon]: 1 };
        Object.values(b.equipment).filter(Boolean).forEach(n => inv[n] = 1);
        const mk = (hp) => Object.assign(baseSave({ level: b.level, baseMaxHp: b.baseMaxHp, hp, attributes: b.attributes, inventory: Object.assign({}, inv), equippedWeapon: b.weapon, equipment: b.equipment }),
          { factions: { jackals: { standing: -80, discovered: true, knowsBase: true, strength: st } } });
        loadSave(w, mk(1)); await sleep(20);
        const fullHp = Number($(w, 'hpNum').textContent.split('/')[1]);
        loadSave(w, mk(fullHp)); await sleep(20);
        const F = w.__zpFactions; lvl = F.raidLevel('jackals');
        F.launchRaid('jackals');
        const inCombat = () => !$(w, 'combatOverlay').classList.contains('hidden');
        for (let t = 0; t < 500 && inCombat(); t++) {
          const melee = b.weapon === 'Machete';
          if (melee && Number($(w, 'zDist').textContent) > 0) click(w, 'btnAdvance'); else click(w, 'btnFire');
        }
        const [hp, max] = $(w, 'hpNum').textContent.split('/').map(Number);
        if (hp > 0 && !inCombat()) { wins++; hpLeft += hp / max; }
      }
      console.log(`${name.padEnd(18)} raid L${lvl} (strength ${st}): win ${Math.round(100 * wins / N)}%${wins ? `, avg HP left ${Math.round(100 * hpLeft / wins)}%` : ''}`);
    }
  }
  sess.close(); process.exit(0);
})();
