import type {AutoPoint, MapArea, MapCameraTarget} from './auto-points';
import {segmentMeters,type GPSFix} from './gps-tracking';
import {plannedRouteBounds} from './road-map';

export function finderResultCamera(points: readonly Pick<AutoPoint,'latitude'|'longitude'>[]): MapCameraTarget | undefined {
  if (!points.length) return undefined;
  const first=points[0];
  const coordinates: [number,number][]=points.map(({longitude,latitude})=>{
    const offset=((longitude-first.longitude+540)%360)-180;
    return [first.longitude+offset,latitude];
  });
  const bounds=plannedRouteBounds(coordinates);
  if(bounds[0][0]===bounds[1][0]&&bounds[0][1]===bounds[1][1]) {
    return {latitude:first.latitude,longitude:first.longitude,zoom:15};
  }
  return {bounds,maxZoom:15};
}

export function finderCameraPadding(width:number,height:number) {
  const side=Math.max(0,Math.min(32,Math.floor(width*.12)));
  return {
    left:side,right:side,
    top:Math.max(0,Math.min(170,Math.floor(height*.22))),
    bottom:Math.max(0,Math.min(90,Math.floor(height*.12))),
  };
}

export function finderAreaMoved(view:MapArea, reference:Pick<MapArea,'latitude'|'longitude'>,radiusKm:number) {
  return segmentMeters(view,reference)>Math.max(240,radiusKm*180);
}

export function usableFinderFix(fix:GPSFix,now:number) {
  return Math.abs(fix.latitude)<=85 && Math.abs(fix.longitude)<=180 &&
    Number.isFinite(fix.accuracy) && fix.accuracy>=0 && fix.accuracy<=500 &&
    fix.timestamp<=now+2000 && now-fix.timestamp<=30000;
}

export function finderGpsMoved(anchor:GPSFix,fix:GPSFix) {
  return fix.timestamp>anchor.timestamp && segmentMeters(anchor,fix)>=Math.max(300,anchor.accuracy+fix.accuracy);
}

export function finderAccuracyPixels(latitude:number,zoom:number,meters:number) {
  return 2*meters*256*2**zoom/(40075017*Math.cos(latitude*Math.PI/180));
}

export function groupFinderPins(pins:AutoPoint[],zoom:number,label:string):AutoPoint[] {
  if(zoom>=17)return pins;
  const cells=new Map<string,AutoPoint[]>();
  const independent:AutoPoint[]=[];
  const world=256*2**zoom;
  for(const pin of pins){
    if(pin.mapOrigin||pin.mapSelected||pin.mapLabel){independent.push(pin);continue;}
    const lat=Math.max(-85,Math.min(85,pin.latitude))*Math.PI/180;
    const x=(pin.longitude+180)/360*world;
    const y=(1-Math.asinh(Math.tan(lat))/Math.PI)/2*world;
    const key=Math.floor(x/42)+':'+Math.floor(y/42);
    const cell=cells.get(key);
    if(cell)cell.push(pin);
    else cells.set(key,[pin]);
  }
  for(const [key,cell] of cells){
    const first=cell[0];
    independent.push(cell.length===1?first:{
      id:'finder-cluster:'+key,category:first.category,
      name:label+' · '+cell.length,mapCount:cell.length,
      latitude:cell.reduce((total,pin)=>total+pin.latitude,0)/cell.length,
      longitude:cell.reduce((total,pin)=>total+pin.longitude,0)/cell.length,
    });
  }
  return independent;
}
