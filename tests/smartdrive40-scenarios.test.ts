import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptGPSFix, segmentMeters, type GPSFix} from '../src/lib/gps-tracking';
import {interpolateFix, measuredTransition} from '../src/lib/gps-animation';
import {finishDriveClock, pauseDriveClock, resumeDriveClock, startDriveClock, driveElapsedMs} from '../src/lib/drive-session';
import {guidanceFix, initialGuidanceObservation, navigationProgress, observeGuidance, rerouteDue, routeDisplayFix, type DrivingRoute, type RoadStep} from '../src/lib/road-navigation';
import {parseDrivingRoutes} from '../src/lib/road-provider-data';
import {canReuseRoute, offerRoute, takeRoute} from '../src/lib/route-handoff';

const epoch = 1_800_000_000_000;
const origin = {latitude:45.75, longitude:21.2};
const target = {latitude:45.75, longitude:21.3};
function fix(seconds:number, changes:Partial<GPSFix>={}):GPSFix {
  return {...origin, accuracy:6, speed:14, heading:90, timestamp:epoch+1000*seconds, ...changes};
}
function step(from:[number,number], to:[number,number], type:string):RoadStep {
  return {name:type, distance:1000, duration:65, maneuver:{type,location:from},geometry:{coordinates:[from,to]}};
}
const depart=step([21.2,45.75],[21.25,45.75],'depart');
const enter=step([21.25,45.75],[21.251,45.751],'roundabout');
const exit=step([21.251,45.751],[21.3,45.75],'exit roundabout');
enter.maneuver.exit=2;
enter.intersections=[{lanes:[{indications:['right'],valid:true}]}];
const path:DrivingRoute={distance:3000,duration:195,legs:[{steps:[depart,enter,exit]}],geometry:{coordinates:[[21.2,45.75],[21.25,45.75],[21.251,45.751],[21.3,45.75]]}};

for(const [kind,speed,tick,offset] of [
  ['urban',8,2,.00022],['national-road',18,3,.00065],['motorway',31,4,.00145],
  ['traffic after a stop',5,4,.00023],['intermittent urban receivers',10,5,.00055],
] as const) {
  test('40 GPS distance · '+kind,()=>{
    let anchor=fix(0,{speed});
    let meters=0;
    for(let i=1;i<=30;i++){
      const sample=fix(i*tick,{speed,longitude:origin.longitude+i*offset});
      const accepted=acceptGPSFix(anchor,sample);
      assert.ok(accepted);
      meters+=accepted.meters;
      anchor=accepted.point;
    }
    assert.ok(Math.abs(meters-segmentMeters(origin,anchor))<.1);
  });
}
for(const accuracy of [51,60,85,110,220,500,1500,3000,Infinity,NaN]) {
  test('40 rejects weak fix · '+accuracy,()=>{
    const sample=fix(2,{accuracy,longitude:21.2005});
    assert.equal(guidanceFix(sample,epoch+2000),false);
    assert.equal(acceptGPSFix(fix(0),sample),null);
  });
}
for(const seconds of [46,50,59,65,90,120,180,360,600,720]) {
  test('40 tunnel or signal outage · '+seconds+' s',()=>{
    const from=fix(0);
    const to=fix(seconds,{longitude:21.202});
    const result=acceptGPSFix(from,to);
    assert.equal(result?.meters,0);
    assert.equal(result?.point.breakBefore,true);
    assert.equal(measuredTransition(from,result.point),0);
    assert.equal(guidanceFix(from,to.timestamp),false);
    assert.ok(acceptGPSFix(result.point,fix(seconds+2,{longitude:21.2023}))?.meters);
  });
}
for(const speed of [0,.01,.08,.2,.3,.4,.5,.69]) {
  test('40 stopped vehicle · '+speed+' m/s',()=>{
    const stationary=fix(2,{speed,longitude:21.2002});
    assert.equal(acceptGPSFix(fix(0),stationary),null);
    const progress=navigationProgress(path,stationary,0,stationary);
    assert.equal(routeDisplayFix(stationary,progress,0),stationary);
  });
}
for(const [online,pending,cooldown] of [
  [false,false,false],[false,true,false],[true,true,false],[true,false,true],[true,false,false],
] as const) {
  test('40 reroute gate · '+[online,pending,cooldown].join('/'),()=>{
    let state=initialGuidanceObservation;
    for(let i=0;i<4;i++){
      const sample=fix(i*2,{latitude:45.752,longitude:21.23});
      state=observeGuidance(state,sample,navigationProgress(path,sample,0,sample),target);
    }
    assert.equal(rerouteDue(state,state.timestamp,cooldown?epoch:0,online,pending),online&&!pending&&!cooldown);
  });
}
for(const distance of [12,22,32,42,52,62]) {
  test('40 measured visual transition · '+distance+' m',()=>{
    const from=fix(0);
    const to=fix(2,{latitude:origin.latitude+distance/111195});
    const middle=interpolateFix(from,to,.5);
    assert.ok(Math.abs(segmentMeters(from,middle)-segmentMeters(from,to)/2)<.01);
    assert.equal(measuredTransition(from,to),2000);
    assert.equal(measuredTransition(from,to,true),0);
  });
}
for(const [before,paused,after] of [[1,90,2],[8,60,7],[120,120,120],[360,1800,90],[600,10,90],[3600,600,3600]]) {
  test('40 trip active time partitions pause · '+[before,paused,after].join('/'),()=>{
    const pauseAt=epoch+before*1000;
    const resumeAt=pauseAt+paused*1000;
    const end=resumeAt+after*1000;
    const active=startDriveClock(epoch);
    const recovered=pauseDriveClock(active,pauseAt);
    const finished=finishDriveClock(resumeDriveClock(recovered,resumeAt),end);
    assert.equal(driveElapsedMs(finished,end+5000),(before+after)*1000);
  });
}

test('40 roundabout and lane data survive the provider parser and two-leg itinerary',()=>{
  const [parsed]=parseDrivingRoutes({code:'Ok',routes:[{...path,legs:[{steps:[depart,enter]},{steps:[exit]}]}]});
  const sample=fix(3,{longitude:21.2499});
  const progress=navigationProgress(parsed,sample,0,sample);
  assert.equal(parsed.legs.length,2);
  assert.equal(progress.next?.maneuver.exit,2);
  assert.equal(progress.next?.intersections?.[0]?.lanes?.[0]?.valid,true);
});

test('40 Travel handoff keeps the selected route and waypoint isolated by owner',()=>{
  const destination={...target,name:'End',details:'QA'};
  const stop={latitude:45.751,longitude:21.251,name:'Stop',details:'QA'};
  const plan={route:path,stop};
  assert.ok(offerRoute('smartdrive','qa-account',{...destination,plan},epoch));
  assert.equal(takeRoute('smartdrive','another-owner',epoch+2000),null);
  assert.deepEqual(takeRoute('smartdrive','qa-account',epoch+2000),{...destination,plan});
  assert.equal(takeRoute('smartdrive','qa-account',epoch+2000),null);
  assert.ok(canReuseRoute(origin,path));
  assert.equal(canReuseRoute(target,path),false);
});

test('long steps retain the geometrically nearest distance even when heading selects another segment',()=>{
 const forward:[number,number][]=Array.from({length:97},(_,i)=>[21.2+i*.0001,45.75]);
 const back:[number,number][]=forward.slice().reverse().map(([lon,lat])=>[lon,lat+.00012]);
 const coordinates=forward.concat(back);
 const longStep={...depart,distance:1500,geometry:{coordinates}};
 const route={...path,legs:[{steps:[longStep]}]};
 for(const index of [1,31,32,63,64,94]){
  const [longitude]=forward[index];
  const pos={latitude:45.75010,longitude};
  const match=navigationProgress(route,pos,0,{speed:12,heading:90});
  assert.ok(match.segment<96,'eastbound match must stay on the forward section');
  assert.ok(match.nearestGap<3,'nearest physical segment is the westbound carriageway');
  assert.ok(match.gap>10,'display selection still respects travel direction');
 }
});
