'use client';
import {useEffect,useId,useRef,useState,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {MoreHorizontal,X} from 'lucide-react';
import {useApplicationLanguage} from './application-locale';
import {useVisibleOverlay} from './use-visible-overlay';
export function ActionMenu({label,children,disabled=false,portalContainer,triggerContent}:{label:string;children:ReactNode;triggerContent?:ReactNode;disabled?:boolean;portalContainer?:RefObject<HTMLElement|null>}){
 const en=useApplicationLanguage()==='en',id=useId(),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [mounted,setMounted]=useState(false),[open,setOpen]=useState(false);
 const position=useVisibleOverlay(trigger,open,{width:320,height:420,matchAnchor:false,align:'end',float:true});
 useEffect(()=>setMounted(true),[]);
 function close(focus=true){setOpen(false);if(focus)trigger.current?.focus();}
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!panel.current?.contains(event.target as Node)&&!trigger.current?.contains(event.target as Node))close(false);};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
 },[open]);
 const positioned=!!position;
 useEffect(()=>{
  if(!open||!positioned)return;
  const frame=requestAnimationFrame(()=>{
    const target=panel.current?.querySelector<HTMLElement>('.ac-action-options :is(button:not(:disabled),a[href])') ??
      panel.current?.querySelector<HTMLElement>('.ac-action-close');
    target?.focus({preventScroll:true});
  });
  return()=>cancelAnimationFrame(frame);
 },[open,positioned]);
 return <><button type="button" className="ac-action-trigger" ref={trigger} disabled={disabled} aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>open?close():setOpen(true)}>{triggerContent??<MoreHorizontal size={21}/>}</button>{mounted&&createPortal(<div ref={panel} id={id} className="ac-action-popover" hidden={!open||!position} role="dialog" aria-label={label} style={position} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const nodes=Array.from(panel.current!.querySelectorAll<HTMLElement>('button:not(:disabled),a[href]')),current=nodes.indexOf(document.activeElement as HTMLElement),next=event.key==='Home'?0:event.key==='End'?nodes.length-1:(current+(event.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length;nodes[next]?.focus();}if(event.key==='Tab'){event.preventDefault();close();}}} onClick={event=>{if(panel.current?.contains(event.target as Node)&&(event.target as HTMLElement).closest('button,a'))close();}}><header><strong>{triggerContent?label:en?'Actions':'Acțiuni'}</strong><button type="button" className="ac-action-close" onClick={()=>close()} aria-label={en?'Close actions':'Închide acțiunile'}><X size={18}/></button></header><div className="ac-action-options">{children}</div></div>,portalContainer?.current ?? document.body)}</>;
}
