'use client';

import { useId, useRef, useState, type PointerEvent } from 'react';
import {ChevronLeft, ChevronRight, Table2} from 'lucide-react';
import {useApplicationLanguage} from '../application-locale';

type PlotPoint = {
  key: string;
  label: string;
  value: number | null;
  reference?: number | null;
  position?: number;
  detail?: string;
  tone?: 'manual' | 'gps';
};

type Props = {
  points: PlotPoint[];
  title: string;
  format: (value: number) => string;
  empty: string;
  selectLabel: string;
  mode?: 'line' | 'step' | 'bar';
  zeroBaseline?: boolean;
  roundedAxis?: boolean;
  onSelect?: (index: number) => void;
  selectedIndex?: number;
  referenceLabel?: string;
  compact?: boolean;
  accent?: 'distance' | 'cost' | 'fuel' | 'operations';
  axisTicks?: {label:string;position:number}[];
};

const width = 720;
const top = 14;
const bottom = 174;
const left = 20;
const right = 700;
const ticks = [1, .75, .5, .25, 0];

export function SignaturePlot({ points, title, format, empty, selectLabel, mode = 'line', zeroBaseline = false, roundedAxis = false, onSelect, selectedIndex, referenceLabel, compact = false, axisTicks, accent }: Props) {
  const gradient = useId();
  const en=useApplicationLanguage()==='en';
  const [valuesOpen,setValuesOpen]=useState(false);
  const valuesId=useId();
  const [picked, setPicked] = useState<string>();
  const [inspecting, setInspecting] = useState(false);
  const drag = useRef<number | null>(null);
  const values = points.flatMap(point => [point.value, point.reference].filter((value): value is number => value != null && Number.isFinite(value)));
  if (!values.length) return <p className="rg-signature-plot-empty">{empty}</p>;

  const selected = selectedIndex !== undefined ? selectedIndex : points.findIndex(point => point.key === picked);
  const last = points.findLastIndex(point => Number.isFinite(point.value) || Number.isFinite(point.reference));
  const index = selected >= 0 && selected < points.length ? selected : last;
  const item = points[index];
  const startsAtZero=zeroBaseline||mode==='bar';
  const base = values.reduce((low, value) => Math.min(low, value), startsAtZero ? 0 : Infinity);
  const peak = values.reduce((high, value) => Math.max(high, value), startsAtZero ? 0 : -Infinity);
  const lower = base === peak && !startsAtZero ? base - Math.max(1, Math.abs(base) * .005) : base;
  const roughStep=peak/4;
  const scale=roughStep>0?10**Math.floor(Math.log10(roughStep)):1;
  const step=[1,2,2.5,5,10].find(value=>value*scale>=roughStep)!*scale;
  const upper = roundedAxis&&base===0&&peak>0 ? step*4 : base === peak ? peak + Math.max(1, Math.abs(peak) * .005) : peak;
  const x = (i: number) => left + (right-left) * (points[i].position ?? (points.length===1 ? .5 : (i + (mode==='bar' ? .5 : 0)) / (mode==='bar' ? points.length : points.length-1)));
  const y = (v: number) => bottom - (v-lower) / (upper-lower) * (bottom-top);
  const paths = (series: 'value'|'reference') => {
    const groups: {x:number;y:number}[][] = [];
    let line: {x:number;y:number}[] = [];
    points.forEach((point,i) => {
      const value=point[series];
      if(value == null || !Number.isFinite(value)) {line=[];return;}
      if(!line.length)groups.push(line);
      line.push({x:x(i),y:y(value)});
    });
    return groups.map(group=>({
      group,
      path:group.map((dot,i)=>i===0?`M${dot.x},${dot.y}`:mode==='step'?`H${dot.x}V${dot.y}`:`L${dot.x},${dot.y}`).join(' ')
    }));
  };
  const lines=paths('value');
  const references=mode==='bar'?[]:paths('reference');
  function select(i: number) {
    setPicked(points[i].key);
    onSelect?.(i);
  }
  function pointer(event: PointerEvent<SVGSVGElement>) {
    if (event.type==='pointerdown') {
      drag.current=event.pointerId;
      if (event.pointerType!=='mouse') event.currentTarget.setPointerCapture?.(event.pointerId);
    } else if (event.pointerType!=='mouse' && drag.current!==event.pointerId) return;
    if (!inspecting) setInspecting(true);
    const rect=event.currentTarget.getBoundingClientRect();
    const cursor=(event.clientX-rect.left)/rect.width*width;
    let low=0,high=points.length-1;
    while(low<high){
      const middle=(low+high)>>>1;
      if(x(middle)<cursor)low=middle+1;else high=middle;
    }
    // Pointer selection follows the rendered geometry, including irregular dates.
    const next=low>0&&Math.abs(x(low-1)-cursor)<=Math.abs(x(low)-cursor)?low-1:low;
    if(next!==index) select(next);
  }
  function stopPointer() { drag.current=null; setInspecting(false); }
  const pickedValue=item.value!=null&&Number.isFinite(item.value)?format(item.value):'—';
  const referenceValue=item.reference!=null&&Number.isFinite(item.reference)?format(item.reference):'—';
  const difference=item.value!=null&&item.reference!=null&&Number.isFinite(item.value-item.reference)?item.value-item.reference:null;
  const landmarks = [...new Set([0, Math.floor((points.length-1)/2), points.length-1])];
  const barWidth = Math.min(56,(right-left)/points.length*.62);
  return <figure className="rg-signature-plot" data-compact={compact || undefined} data-mode={mode} data-accent={accent} aria-label={title}>
    <figcaption className="rg-signature-chart-readout">
      <div className="rg-chart-reading" aria-live={inspecting?undefined:"polite"}>
        <span>{item.label}</span>
        <strong>{pickedValue}</strong>
        {item.detail && <small>{item.detail}</small>}
      </div>
      {referenceLabel&&<div className="rg-chart-comparison">
        <span><i aria-hidden="true"/>{referenceLabel}</span>
        <strong>{referenceValue}</strong>
        {difference!=null&&difference!==0&&<small className="rg-chart-difference" aria-label="Δ">{difference>0?'+':'−'}{format(Math.abs(difference))}</small>}
      </div>}
    </figcaption>
    <div className="rg-signature-chart-grid">
      <div className="rg-signature-chart-axis" aria-hidden="true">{ticks.map(tick=><span key={tick}>{format(lower+(upper-lower)*tick)}</span>)}</div>
      <div className="rg-signature-chart-drawing rg-chart-surface">
        {inspecting && <div aria-hidden="true" className="rg-chart-tooltip" style={{insetInlineStart:`clamp(min(70px, 50%), ${x(index)/width*100}%, max(calc(100% - 70px), 50%))`}}>
          <span>{item.label}</span><b>{pickedValue}</b>
          {referenceLabel&&<small>{referenceLabel} · {referenceValue}</small>}
        </div>}
        <svg viewBox={`0 0 ${width} 188`} preserveAspectRatio="none" aria-hidden="true" onPointerMove={pointer} onPointerDown={pointer} onPointerUp={stopPointer} onPointerCancel={stopPointer} onPointerLeave={stopPointer}>
          <defs><linearGradient id={gradient} x1="0" x2="0" y1={top} y2={bottom} gradientUnits="userSpaceOnUse"><stop stopColor="currentColor" stopOpacity=".25"/><stop offset="1" stopColor="currentColor" stopOpacity=".025"/></linearGradient>
            <linearGradient id={gradient+'-bar'} x1="0" x2="0" y1="0" y2="1"><stop stopColor="currentColor"/><stop offset="1" stopColor="currentColor" stopOpacity=".64"/></linearGradient>
          </defs>
          {ticks.map(tick=><line key={tick} x1="0" x2={width} y1={bottom-(bottom-top)*tick} y2={bottom-(bottom-top)*tick} className="rg-signature-chart-gridline" vectorEffect="non-scaling-stroke"/>)}
          <line x1={x(index)} x2={x(index)} y1={top} y2={bottom} className="rg-signature-chart-guide" vectorEffect="non-scaling-stroke"/>
          {mode==='bar' ? points.map((point,i)=><g key={point.key} className="rg-chart-series-item" data-active={i===index} opacity={i===index?1:.67}>
            {([point.value,point.reference] as const).map((value,series)=>value!=null&&Number.isFinite(value)&&<rect key={series}
              x={x(i)-barWidth/2+(referenceLabel&&series?barWidth*.55:0)} y={Math.min(y(value),y(0))}
              width={referenceLabel?barWidth*.45:barWidth} height={Math.abs(y(value)-y(0))} rx="2"
              fill={series?'var(--color-muted)':`url(#${gradient}-bar)`}/>)}
          </g>) : <>
            {references.map(({path})=><path key={path} d={path} fill="none" stroke="var(--color-muted)" strokeDasharray="4 5" strokeWidth="1.75" vectorEffect="non-scaling-stroke"/>)}
            {lines.map(({group,path})=><g key={group[0].x+':'+group[0].y+':'+path}>
              {group.length>1&&<path d={`${path} L${group.at(-1)?.x},${bottom} L${group[0].x},${bottom} Z`} fill={`url(#${gradient})`}/>}
              <path className="rg-chart-line" d={path} fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
            </g>)}
          </>}
        </svg>
        {mode!=='bar'&&points.filter((p,i)=>Number.isFinite(p.value)&&(points.length<=15||i===index)).map(point=>{
          const i=points.indexOf(point);
          return <span aria-hidden="true" className="rg-signature-chart-dot" key={point.key} data-picked={i===index} data-source={point.tone}
            style={{left:x(i)/width*100+'%',top:y(point.value!)/188*100+'%'}}/>;
        })}
      </div>
      <div className="rg-signature-chart-dates" aria-hidden="true" data-positioned={!!axisTicks || undefined}>
        {axisTicks ? axisTicks.map(tick=><span key={tick.label+tick.position} style={{insetInlineStart:(left+(right-left)*tick.position)/width*100+'%'}}>{tick.label}</span>)
          : landmarks.map(i=><span key={points[i].key}>{points[i].label}</span>)}
      </div>
    </div>
    {(points.length>1||!compact)&&<div className="rg-chart-controls">
      {points.length>1&&<>
      <button type="button" disabled={index<=0} onClick={()=>select(index-1)} aria-label={en?'Previous point':'Punctul anterior'}><ChevronLeft size={17}/></button>
      <input className="rg-signature-chart-slider" type="range" min="0" max={points.length-1} value={index} aria-label={selectLabel}
        onFocus={()=>setInspecting(true)} onBlur={stopPointer} aria-valuetext={[item.label,pickedValue==='—'?empty:pickedValue,referenceLabel&&referenceLabel+' '+referenceValue].filter(Boolean).join(' · ')} onChange={event=>select(Number(event.target.value))}/>
      <button type="button" disabled={index>=points.length-1} onClick={()=>select(index+1)} aria-label={en?'Next point':'Punctul următor'}><ChevronRight size={17}/></button>
      </>}
      {!compact&&<button type="button" aria-expanded={valuesOpen} aria-controls={valuesId} className="rg-chart-values-trigger" onClick={()=>setValuesOpen(!valuesOpen)}>
        <Table2 size={16}/> <span>{en?'Data':'Date'}</span>
      </button>}
    </div>}
    {!compact&&<div id={valuesId} className="rg-chart-values" hidden={!valuesOpen}>
      <table>
        <caption>{title}</caption>
        <thead><tr><th scope="col">{en?'Label':'Etichetă'}</th><th scope="col">{en?'Value':'Valoare'}</th>{referenceLabel&&<th scope="col">{referenceLabel}</th>}</tr></thead>
        <tbody>{valuesOpen&&points.map(point=><tr key={point.key}>
          <th scope="row">{point.label}</th><td>{point.value!=null&&Number.isFinite(point.value)?format(point.value):'—'}</td>
          {referenceLabel&&<td>{point.reference!=null&&Number.isFinite(point.reference)?format(point.reference):'—'}</td>}
        </tr>)}</tbody>
      </table>
    </div>}
  </figure>;
}

export function SignatureDonut({ segments, label, total, format }:{
  segments: {key:string;label?:string;color:string;amount:number}[];label:string;total:string;format?:(amount:number)=>string;
}) {
  const [active,setActive]=useState<string>();
  const values=segments.filter(segment=>Number.isFinite(segment.amount)&&segment.amount>0);
  const selected=values.find(segment=>segment.key===active);
  const sum=values.reduce((n,segment)=>n+segment.amount,0);
  let offset=0;
  return <div className="rg-signature-ring">
    <svg viewBox="0 0 120 120" role="group" data-selected={!!selected || undefined} aria-label={label}>
      <circle cx="60" cy="60" r="51" fill="none" stroke="var(--color-border)" strokeWidth="12"/>
      {values.map(segment=>{
        const start=offset,share=segment.amount/sum*100;
        offset+=share;
        return <circle key={segment.key} className="rg-chart-slice" tabIndex={0} role="button" aria-pressed={selected?.key===segment.key} aria-label={(segment.label??segment.key)+' · '+(format?.(segment.amount)??Math.round(share)+'%')} onClick={()=>setActive(key=>key===segment.key?undefined:segment.key)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setActive(key=>key===segment.key?undefined:segment.key);}}} cx="60" cy="60" r="51" pathLength="100" fill="none" stroke={segment.color} strokeWidth="12"
          strokeDasharray={`${Math.max(0,share-(values.length>1?Math.min(.9,share*.24):0))} 100`} strokeDashoffset={-start} transform="rotate(-90 60 60)"/>;
      })}
    </svg>
    <div aria-live="polite"><span>{selected?.label??selected?.key??label}</span><strong>{(selected?format?.(selected.amount)??Math.round(selected.amount/sum*100)+'%':total).replace(/[\u00a0\u202f](?=\p{Sc}|[A-Z]{3}\b)/gu,' ')}</strong></div>
  </div>;
}
