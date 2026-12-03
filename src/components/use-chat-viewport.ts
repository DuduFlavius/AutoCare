'use client';
import {useLayoutEffect, type RefObject} from 'react';

/** Accounts for Android resize, iOS viewport offset and a fixed mobile dock. */
export function useChatViewport(ref: RefObject<HTMLElement|null>, enabled: boolean, heightToken: string, compactAttribute: string, compactAt: number, layoutKey?: string) {
  useLayoutEffect(() => {
    const element=ref.current;
    if (!element || !enabled) return;
    const viewport=window.visualViewport;
    const dock=document.querySelector<HTMLElement>('.rg-mobile-dock, .autocare-mobile-dock');
    let frame=0,previous=-1,baseline=window.innerHeight,layoutWidth=window.innerWidth;
    const update=()=>{
      frame=0;
      const visible=viewport?.height??window.innerHeight;
      if(window.innerWidth!==layoutWidth){layoutWidth=window.innerWidth;baseline=window.innerHeight;}
      const field=document.activeElement;
      const composing=field instanceof HTMLElement && element.contains(field) && field.matches('textarea,input:not([type=button],[type=file],[type=checkbox],[type=radio]),[contenteditable=true]');
      if(!composing)baseline=window.innerHeight;
      const keyboard=composing && Math.max(baseline,window.innerHeight)-visible>100;
      element.dataset.keyboardOpen=String(keyboard);
      const bottom=visible+(viewport?.offsetTop??0);
      const rect=dock?.getBoundingClientRect();
      const reserve=rect && rect.height && rect.top<bottom && getComputedStyle(dock!).position==='fixed' && !keyboard ? bottom-rect.top : 0;
      const height=Math.max(0,Math.floor(bottom-Math.max(0,element.getBoundingClientRect().top)-reserve-8));
      if(height!==previous){
        previous=height;
        element.style.setProperty(heightToken,height+'px');
        element.toggleAttribute(compactAttribute,height<compactAt);
      }
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
    const observer=new ResizeObserver(schedule);
    observer.observe(element);
    if(dock)observer.observe(dock);
    const wrapper=element.closest('.ac-support-conversation');
    if(wrapper)observer.observe(wrapper);
    const header=document.querySelector('.rg-app-header, .app-topbar');
    if(header)observer.observe(header);
    update();
    window.addEventListener('resize',schedule);
    viewport?.addEventListener('resize',schedule);
    viewport?.addEventListener('scroll',schedule);
    element.addEventListener('focusin',schedule);
    element.addEventListener('focusout',schedule);
    return()=>{
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize',schedule);
      viewport?.removeEventListener('resize',schedule);
      viewport?.removeEventListener('scroll',schedule);
      element.removeEventListener('focusin',schedule);
      element.removeEventListener('focusout',schedule);
      delete element.dataset.keyboardOpen;
      element.style.removeProperty(heightToken);
      element.removeAttribute(compactAttribute);
    };
  },[ref,enabled,heightToken,compactAttribute,compactAt,layoutKey]);
}
