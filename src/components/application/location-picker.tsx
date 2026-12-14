'use client';

import {useEffect,useId,useRef,useState} from 'react';
import {Clock3, LocateFixed, MapPin, Search, Star} from 'lucide-react';
import type {Coordinate} from '@/lib/road-navigation';
import type {RouteDestination} from '@/lib/route-handoff';
import type {GPSFix} from '@/lib/gps-tracking';
import {getDevicePosition} from '@/lib/device-location';
import {destinationIdentity,findSavedDrivePlaces,parseSavedDestinations,rememberDestination,type SavedDestination} from '@/lib/drive-destinations';
import RoadMapView from '../road-map';
import {signatureRequest} from './signature-request';
import type {Translate} from './signature27-tools';
import './finder-experience.css';

export type ChosenLocation = RouteDestination & {accuracy?:number};
const emptyTrack: GPSFix[] = [];
const countryView = {latitude:45.8,longitude:24.9,zoom:6.5};
export const locationMapArea = (point: Coordinate, zoom:number) => ({...point,zoom});

export async function resolvePickedPlace(accountId:string,point:Coordinate,t:Translate,signal:AbortSignal,fallbackName=t('Punct pe hartă','Point on map')):Promise<ChosenLocation> {
  const fallback={name:fallbackName,details:''};
  try {
    const label=await signatureRequest<Pick<ChosenLocation,'name'|'details'>|null>(accountId,'smartdrive/place-label',{
      method:'POST',body:point,signal,
    });
    return {...point,...(label??fallback)};
  } catch {
    return {...point,...fallback};
  }
}

export function LocationPicker({accountId,t,label,value,onChange,bias,usePosition=true,disabled=false,compact=false,mapPicker,saved=false,onLocate}: {
  accountId:string;t:Translate;label:string;value:ChosenLocation|null;onChange:(point:ChosenLocation)=>void;
  bias?:Coordinate|null;usePosition?:boolean;saved?:boolean;onLocate?:()=>void;disabled?:boolean;compact?:boolean;mapPicker?:{open:boolean;onToggle:()=>void};
}) {
  const id=useId();
  const [query,setQuery]=useState('');
  const [recent,setRecent]=useState<SavedDestination[]>([]);
  const [favorites,setFavorites]=useState<SavedDestination[]>([]);
  const memoryKey='autocare-finder-areas:'+accountId;
  useEffect(()=>{
    if(!saved)return;
    try{
      const data=JSON.parse(localStorage.getItem(memoryKey)??'null');
      setRecent(parseSavedDestinations(data?.recent));
      setFavorites(parseSavedDestinations(data?.favorites));
    }catch{setRecent([]);setFavorites([]);}
  },[memoryKey,saved]);
  function savePlaces(nextRecent:SavedDestination[],nextFavorites:SavedDestination[]){
    setRecent(nextRecent);
    setFavorites(nextFavorites);
    try{localStorage.setItem(memoryKey,JSON.stringify({recent:nextRecent,favorites:nextFavorites}));}catch{/* Browser storage is optional. */}
  }
  function toggleSaved(point:SavedDestination){
    const same=(item:SavedDestination)=>destinationIdentity(item)===destinationIdentity(point);
    savePlaces(recent,favorites.some(same)?favorites.filter(item=>!same(item)):rememberDestination(favorites,point));
  }
  const [editing,setEditing]=useState(false);
  const [mapOpen,setMapOpen]=useState(false);
  const [suggestions,setSuggestions]=useState<ChosenLocation[]>([]);
  const [status,setStatus]=useState<'idle'|'loading'|'empty'|'unavailable'|'saved'>('idle');
  const [locating,setLocating]=useState(false);
  const [locationError,setLocationError]=useState<0|1|2>(0);
  const geoRevision=useRef(0);
  const mapRequest=useRef<AbortController|null>(null);
  const [resolving,setResolving]=useState(false);
  const latestQuery=useRef('');
  const latitude=bias?Number(bias.latitude.toFixed(2)):undefined;
  const longitude=bias?Number(bias.longitude.toFixed(2)):undefined;
  useEffect(()=>{
    const term=query.trim();
    if(!editing||term.length<3||disabled) return;
    const controller=new AbortController();
    const timer=window.setTimeout(async ()=>{
      if (latestQuery.current!==query) return;
      setStatus('loading');
      try {
        const results=await signatureRequest<ChosenLocation[]>(accountId,'smartdrive/destinations',{
          method:'POST',signal:controller.signal,body:{query:term,...(latitude===undefined?{}:{latitude,longitude})},
        });
        if(controller.signal.aborted||latestQuery.current!==query)return;
        setSuggestions(results);
        setStatus(results.length?'idle':'empty');
      } catch {
        if(controller.signal.aborted||latestQuery.current!==query)return;
        const fallback=findSavedDrivePlaces(accountId,term);
        setSuggestions(fallback.map(point=>({...point,details:point.details??''})));
        setStatus(fallback.length?'saved':'unavailable');
      }
    },450);
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[accountId,disabled,editing,latitude,longitude,query]);
  useEffect(()=>()=>{geoRevision.current++;mapRequest.current?.abort();},[]);

  function choose(point:ChosenLocation) {
    if(saved&&point.accuracy===undefined)savePlaces(rememberDestination(recent,point),favorites);
    geoRevision.current++;
    mapRequest.current?.abort();
    setResolving(false);
    latestQuery.current='';
    setQuery('');
    setEditing(false);
    setMapOpen(false);
    setSuggestions([]);
    setStatus('idle');
    setLocating(false);
    setLocationError(0);
    onChange(point);
  }

  async function pickPoint(point:Coordinate) {
    mapRequest.current?.abort();
    const controller=new AbortController();
    mapRequest.current=controller;
    setResolving(true);
    const location=await resolvePickedPlace(accountId,point,t,controller.signal);
    if(!controller.signal.aborted)choose(location);
  }

  function locate() {
    setLocationError(0);
    if(onLocate){setEditing(false);setSuggestions([]);setStatus('idle');onLocate();return;}
    const revision=++geoRevision.current;
    setLocating(true);
    getDevicePosition(({coords})=>{
      if(revision!==geoRevision.current)return;
      if (![coords.latitude,coords.longitude,coords.accuracy].every(Number.isFinite)||
        coords.accuracy<0||coords.accuracy>2000||Math.abs(coords.latitude)>85||Math.abs(coords.longitude)>180) {
        setLocating(false);setLocationError(2);return;
      }
      choose({latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy,
        name:t('Locația mea','My location'),details:''});
    },(error)=>{
      if(revision===geoRevision.current){setLocating(false);setLocationError(error.code===1?1:2);}
    });
  }

  function changeQuery(value:string) {
    latestQuery.current=value;
    setQuery(value);
    setEditing(true);
    setStatus('idle');
    setSuggestions([]);
    setLocationError(0);
  }

  const message=status==='loading'?t('Se caută adrese…','Searching addresses…'):
    status==='empty'?t('Nu am găsit o adresă. Încearcă alt oraș sau alege pe hartă.','No address found. Try another city or pick on the map.'):
    status==='saved'?t('Căutarea online este indisponibilă. Sunt afișate locațiile salvate.','Online search is unavailable. Showing saved places.'):
    status==='unavailable'?t('Căutarea adreselor este indisponibilă. Poți alege un punct pe hartă.','Address search is unavailable. You can pick a point on the map.'):'';

  const savedMatches=editing&&saved&&!query.trim()?[...favorites,...recent.filter(point=>!favorites.some(favorite=>destinationIdentity(favorite)===destinationIdentity(point)))]:[];
  const items=suggestions.length?suggestions:savedMatches.map(point=>({...point,details:point.details??''}));
  const controls=<div className="ac-finder-inline ac-v34-location-actions">
      {usePosition&&<button type="button" disabled={disabled||locating} onClick={locate} aria-label={t('Folosește locația mea','Use my location')}><LocateFixed size={16}/><span>
        {locating?t('Se caută locația…','Finding your location…'):t('Folosește locația mea','Use my location')}</span></button>}
      <button type="button" disabled={disabled} aria-label={t('Alege pe hartă','Pick on map')} aria-expanded={mapPicker?.open??mapOpen} onClick={()=>{if(mapPicker){mapPicker.onToggle();return;}if(mapOpen){mapRequest.current?.abort();setResolving(false);}setMapOpen(!mapOpen);}}>
        <MapPin size={16}/> <span>{t('Alege pe hartă','Pick on map')}</span>
      </button>
    </div>;
  return <section className="ac-finder-location" data-compact={compact||undefined} aria-labelledby={id+'-label'} onBlur={event=>{
    if(!query.trim()&&!event.currentTarget.contains(event.relatedTarget)){setEditing(false);setStatus('idle');}
  }}>
    <label htmlFor={id} id={id+'-label'}>{label}</label>
    <div className="ac-finder-search">
      <Search size={18} aria-hidden="true"/>
      <input id={id} type="search" autoComplete="off" maxLength={160} disabled={disabled}
        placeholder={value?.name??t('Oraș, stradă sau adresă','City, street or address')}
        value={editing?query:value?.name??''} onFocus={()=>{if(!editing){changeQuery('');}}}
        onChange={event=>changeQuery(event.target.value)} onKeyDown={event=>{
          if(event.key==='Enter'&&items.length){event.preventDefault();choose(items[0]);}
          if(event.key==='Escape'){setEditing(false);setSuggestions([]);setStatus('idle');}
        }}/>
      {compact&&controls}
    </div>
    {!!items.length&&<ul className="ac-finder-suggestions" aria-label={suggestions.length?t('Adrese sugerate','Suggested addresses'):t('Recente și favorite','Recent and favourite places')}>
      {items.map((point,index)=><li key={point.name+':'+index}><button type="button" disabled={disabled} onClick={()=>choose(point)}>
        {suggestions.length?<MapPin size={16} aria-hidden="true"/>:<Clock3 size={16} aria-hidden="true"/>}<span><strong>{point.name}</strong>{point.details&&<small>{point.details}</small>}</span>
      </button>{saved&&<button type="button" className="rg-finder-area-star"
        aria-label={t('Favorit','Favourite')+': '+point.name}
        aria-pressed={favorites.some(item=>destinationIdentity(item)===destinationIdentity(point))}
        onClick={()=>toggleSaved(point)}><Star size={17} aria-hidden="true"/></button>}</li>)}
    </ul>}
    {message&&<small role="status">{message}</small>}
    {!compact&&controls}
    {!!locationError&&<small role="status">{locationError===1
      ?t('Permite locația precisă din setările dispozitivului sau alege un punct pe hartă.',
        'Allow precise location in your device settings or pick a point on the map.')
      :t('Locația nu este disponibilă. Caută o adresă sau alege pe hartă.',
        'Location is unavailable. Search for an address or pick on the map.')}</small>}
    {resolving&&<small role="status">{t('Se caută numele zonei…','Finding the area name…')}</small>}
    {mapOpen&&<div className="ac-finder-map">
      <RoadMapView points={emptyTrack} active={false} english={t('ro','en')==='en'}
        initialArea={value||bias?locationMapArea((value??bias)!,13):countryView}
        onDestination={point=>void pickPoint(point)}/>
    </div>}
  </section>;
}
