import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptGPSFix,latestGPSFix,type GPSFix} from '../src/lib/gps-tracking';
import {cameraTurnProgress,interpolateAngle,interpolateFix,measuredTransition,prepareRoadInterpolation,smoothUnmatchedPosition} from '../src/lib/gps-animation';
import {guidanceFix,initialGuidanceObservation,maneuverVoiceStage,observeGuidance,rerouteDue} from '../src/lib/road-navigation';
import {driveElapsedMs,driveStats,finishDriveClock,measuredSpeed,pauseDriveClock,resumeDriveClock,startDriveClock,validTripTiming} from '../src/lib/drive-session';
import {offerRoute,takeRoute} from '../src/lib/route-handoff';

const origin:GPSFix={latitude:45,longitude:25,timestamp:100_000,accuracy:5,speed:8,heading:90};
const east=(meters:number,seconds:number,properties:Partial<GPSFix>={})=>({...origin,longitude:25+meters/78627,timestamp:origin.timestamp+seconds*1000,...properties});
const now=100_000;
const onRoad={gap:3,nearestGap:3,distance:250};
const offRoad={...onRoad,gap:80,nearestGap:80};
const ready={timestamp:99_000,offRouteFixes:3,offRouteSince:95_000,arrivalFixes:0};

const scenarios: [string,()=>void][]=[
  ['cold start creates a segment without distance',()=>assert.deepEqual(acceptGPSFix(null,origin),{point:{...origin,breakBefore:true},meters:0})],
  ['first position outside latitude limit',()=>assert.equal(acceptGPSFix(null,{...origin,latitude:90.01}),null)],
  ['first position outside longitude limit',()=>assert.equal(acceptGPSFix(null,{...origin,longitude:180.01}),null)],
  ['first fix with invalid accuracy',()=>assert.equal(acceptGPSFix(null,{...origin,accuracy:Infinity}),null)],
  ['tracking upper uncertainty threshold',()=>assert.equal(acceptGPSFix(null,{...origin,accuracy:51}),null)],
  ['older duplicate cannot replace live position',()=>assert.equal(latestGPSFix(origin,east(0,-1)),origin)],
  ['equal-time high-accuracy fix wins',()=>{const precise={...origin,accuracy:2};assert.equal(latestGPSFix(origin,precise),precise);}],
  ['stationary fix does not add drift to odometer',()=>assert.equal(acceptGPSFix(origin,east(14,3,{speed:0})),null)],
  ['implausible geographic displacement is dropped',()=>assert.equal(acceptGPSFix(origin,east(500,1)),null)],
  ['GPS outage starts disconnected track segment',()=>assert.equal(acceptGPSFix(origin,east(400,46))?.point.breakBefore,true)],
  ['reduced-motion disables marker interpolation',()=>assert.equal(measuredTransition(origin,east(10,1),true),0)],
  ['short interval receives a bounded animation duration',()=>assert.equal(measuredTransition(origin,east(5,.1)),250)],
  ['long interval is capped below reception cadence',()=>assert.equal(measuredTransition(origin,east(27,8)),3000)],
  ['different coordinates at same timestamp are rejected',()=>assert.equal(measuredTransition(origin,east(2,0)),null)],
  ['latest confirmed fix after gap snaps',()=>assert.equal(measuredTransition(origin,east(40,20)),0)],
  ['heading crosses north along shortest arc',()=>assert.equal(interpolateAngle(350,10,.5),0)],
  ['camera easing slows at start of turn',()=>assert.ok(cameraTurnProgress(.25)<.25)],
  ['marker interpolation wraps the date line',()=>assert.equal(interpolateFix({...origin,longitude:179.999},{...origin,longitude:-179.999},.5).longitude,-180)],
  ['unmatched inaccurate move remains anchored during animation',()=>assert.equal(smoothUnmatchedPosition(origin,east(10,1,{accuracy:31}),.5,false),origin)],
  ['road interpolation reconciles unequal segment lengths',()=>assert.ok(prepareRoadInterpolation([[25,45],[25.0001,45],[25.001,45]])(.5).longitude>25.0004)],
  ['stale fix invalid for maneuvers',()=>assert.equal(guidanceFix(east(0,-8.01),now),false)],
  ['far-future fix invalid for maneuvers',()=>assert.equal(guidanceFix(east(0,1.51),now),false)],
  ['zero uncertainty absent from guidance',()=>assert.equal(guidanceFix({...origin,accuracy:0},now),false)],
  ['map projection outside supported latitude rejected',()=>assert.equal(guidanceFix({...origin,latitude:85.01},now),false)],
  ['first lateral deviation starts reroute observation',()=>assert.equal(observeGuidance(initialGuidanceObservation,origin,offRoad,origin).offRouteSince,now)],
  ['repeated timestamp cannot advance off-route counter',()=>assert.equal(observeGuidance({...ready,timestamp:now},origin,offRoad,origin).offRouteFixes,3)],
  ['fresh fix on route clears deviation counter',()=>assert.equal(observeGuidance(ready,origin,onRoad,origin).offRouteFixes,0)],
  ['separated fixes restart deviation counter',()=>assert.equal(observeGuidance(ready,east(0,7),offRoad,origin).offRouteFixes,1)],
  ['nearby physical stop confirms a possible arrival',()=>assert.equal(observeGuidance(ready,origin,{...onRoad,distance:10},origin).arrivalFixes,1)],
  ['destination across junction cannot confirm arrival',()=>assert.equal(observeGuidance(ready,origin,{...onRoad,distance:10},east(45,0)).arrivalFixes,0)],
  ['substantial deviation permits recalculation',()=>assert.equal(rerouteDue(ready,now,0,true,false),true)],
  ['offline waits for connectivity before recalculation',()=>assert.equal(rerouteDue(ready,now,0,false,false),false)],
  ['in-flight request prevents duplicate recalculation',()=>assert.equal(rerouteDue(ready,now,0,true,true),false)],
  ['recent recalculation respects cooldown',()=>assert.equal(rerouteDue(ready,now,80_000,true,false),false)],
  ['brief deviation does not reroute',()=>assert.equal(rerouteDue({...ready,offRouteSince:98_000},now,0,true,false),false)],
  ['invalid remaining maneuver distance suppresses voice',()=>assert.equal(maneuverVoiceStage(-1,4,8),null)],
  ['large distance from matched road suppresses voice',()=>assert.equal(maneuverVoiceStage(25,46,8),null)],
  ['slow approach announces upcoming maneuver',()=>assert.equal(maneuverVoiceStage(95,4,4),'advance')],
  ['faster approach announces earlier',()=>assert.equal(maneuverVoiceStage(240,4,25),'advance')],
  ['fast approach has a larger immediate warning area',()=>assert.equal(maneuverVoiceStage(80,4,25),'immediate')],
  ['paused time is excluded from recording',()=>assert.equal(driveElapsedMs(pauseDriveClock(startDriveClock(1000),4000),9000),3000)],
  ['resumed time adds only active intervals',()=>assert.equal(driveElapsedMs(resumeDriveClock(pauseDriveClock(startDriveClock(1000),4000),9000),10000),4000)],
  ['finished session cannot resume',()=>{const done=finishDriveClock(startDriveClock(1000),10000);assert.equal(resumeDriveClock(done,20000),done);}],
  ['clock rollback does not add negative duration',()=>assert.equal(driveElapsedMs(startDriveClock(9000),8000),0)],
  ['maximum speed can be unknown independently of average',()=>assert.deepEqual(driveStats(1000,100,null),{averageKmh:36,maximumKmh:null})],
  ['native zero speed is shown as measured zero',()=>assert.equal(measuredSpeed({...origin,speed:0},null),0)],
  ['speed computed from accurate fixes if sensor speed missing',()=>assert.ok(Math.abs((measuredSpeed(east(20,2,{speed:null}),origin)??0)-36)<1)],
  ['speed estimate is unavailable across a track break',()=>assert.equal(measuredSpeed(east(20,2,{speed:null,breakBefore:true}),origin),null)],
  ['trip rejects pauses longer than wall time',()=>assert.equal(validTripTiming(1000,61000,15,61),false)],
  ['trip accepts measured active time plus pause',()=>assert.equal(validTripTiming(1000,121000,95,25),true)],
];
for (const [name, run] of scenarios) test('GPS SIM · '+name,run);

test('route handoff requires same account and a recent explicit destination',()=>{
  const station={latitude:44.4,longitude:26.1,name:'QA station',details:''};
  assert.equal(offerRoute('travel','owner',station,0),true);
  assert.equal(takeRoute('travel','guest',1),null);
  assert.equal(takeRoute('smartdrive','owner',1),null);
  assert.deepEqual(takeRoute('travel','owner',1),station);
  assert.equal(takeRoute('travel','owner',1),null);
  assert.equal(offerRoute('smartdrive','owner',{...station,latitude:91},1),false);
  assert.equal(offerRoute('smartdrive','owner',station,1),true);
  assert.equal(takeRoute('smartdrive','owner',300_001),null);
});

test('Travel fallback searches and deduplicates only the current account’s saved places', async () => {
  const {drivePlacesKey,findSavedDrivePlaces}=await import('../src/lib/drive-destinations');
  const home={name:'Piața Victoriei',details:'Timișoara',latitude:45.75,longitude:21.226};
  const store=new Map([
    [drivePlacesKey('owner-a'),JSON.stringify({favorites:[home],recent:[home,{...home,latitude:999}]})],
    [drivePlacesKey('owner-b'),JSON.stringify({favorites:[{...home,latitude:45.76}]})],
  ]);
  const storage={getItem:(key:string)=>store.get(key) ?? null};
  assert.deepEqual(findSavedDrivePlaces('owner-a','piata timisoara',storage),[home]);
  assert.deepEqual(findSavedDrivePlaces('owner-b','piata timisoara',storage),[{...home,latitude:45.76}]);
  assert.deepEqual(findSavedDrivePlaces('owner-other','piata',storage),[]);
});
