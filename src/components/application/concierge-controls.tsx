'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Bot, Bug, CarFront, ChevronDown, CreditCard, FileText, Fuel, Lightbulb, Lock, MessageCircle, Navigation, Search, ShieldCheck, Smartphone, Sparkles, Star, UserRound, Wallet, Wrench, X} from 'lucide-react';
import {supportCategories} from '@/lib/support-categories';
import {relevantResults} from '@/lib/relevant-search';

type Category=keyof typeof supportCategories;
const groups=[
  {ro:'Cont și aplicație',en:'Account and app',items:[['account',UserRound],['subscriptions',CreditCard],['payments',Wallet],['android',Smartphone],['premium',Sparkles],['privacy',Lock]]},
  {ro:'Vehicule și funcții',en:'Vehicles and features',items:[['vehicles',CarFront],['navigation',Navigation],['ai',Bot],['documents',FileText],['reports',FileText],['service',Wrench],['expenses',Wallet],['fuel',Fuel]]},
  {ro:'Asistență și feedback',en:'Help and feedback',items:[['technical',ShieldCheck],['bugs',Bug],['ideas',Lightbulb],['other',MessageCircle]]},
] as const;

export function ConciergeCategory({value,onChange,en,disabled}:{value:Category;onChange:(value:Category)=>void;en:boolean;disabled?:boolean}) {
  const box=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [query,setQuery]=useState('');
  const [open,setOpen]=useState(false);
  const id=useId();
  const matches=new Set(relevantResults(Object.keys(supportCategories) as Category[],query,key=>supportCategories[key]));
  function show() {
    const dialog=box.current;
    const rect=trigger.current?.getBoundingClientRect();
    if(!dialog||dialog.open||!rect)return;
    dialog.style.setProperty('--concierge-menu-x',Math.max(12,Math.min(rect.left,window.innerWidth-392))+'px');
    dialog.style.setProperty('--concierge-menu-y',Math.max(12,Math.min(rect.bottom+8,window.innerHeight-440))+'px');
    setQuery('');dialog.showModal();setOpen(true);
  }
  return <div className="sc-topic">
    <button ref={trigger} type="button" className="sc-topic-trigger" disabled={disabled} onClick={show} aria-haspopup="dialog" aria-expanded={open}>
      <span>{en?'Topic':'Subiect'}</span><strong>{supportCategories[value][en?1:0]}</strong><ChevronDown size={16}/>
    </button>
    <dialog ref={box} className="sc-topic-dialog" aria-labelledby={id} onClose={()=>{setOpen(false);trigger.current?.focus();}}
      onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
      <div className="sc-topic-content">
        <header><h4 id={id}>{en?'Choose a topic':'Alege subiectul'}</h4>
          <button type="button" aria-label={en?'Close':'Închide'} onClick={()=>box.current?.close()}><X size={20}/></button>
        </header>
        <label><Search size={17}/><input autoFocus type="search" value={query} onChange={event=>setQuery(event.target.value)} aria-label={en?'Search topics':'Caută subiecte'} placeholder={en?'Search topics…':'Caută subiecte…'}/></label>
        <div className="sc-topic-results">
          {groups.map(group=>{
            const items=group.items.filter(([key])=>matches.has(key));
            return items.length>0&&<section key={group.ro}><h5>{en?group.en:group.ro}</h5>{items.map(([key,Icon])=>
              <button type="button" key={key} aria-pressed={key===value} onClick={()=>{onChange(key);box.current?.close();}}>
                <Icon size={18}/>{supportCategories[key][en?1:0]}
              </button>)}</section>;
          })}
          {!matches.size&&<p role="status">{en?'No matching topics.':'Niciun subiect găsit.'}</p>}
        </div>
      </div>
    </dialog>
  </div>;
}

export function ConciergeRating({en,rating,comment,disabled,onSave}:{en:boolean;rating?:number|null;comment?:string|null;disabled:boolean;onSave:(rating:number,comment:string)=>Promise<boolean>}) {
  const [score,setScore]=useState(rating??0);
  const [text,setText]=useState(comment??'');
  const [editing,setEditing]=useState(!rating);
  const [dismissed,setDismissed]=useState(false);
  const [saved,setSaved]=useState(false);
  useEffect(()=>{setScore(rating??0);setText(comment??'');},[rating,comment]);
  if(!editing||dismissed) return <div className="sc-rating-summary">
    {rating&&<span role={saved?'status':undefined}>{saved?(en?'Thank you for your feedback.':'Îți mulțumim pentru feedback.'):rating+'/5'}</span>}
    <button type="button" disabled={disabled} onClick={()=>{setEditing(true);setDismissed(false);setSaved(false);}}>
      {rating?(en?'Edit rating':'Editează evaluarea'):(en?'Rate the conversation':'Evaluează conversația')}
    </button>
  </div>;
  return <form className="sc-rating-card" onSubmit={async event=>{event.preventDefault();if(score&&await onSave(score,text)){setEditing(false);setSaved(true);}}}>
    <header><strong>{en?'How was your experience with AutoCare support?':'Cum a fost experiența ta cu echipa AutoCare?'}</strong>
      <button type="button" aria-label={en?'Close rating':'Închide evaluarea'} onClick={()=>setDismissed(true)}><X size={17}/></button>
    </header>
    <div role="group" aria-label={en?'Choose a rating':'Alege evaluarea'}>
      {[1,2,3,4,5].map(value=><button type="button" key={value} aria-pressed={score===value} aria-label={value+'/5'} disabled={disabled} onClick={()=>setScore(value)}>
        <Star size={23} fill={value<=score?'currentColor':'none'}/>
      </button>)}
    </div>
    <textarea rows={2} maxLength={500} disabled={disabled} value={text} onChange={event=>setText(event.target.value)}
      aria-label={en?'Optional feedback':'Feedback opțional'} placeholder={en?'Optional feedback':'Feedback opțional'}/>
    <button type="submit" className="primary" disabled={!score||disabled}>{en?'Submit rating':'Trimite evaluarea'}</button>
  </form>;
}
