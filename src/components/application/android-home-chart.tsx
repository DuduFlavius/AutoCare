'use client';

import { useId, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type HomePoint = { key: string; label: string; value: number; position?: number; detail?: string };

const width = 400;
const height = 145;
const top = 10;
const bottom = 132;
const edge = 12;

export function AndroidHomeChart({ points, mode, title, format, en, connectBars = false }: {
  points: HomePoint[]; mode: 'step' | 'line' | 'bar'; title: string; format: (value: number) => string; en: boolean; connectBars?:boolean;
}) {
  const gradient = useId();
  const [picked, setPicked] = useState<number | null>(null);
  if (!points.length) return <p className="a21-chart-empty">{en?'No confirmed data in this period.':'Nu sunt date confirmate în perioada aleasă.'}</p>;
  const selected = Math.min(points.length - 1, picked ?? points.length - 1);
  const point = points[selected];
  const zeroBaseline = mode !== 'line';
  const low = points.reduce((result, p) => Math.min(result, p.value), zeroBaseline ? 0 : points[0].value);
  const max = points.reduce((result, p) => Math.max(result, p.value), low);
  const high = max === low ? max + Math.max(1, Math.abs(max) * .01) : max;
  const x = (n: number) => edge + (width - 2 * edge) * (points[n].position ?? (
    points.length === 1 ? .5 : mode === 'bar' ? (n + .5) / points.length : n / (points.length - 1)
  ));
  const y = (value: number) => bottom - (value - low) / (high - low) * (bottom - top);
  const trail = points.map((p, index) => {
    const end = y(p.value);
    return index === 0 ? `M${x(index)} ${end}` : mode === 'step' ? `H${x(index)} V${end}` : `L${x(index)} ${end}`;
  }).join(' ');
  const barWidth = Math.min(connectBars?48:26, (width - 2 * edge) / points.length * .65);
  const marks = [high, (low + high) / 2, low];
  function inspect(event: PointerEvent<SVGSVGElement>) {
    if (event.type === 'pointermove' && !event.buttons) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const relative = (event.clientX - rect.left) / rect.width * width;
    let left = 0, right = points.length - 1;
    while (left < right) {
      const middle = (left + right) >>> 1;
      if (x(middle) < relative) left = middle + 1;
      else right = middle;
    }
    const nearest = left > 0 && relative - x(left - 1) < x(left) - relative ? left - 1 : left;
    if (nearest !== selected) setPicked(nearest);
  }

  return <figure className="a21-plot" aria-label={title} data-mode={mode}>
    <figcaption className="a21-reading">
      <div><small>{point.label}</small><strong>{format(point.value)}</strong>{point.detail&&<small>{point.detail}</small>}</div>
      {points.length > 1&&<div className="a21-chart-controls">
        <button type="button" aria-label={en?'Previous reading':'Citirea anterioară'} disabled={selected===0} onClick={()=>setPicked(selected-1)}><ChevronLeft size={17}/></button>
        <button type="button" aria-label={en?'Next reading':'Citirea următoare'} disabled={selected===points.length-1} onClick={()=>setPicked(selected+1)}><ChevronRight size={17}/></button>
      </div>}
    </figcaption>
    <div className="a21-chart-grid">
      <div className="a21-chart-axis" aria-hidden="true">{marks.map((mark,i)=><span key={i}>{format(mark)}</span>)}</div>
      <div className="a21-chart-art">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true" onPointerDown={inspect} onPointerMove={inspect}>
          <defs><linearGradient id={gradient} x1="0" x2="0" y1={top} y2={bottom} gradientUnits="userSpaceOnUse"><stop stopColor="currentColor" stopOpacity=".23"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/></linearGradient></defs>
          {marks.map((mark,i)=><path key={i} className="a21-plot-gridline" d={`M0 ${y(mark)} H${width}`} vectorEffect="non-scaling-stroke"/>)}
          <path className="a21-plot-guide" d={`M${x(selected)} ${top} V${bottom}`} vectorEffect="non-scaling-stroke"/>
          {mode==='bar'?<>
              {points.map((p,i)=><rect key={p.key} x={x(i)-barWidth/2} y={Math.min(y(p.value),y(0))} width={barWidth} height={Math.abs(y(p.value)-y(0))} rx="4" fill="currentColor" opacity={connectBars?(i===selected?.37:.2):(i===selected?1:.48)}/>)}
              {connectBars&&points.length>1&&<path className="a21-plot-trail" d={trail} vectorEffect="non-scaling-stroke"/>}
            </> : points.length>1&&<>
              <path d={`${trail} L${x(points.length-1)} ${bottom} H${x(0)} Z`} fill={`url(#${gradient})`}/>
              <path className="a21-plot-trail" d={trail} vectorEffect="non-scaling-stroke"/>
            </>}
        </svg>
        {connectBars&&points.length<=12&&points.map((p,i)=>i===selected?null:<span key={p.key} className="a21-plot-marker a21-plot-marker-muted"
          style={{left:x(i)/width*100+'%',top:y(p.value)/height*100+'%'}}/>)}
        <span className="a21-plot-marker" style={{left:x(selected)/width*100+'%',top:y(point.value)/height*100+'%'}}/>
      </div>
      <div className="a21-chart-dates" aria-hidden="true">{(connectBars&&points.length<=6?points:points.length>1?[points[0],points.at(-1)!]:points).map(p=><span key={p.key}>{p.label}</span>)}</div>
    </div>
    {points.length>1&&<input className="a21-chart-range" type="range" min="0" max={points.length-1} value={selected}
      aria-label={en?'Choose a chart reading':'Alege o citire din grafic'} aria-valuetext={point.label+' · '+format(point.value)}
      onChange={event=>setPicked(Number(event.target.value))}/>}
  </figure>;
}

const categoryColors = ['#086378','#237b91','#3d558c','#947259','#786499','#52776c'];

export function AndroidHomeBreakdown({ points, en, format }: {points: HomePoint[];en:boolean;format:(value:number)=>string}) {
  const [key,setKey]=useState<string>();
  const visible=points.filter(p=>p.value>0);
  const total=visible.reduce((sum,p)=>sum+p.value,0);
  const active=visible.find(p=>p.key===key);
  if (!total) return <p className="a21-chart-empty">{en?'No positive costs to break down.':'Nu sunt costuri pozitive de repartizat.'}</p>;
  let offset=0;
  return <div className="a21-breakdown">
    <div className="a21-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="48" stroke="var(--a21-tint)" strokeWidth="12" fill="none"/>
        {visible.map((p,i)=>{
          const length=p.value/total*100, start=offset;
          offset+=length;
          return <circle key={p.key} cx="60" cy="60" r="48" pathLength="100" fill="none" stroke={categoryColors[i%categoryColors.length]}
            strokeWidth={active?.key===p.key?16:12} opacity={active&&active.key!==p.key? .38 : 1}
            strokeDasharray={`${length} 100`} strokeDashoffset={-start} transform="rotate(-90 60 60)"/>;
        })}
      </svg>
      <div aria-live="polite"><small>{active?.label??(en?'Recorded costs':'Costuri înregistrate')}</small><strong>{format(active?.value??total).replace(/[\u00a0\u202f](?=\p{Sc}|[A-Z]{3}\b)/gu,' ')}</strong></div>
    </div>
    <ul className="a21-legend">{visible.map((p,i)=><li key={p.key}><button type="button" aria-pressed={p.key===key} onClick={()=>setKey(value=>value===p.key?undefined:p.key)}>
      <i aria-hidden="true" style={{background:categoryColors[i%categoryColors.length]}}/><span>{p.label}</span><strong>{(p.value/total).toLocaleString(en?'en-GB':'ro-RO',{style:'percent',maximumFractionDigits:1})}</strong>
    </button></li>)}</ul>
  </div>;
}
