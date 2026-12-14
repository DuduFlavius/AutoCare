import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  finderHome,
  finderMode,
  finderTabs,
  translationSource,
  workspaceSections,
  premiumWorkspaceNames,
  workspaceGroups,
  normalizeWorkspaceTab,
  workspaceHref,
  workspaceRouteTab,
  normalizeWorkspaceSearch,
} from '../src/lib/workspace';
test('Application navigation preserves every existing functional section, including mileage', () => {
  const expected = [
    'Dashboard',
    'Garaj',
    'AutoCare AI',
    'Documente',
    'RCA & Rovinietă',
    'Calendar',
    'Întreținere',
    'Plan întreținere',
    'Kilometraj',
    'Cheltuieli',
    'Centru de suport',
    'Centru de ajutor',
    'Istoric auto',
    'Notificări',
    'Abonament',
    'Premium',
    'Rapoarte',
    'Setări',
    'Cont',
    'Feedback',
    finderHome,
    'Finder ITP', 'Finder Vulcanizare', 'Finder Spălătorii', 'Finder Încărcare electrică', 'Finder Piese auto',
    ...premiumWorkspaceNames,
  ];
  assert.deepEqual(new Set(workspaceSections.map((s) => s.id)), new Set(expected));
  assert.equal(new Set(workspaceSections.map((s) => s.id)).size, expected.length);
  for (const section of workspaceSections) {
    assert.ok(workspaceGroups.some((g) => g.id === section.group));
    assert.ok(section.ro && section.en);
  }
});
test('Existing bookmarked names recover to valid application sections', () => {
  assert.equal(normalizeWorkspaceTab('Premium'), 'Premium');
  assert.equal(normalizeWorkspaceTab('Rapoarte'), 'Rapoarte');
  assert.equal(normalizeWorkspaceTab('SmartDrive GPS'), 'Plan întreținere');
  assert.equal(normalizeWorkspaceTab('Kilometraj'), 'Kilometraj');
  assert.equal(normalizeWorkspaceTab('AutoCare Money'), 'AutoCare Money');
  assert.equal(normalizeWorkspaceTab('Digital Passport'), 'Digital Passport');
  assert.equal(normalizeWorkspaceTab('unknown'), 'Dashboard');
  assert.equal(normalizeWorkspaceTab(null), 'Dashboard');
});
test('Section links preserve preview paths and unrelated parameters without injecting another host', () => {
  assert.equal(
    workspaceHref('/previzualizare?echipa=1', 'Întreținere'),
    '/previzualizare?echipa=1&tab=%C3%8Entre%C8%9Binere',
  );
  assert.equal(workspaceHref('/cont?tab=Garaj', 'Calendar'), '/cont?tab=Calendar');
  assert.equal(workspaceHref('https://other.invalid/cont', 'Garaj'), '/cont?tab=Garaj');
  assert.equal(normalizeWorkspaceSearch('  ÎNTREȚINERE '), 'intretinere');
});

test('Translation follows a changed page title and can restore Romanian after English',()=>{
 const previous={source:'Acasă',rendered:'Home'};
 assert.equal(translationSource('Home',previous),'Acasă');
 assert.equal(translationSource('Setări',previous),'Setări');
 assert.equal(translationSource('Settings',{source:'Setări',rendered:'Settings'}),'Setări');
 assert.equal(translationSource('Date noi',undefined),'Date noi');
});

test('vehicle profiles have addressable URLs and other sections clear the vehicle', () => {
  assert.equal(workspaceHref('/cont?tab=Dashboard', 'Garaj', 'car-a'), '/cont?tab=Garaj&vehicle=car-a');
  assert.equal(workspaceHref('/cont?tab=Garaj&vehicle=car-a', 'Garaj'), '/cont?tab=Garaj');
  assert.equal(workspaceHref('/cont?tab=Premium#premium-mechanic-folder','Digital Passport','car-a'), '/cont?tab=Digital+Passport&vehicle=car-a');
  assert.equal(workspaceHref('/cont?tab=Garaj&vehicle=car-a', 'Documente'), '/cont?tab=Documente');
});

test('AutoCare AI URLs preserve the selected vehicle', () => {
  const href = workspaceHref('/cont?tab=Garaj&vehicle=old', 'AutoCare AI', 'selected');
  assert.equal(href, '/cont?tab=AutoCare+AI&vehicle=selected');
  assert.equal(workspaceHref(href, 'Documente'), '/cont?tab=Documente');
});

test('Finder and existing Premium bookmarks remain independently addressable',()=>{
  assert.equal(normalizeWorkspaceTab(finderHome),finderHome);
  for(const [mode,tab] of Object.entries(finderTabs)){
    const href=workspaceHref('/cont',tab);
    const entry=new URL(href,'https://autocare.invalid').searchParams;
    assert.equal(entry.get('tab'),finderHome);
    assert.equal(entry.get('category'),mode);
    assert.equal(workspaceRouteTab(entry.get('tab'),entry.get('category')),tab);
    assert.equal(workspaceRouteTab(tab),tab);
    assert.equal(workspaceHref(href,'Garaj'),'/cont?tab=Garaj');
  }
  assert.equal(workspaceRouteTab(finderHome,'__proto__'),finderHome);
  assert.equal(workspaceRouteTab('Garaj','fuel'),'Garaj');
  assert.equal(finderMode('AutoCare Money'),undefined);
});
