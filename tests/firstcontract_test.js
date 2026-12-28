// The first job a Friendly faction posts, once its rival is known and unbroken, is always a contract.
const H = require('./harness.js');
const { click, loadSave, captureSave, sleep, baseSave, makeChecker } = H;
const F = (w) => w.__zpFactions;
async function session(o) { const s = H.makeSession(); loadSave(s.window, o); await sleep(300); return s; }
const save = (a, j, extra) => Object.assign(baseSave({ stamina: 100, maxStaminaBase: 100, hp: 20000, baseMaxHp: 20000 }),
  { factions: { authority: Object.assign({ standing: 40, discovered: true }, a), jackals: Object.assign({ standing: 0, discovered: true, strength: 60 }, j) } }, extra);

// Walks onto the faction's HQ with every roll fixed at `roll`; returns the job there.
// 0.5 posts a job (under 0.6) but misses the normal 35% contract roll; 0.9 posts nothing.
async function visit(w, id, roll) {
  const f = F(w).all()[id], rnd = w.Math.random;
  F(w).teleport(f.x - 1, f.y);
  w.Math.random = () => roll;
  const moved = click(w, 'btnE');
  w.Math.random = rnd;
  if (!moved) throw new Error('could not step onto the HQ');
  return jobAt(w, id);
}
async function jobAt(w, id) {
  const f = F(w).all()[id];
  return (await captureSave(w)).vendorQuests[`${f.x},${f.y}`] || null;
}

(async () => {
  const c = makeChecker('FIRST CONTRACT');
  const errors = []; const done = (s) => { errors.push(...s.errors); s.close(); };
  let s, w, job, sv;

  // --- Guarantee, then normal odds.
  s = await session(save()); w = s.window;
  job = await visit(w, 'authority', 0.9);
  c.ok(!job, 'a visit that misses the job roll still posts nothing');
  c.ok((await captureSave(w)).factions.authority.contractPosted === false, 'an empty visit does not use up the guarantee');
  job = await visit(w, 'authority', 0.5);
  c.ok(job && job.type === 'contract' && job.target === 'jackals' && job.factionId === 'authority' && job.status === 'offered', `first eligible job is a contract on the rival (got ${job && job.type})`);
  sv = await captureSave(w);
  c.ok(sv.factions.authority.contractPosted === true && sv.factions.jackals.contractPosted === false, 'recorded for that faction only');
  done(s);

  sv.vendorQuests = {};
  s = await session(sv); w = s.window;
  job = await visit(w, 'authority', 0.5);
  c.ok(job && job.type !== 'contract', `after a reload the next job uses the normal odds: ordinary job on a 0.5 roll (got ${job && job.type})`);
  done(s);
  s = await session(sv); w = s.window;
  job = await visit(w, 'authority', 0.3);
  c.ok(job && job.type === 'contract', 'later contracts still come up on a 0.3 roll');
  done(s);

  // --- Not eligible: ordinary job, guarantee kept for later.
  for (const [label, a, j] of [
    ['Neutral standing', { standing: 10 }, {}],
    ['rival not discovered', {}, { discovered: false }],
    ['rival broken', {}, { brokenMs: 3600000, timesBroken: 1 }]
  ]) {
    s = await session(save(a, j)); w = s.window;
    job = await visit(w, 'authority', 0.5);
    const kept = (await captureSave(w)).factions.authority.contractPosted === false;
    c.ok(job && job.type !== 'contract' && kept, `${label}: ordinary job, guarantee kept`);
    done(s);
  }

  // --- A job already posted at the HQ stays there.
  s = await session(save()); w = s.window;
  {
    const f = F(w).all().authority, key = `${f.x},${f.y}`;
    sv = await captureSave(w);
    sv.vendorQuests = { [key]: { type: 'fetch', itemName: 'Canned Food', qtyNeeded: 3, rewardXp: 10, rewardCash: 10, rewardRepGain: 0, factionId: 'authority', status: 'active' } };
  }
  done(s);
  s = await session(sv); w = s.window;
  job = await visit(w, 'authority', 0.5);
  c.ok(job && job.type === 'fetch' && job.status === 'active' && F(w).all().authority.contractPosted === false, 'an accepted ordinary job is not replaced, guarantee kept');
  done(s);

  // --- Every faction on the map with a rival gets its own guarantee.
  s = await session(save({}, { standing: 40 })); w = s.window;
  job = await visit(w, 'authority', 0.5);
  const other = await visit(w, 'jackals', 0.5);
  c.ok(job.type === 'contract' && other && other.type === 'contract' && other.target === 'authority', 'both sides of a rivalry each guarantee one');
  done(s);

  c.done(errors);
})().catch(e => { console.error(e); process.exit(1); });
