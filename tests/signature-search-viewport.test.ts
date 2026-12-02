import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSearch, relevantResults, searchHighlight } from '../src/lib/relevant-search';
import { canonicalVehicleMake, localVehicleMakes, localVehicleModels, vehicleMakeAliases } from '../src/lib/vehicle-catalog-local';
import { placeOverlay } from '../src/lib/overlay-placement';

test('local catalogue ranks the requested makes, aliases, accents and minor typos', () => {
  for (const [query, expected] of [['  citroen  ', 'Citroën'], ['cit', 'Citroën'], ['CITROËN', 'Citroën'],
    ['citroem','Citroën'], ['citroen','Citroën'], ['mercedes', 'Mercedes-Benz'], ['vw', 'Volkswagen'],
    ['bmw', 'BMW'], ['skoda', 'Škoda'], ['alfa', 'Alfa Romeo']]) {
    const result = relevantResults(localVehicleMakes, query, item => [item, ...vehicleMakeAliases(item)]);
    assert.equal(result[0], expected, query);
  }
  assert.equal(canonicalVehicleMake('  VW '), 'Volkswagen');
  assert.ok(localVehicleModels('citroen').includes('C5'));
  assert.ok(!localVehicleModels('citroen').includes('Golf'));
  assert.equal(normalizeSearch('  Documente   și-cheltuieli  '), 'documente si cheltuieli');
  assert.deepEqual(searchHighlight('Citroën', 'citroen'), ['', 'Citroën', '']);
  assert.deepEqual(relevantResults(['Plăcuțe pentru frână','Frâne noi','Frâne','Service'], 'frane', x=>[x]).slice(0,2), ['Frâne','Frâne noi']);
});

test('overlays respect the visible viewport with an onscreen keyboard and a scroll offset', () => {
  const visual = { left: 3, top: 42, width: 319, height: 310 };
  for (const anchor of [{left:20,right:155,top:98,bottom:141,width:135},
    {left:20,right:170,top:298,bottom:341,width:150},
    {left:40,right:300,top:170,bottom:212,width:260}]) {
    for (const float of [false,true]) {
      const area=placeOverlay(anchor,visual,{preferredWidth:336,maxHeight:440,float});
      assert.ok(area.top>=visual.top+8);
      assert.ok(area.left>=visual.left+8);
      assert.ok(area.top+area.maxHeight<=visual.top+visual.height-8);
      assert.ok(area.left+area.width<=visual.left+visual.width-8);
      assert.ok(area.maxHeight>80);
      if(!float)assert.ok(area.top>=anchor.bottom||area.top+area.maxHeight<=anchor.top);
    }
  }
});

test('model-year requests use provider data and fall back to labelled manual-friendly model lists', async () => {
  const { vehicleCatalog } = await import('../src/lib/vehicle-catalog');
  const fetchBefore = globalThis.fetch;
  try {
    globalThis.fetch = async input => {
      assert.match(String(input), /GetModelsForMakeYear\/make\/Volkswagen\/modelyear\/2021/);
      return Response.json({ Results:[{ Model_Name:'Golf' },{ Model_Name:'Golf' }] });
    };
    assert.deepEqual(await vehicleCatalog(new URLSearchParams({type:'models', make:'VW', year:'2021'})),
      { items:['Golf'], degraded:false, filteredByYear:true });
    globalThis.fetch = async () => { throw Error('unavailable'); };
    const fallback = await vehicleCatalog(new URLSearchParams({type:'models', make:'Citroen', year:'2021'}));
    assert.equal(fallback.filteredByYear, false);
    assert.ok(fallback.degraded && fallback.items.includes('C5'));
    const engine = await vehicleCatalog(new URLSearchParams({type:'engines', make:'Citroen', model:'C5', year:'2021'}));
    assert.deepEqual(engine, {items:[],degraded:true});
  } finally { globalThis.fetch = fetchBefore; }
});

test('server-side ranked search binds text and handles Romanian accents and a transposition', async () => {
  const { sql } = await import('drizzle-orm');
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { sqlSearch } = await import('../src/lib/sql-search');
  const pg = new PGlite();
  try {
    const database = drizzle(pg);
    const query = sqlSearch('frane')!;
    const typo = sqlSearch('citroen')!;
    const result = await database.execute(sql`SELECT
      ${query.rank(sql`${'Frâne'}::text`)} AS exact,
      ${query.rank(sql`${'Frâne spate'}::text`)} AS prefix,
      ${query.rank(sql`${'Service frâne'}::text`)} AS partial,
      ${typo.rank(sql`${'Citoren'}::text`)} AS fuzzy,
      ${sqlSearch("' OR '1'='1")?.rank(sql`${'Alt cont'}::text`)} AS unrelated`);
    assert.deepEqual(result.rows, [{exact:0,prefix:1,partial:2,fuzzy:4,unrelated:5}]);
  } finally { await pg.close(); }
});
