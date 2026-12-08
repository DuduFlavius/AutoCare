'use client';

import {useState} from 'react';
import {BatteryCharging} from 'lucide-react';
import {localDate} from '@/lib/config';
import {isPlannedService} from '@/lib/planned-service';
import {CarSelect, ToolPanel, type SignatureData, type Translate} from './signature27-tools';

export function BatteryMonitorQa({data, onRecord, t, vehicleId}: {
  vehicleId?: string; data: SignatureData; t: Translate; onRecord: (record: SignatureData['records'][number]) => void;
}) {
  const [selected, setVehicle] = useState('');
  const vehicle = vehicleId ?? selected;
  const today = localDate(new Date(), data.profile?.timezone ?? 'Europe/Bucharest');
  const currentVehicle = data.vehicles.some(car => car.id === vehicle && !car.archived);
  const history = data.records.filter(record => record.vehicleId === vehicle && record.kind === 'service' &&
    !record.cancelled && record.date && record.date <= today && !isPlannedService(record, today) &&
    /\b(baterie|battery|acumulator)\b/i.test(record.category + ' ' + record.title))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return <ToolPanel id="signature28-battery" icon={<BatteryCharging size={20}/>} title="Battery Monitor">
    {!vehicleId && <CarSelect cars={data.vehicles} value={currentVehicle ? vehicle : ''} change={setVehicle} t={t}/>}
    <p>{t('Istoricul intervențiilor înregistrate pentru baterie.', 'Recorded battery maintenance and replacements.')}</p>
    {currentVehicle && (history.length ? <ul className="ac-driver-list">{history.map(record => <li key={record.id}>
      <button type="button" className="button" onClick={() => onRecord(record)}>{record.title}</button>
      <time dateTime={record.date ?? undefined}>{record.date}</time>
    </li>)}</ul> : <p>{t('Nu există intervenții înregistrate.', 'No battery work has been recorded.')}</p>)}
  </ToolPanel>;
}
