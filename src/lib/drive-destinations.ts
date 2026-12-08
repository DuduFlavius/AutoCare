import type {DestinationCategory} from './road-provider-data';

export type SavedDestination={name:string;details?:string;latitude:number;longitude:number;category?:DestinationCategory;kind?:'home'|'work'|'favorite'};
export function destinationIdentity(point:SavedDestination){return `${point.latitude.toFixed(5)}:${point.longitude.toFixed(5)}`;}
/** Validate device storage before displaying it or sending coordinates to routing. */
export function parseSavedDestinations(value:unknown):SavedDestination[]{
 if(!Array.isArray(value))return [];
 return value.filter((p):p is SavedDestination=>!!p&&typeof p==='object'&&typeof p.name==='string'&&p.name.length>0&&p.name.length<=250&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=85&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180&&(p.details==null||typeof p.details==='string'&&p.details.length<=500)&&(!p.kind||['home','work','favorite'].includes(p.kind))).slice(0,12);
}
export function rememberDestination(previous:SavedDestination[],next:SavedDestination){return [next,...previous.filter(p=>destinationIdentity(p)!==destinationIdentity(next))].slice(0,8);}

export function drivePlacesKey(ownerId:string) {
 return 'autocare-destinations:'+ownerId;
}

/** Search only the signed-in account's validated, device-local places. */
export function findSavedDrivePlaces(ownerId:string,query:string,storage:Pick<Storage,'getItem'>=localStorage) {
 if(!ownerId || query.trim().length<3) return [];
 const normalize=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLowerCase();
 try {
  const values=JSON.parse(storage.getItem(drivePlacesKey(ownerId)) ?? 'null');
  const matches=new Map<string,SavedDestination>();
  const terms=normalize(query).split(/\s+/);
  for(const place of [...parseSavedDestinations(values?.favorites),...parseSavedDestinations(values?.recent)]) {
   const text=normalize([place.name,place.details].filter(Boolean).join(' '));
   const identity=destinationIdentity(place);
   if(terms.every(term=>text.includes(term)) && !matches.has(identity)) matches.set(identity,place);
  }
  return [...matches.values()].slice(0,6);
 } catch { return []; }
}
