'use client';

import { passportEnabled, passportExtended } from '@/lib/premium-release-flags';
import {FilterSelect} from '@/components/filter-select';

import { useEffect, useState } from 'react';
import { documentDownloadError, downloadDocument } from '@/lib/document-download-client';
import { parseServiceDetails } from '@/lib/service-details';
import type { dashboard } from '@/lib/service';
type Data = Awaited<ReturnType<typeof dashboard>>;
type LinkRow = {
  id: string;
  expiresAt: string;
  revoked: boolean;
  vehicle?: string;
  recordCount?: number;
};
export default function PremiumCareTools({
  data,
  language,
  money,
  preview,
  onRecord,
  initialVehicleId,
  display = 'both',
}: {
  data: Data;
  language: 'ro' | 'en';
  money: (bani: number) => string;
  preview: boolean;
  initialVehicleId?:string;
  display?:'both'|'budgets'|'share';
  onRecord?: (record: Data['records'][number]) => void;
}) {
  const showShare=display!=='budgets';
  const shareFields = passportExtended();
  const passport = passportEnabled();
  const en = language === 'en',
    cars = data.vehicles.filter((v) => !v.archived),
    [vehicle, setVehicle] = useState(cars.find(car => car.id === initialVehicleId)?.id ?? cars[0]?.id ?? ''),
    [ids, setIds] = useState<string[]>([]),
    [days, setDays] = useState(1),
    [files, setFiles] = useState(false),
    [costs, setCosts] = useState(false),
    [shareDate,setShareDate] = useState(true),
    [shareMileage,setShareMileage] = useState(true),
    [plate, setPlate] = useState(false),
    [qr, setQr] = useState(''),
    [links, setLinks] = useState<LinkRow[]>([]),
    [url, setUrl] = useState(''),
    [createdId, setCreatedId] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const records = data.records.filter((r) => r.vehicleId === vehicle && !r.cancelled),
    budgets = data.records.filter(
      (r) =>
        !r.cancelled &&
        cars.some((v) => v.id === r.vehicleId) &&
        parseServiceDetails(r.parts || '').budgetEstimat !== undefined,
    );
  useEffect(() => {
    if (preview || !showShare) return;
    let cancelled = false;
    fetch('/api/v1/mechanic-shares', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error(en?'Could not load sharing links.':'Nu se pot încărca linkurile.');
        return r.json();
      })
      .then((rows) => {
        if (!cancelled) setLinks(rows);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [preview, showShare, en]);
  async function request(path: string, method: string, body?: unknown) {
    if (preview)
      throw Error(
        en ? 'Available in your signed-in account.' : 'Disponibil în contul autentificat.',
      );
    const res = await fetch('/api/v1/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-AutoCare-Account':data.profile.userId },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await res.json();
    if (!res.ok) throw Error(result.error || 'Operațiunea nu a reușit.');
    return result;
  }
  useEffect(()=>{
    if(!passport||!url){setQr('');return;}
    let active=true;
    void import('qrcode').then(module=>module.toDataURL(url,{width:240,margin:4,errorCorrectionLevel:'M'}))
      .then(value=>{if(active)setQr(value);})
      .catch(()=>{if(active)setQr('');});
    return ()=>{active=false;};
  },[passport,url]);
  async function savePassport() {
    if(!vehicle||preview||busy)return;
    const params=new URLSearchParams({vehicleId:vehicle,format:'pdf',report:'annual',vehicleScope:'active',archived:'active',language});
    setBusy(true);setError('');
    try { await downloadDocument('/api/v1/export?'+params,'autocare-pasaport.pdf','application/pdf'); }
    catch(cause){setError(documentDownloadError(cause,en));}
    finally{setBusy(false);}
  }
  return (
    <div className="stack" data-workspace-ui>
      {display!=='share' && <section className="card" id="premium-budgets" style={{ scrollMarginTop: 90 }}>
        <h3>{en ? 'Maintenance budgets' : 'Bugetele lucrărilor'}</h3>
        <p>
          {en
            ? 'Estimates are separate from actual expenses. Add a budget when creating or editing maintenance.'
            : 'Estimările sunt separate de cheltuielile reale. Adaugă bugetul la crearea sau editarea unei intervenții.'}
        </p>
        {budgets.length ? (
          budgets.map((r) => {
            const budget = Math.round(
                Number(parseServiceDetails(r.parts || '').budgetEstimat) * 100,
              ),
              delta = r.amountBani - budget;
            return (
              <article className="card" key={r.id} style={{ marginTop: 12, padding: 16 }}>
                <strong data-user-content>{r.title}</strong>
                <p>
                  {en ? 'Budget' : 'Buget'}: {money(budget)} · {en ? 'Actual' : 'Real'}:{' '}
                  {r.amountKnown ? money(r.amountBani) : '—'}
                </p>
                <p>
                  {r.amountKnown
                    ? (delta > 0
                        ? en
                          ? 'Over budget: '
                          : 'Peste buget: '
                        : en
                          ? 'Under budget: '
                          : 'Sub buget: ') + money(Math.abs(delta))
                    : en
                      ? 'Waiting for the actual cost.'
                      : 'Așteaptă costul real.'}
                </p>
                {onRecord && (
                  <button type="button" onClick={() => onRecord(r)}>
                    {en ? 'Edit budget and cost' : 'Editează bugetul și costul'}
                  </button>
                )}
              </article>
            );
          })
        ) : (
          <p>{en ? 'No estimates saved yet.' : 'Nu ai bugete estimate salvate încă.'}</p>
        )}
      </section>}
      {showShare && <section className={display==='share'?'ac-passport-sharing':'card'} id="premium-mechanic-folder" style={{ scrollMarginTop: 90 }}>
        <h3>{display==='share' ? en?'Secure sharing':'Distribuire securizată' : passport ? en ? 'Digital vehicle passport' : 'Pașaport digital auto' : en ? 'Temporary mechanic folder' : 'Dosar temporar pentru mecanic'}</h3>
        {passport && display==='both' && <button type="button" disabled={!vehicle||preview||busy} onClick={()=>void savePassport()}>
          {en ? 'Download your vehicle dossier' : 'Descarcă dosarul vehiculului'}
        </button>}
        <p>
          {en
            ? 'Anyone with the link can read only your selected records until expiry. You can revoke access at any time. Notes, VIN and account details are never included.'
            : 'Oricine are linkul poate citi doar înregistrările selectate, până la expirare. Poți revoca accesul oricând. Notițele, VIN-ul și datele contului nu sunt incluse.'}
        </p>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError('');
            setUrl('');
            try {
              const out = await request('mechanic-shares', 'POST', {
                vehicleId: vehicle,
                recordIds: ids,
                days,
                includeFiles: files,
                includeCosts: costs,
                ...(passport && {includePlate:plate}),
                ...(shareFields && {includeDate:shareDate,includeMileage:shareMileage}),
              });
              setUrl(window.location.origin + '/dosar/' + out.token);
              setCreatedId(out.id);
              setLinks((old) => [
                {
                  id: out.id,
                  expiresAt: out.expiresAt,
                  revoked: false,
                  vehicle: cars.filter(v=>v.id===vehicle).map(v=>[v.brand,v.model,...(plate?[v.plate]:[])].join(' · '))[0],
                  recordCount: ids.length,
                },
                ...old,
              ]);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {display==='both' && <label>
            {en ? 'Vehicle' : 'Mașină'}
            <FilterSelect
              value={vehicle}
              onChange={(e) => {
                setVehicle(e.target.value);
                setIds([]);
              }}
            >
              {cars.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.brand} {v.model} · {v.plate}
                </option>
              ))}
            </FilterSelect>
          </label>}
          <fieldset
            style={{
              maxHeight: 300,
              overflow: 'auto',
              border: '1px solid #dce6f2',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <legend>
              {en ? 'Choose records (maximum 100)' : 'Alege înregistrările (maximum 100)'}
            </legend>
            {records.map((r) => (
              <label className="check" key={r.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(r.id)}
                  disabled={!ids.includes(r.id)&&ids.length>=100}
                  onChange={(e) =>
                    setIds((old) =>
                      e.target.checked ? [...old, r.id] : old.filter((id) => id !== r.id),
                    )
                  }
                />
                <span data-user-content>
                  {r.title} · {r.date || '—'}
                </span>
              </label>
            ))}
          </fieldset>
          {shareFields && <div>
            <label className="check"><input type="checkbox" checked={shareDate} onChange={e=>setShareDate(e.target.checked)}/>{en?'Include dates':'Include datele'}</label>
            <label className="check"><input type="checkbox" checked={shareMileage} onChange={e=>setShareMileage(e.target.checked)}/>{en?'Include mileage':'Include kilometrajul'}</label>
          </div>}
          <label>
            {en ? 'Access expires after' : 'Accesul expiră după'}
            <FilterSelect value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={1}>{en ? '24 hours' : '24 de ore'}</option>
              <option value={3}>{en ? '3 days' : '3 zile'}</option>
              <option value={7}>{en ? '7 days' : '7 zile'}</option>
            </FilterSelect>
          </label>
          <label className="check">
            <input type="checkbox" checked={files} onChange={(e) => setFiles(e.target.checked)} />
            {en
              ? 'Include attachments for the selected records'
              : 'Include atașamentele înregistrărilor selectate'}
          </label>
          <label className="check">
            <input type="checkbox" checked={costs} onChange={(e) => setCosts(e.target.checked)} />
            {en ? 'Include recorded costs' : 'Include costurile înregistrate'}
          </label>
          {passport && <label className="check"><input type="checkbox" checked={plate} onChange={event=>setPlate(event.target.checked)}/>
            {en ? 'Include the registration plate' : 'Include numărul de înmatriculare'}</label>}
          <button disabled={preview || busy || !ids.length || ids.length > 100} type="submit">
            {busy
              ? en
                ? 'Creating…'
                : 'Se creează…'
              : en
                ? 'Create temporary link'
                : 'Creează link temporar'}
          </button>
          {error && <p role="alert">{error}</p>}
          {url && qr && <span className="ac-passport-qr">
            <img src={qr} width={156} height={156} alt={en ? 'QR for the temporary passport link' : 'Cod QR pentru linkul temporar al dosarului'}/></span>}
          {url && (
            <label>
              {en
                ? 'Copy this link and send it to your mechanic'
                : 'Copiază linkul și trimite-l mecanicului'}
              <input
                aria-label={en ? 'Temporary folder link' : 'Link dosar temporar'}
                readOnly
                value={url}
                onFocus={(e) => e.target.select()}
              />
              <small>
                {en
                  ? 'The link is shown only now. Keep it private.'
                  : 'Linkul este afișat doar acum. Păstrează-l privat.'}
              </small>
            </label>
          )}
        </form>
        <h4>{en ? 'Sharing links for your garage' : 'Linkuri de partajare din garaj'}</h4>
        {links.length ? (
          links.map((row) => (
            <div
              className="between"
              style={{ flexWrap: 'wrap', gap: 12, padding: '12px 0' }}
              key={row.id}
            >
              <span>
                {row.vehicle && (
                  <strong style={{ display: 'block' }} data-user-content>
                    {row.vehicle} · {row.recordCount} {en ? 'records' : 'înregistrări'}
                  </strong>
                )}
                {new Date(row.expiresAt).toLocaleString(en ? 'en-GB' : 'ro-RO')} ·{' '}
                {row.revoked
                  ? en
                    ? 'Revoked'
                    : 'Revocat'
                  : new Date(row.expiresAt) <= new Date()
                    ? en
                      ? 'Expired'
                      : 'Expirat'
                    : en
                      ? 'Active'
                      : 'Activ'}
              </span>
              {!row.revoked && new Date(row.expiresAt)>new Date() && (
                <button
                  disabled={busy || preview}
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    setError('');
                    try {
                      await request('mechanic-shares/' + row.id, 'DELETE');
                      setLinks((old) =>
                        old.map((l) => (l.id === row.id ? { ...l, revoked: true } : l)),
                      );
                      if (row.id === createdId) setUrl('');
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {en ? 'Revoke access' : 'Revocă accesul'}
                </button>
              )}
            </div>
          ))
        ) : (
          <p>{en ? 'No links created.' : 'Nu ai creat linkuri.'}</p>
        )}
      </section>}
    </div>
  );
}
