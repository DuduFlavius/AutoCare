import {test} from 'node:test';
import assert from 'node:assert/strict';
import {finderCameraPadding,finderAccuracyPixels,finderGpsMoved,usableFinderFix,finderAreaMoved,finderResultCamera,groupFinderPins} from '../src/lib/finder-map';
import {parseAutoPoints,type AutoPoint} from '../src/lib/auto-points';

test('Finder groups nearby results and keeps the selected location, origin and price markers available',()=>{
  const base={latitude:45.75,longitude:21.23,category:'fuel',name:'QA fixture'} as const;
  const pins:AutoPoint[]=[
    {...base,id:'a'},
    {...base,id:'b'},
    {...base,id:'selected',mapSelected:true},
    {...base,id:'origin',mapOrigin:true},
    {...base,id:'price',mapLabel:'7.50 RON'},
  ];
  const grouped=groupFinderPins(pins,10,'Grouped locations');
  assert.equal(grouped.filter(pin=>pin.mapCount)[0]?.mapCount,2);
  assert.deepEqual(grouped.filter(pin=>!pin.mapCount).map(pin=>pin.id),['selected','origin','price']);
  assert.deepEqual(groupFinderPins(pins,17,'Grouped locations'),pins);
});

test('Finder excludes explicitly restricted parking and reports only supplied features',()=>{
  const base={type:'node',lat:45.75,lon:21.23};
  const rows={elements:[
    {...base,id:1,tags:{name:'First',access:'private',fee:'no'}},
    {...base,id:2,tags:{name:'Second',access:'customers'}},
    {...base,id:3,tags:{name:'Third',fee:'no',parking:'underground'}},
    {...base,id:4,tags:{name:'Fourth'}},
  ]};
  const results=parseAutoPoints(rows,'parking',true);
  assert.deepEqual(results.map(item=>item.id),['node/3','node/4']);
  assert.deepEqual(results[0].finderFeatures,['free','covered']);
  assert.equal(results[1].finderFeatures,undefined);
  assert.equal(parseAutoPoints(rows,'parking').length,4);
  const charging=parseAutoPoints({elements:[{...base,id:5,tags:{'socket:type2':'2','socket:type2_combo':'0'}}]},'charging');
  assert.deepEqual(charging[0].finderFeatures,['type2']);
});

test('Finder frames actual results including those across the antimeridian',()=>{
  assert.equal(finderResultCamera([]),undefined);
  assert.deepEqual(finderResultCamera([{latitude:45.75,longitude:21.23}]),{latitude:45.75,longitude:21.23,zoom:15});
  assert.deepEqual(finderResultCamera([{latitude:45,longitude:179},{latitude:46,longitude:-179}]),{
    bounds:[[179,45],[181,46]],maxZoom:15,
  });
});

test('Finder offers a new area after a material pan, not a zoom at the same centre',()=>{
  const start={latitude:45.75,longitude:21.23,zoom:11};
  assert.equal(finderAreaMoved({...start,zoom:16},start,10),false);
  assert.equal(finderAreaMoved({...start,longitude:21.24},start,10),false);
  assert.equal(finderAreaMoved({...start,longitude:21.26},start,10),true);
});

test('Finder reports a partial Overpass response as provider failure, not zero results',()=>{
  assert.throws(()=>parseAutoPoints({elements:[],remark:'runtime error: Query timed out'},'service'),
    /partial results/);
  assert.deepEqual(parseAutoPoints({elements:[]},'service'),[]);
});

test('Finder accepts only fresh GPS fixes within the search accuracy limit',()=>{
  const now=100000;
  const fix={latitude:45.75,longitude:21.23,accuracy:20,timestamp:now};
  assert.ok(usableFinderFix(fix,now));
  assert.equal(usableFinderFix({...fix,timestamp:now-30001},now),false);
  assert.equal(usableFinderFix({...fix,timestamp:now+2001},now),false);
  assert.equal(usableFinderFix({...fix,accuracy:501},now),false);
});

test('Finder follows meaningful movement and rejects noise and out-of-order positions',()=>{
  const start={latitude:45.75,longitude:21.23,accuracy:25,timestamp:1000};
  assert.equal(finderGpsMoved(start,{...start,longitude:21.231,timestamp:2000}),false);
  assert.equal(finderGpsMoved(start,{...start,longitude:21.235,timestamp:1000}),false);
  assert.equal(finderGpsMoved(start,{...start,longitude:21.235,timestamp:2000,accuracy:500}),false);
  assert.ok(finderGpsMoved(start,{...start,longitude:21.235,timestamp:2000}));
  assert.equal(finderAccuracyPixels(45.75,14,20),finderAccuracyPixels(45.75,13,40));
});


test('Finder map controls leave usable space when fitting results in a short mobile sheet',()=>{
  const short=finderCameraPadding(320,148);
  assert.ok(short.top+short.bottom<148/2);
  assert.ok(short.left+short.right<320/2);
  assert.deepEqual(finderCameraPadding(1100,900),{left:32,right:32,top:170,bottom:90});
});
