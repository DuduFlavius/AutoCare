'use client';

import './signature-automotive.css';
import {useEffect,useState,type FormEvent} from 'react';
import {ArrowDownUp,CalendarClock,Download,Gauge,Route,TrendingUp} from 'lucide-react';
import {localDate} from '@/lib/config';
import {confirmedMonthlyMileage,mileageSeries,type MileageReading} from '@/lib/mileage-history';
import {useApplicationLanguage,useApplicationLocale} from './application-locale';
import {DocumentPreview,type PreviewSource} from './document-preview';
import {FilterSelect} from './filter-select';
import InlineMileageEditor from './inline-mileage-editor';
import {EmptyState} from './application/empty-state';
import {requestConfirmation} from './premium-dialogs';
import {SignaturePlot} from './application/signature-plot';
import './mileage-dashboard.css';

type Reading=MileageReading&{corrected?:boolean};
type Car={id:string;brand:string;model:string;plate:string;odometer:number;archived:boolean};
const pageSize=10;

export default function MileageDashboard({cars,primaryId,timezone,preview,onUpdated,onAddVehicle}:{cars:Car[];primaryId:string;timezone:string;preview:boolean;onUpdated:()=>Promise<void>;onAddVehicle:()=>void}){
  const en=useApplicationLanguage()==='en', locale=useApplicationLocale();
  const t=(ro:string,english:string)=>en?english:ro;
  const [vehicle,setVehicle]=useState(primaryId);
  const car=cars.find(x=>x.id===vehicle&&!x.archived)??cars.find(x=>!x.archived);
  const url=car?'/api/v1/smartdrive/vehicles/'+encodeURIComponent(car.id)+'/readings':'';
  const [data,setData]=useState<{url:string;rows:Reading[];error?:string}>();
  const [revision,setRevision]=useState(0);
  const [range,setRange]=useState('30');
  const [from,setFrom]=useState(''),[to,setTo]=useState('');
  const [source,setSource]=useState(''),[search,setSearch]=useState(''),[sort,setSort]=useState('newest');
  const [page,setPage]=useState(0);
  const [view,setView]=useState<'trend'|'distance'|'history'>('trend');
  const [pdf,setPdf]=useState<PreviewSource|null>(null);
  const [edit,setEdit]=useState<Reading|null>(null);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!url||preview)return;
    const abort=new AbortController();
    fetch(url+'?history=full',{signal:abort.signal,cache:'no-store'}).then(async response=>{
      const value=await response.json();
      if(!response.ok)throw Error(value.error);
      setData({url,rows:value});
    }).catch(reason=>{if(!abort.signal.aborted)setData({url,rows:[],error:reason.message||'Istoricul nu a putut fi încărcat.'});});
    return ()=>abort.abort();
  },[url,preview,revision,car?.odometer]);
  const all=data?.url===url?data.rows:[];
  const today=localDate(new Date(),timezone);
  const startDate=new Date(today+'T00:00:00Z');
  if(range==='7'||range==='30')startDate.setUTCDate(startDate.getUTCDate()-Number(range)+1);
  else if(range!=='custom'){
    const day=startDate.getUTCDate();
    startDate.setUTCDate(1);
    startDate.setUTCMonth(startDate.getUTCMonth()-Number(range.slice(1)));
    const lastDay=new Date(Date.UTC(startDate.getUTCFullYear(),startDate.getUTCMonth()+1,0)).getUTCDate();
    startDate.setUTCDate(Math.min(day,lastDay));
  }
  const start=range==='custom'?from:startDate.toISOString().slice(0,10),end=range==='custom'?to:today;
  const invalid=Boolean(start&&end&&start>end);
  const series=mileageSeries(all,timezone,start,end);
  const latest=mileageSeries(all,timezone).last;
  const number=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
  const km=(n:number|null|undefined)=>n==null?'—':number.format(n)+' km';
  const timestamp=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:timezone});
  const dateLabel=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:'UTC'});
  const sourceLabel=(value:string)=>value==='gps'?'SmartDrive':t('Manual','Manual');
  const change=(value:number|null)=>value===null?'—':(value>0?'+':'')+km(value);
  const history=series.rows.filter(row=>(!source||row.source===source)&&(!search||row.date===search));
  if(sort==='newest')history.reverse();
  if(sort==='highest')history.sort((a,b)=>b.odometer-a.odometer);
  const pageCount=Math.max(1,Math.ceil(history.length/pageSize)), current=Math.min(page,pageCount-1);
  const visible=history.slice(current*pageSize,(current+1)*pageSize);
  const refresh=async()=>{setRevision(value=>value+1);await onUpdated();};
  async function saveCorrection(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!edit||busy)return;
    const form=new FormData(event.currentTarget),odometer=Number(form.get('odometer')),reason=String(form.get('reason')??'');
    setBusy(true);setError('');
    try{
      if(!await requestConfirmation(t('Confirmi corectarea citirii manuale?','Confirm this correction to the manual reading?')))return;
      const response=await fetch(url,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:edit.id,previous:edit.odometer,odometer,reason})});
      if(!response.ok)throw Error((await response.json()).error);
      setEdit(null);await refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:t('Corectarea a eșuat.','Correction failed.'));}
    finally{setBusy(false);}
  }
  const firstTime=series.first?+new Date(series.first.recordedAt):0,lastTime=series.last?+new Date(series.last.recordedAt):0;
  const points=series.rows.map(row=>({key:row.id,label:dateLabel(row.date),position:firstTime===lastTime?.5:(+new Date(row.recordedAt)-firstTime)/(lastTime-firstTime),
    value:row.odometer,detail:timestamp.format(new Date(row.recordedAt))+' · '+sourceLabel(row.source),tone:row.source==='gps'?'gps' as const:'manual' as const}));
  const monthly=confirmedMonthlyMileage(series.rows,start,end);
  const monthLabel=new Intl.DateTimeFormat(locale,{month:'short',year:'2-digit',timeZone:'UTC'});
  const months=monthly.months.map(row=>({key:row.month,label:monthLabel.format(new Date(row.month+'-01T12:00:00Z')),value:row.distance}));
  const duration=start&&end&&!invalid?Date.parse(end)-Date.parse(start)+86400000:0;
  const previous=duration>0?mileageSeries(all,timezone,new Date(Date.parse(start)-duration).toISOString().slice(0,10),new Date(Date.parse(start)-86400000).toISOString().slice(0,10)):null;
  const difference=series.distance!=null&&previous?.distance!=null?series.distance-previous.distance:null;
  const columns=[t('Data și ora','Date and time'),t('Kilometraj','Odometer'),t('Diferență','Change'),t('Sursă','Source'),t('Status','Status'),t('Acțiuni','Actions')];
  if(!car) return <EmptyState module="mileage" needsVehicle onAction={onAddVehicle}/>;
  if(preview) return <EmptyState module="mileage">
    <InlineMileageEditor key={car.id} vehicleId={car.id} currentKm={car.odometer} preview={preview}
      onSaved={refresh} triggerLabel={t('Înregistrează kilometrajul','Record mileage')}/>
  </EmptyState>;
  return <section className="ac-mileage-board rg-reborn-mileage ac-403" data-workspace-ui>
    <header className="rg-mileage-command">
      <div className="ac-403-mileage-instrument">
        <FilterSelect aria-label={t('Vehicul','Vehicle')} value={car.id} onChange={event=>{setVehicle(event.target.value);setPage(0);setEdit(null);}}>
          {cars.filter(x=>!x.archived).map(x=><option key={x.id} value={x.id}>{x.brand} {x.model} · {x.plate}</option>)}
        </FilterSelect>
        <span className="rg-mileage-odometer-label">{t('Kilometraj actual','Current odometer')}</span>
        <strong className="rg-mileage-odometer">{km(car.odometer)}</strong>
        <small>{latest&&<><CalendarClock size={15}/>{timestamp.format(new Date(latest.recordedAt))} · {sourceLabel(latest.source)}</>}</small>
      </div>
      <div className="rg-mileage-command-actions">
        <Gauge aria-hidden="true" size={40}/>
        <InlineMileageEditor key={car.id} vehicleId={car.id} currentKm={car.odometer} preview={preview} onSaved={refresh} triggerLabel={t('Actualizează kilometraj','Update mileage')}/>
        <button type="button" className="rg-mileage-export" aria-label={t('Exportă raport PDF','Export PDF report')} disabled={invalid} onClick={()=>setPdf({url:url+'?'+new URLSearchParams({format:'pdf',language:en?'en':'ro',...(start&&{from:start}),...(end&&{to:end})}),name:t('Raport kilometraj','Mileage report'),mime:'application/pdf',nativeShare:true,downloadName:'autocare-kilometraj.pdf'})}><Download size={17}/><span>{t('Exportă raport PDF','Export PDF report')}</span></button>
      </div>
    </header>
    <div className="rg-mileage-navigation">
      <nav className="rg-mileage-tabs" aria-label={t('Secțiuni kilometraj','Mileage sections')}>{([
        ['trend',t('Evoluție','Trend')],['distance',t('Distanțe lunare','Monthly distances')],['history',t('Istoric','History')],
      ] as const).map(([id,label])=><button type="button" key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</nav>
      <div className="rg-mileage-interval">
        <FilterSelect aria-label={t('Perioadă','Period')} value={range} onChange={event=>{setRange(event.target.value);setPage(0);}}>
          {[
            ['7',t('7 zile','7 days')],['30',t('30 zile','30 days')],['m3',t('3 luni','3 months')],['m6',t('6 luni','6 months')],['m12',t('1 an','1 year')],['custom',t('Personalizat','Custom')],
          ].map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </FilterSelect>
        {range==='custom'&&<div className="ac-mileage-controls"><label>{t('De la','From')} <input type="date" value={from} onChange={event=>{setFrom(event.target.value);setPage(0);}}/></label><label>{t('Până la','To')} <input type="date" value={to} onChange={event=>{setTo(event.target.value);setPage(0);}}/></label></div>}
      </div>
    </div>
    {invalid?<p role="alert">{t('Interval invalid.','Invalid range.')}</p>:data?.url===url&&data.error?<p role="alert">{data.error}</p>:data?.url!==url?<p role="status">{t('Se încarcă citirile…','Loading readings…')}</p>:<>
      {view!=='history'&&<div className="rg-mileage-workbench">
        <section className="rg-mileage-analysis">
          <h3>{view==='trend'?t('Evoluția kilometrajului','Mileage trend'):t('Distanțe confirmate pe luni','Confirmed monthly distances')}</h3>
          <SignaturePlot accent="distance" key={car.id+':'+view+':'+start+':'+end} points={view==='trend'?points:months} mode={view==='trend'?'line':'bar'} zeroBaseline={view==='distance'}
            title={view==='trend'?t('Citirile odometrului','Odometer readings'):t('Distanțe lunare confirmate','Confirmed monthly distances')}
            format={km} selectLabel={t('Alege punctul din grafic','Choose chart point')}
            empty={t('Nu există suficiente citiri confirmate în interval.','Not enough confirmed readings in this period.')}/>
          {view==='trend'?<small className="rg-mileage-key"><span data-glyph="circle">{t('Citire manuală','Manual reading')}</span><span data-glyph="square">SmartDrive</span></small>:<>
            <small>{t('Barele includ doar diferențele confirmate între citiri din aceeași lună. Graficul afișează cel mult ultimele 24 de luni ale selecției.','Bars include confirmed differences between readings in the same month. The chart shows up to the last 24 months in the selection.')}</small>
            {!!monthly.unallocated&&<p>{t('Distanță confirmată între luni, fără alocare','Confirmed distance between months, unallocated')} · <strong>{km(monthly.unallocated)}</strong></p>}
            {!!monthly.disjoint&&<p>{t('Lunile cu scăderi ale odometrului nu au total calculat.','Totals are unavailable for months with a decreasing odometer.')}</p>}
          </>}
        </section>
        <aside className="sig-distance-overview"><h3>{t('Distanță parcursă','Distance travelled')}</h3><dl className="rg-mileage-metrics">
          <div><dt><Route size={17}/>{t('Distanță în interval','Distance in period')}</dt><dd>{km(series.distance)}</dd></div>
          <div><dt><TrendingUp size={17}/>{t('Media zilnică','Daily average')}</dt><dd>{series.average==null?'—':km(series.average)+t('/zi','/day')}</dd></div>
          <div><dt><ArrowDownUp size={17}/>{t('Față de perioada anterioară','Versus previous period')}</dt><dd>{change(difference)}</dd><small>{previous?.distance==null?t('Necesită citiri în ambele perioade','Requires readings in both periods'):t('Anterior','Previous')+' · '+km(previous.distance)}</small></div>
        </dl></aside>
      </div>}
      {view==='history'&&
      <section className="ac-mileage-panel">
        <h3>{t('Istoricul citirilor','Reading history')}</h3>
        <div className="ac-mileage-controls">
          <label>{t('Caută după dată','Search by date')} <input type="date" aria-label={t('Caută după dată','Search by date')} value={search} onChange={event=>{setSearch(event.target.value);setPage(0);}}/></label>
          <FilterSelect aria-label={columns[3]} value={source} onChange={event=>{setSource(event.target.value);setPage(0);}}><option value="">{t('Toate sursele','All sources')}</option><option value="manual">{t('Manual','Manual')}</option><option value="gps">GPS</option></FilterSelect>
          <FilterSelect aria-label={t('Sortare','Sort order')} value={sort} onChange={event=>{setSort(event.target.value);setPage(0);}}><option value="newest">{t('Recente','Newest')}</option><option value="oldest">{t('Vechi','Oldest')}</option><option value="highest">{t('Kilometraj descrescător','Highest mileage')}</option></FilterSelect>
          <button type="button" onClick={()=>{setSource('');setSearch('');setSort('newest');setRange('30');setFrom('');setTo('');setPage(0);}}>{t('Resetează filtrele','Reset filters')}</button>
        </div>
        <table className="ac-mileage-table"><thead><tr>{columns.map(column=><th scope="col" key={column}>{column}</th>)}</tr></thead><tbody>
          {visible.map(row=><tr key={row.id}>
            <td data-label={columns[0]}>{timestamp.format(new Date(row.recordedAt))}</td><td data-label={columns[1]}><strong>{km(row.odometer)}</strong></td><td data-label={columns[2]}>{change(row.delta)}</td><td data-label={columns[3]}><span className="ac-mileage-badge" data-source={row.source}>{sourceLabel(row.source)}</span></td><td data-label={columns[4]}>{(row as Reading).corrected?t('Corectată','Corrected'):t('Confirmată','Confirmed')}</td><td>{row.source==='manual'&&!preview?<button type="button" aria-label={t('Corectează citirea ','Correct reading ')+km(row.odometer)} onClick={()=>{setEdit(row);setError('');}}>⋯</button>:'—'}</td>
          </tr>)}
        </tbody></table>
        {!visible.length&&<p>{t('Nicio citire pentru filtrele selectate.','No readings match the selected filters.')}</p>}
        {pageCount>1&&<nav className="ac-mileage-controls" aria-label={t('Pagini istoric','History pages')}><button disabled={current===0} onClick={()=>setPage(current-1)}>{t('Anterior','Previous')}</button><span>{current+1} / {pageCount}</span><button disabled={current+1===pageCount} onClick={()=>setPage(current+1)}>{t('Următor','Next')}</button></nav>}
        {edit&&<form key={edit.id} className="ac-mileage-correction sf-inline" aria-busy={busy} onSubmit={saveCorrection}>
          <h4>{t('Corectează citirea manuală','Correct manual reading')} · {timestamp.format(new Date(edit.recordedAt))}</h4>
          <label>{columns[1]} <input name="odometer" type="number" min={0} max={99999999} step={1} defaultValue={edit.odometer} required autoFocus/></label>
          <label>{t('Motivul corectării','Reason for correction')} <input name="reason" minLength={3} maxLength={500} required/></label>
          <button type="submit" disabled={busy}>{t('Salvează corectarea','Save correction')}</button><button type="button" disabled={busy} onClick={()=>setEdit(null)}>{t('Anulează','Cancel')}</button>
          {error&&<p role="alert">{error}</p>}
        </form>}
      </section>}
    </>}
    {pdf&&<DocumentPreview source={pdf} onClose={()=>setPdf(null)}/>}
  </section>;
}
