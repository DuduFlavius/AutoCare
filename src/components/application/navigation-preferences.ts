'use client';
import {useCallback,useSyncExternalStore} from 'react';

const changeEvent='autocare-navigation-preferences';
const defaults={favorites:[] as string[],recents:[] as string[],home:null as string[]|null};
function storageKey(account:string) {return 'autocare-navigation:'+account;}
function read(account:string) {
  try {return account?localStorage.getItem(storageKey(account))??'':'';} catch {return '';}
}
function parse(raw:string) {
  try {
    const data=JSON.parse(raw);
    const ids=(items:unknown,limit:number)=>Array.isArray(items)?[...new Set(items.filter((id):id is string=>typeof id==='string'))].slice(0,limit):[];
    return {favorites:ids(data.favorites,16),recents:ids(data.recents,8),home:Array.isArray(data.home)?ids(data.home,6):null};
  } catch {return defaults;}
}
function subscribe(notify:()=>void) {
  window.addEventListener(changeEvent,notify);
  window.addEventListener('storage',notify);
  return ()=>{window.removeEventListener(changeEvent,notify);window.removeEventListener('storage',notify);};
}
function write(account:string,change:(current:typeof defaults)=>typeof defaults) {
  if(!account)return;
  try {
    localStorage.setItem(storageKey(account),JSON.stringify(change(parse(read(account)))));
    window.dispatchEvent(new Event(changeEvent));
  } catch { /* Navigation still works when local storage is unavailable. */ }
}
export function recordModuleVisit(account:string,id:string) {
  if(id==='Dashboard')return;
  write(account,data=>({...data,recents:[id,...data.recents.filter(item=>item!==id)].slice(0,8)}));
}
export function useNavigationPreferences(account:string) {
  const snapshot=useSyncExternalStore(subscribe,useCallback(()=>read(account),[account]),()=>'');
  const data=parse(snapshot);
  return {...data,
    toggleFavorite:(id:string)=>write(account,current=>({...current,favorites:current.favorites.includes(id)
      ?current.favorites.filter(item=>item!==id):[...current.favorites,id].slice(-16)})),
    saveHome:(ids:string[]|null)=>write(account,current=>({...current,home:ids?.slice(0,6)??null})),
  };
}
