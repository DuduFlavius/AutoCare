import test from 'node:test';
import assert from 'node:assert/strict';
import {findNavigationModules,navigationModules} from '../src/components/application/navigation-catalog';
import {formatRecordedDisplacement} from '../src/lib/vehicle-display';
import {finderHome,finderTabs,mobileWorkspaceSections} from '../src/lib/workspace';

test('displacement is displayed in the stored unit without guessing the vehicle specification',()=>{
  assert.equal(formatRecordedDisplacement(300,'en-GB'),'300 cm³');
  assert.equal(formatRecordedDisplacement(2993,'en-GB'),'2,993 cm³');
  assert.equal(formatRecordedDisplacement(null,'en-GB'),null);
});
test('the mobile dock keeps the five requested primary destinations',()=>{
  assert.deepEqual(mobileWorkspaceSections.map(section=>section.ro),['Acasă','Garaj','Adaugă','Rapoarte','Mai multe']);
});
test('navigation search respects Preview and entitlement, and finds both accents and aliases',()=>{
  const keys=['NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE','NEXT_PUBLIC_AUTOCARE_SMART_PARKING','NEXT_PUBLIC_AUTOCARE_SERVICE_FINDER'] as const;
  const previous=keys.map(key=>process.env[key]);
  try {
    for(const key of keys)process.env[key]='1';
    const premium=navigationModules('ro',true,false);
    assert.ok(findNavigationModules(premium,'incarcare').some(item=>item.id===finderTabs.charging));
    assert.ok(findNavigationModules(premium,'parcare').some(item=>item.id===finderHome));
    assert.ok(!findNavigationModules(navigationModules('en',false,false),'finder').length);
    assert.ok(!navigationModules('ro',true,true).some(item=>item.id===finderHome));
    delete process.env.NEXT_PUBLIC_AUTOCARE_SERVICE_FINDER;
    assert.ok(navigationModules('ro',true,false).some(item=>item.id===finderTabs.parking));
    assert.ok(!navigationModules('ro',true,false).some(item=>item.id===finderTabs.charging));
  } finally {
    keys.forEach((key,index)=>{const value=previous[index];if(value===undefined)delete process.env[key];else process.env[key]=value;});
  }
});
