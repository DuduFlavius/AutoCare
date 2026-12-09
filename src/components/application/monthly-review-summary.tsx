'use client';
import {useEffect,useState} from 'react';
import {CalendarDays,ChartNoAxesCombined} from 'lucide-react';
import type {TemplateInput} from '@/lib/email-templates';
import styles from './premium-experiences.module.css';
import {formatDisplayMoney} from '@/lib/exchange-rate';
import {SignaturePlot} from './signature-plot';

type Report = {month:string;report:TemplateInput};
export default function MonthlyReviewSummary({url,en,preview,eager=false}:{url:string;en:boolean;preview:boolean;eager?:boolean}) {
  const [result,setResult]=useState<Report|null>(null);
  const [status,setStatus]=useState<'idle'|'loading'|'ready'|'empty'|'error'>(eager&&!preview?'loading':'idle');
  const [attempt,setAttempt]=useState(eager&&!preview?1:0);
  const t=(ro:string,english:string)=>en?english:ro;
  useEffect(()=>{
    if(!attempt||preview)return;
    const controller=new AbortController();
    fetch(url+'&format=json',{signal:controller.signal,cache:'no-store'}).then(async response=>{
      if(controller.signal.aborted)return;
      if(response.status===404){setStatus('empty');return;}
      if(!response.ok)throw Error();
      const next=await response.json() as Report;
      if(!controller.signal.aborted){setResult(next);setStatus('ready');}
    }).catch(()=>{if(!controller.signal.aborted)setStatus('error');});
    return ()=>controller.abort();
  },[url,attempt,preview]);

  function load() {setStatus('loading');setAttempt(value=>value+1);}
  if(status==='idle')return <button type="button" disabled={preview} onClick={load}>{t('Vezi raportul în aplicație','View report in the app')}</button>;
  if(status==='loading')return <p role="status" className={styles.progress}><progress aria-label={t('Raport în pregătire','Loading review')}/>{t('Se pregătește raportul…','Loading your review…')}</p>;
  if(status==='error'||status==='empty')return <div className={styles.empty}>
    <p role={status==='error'?'alert':'status'}>{status==='empty'?t('Nu există înregistrări eligibile pentru luna trecută.','No eligible records for last month.'):t('Raportul este temporar indisponibil.','The review is temporarily unavailable.')}</p>
    <button type="button" onClick={load}>{t('Verifică din nou','Try again')}</button>
  </div>;
  if(!result)return null;
  const {report,month}=result;
  const monthLabel=new Intl.DateTimeFormat(en?'en-GB':'ro-RO',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));
  const trend=report.trend??[];
  return <div className={styles.monthly}>
    <header className={styles.hero}><CalendarDays size={23}/><div><h3>{monthLabel}</h3>{report.preheader&&<p>{report.preheader}</p>}</div></header>
    <dl className={styles.metrics}>{report.facts?.map(fact=><div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
    <div className="ac-v34-review-grid">
    {report.trendCurrency&&trend.length>0&&trend.every(item=>typeof item.amountBani==='number')?
      <section className="ac-signature-panel">
        <h4>{t('Comparația cheltuielilor înregistrate','Recorded spending comparison')}</h4>
        <SignaturePlot title={t('Cheltuieli lunare','Monthly spending')} mode="bar" accent="cost" roundedAxis compact
          points={trend.map(item=>({key:item.label,label:item.label,value:item.amountBani??null}))}
          empty={t('Nu există cheltuieli comparabile.','No comparable expenses.')} selectLabel={t('Alege luna','Select month')}
          format={formatDisplayMoney(en?'en-GB':'ro-RO',report.trendCurrency.currency,report.trendCurrency.rate)}/>
      </section>:trend.length>0&&<figure className={styles.trend}>
      <figcaption>{t('Comparația cheltuielilor înregistrate','Recorded spending comparison')}</figcaption>
      {trend.map(item=><div key={item.label}>
        <label><span>{item.label}</span><strong>{item.value}</strong>
          <progress max={100} value={item.width} aria-valuetext={item.value}/>
        </label>
      </div>)}
    </figure>}
    {report.message&&<section className="ac-v34-review-comments" aria-label={t('Rezumat și recomandări','Summary and recommendations')}>
      <h4><ChartNoAxesCombined size={17}/> {t('Rezumat și recomandări','Summary and recommendations')}</h4>
      {report.message.split('\n\n').map((line,index)=><p key={index}>{line}</p>)}
    </section>}
    </div>
  </div>;
}
