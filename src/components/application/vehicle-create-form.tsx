'use client';

import {CarFront,FileCheck,Settings2} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { canonicalVehicleMake, localVehicleMakes, localVehicleModels, mergeVehicleNames, vehicleMakeAliases } from '@/lib/vehicle-catalog-local';
import { SearchSuggestions } from '../search-suggestions';
import { vehicleDocumentCategories } from '@/lib/validation';
import { FilterSelect } from '../filter-select';
import { PremiumDateInput } from '../premium-date-input';
import { SignatureActions, SignatureGroup, SignatureFold } from '../signature-form';
import { useApplicationLanguage } from '../application-locale';

type VehicleFields = {
  id?: string;
  brand: string; model: string; plate: string; vin: string | null; year: number;
  odometer: number; fuel: string; capacity: number | null; engine: string | null;
  generation?: string | null; transmission?: string | null; powerKw?: number | null;
  purchasedAt: string | null; notes: string | null;
};

function useCatalog(query: string) {
  const [result, setResult] = useState<{ query: string; items: string[]; loading: boolean; filteredByYear?: boolean }>({ query: '', items: [], loading: false });
  useEffect(() => {
    if (!query) { setResult({ query, items: [], loading: false }); return; }
    const controller = new AbortController();
    setResult({ query, items: [], loading: true });
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/v1/vehicles/catalog?type=' + query, { signal: controller.signal });
        if (!response.ok) throw new Error('Catalogue unavailable');
        const { items, filteredByYear } = await response.json();
        if (!controller.signal.aborted) setResult({ query, items: Array.isArray(items) ? items : [], loading: false, filteredByYear: filteredByYear === true });
      } catch {
        if (!controller.signal.aborted) setResult({ query, items: [], loading: false });
      }
    }, 450);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);
  return result.query === query ? result : { items: [], loading: Boolean(query), filteredByYear: false };
}

export function VehicleForm({ vehicle, vehicles, busy, error, onDirty, onCancel, onSave }: {
  vehicle?: VehicleFields;
  vehicles: ReadonlyArray<Pick<VehicleFields, 'id' | 'brand' | 'vin'>>;
  busy: boolean;
  error: string;
  onDirty: () => void;
  onCancel: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  const en = useApplicationLanguage() === 'en';
  const body = useRef<HTMLDivElement>(null);
  const t = (ro: string, english: string) => en ? english : ro;
  const [make, setMake] = useState(vehicle?.brand ?? '');
  const [model, setModel] = useState(vehicle?.model ?? '');
  const [year, setYear] = useState(String(vehicle?.year ?? new Date().getFullYear()));
  const [engine, setEngine] = useState(vehicle?.engine ?? '');
  const [vin, setVin] = useState(vehicle?.vin ?? '');
  const normalizedVin = vin.trim().toUpperCase();
  const duplicateVin = normalizedVin !== '' && vehicles.some(other => other.id !== vehicle?.id && other.vin?.trim().toUpperCase() === normalizedVin);
  const catalogMake = canonicalVehicleMake(make);
  const catalogYear = /^\d{4}$/.test(year) && Number(year) >= 1995 && Number(year) <= new Date().getFullYear() + 1 ? year : '';
  const makes = useCatalog('makes');
  const models = useCatalog(catalogMake.length >= 2 ? 'models&make=' + encodeURIComponent(catalogMake) + (catalogYear ? '&year=' + catalogYear : '') : '');
  const engines = useCatalog(catalogMake && model.trim() && /^\d{4}$/.test(year) && Number(year) >= 1984
    ? 'engines&make=' + encodeURIComponent(catalogMake) + '&model=' + encodeURIComponent(model.trim()) + '&year=' + year : '');
  const brands = mergeVehicleNames(localVehicleMakes, vehicles.map(other => canonicalVehicleMake(other.brand)), makes.items.map(canonicalVehicleMake));
  const modelOptions = models.filteredByYear ? models.items : mergeVehicleNames(models.items, localVehicleModels(catalogMake));

  return <form className="sf-form" aria-busy={busy} onSubmit={async event => {
    event.preventDefault();
    if (busy || duplicateVin) return;
    await onSave(event);
    body.current?.scrollTo({ top: 0 });
  }} onChange={onDirty} onInvalid={event => {
    const details = (event.target as HTMLElement).closest('details');
    if (details) details.open = true;
  }}>
    <div className="sf-body" ref={body} inert={busy}>
      <div className="sf-vehicle-content">
        {error && <p className="sf-error" role="alert">{en && error.includes('acest VIN') ? 'A vehicle with this VIN already exists in your account.' : en && error.includes('acest număr') ? 'A vehicle with this registration plate already exists in your account.' : error}</p>}
        <div className="sf2-identity"><span className="sf-category-icon"><CarFront size={22}/></span><div className="sf2-identity-copy"><h3>{[make,model].filter(Boolean).join(' ')||t('Vehicul nou','New vehicle')}</h3>{vehicle?.plate&&<p><code>{vehicle.plate}</code></p>}</div></div>
        <SignatureGroup icon={CarFront} title={t('Identitate și utilizare','Vehicle identity and usage')}>
        <div className="form-grid">
          <label>{t('Marcă', 'Make')}<SearchSuggestions name="brand" required maxLength={75} items={brands} aliases={vehicleMakeAliases}
            placeholder={t('Tastează sau alege', 'Type or choose')} value={make} onValue={setMake} onPick={onDirty} loading={makes.loading}/></label>
          <label>{t('Model', 'Model')}<SearchSuggestions name="model" required maxLength={75} items={modelOptions}
            placeholder={t('Tastează sau alege', 'Type or choose')} value={model} onValue={setModel} onPick={onDirty} loading={models.loading}/></label>
          <label>{t('An', 'Year')}<input name="year" type="number" inputMode="numeric" required min={1886} max={new Date().getFullYear()+1} value={year} onChange={event=>setYear(event.target.value)} /></label>
          <label>{t('Număr de înmatriculare', 'Registration plate')}<input name="plate" required minLength={2} maxLength={20} defaultValue={vehicle?.plate} /></label>
          <p className="full micro" role="status">{models.loading || makes.loading ? t('Se încarcă sugestiile…', 'Loading suggestions…')
            : t('Poți introduce manual orice marcă sau model care lipsește.', 'You can enter any missing make or model manually.')}</p>
          <h3 className="sf-group-title">{t('Date tehnice și kilometraj', 'Technical details and mileage')}</h3>
          <label>{t('Kilometraj actual · km', 'Current odometer · km')}<input name="odometer" type="number" inputMode="numeric" required min={0} max={10000000} defaultValue={vehicle?.odometer ?? 0} /></label>
          <label>{t('Combustibil', 'Fuel')}<FilterSelect name="fuel" defaultValue={vehicle?.fuel || 'Benzină'}>
            {(['Benzină', 'Diesel', 'Hibrid', 'Electric', 'GPL', 'Altul'] as const).map((fuel, index) => <option key={fuel} value={fuel}>{en ? ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'LPG', 'Other'][index] : fuel}</option>)}
          </FilterSelect></label>
        </div>
        </SignatureGroup>
        <SignatureFold icon={Settings2} title={t('Identificare și observații','Identification and notes')} summary={vehicle?.engine||vehicle?.vin||undefined}>
          <div className="form-grid">
            <label>VIN<input name="vin" maxLength={17} pattern="[A-HJ-NPR-Za-hj-npr-z0-9]{17}" title={t('17 caractere, fără I, O sau Q', '17 characters, excluding I, O and Q')} autoCapitalize="characters" spellCheck={false} aria-invalid={duplicateVin || undefined}
               value={vin} onChange={event=>setVin(event.target.value)} />
              {duplicateVin && <small role="alert">{t('Acest VIN există deja în cont.', 'This VIN is already in your account.')}</small>}
            </label>
            <label>{t('Motorizare', 'Engine')}<SearchSuggestions name="engine" value={engine} onValue={setEngine} onPick={onDirty} items={engines.items} loading={engines.loading} maxLength={250} />
              <small>{engines.loading ? t('Se caută motorizări…','Looking up powertrains…') : t('Sugestii unde există date pentru model și an. Poți scrie motorizarea manual.', 'Suggestions where model and year data exist. You can enter a powertrain manually.')}</small>
            </label>
            <label>{t('Capacitate · cm³', 'Displacement · cm³')}<input name="capacity" type="number" inputMode="numeric" min={0} max={30000} defaultValue={vehicle?.capacity ?? ''} /></label>
            <label>{t('Generație', 'Generation')}<input name="generation" maxLength={250} defaultValue={vehicle?.generation ?? ''} /></label>
            <label>{t('Transmisie', 'Transmission')}<FilterSelect name="transmission" defaultValue={vehicle?.transmission ?? ''}>
              <option value="">{t('Nespecificată', 'Not specified')}</option>
              {([
                ['manual','Manuală','Manual'], ['automatic','Automată','Automatic'], ['semi-automatic','Semiautomată','Semi-automatic'],
                ['cvt','CVT','CVT'], ['other','Alta','Other'],
              ] as const).map(([id,ro,english])=><option key={id} value={id}>{t(ro,english)}</option>)}
            </FilterSelect></label>
            <label>{t('Putere · kW','Power · kW')}<input name="powerKw" type="number" inputMode="numeric" min={1} max={5000} defaultValue={vehicle?.powerKw ?? ''} /></label>
            <label>{t('Data achiziției', 'Purchase date')}<PremiumDateInput name="purchasedAt" defaultValue={vehicle?.purchasedAt ?? ''} /></label>
            <label className="full">{t('Observații', 'Notes')}<textarea name="notes" maxLength={4000} defaultValue={vehicle?.notes ?? ''} /></label>
          </div>
        </SignatureFold>
        {!vehicle && <SignatureFold icon={FileCheck} title={t('Expirarea documentelor','Document expiry')}>
          <div className="form-grid">
            {vehicleDocumentCategories.map(category => <label key={category}>{category}<PremiumDateInput name={'document-'+category} /></label>)}
          </div>
        </SignatureFold>}
      </div>
    </div>
    <SignatureActions onCancel={onCancel} busy={busy} disabled={duplicateVin} label={vehicle ? t('Salvează modificările', 'Save changes') : t('Salvează vehiculul', 'Save vehicle')} />
  </form>;
}
