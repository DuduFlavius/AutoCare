'use client';

import {useEffect,useRef,useState} from 'react';
import {Clock3,LocateFixed,MapPin,Navigation,ShieldCheck} from 'lucide-react';
import {segmentMeters,type GPSFix} from '@/lib/gps-tracking';
import {ActionMenu} from '../action-menu';
import {requestConfirmation} from '../premium-dialogs';
import RoadMapView from '../road-map';
import {signatureRequest} from './signature-request';
import styles from './premium-experiences.module.css';
import {SignatureMapWorkspace} from './signature34-studio';

export type ParkingSpot = {latitude:number; longitude:number; accuracy:number; savedAt:number; address?:string};
const retentionMs = 7 * 24 * 60 * 60 * 1000;
const noTrack: GPSFix[] = [];

function readSpot(storageKey:string) {
  const spot = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as ParkingSpot | null;
  if (!spot) return null;
  if (Number.isFinite(spot.latitude) && Math.abs(spot.latitude) <= 90 &&
      Number.isFinite(spot.longitude) && Math.abs(spot.longitude) <= 180 &&
      Number.isFinite(spot.accuracy) && spot.accuracy >= 0 &&
      Number.isFinite(spot.savedAt) && spot.savedAt <= Date.now() && Date.now() - spot.savedAt < retentionMs)
    return spot;
  localStorage.removeItem(storageKey);
  return null;
}

export function SmartParkingQa({accountId,language,onSpot,onRecenter}:{accountId:string; language:'ro'|'en';
  onSpot?:(spot:ParkingSpot|null)=>void;onRecenter?:(spot:ParkingSpot)=>void}) {
  const storageKey = 'autocare:qa-parking:' + accountId;
  const [spot,setSpot] = useState<ParkingSpot | null>(null);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{
    if(!spot)return;
    const timer=window.setInterval(()=>setNow(Date.now()),60_000);
    return ()=>window.clearInterval(timer);
  },[spot]);
  const [distance,setDistance] = useState<number|null>(null);
  const [pending,setPending] = useState(false);
  const [addressPending,setAddressPending] = useState(false);
  const [status,setStatus] = useState<'location'|'storage'|'address'|null>(null);
  const positionRequest = useRef(0);
  const addressRequest = useRef<AbortController|null>(null);
  const locale=language==='en'?'en-GB':'ro-RO';
  const t = (ro:string,en:string) => language === 'en' ? en : ro;
  useEffect(() => {
    function refresh() {
      try {setSpot(readSpot(storageKey));}
      catch {setSpot(null);setStatus('storage');}
    }
    refresh();
    const update = (event:StorageEvent) => {if (!event.key || event.key === storageKey) refresh();};
    window.addEventListener('storage',update);
    window.addEventListener('focus',refresh);
    return () => {
      positionRequest.current++;
      addressRequest.current?.abort();
      window.removeEventListener('storage',update);
      window.removeEventListener('focus',refresh);
    };
  },[storageKey]);
  useEffect(()=>{
    if(!spot)return;
    const timeout=window.setTimeout(()=>{
      try {setSpot(readSpot(storageKey));setDistance(null);}
      catch {setStatus('storage');setSpot(null);}
    },Math.max(1,spot.savedAt+retentionMs-Date.now()));
    return ()=>window.clearTimeout(timeout);
  },[spot,storageKey]);

  useEffect(()=>onSpot?.(spot),[onSpot,spot]);

  function locate(action:'mark'|'measure') {
    setStatus(null);
    if (!navigator.geolocation) {setStatus('location');return;}
    const revision=++positionRequest.current;
    setPending(true);
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (revision!==positionRequest.current) return;
      try {
        if(!Number.isFinite(coords.accuracy)||coords.accuracy>2000){setStatus('location');return;}
        if(action==='measure'&&spot){
          setDistance(segmentMeters(spot,{latitude:coords.latitude,longitude:coords.longitude}));
          return;
        }
        addressRequest.current?.abort();
        setAddressPending(false);
        const next = {latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy,savedAt:Date.now()};
        localStorage.setItem(storageKey,JSON.stringify(next));
        setSpot(next);
        onRecenter?.(next);
        setDistance(null);
      } catch {setStatus('storage');}
      finally {setPending(false);}
    }, () => {
      if (revision!==positionRequest.current) return;
      setPending(false);
      setStatus('location');
    }, {enableHighAccuracy:true,maximumAge:0,timeout:12000});
  }

  async function resolveAddress() {
    if(!spot||addressRequest.current)return;
    const controller=new AbortController();
    addressRequest.current=controller;
    setAddressPending(true);setStatus(null);
    try {
      const result=await signatureRequest<{name:string;details:string}|null>(accountId,'smartdrive/place-label',{
        method:'POST',signal:controller.signal,body:{latitude:spot.latitude,longitude:spot.longitude},
      });
      if(controller.signal.aborted)return;
      if(!result?.name){setStatus('address');return;}
      const current=readSpot(storageKey);
      if(!current||current.savedAt!==spot.savedAt)return;
      const next={...current,address:[result.name,result.details].filter(Boolean).join(' · ')};
      localStorage.setItem(storageKey,JSON.stringify(next));
      setSpot(next);
    } catch {if(!controller.signal.aborted)setStatus('address');}
    finally {
      if(addressRequest.current===controller){addressRequest.current=null;setAddressPending(false);}
    }
  }

  async function remove() {
    if(!await requestConfirmation(t('Ștergi locul de parcare salvat?','Remove the saved parking spot?')))return;
    try {
      positionRequest.current++;
      addressRequest.current?.abort();
      localStorage.removeItem(storageKey);
      setSpot(null);setDistance(null);setStatus(null);setPending(false);
    } catch {setStatus('storage');}
  }

  const messages = {
    location:t('Locația nu este disponibilă sau este prea aproximativă. Verifică permisiunea GPS.','Your location is unavailable or too approximate. Check location permission.'),
    storage:t('Locul nu poate fi accesat în stocarea browserului.','The parking spot cannot be accessed in browser storage.'),
    address:t('Adresa nu este disponibilă. Marcajul salvat rămâne pe hartă.','The address is unavailable. The saved pin remains on the map.'),
  };
  const elapsed=spot?Math.max(0,Math.floor((now-spot.savedAt)/60_000)):0;
  const relative=new Intl.RelativeTimeFormat(locale,{numeric:'auto'});
  const sheet=<section className={styles.parking} aria-label="Smart Parking" data-workspace-ui>
    <div className={styles.hero}>
      <MapPin size={24} aria-hidden="true"/>
      <div><h3>{spot?t('Loc de parcare salvat','Saved parking spot'):t('Unde ai parcat?','Where did you park?')}</h3>
        <p>{spot?.address??t('Locul rămâne pe acest dispozitiv timp de 7 zile.','The spot stays on this device for 7 days.')}</p></div>
      {spot&&<ActionMenu label={t('Opțiuni parcare','Parking options')}>
        <button type="button" onClick={()=>void remove()}>{t('Șterge locul','Remove spot')}</button>
      </ActionMenu>}
    </div>
    {spot&&<>
      <dl className={styles.metrics}>
        <div><Clock3 size={16}/><dt>{t('Ora parcării','Parked at')}</dt><dd><time dateTime={new Date(spot.savedAt).toISOString()}>{new Date(spot.savedAt).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</time><br/><small>{elapsed<60?relative.format(-elapsed,'minute'):relative.format(-Math.floor(elapsed/60),'hour')}</small></dd></div>
        <div><LocateFixed size={16}/><dt>{t('Distanță în linie dreaptă','Straight-line distance')}</dt><dd>{distance===null?'—':distance<1000?Math.round(distance)+' m':(distance/1000).toLocaleString(locale,{maximumFractionDigits:1})+' km'}</dd></div>
      </dl>
    </>}
    <div className={styles.actions}>
      <button type="button" className="button primary" disabled={pending} onClick={()=>locate('mark')}>
        <MapPin size={16}/>{pending?t('Se caută locația…','Finding your location…'):spot?t('Actualizează locul','Update spot'):t('Marchează locul','Mark parking spot')}
      </button>
      {spot&&<>
        {onRecenter&&<button type="button" onClick={()=>onRecenter(spot)}><LocateFixed size={16}/>{t('Arată pe hartă','Show on map')}</button>}
        <button type="button" className="button" disabled={pending} onClick={()=>locate('measure')}><LocateFixed size={16}/>{t('Calculează distanța','Check distance')}</button>
        {!spot.address&&<button type="button" disabled={addressPending} onClick={()=>void resolveAddress()}>{addressPending?t('Se caută adresa…','Finding the address…'):t('Identifică adresa','Find the address')}</button>}
        <a className="button" rel="noopener noreferrer" target="_blank"
          href={'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination='+spot.latitude+','+spot.longitude}>
          <Navigation size={16}/>{t('Indicații pe jos','Walking directions')}
        </a>
      </>}
    </div>
    {spot&&<small className={styles.footnote}><ShieldCheck size={14}/>{t('Pentru adresă sau indicații, locația este transmisă furnizorului doar la cererea ta.','Finding an address or directions shares the location with the respective provider when requested.')}</small>}
    {status&&<p role="status">{messages[status]}</p>}
    </section>;
  if(onSpot)return sheet;
  return <SignatureMapWorkspace tone="parking" label={t('Harta parcării','Parking map')} sheetLabel={t('Detalii parcare','Parking details')}
    map={<div className="ac-v34-parking-map" key={spot?.savedAt??'idle'}>
      <RoadMapView points={noTrack} active={false} english={language==='en'} destination={spot}
        initialArea={spot?{latitude:spot.latitude,longitude:spot.longitude,zoom:17}:{latitude:45.8,longitude:24.9,zoom:6.5}}/>
    </div>} sheet={sheet}/>;
}
