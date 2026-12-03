'use client';

import dynamic from 'next/dynamic';
import { Clock3, Gauge, Route } from 'lucide-react';
import { useApplicationLocale } from './application-locale';
import { SignaturePlot } from './application/signature-plot';
import MapStage from './map-stage';
import { driveDuration } from '@/lib/drive-display';
import type { GPSFix } from '@/lib/gps-tracking';

const RoadMap = dynamic(() => import('./road-map'), { ssr: false });

export default function DriveTripReview({ meters, seconds, startedAt, endedAt, maximum, points, vehicle, map = false, timezone }: {
  meters: number;
  seconds: number;
  startedAt: number;
  endedAt: number | null;
  maximum?: number | null;
  points?: GPSFix[];
  vehicle?: string;
  map?: boolean;
  timezone?: string;
}) {
  const locale = useApplicationLocale();
  const en = locale.startsWith('en');
  const t = (ro: string, english: string) => en ? english : ro;
  const number = (value: number, precision = 0) => value.toLocaleString(locale, { maximumFractionDigits: precision });
  const hour = (value: number) => new Date(value).toLocaleTimeString(locale, {hour: '2-digit', minute: '2-digit', timeZone: timezone});
  const total = endedAt !== null ? Math.max(seconds, Math.floor((endedAt - startedAt) / 1000)) : null;
  const samples = (points ?? []).filter(fix => fix.speed != null && Number.isFinite(fix.speed) && fix.speed >= 0 && fix.speed <= 55);
  const visibleSamples = samples.filter((_,index)=>index % Math.max(1,Math.ceil(samples.length/80)) === 0 || index === samples.length - 1);
  const sampledMaximum = samples.length ? Math.max(...samples.map(fix => fix.speed! * 3.6)) : null;
  const peak = maximum ?? sampledMaximum;
  const metrics = [
    {key: 'distance', icon: Route, label: t('Distanță', 'Distance'), value: number(meters / 1000, 2) + ' km'},
    {key: 'time', icon: Clock3, label: t('Durată totală', 'Total duration'), value: total === null ? '—' : driveDuration(total)},
    {key: 'active', icon: Clock3, label: t('Înregistrare activă', 'Active recording'), value: driveDuration(seconds)},
    {key: 'pause', icon: Clock3, label: t('Pauze de înregistrare', 'Recording pauses'), value: total === null ? '—' : driveDuration(total - seconds)},
    {key: 'average', icon: Gauge, label: t('Viteză medie', 'Average speed'), value: seconds > 0 && meters > 0 ? number(meters / seconds * 3.6, 1) + ' km/h' : '—'},
    {key: 'maximum', icon: Gauge, label: t('Viteză maximă', 'Top speed'), value: peak === null ? '—' : number(peak, 1) + ' km/h'},
  ];
  return <section className="rg-trip-review-metrics" aria-label={t('Datele sesiunii','Session details')}>
    <header>
      {vehicle && <strong data-user-content>{vehicle}</strong>}
      <span>{t('Plecare', 'Start')} {hour(startedAt)}{endedAt !== null && <> · {t('Sosire', 'End')} {hour(endedAt)}</>}</span>
    </header>
    <dl>{metrics.map(({key, icon: Icon, label, value}) => <div key={key}><dt><Icon size={16} aria-hidden="true"/>{label}</dt><dd>{value}</dd></div>)}</dl>
    {map && points && points.length > 1 && <div className="rg-trip-review-map">
      <MapStage title={t('Traseu înregistrat', 'Recorded route')} english={en}>
        <RoadMap points={points} history active={false} english={en}/>
      </MapStage>
    </div>}
    {samples.length > 1 && <SignaturePlot compact
      title={t('Viteze GPS înregistrate','Recorded GPS speeds')}
      format={speed => number(speed, 1) + ' km/h'}
      empty={t('Sunt necesare cel puțin două citiri de viteză GPS.', 'At least two GPS speed readings are required.')}
      selectLabel={t('Alege citirea de viteză', 'Select a speed reading')}
      mode="bar" zeroBaseline
      points={visibleSamples.map((sample, index) => ({key: String(index), label: hour(sample.timestamp), value: sample.speed! * 3.6}))}/>}
  </section>;
}
