'use client';
import {useEffect,useRef,useState} from 'react';
import type {TemplateInput} from '@/lib/email-templates';

export default function MonthlyReviewSummary({url,en,preview}:{url:string;en:boolean;preview:boolean}) {
  const [result,setResult]=useState<TemplateInput|null>(null);
  const [error,setError]=useState(false);
  const [loading,setLoading]=useState(false);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  const trend=result?.trend??[];
  async function load() {
    if(request.current)return;
    const controller=new AbortController();
    request.current=controller;
    setError(false);setLoading(true);
    try {
      const response=await fetch(url+'&format=json',{signal:controller.signal,cache:'no-store'});
      if(!response.ok)throw Error();
      const {report}=await response.json() as {report:TemplateInput};
      if(!controller.signal.aborted)setResult(report);
    } catch { if(!controller.signal.aborted)setError(true); }
    finally {request.current=null;if(!controller.signal.aborted)setLoading(false);}
  }
  return <div className="stack">
    {!result && <button type="button" disabled={preview||loading} onClick={()=>void load()}>
      {loading?(en?'Loading…':'Se încarcă…'):(en?'View report in the app':'Vezi raportul în aplicație')}
    </button>}
    {error&&<small role="alert">{en?'The review is unavailable. Check your records and try again.':'Raportul este indisponibil. Verifică înregistrările și reîncearcă.'}</small>}
    {result&&<>
      <dl>{result.facts?.map(fact=><div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
      {trend.length>0&&<figure>
        <figcaption>{en?'Recorded spending comparison':'Comparația cheltuielilor înregistrate'}</figcaption>
        {trend.map(item=><div key={item.label}>
          <div>{item.label} · <strong>{item.value}</strong></div>
          <progress max={100} value={item.width} aria-label={item.label} aria-valuetext={item.value}/>
        </div>)}
      </figure>}
      {result.message?.split('\n\n').map(line=><p key={line}>{line}</p>)}
      {result.preheader&&<small>{result.preheader}</small>}
    </>}
  </div>;
}
