'use client';

import { useId, useState, type PointerEvent } from 'react';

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
  onSelect?: (index: number) => void;
  selectedIndex?: number;
  referenceLabel?: string;
  compact?: boolean;
  axisTicks?: {label:string;position:number}[];
};

const width = 720;
const top = 14;
const bottom = 174;
const left = 20;
const right = 700;
const ticks = [1, .75, .5, .25, 0];

export function SignaturePlot({ points, title, format, empty, selectLabel, mode = 'line', zeroBaseline = false, onSelect, selectedIndex, referenceLabel, compact = false, axisTicks }: Props) {
  const gradient = useId();
  const [picked, setPicked] = useState<string>();
  const values = points.flatMap(point => [point.value, point.reference].filter((value): value is number => value != null));
  if (!values.length) return <p className="rg-signature-plot-empty">{empty}</p>;

  const selected = selectedIndex !== undefined ? selectedIndex : points.findIndex(point => point.key === picked);
  const last = points.findLastIndex(point => point.value !== null || point.reference != null);
  const index = selected >= 0 && selected < points.length ? selected : last;
  const item = points[index];
  const base = values.reduce((low, value) => Math.min(low, value), zeroBaseline ? 0 : Infinity);
  const peak = values.reduce((high, value) => Math.max(high, value), zeroBaseline ? 0 : -Infinity);
  const lower = base === peak && !zeroBaseline ? base - Math.max(1, Math.abs(base) * .005) : base;
  const upper = base === peak ? peak + Math.max(1, Math.abs(peak) * .005) : peak;
  const x = (i: number) => left + (right-left) * (points[i].position ?? ((i + (mode==='bar' ? .5 : 0)) / (mode==='bar' ? points.length : Math.max(1,points.length-1))));
  const y = (v: number) => bottom - (v-lower) / (upper-lower) * (bottom-top);
  const chunks: {x:number;y:number}[][] = [];
  let chunk: {x:number;y:number}[] = [];
  points.forEach((point,i) => {
    if(point.value === null) { chunk = []; return; }
    if(!chunk.length) chunks.push(chunk);
    chunk.push({x:x(i),y:y(point.value)});
  });
  const lines = chunks.map(group=> ({
    group,
    path: group.map((dot,i)=> i===0 ? `M${dot.x},${dot.y}` : mode==='step' ? `H${dot.x}V${dot.y}` : `L${dot.x},${dot.y}`).join(' ')
  }));
  function select(i:number) { setPicked(points[i].key); onSelect?.(i); }
  function pointer(event: PointerEvent<SVGSVGElement>) {
    if(event.type==='pointermove' && event.pointerType!=='mouse') return;
    const rect=event.currentTarget.getBoundingClientRect();
    const cursor=(event.clientX-rect.left)/rect.width*width;
    let low=0,high=points.length-1;
    while(low<high){
      const middle=(low+high)>>>1;
      if(x(middle)<cursor)low=middle+1;else high=middle;
    }
    const next=low>0&&Math.abs(x(low-1)-cursor)<=Math.abs(x(low)-cursor)?low-1:low;
    if(next!==index) select(next);
  }
  const landmarks = [...new Set([0, Math.floor((points.length-1)/2), points.length-1])];
  const barWidth = Math.min(42,(right-left)/points.length*.62);
  return <figure className="rg-signature-plot" data-compact={compact || undefined} aria-label={title}>
    <figcaption className="rg-signature-chart-readout">
      <span>{item.label}{item.detail && <small>{item.detail}</small>}</span>
      <strong>{item.value===null ? '—' : format(item.value)}{referenceLabel&&<small>{referenceLabel} · {item.reference==null?'—':format(item.reference)}</small>}</strong>
    </figcaption>
    <div className="rg-signature-chart-grid">
      <div className="rg-signature-chart-axis" aria-hidden="true">{ticks.map(tick=><span key={tick}>{format(lower+(upper-lower)*tick)}</span>)}</div>
      <div className="rg-signature-chart-drawing rg-chart-surface">
        <svg viewBox={`0 0 ${width} 188`} preserveAspectRatio="none" aria-hidden="true" onPointerMove={pointer} onPointerDown={pointer}>
          <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="currentColor" stopOpacity=".25"/><stop offset="1" stopColor="currentColor" stopOpacity=".025"/></linearGradient></defs>
          {ticks.map(tick=><line key={tick} x1="0" x2={width} y1={bottom-(bottom-top)*tick} y2={bottom-(bottom-top)*tick} className="rg-signature-chart-gridline" vectorEffect="non-scaling-stroke"/>)}
          <line x1={x(index)} x2={x(index)} y1={top} y2={bottom} className="rg-signature-chart-guide" vectorEffect="non-scaling-stroke"/>
          {mode==='bar' ? points.map((point,i)=><g key={point.key} opacity={i===index?1:.67}>
            {([point.value,point.reference] as const).map((value,series)=>value!=null&&<rect key={series}
              x={x(i)-barWidth/2+(referenceLabel&&series?barWidth*.55:0)} y={Math.min(y(value),y(0))}
              width={referenceLabel?barWidth*.45:barWidth} height={Math.max(1,Math.abs(y(value)-y(0)))} rx="2"
              fill={series?'var(--color-muted)':'currentColor'}/>)}
          </g>) : <>
            {lines.map(({group,path})=><g key={group[0].x+':'+group[0].y+':'+path}>
              {group.length>1&&<path d={`${path} L${group.at(-1)?.x},${bottom} L${group[0].x},${bottom} Z`} fill={`url(#${gradient})`}/>}
              <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
            </g>)}
          </>}
        </svg>
        {mode!=='bar'&&points.filter((p,i)=>p.value!==null&&(points.length<=15||i===index)).map(point=>{
          const i=points.indexOf(point);
          return <span aria-hidden="true" className="rg-signature-chart-dot" key={point.key} data-picked={i===index} data-source={point.tone}
            style={{left:x(i)/width*100+'%',top:y(point.value!)/188*100+'%'}}/>;
        })}
      </div>
      <div className="rg-signature-chart-dates" aria-hidden="true" data-positioned={!!axisTicks || undefined}>
        {axisTicks ? axisTicks.map(tick=><span key={tick.label} style={{insetInlineStart:(left+(right-left)*tick.position)/width*100+'%'}}>{tick.label}</span>)
          : landmarks.map(i=><span key={points[i].key}>{points[i].label}</span>)}
      </div>
    </div>
    {points.length>1&&<input className="rg-signature-chart-slider" type="range" min="0" max={points.length-1} value={index} aria-label={selectLabel}
      aria-valuetext={item.label+' · '+(item.value===null?empty:format(item.value))} onChange={event=>select(Number(event.target.value))}/>}
  </figure>;
}

export function SignatureDonut({ segments, label, total }:{
  segments: {key:string;color:string;amount:number}[];label:string;total:string;
}) {
  const values=segments.filter(segment=>segment.amount>0);
  const sum=values.reduce((n,segment)=>n+segment.amount,0);
  let offset=0;
  return <div className="rg-signature-ring">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="51" fill="none" stroke="var(--color-border)" strokeWidth="12"/>
      {values.map(segment=>{
        const start=offset,share=segment.amount/sum*100;
        offset+=share;
        return <circle key={segment.key} cx="60" cy="60" r="51" pathLength="100" fill="none" stroke={segment.color} strokeWidth="12"
          strokeDasharray={`${share} 100`} strokeDashoffset={-start} transform="rotate(-90 60 60)"/>;
      })}
    </svg>
    <div><span>{label}</span><strong>{total}</strong></div>
  </div>;
}
