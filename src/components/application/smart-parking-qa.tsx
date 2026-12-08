'use client';

import {useEffect, useRef, useState} from 'react';
import {MapPin} from 'lucide-react';

type ParkingSpot = {latitude:number; longitude:number; accuracy:number; savedAt:number};
const retentionMs = 7 * 24 * 60 * 60 * 1000;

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

export function SmartParkingQa({accountId,language}:{accountId:string; language:'ro'|'en'}) {
  const storageKey = 'autocare:qa-parking:' + accountId;
  const [spot,setSpot] = useState<ParkingSpot | null>(null);
  const [pending,setPending] = useState(false);
  const [status,setStatus] = useState<'location'|'storage'|'copied'|'copy'|null>(null);
  const mounted = useRef(false);
  const t = (ro:string,en:string) => language === 'en' ? en : ro;
  useEffect(() => {
    mounted.current = true;
    function refresh() {
      try {setSpot(readSpot(storageKey));}
      catch {setSpot(null);setStatus('storage');}
    }
    refresh();
    const update = (event:StorageEvent) => {if (!event.key || event.key === storageKey) refresh();};
    window.addEventListener('storage',update);
    window.addEventListener('focus',refresh);
    return () => {
      mounted.current = false;
      window.removeEventListener('storage',update);
      window.removeEventListener('focus',refresh);
    };
  },[storageKey]);

  function mark() {
    setStatus(null);
    if (!navigator.geolocation) {setStatus('location');return;}
    setPending(true);
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (!mounted.current) return;
      const next = {latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy,savedAt:Date.now()};
      try {
        localStorage.setItem(storageKey,JSON.stringify(next));
        setSpot(next);
      } catch {setStatus('storage');}
      finally {setPending(false);}
    }, () => {
      if (!mounted.current) return;
      setPending(false);
      setStatus('location');
    }, {enableHighAccuracy:true,maximumAge:0,timeout:12000});
  }

  function remove() {
    try {localStorage.removeItem(storageKey);setSpot(null);setStatus(null);}
    catch {setStatus('storage');}
  }

  const coordinates = spot ? spot.latitude.toFixed(5) + ', ' + spot.longitude.toFixed(5) : '';
  const messages = {
    location:t('Locația nu este disponibilă. Verifică permisiunea aplicației.','Location is unavailable. Check location permission.'),
    storage:t('Locul nu poate fi accesat în stocarea browserului.','The parking spot cannot be accessed in browser storage.'),
    copied:t('Coordonate copiate.','Coordinates copied.'),
    copy:t('Copierea nu este disponibilă. Selectează coordonatele afișate.','Copying is unavailable. Select the displayed coordinates.'),
  };
  return <section className="card stack" aria-labelledby="smart-parking-qa" data-workspace-ui>
    <h3 id="smart-parking-qa"><MapPin size={18} aria-hidden="true"/> Smart Parking QA</h3>
    <p>{t('Locul salvat este disponibil pe acest dispozitiv timp de 7 zile.','Your saved spot is available on this device for 7 days.')}</p>
    {spot && <p><strong>{coordinates}</strong> · {t('Precizie','Accuracy')} ±{Math.ceil(spot.accuracy)} m
      {' · '}<time dateTime={new Date(spot.savedAt).toISOString()}>{new Date(spot.savedAt).toLocaleString(language === 'en' ? 'en-GB' : 'ro-RO')}</time>
    </p>}
    <div className="row">
      <button type="button" className="button primary" disabled={pending} onClick={mark}>
        {pending ? t('Se caută locația…','Finding location…') : spot ? t('Actualizează locul','Update saved spot') : t('Marchează locul','Mark parking spot')}
      </button>
      {spot && <>
        <a className="button" rel="noopener noreferrer" target="_blank"
          href={'https://www.openstreetmap.org/?mlat=' + spot.latitude.toFixed(5) + '&mlon=' + spot.longitude.toFixed(5) + '#map=18/' + spot.latitude.toFixed(5) + '/' + spot.longitude.toFixed(5)}>
          {t('Vezi locul pe hartă','View spot on map')}
        </a>
        <button type="button" className="button" onClick={async () => {
          try {await navigator.clipboard.writeText(coordinates);setStatus('copied');}
          catch {setStatus('copy');}
        }}>{t('Copiază coordonatele','Copy coordinates')}</button>
        <button type="button" className="button" disabled={pending} onClick={remove}>{t('Șterge locul','Remove spot')}</button>
      </>}
    </div>
    {status && <p role="status">{messages[status]}</p>}
  </section>;
}
