'use client';
import {useEffect,useState} from 'react';
import {deviceLocationPermission,watchDeviceLocation} from '@/lib/device-location';
import {usableFinderFix} from '@/lib/finder-map';
import {browserGPSFix,type GPSFix} from '@/lib/gps-tracking';

type LocationState = 'checking'|'prompt'|'locating'|'ready'|'denied'|'unavailable';

export function useFinderPosition(enabled:boolean) {
  const [fix,setFix]=useState<GPSFix|null>(null);
  const [state,setState]=useState<LocationState>('checking');
  const [request,requestLocation]=useState(0);

  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    let stop:ReturnType<typeof watchDeviceLocation>|undefined;
    let expiry:ReturnType<typeof setTimeout>|undefined;

    function start() {
      if(!live||stop)return;
      setState('locating');
      stop=watchDeviceLocation(value=>{
        if(!live)return;
        const next=browserGPSFix(value);
        if(!next||!usableFinderFix(next,Date.now()))return;
        setFix(previous=>previous&&previous.timestamp>next.timestamp?previous:next);
        setState('ready');
        clearTimeout(expiry);
        expiry=setTimeout(()=>{setFix(null);setState('unavailable');},Math.max(0,next.timestamp+30000-Date.now()));
      },failure=>{
        if(!live)return;
        clearTimeout(expiry);
        setFix(null);
        setState(failure.code===1?'denied':'unavailable');
      });
    }
    const check=()=>void deviceLocationPermission().then(permission=>{
      if(!live)return;
      if(permission==='granted')start();
      else if(!stop) setState(permission==='denied'?'denied':'prompt');
    });
    function recheck() {
      if(document.visibilityState==='visible')check();
    }
    if(request)start();
    else check();
    document.addEventListener('visibilitychange',recheck);
    return ()=>{
      live=false;
      stop?.();
      clearTimeout(expiry);
      document.removeEventListener('visibilitychange',recheck);
    };
  },[enabled,request]);
  return {fix,state,requestLocation:()=>requestLocation(revision=>revision+1)};
}
