'use client';
import { useEffect } from 'react';
export default function WorkspaceViewport({service}:{service:boolean}) {
 useEffect(()=>{
  if(!service)return;
  const surface=document.querySelector<HTMLElement>('.workspace-service');
  const previous=surface?.style.touchAction;
  if(surface)surface.style.touchAction='pan-x pan-y';
  return()=>{if(surface)surface.style.touchAction=previous||'';};
 },[service]);
 return null;
}
