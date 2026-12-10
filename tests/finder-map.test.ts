import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupFinderPins} from '../src/lib/finder-map';
import type {AutoPoint} from '../src/lib/auto-points';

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
