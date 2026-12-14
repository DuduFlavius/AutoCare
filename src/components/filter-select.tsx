'use client';
import { Children, isValidElement, useEffect, useId, useRef, useState, type SelectHTMLAttributes, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { normalizeSearch, relevantResults } from '@/lib/relevant-search';
import { useApplicationLanguage } from './application-locale';
import { useVisibleOverlay } from './use-visible-overlay';

/** Styled select: keeps native form/change semantics, with a consistent visible listbox. */
export function FilterSelect({children, ...props}: SelectHTMLAttributes<HTMLSelectElement>) {
  const id=useId(), trigger=useRef<HTMLButtonElement>(null), native=useRef<HTMLSelectElement>(null), menu=useRef<HTMLDivElement>(null);
  const en = useApplicationLanguage() === 'en';
  const [open,setOpen]=useState(false),[active,setActive]=useState(0),[query,setQuery]=useState('');
  const position=useVisibleOverlay(trigger,open,{height:320,float:true});
  const search=useRef<HTMLInputElement>(null);
  const positioned=Boolean(position);
  const [labelText,setLabelText]=useState(''),[invalid,setInvalid]=useState(false);
  useEffect(()=>{const label=native.current?.labels?.[0]?.cloneNode(true) as HTMLElement|undefined;if(!label)return;label.querySelectorAll('.ac-filter-select').forEach(node=>node.remove());setLabelText(label.textContent?.trim()||'');},[props.id,children]);
  const [localValue,setLocalValue]=useState(props.defaultValue);
  useEffect(()=>{const form=native.current?.form;if(!form)return;const reset=()=>queueMicrotask(()=>setLocalValue(native.current?.value??''));form.addEventListener('reset',reset);return()=>form.removeEventListener('reset',reset);},[]);
  const options=Children.toArray(children).filter(isValidElement).map(child=>(child as ReactElement<{value?:string;children?:React.ReactNode;disabled?:boolean}>).props);
  const value=props.value??localValue;
  const selected=value===undefined?options.findIndex(option=>!option.disabled):options.findIndex(option=>String(option.value??'')===String(value));
  const searchable=options.length>8;
  const shown=relevantResults(options.map((option,index)=>({option,index})),query,({option})=>[String(option.children??'')]);
  const enabled=shown.filter(({option})=>!option.disabled).map(({index})=>index);
  function close(focus=true){setOpen(false);setQuery('');if(focus)trigger.current?.focus({preventScroll:true});}
  function choose(index:number){
    const option=options[index];
    if(!option||option.disabled||!native.current)return;
    setInvalid(false);setLocalValue(String(option.value??''));
    native.current.value=String(option.value??'');
    native.current.dispatchEvent(new Event('change',{bubbles:true}));
    close();
  }
  function show(){setActive(selected>=0&&!options[selected].disabled?selected:enabled[0]??0);setOpen(true);}
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node)&&!trigger.current?.contains(event.target as Node))close(false);};
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();close();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
  },[open]);
  useEffect(()=>{
    if(!open||!positioned||document.activeElement===search.current)return;
    const option=menu.current?.querySelector<HTMLButtonElement>(`[data-index="${active}"]`);
    option?.focus({preventScroll:true});
    option?.scrollIntoView({block:'nearest'});
  },[open,active,positioned]);
  function move(delta:number){
    if(!enabled.length)return;
    const current=enabled.indexOf(active);
    setActive(current<0?enabled[delta>0?0:enabled.length-1]:enabled[(current+delta+enabled.length)%enabled.length]);
  }
  return <span className="ac-filter-select">
    <select {...props} id={props.id?props.id+'-native':undefined} ref={native} hidden aria-hidden="true" tabIndex={-1} onInvalid={event=>{event.preventDefault();setInvalid(true);props.onInvalid?.(event);trigger.current?.focus();show();}}>{children}</select>
    <button ref={trigger} type="button" className="ac-filter-select-trigger" disabled={props.disabled} role="combobox" aria-label={props['aria-label']||labelText||undefined} aria-labelledby={props['aria-labelledby']} id={props.id} aria-required={props.required} aria-invalid={props['aria-invalid']??(invalid||undefined)} aria-describedby={props['aria-describedby']} aria-expanded={open} aria-haspopup="listbox" aria-controls={open?id:undefined} onClick={()=>open?close():show()} onKeyDown={event=>{if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();show();if(event.key==='Home')setActive(enabled[0]??0);if(event.key==='End')setActive(enabled.at(-1)??0);}}}><span>{options[selected]?.children??options[0]?.children}</span><ChevronDown size={17}/></button>
    {open&&position&&createPortal(<div className="ac-filter-select-menu" ref={menu} style={position} onKeyDown={event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();move(event.key==='ArrowDown'?1:-1);}
      else if(event.key==='Home'||event.key==='End'){event.preventDefault();setActive(event.key==='Home'?enabled[0]:enabled[enabled.length-1]);}
      else if(event.key==='Tab'){
        if(event.shiftKey&&search.current&&event.target!==search.current){event.preventDefault();search.current.focus();}
        else close();
      }
      else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&event.key!==' '){const next=[...enabled.filter(i=>i>active),...enabled.filter(i=>i<=active)].find(i=>normalizeSearch(String(options[i].children)).startsWith(normalizeSearch(event.key)));if(next!==undefined){event.preventDefault();setActive(next);}}
    }}>
      {searchable&&<label className="ac-filter-option-search"><Search size={16} aria-hidden="true"/><input ref={search} type="search" autoComplete="off"
        aria-label={en?'Search options':'Caută opțiuni'} placeholder={en?'Search options…':'Caută opțiuni…'} value={query} onChange={event=>setQuery(event.target.value)}
        onKeyDown={event=>{
          if(event.key==='Escape'||event.key==='Tab')return;
          event.stopPropagation();
          if(event.key==='ArrowDown'){event.preventDefault();menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();}
          if(event.key==='Enter'){event.preventDefault();if(enabled.length)choose(enabled[0]);}
        }}/></label>}
      <div id={id} role="listbox" aria-label={props['aria-label']||labelText} aria-labelledby={props['aria-labelledby']} className="ac-filter-options">{shown.map(({option,index})=><button type="button" key={String(option.value??index)} role="option" aria-selected={index===selected} disabled={option.disabled} data-index={index} tabIndex={index===active?0:-1} onFocus={()=>setActive(index)} onClick={()=>choose(index)}><span>{option.children}</span>{index===selected&&<Check size={17}/>}</button>)}</div>{!shown.length&&<p role="status">{en?'No matching options.':'Nicio opțiune găsită.'}</p>}</div>,document.body)}
  </span>;
}
