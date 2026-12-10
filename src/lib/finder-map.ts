import type {AutoPoint} from './auto-points';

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
