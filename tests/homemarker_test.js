// Safehouse marker: solid light house tile on both maps, plus the pointer home under the minimap.
const { makeSession, $, click, tab, q, loadSave, settle, baseSave, makeChecker } = require('./harness.js');
const c = makeChecker('HOME MARKER');
(async () => {
  const S = makeSession(), w = S.window;
  const at = async (x, y, extra) => { loadSave(w, baseSave(Object.assign({ x, y, visited: ['0,0', `${x},${y}`] }, extra))); await settle(w); };
  const homes = (id) => w.document.querySelectorAll(`#${id} .home`).length;

  await at(2, 1);
  c.ok(homes('minimap') === 1 && !!q(w, '#minimap .home .home-ico'), 'two blocks out: one house tile on the minimap');
  c.ok(!!q(w, '#minimap .home .shopdot') && !/S/.test(q(w, '#minimap .home').textContent), 'the vendor $ stays, the old S letter goes');
  c.ok(/Safehouse: 1 S, 2 W/.test($(w, 'homePointer').textContent), 'pointer reads 1 S, 2 W');
  c.ok(/rotate\(-117deg\)/.test($(w, 'homePointer').innerHTML), 'arrow points west-southwest');
  c.ok(/Safehouse/.test($(w, 'mapLegend').textContent) && /Safehouse/.test($(w, 'wmapLegend').textContent), 'both legends explain it');

  await at(-20, -9);
  c.ok(homes('minimap') === 0 && /Safehouse: 9 N, 20 E/.test($(w, 'homePointer').textContent), 'far out: off the minimap, pointer still leads home');
  tab(w, 'worldmap');
  c.ok(homes('wmapGrid') === 0, 'and off the world map view');
  click(w, 'wmapHomeBtn');
  c.ok(homes('wmapGrid') === 1 && /\[0,0\]/.test($(w, 'wmapCoordsLabel').textContent), 'SAFEHOUSE button brings it into view');
  q(w, '#wmapGrid .home').dispatchEvent(new w.Event('click'));
  c.ok(/Safehouse Sector/.test($(w, 'wmapInfo').textContent), 'the tile still opens its sector panel');

  await at(0, 0);
  c.ok(q(w, '#minimap .home.player').textContent === '@' && /At the Safehouse/.test($(w, 'homePointer').textContent), 'at home: @ on the light tile');
  S.close(); c.done(S.errors);
})();
