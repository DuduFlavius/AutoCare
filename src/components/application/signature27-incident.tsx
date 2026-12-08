'use client';

import {useEffect, useState} from 'react';
import {Camera, LockKeyhole} from 'lucide-react';
import {decodeBytes, decryptIncident, encodeBytes, encryptIncident, incidentSchema, type Incident} from '@/lib/signature27-vault';
import {CarSelect, signatureRequest, ToolPanel, type SignatureData, type Translate} from './signature27-tools';

type Photo = Incident['photos'][number];
const blank = (): Incident => ({vehicleId: '', occurredAt: '', notes: '', photos: []});

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function IncidentTools({data, accountId, t, cloudEnabled = true, onPassport, show='both', onRelated}: {data: SignatureData; accountId: string; t: Translate; cloudEnabled?:boolean; onPassport?:(vehicleId:string)=>void; show?:'both'|'accident'|'cloud'; onRelated?:()=>void}) {
  const key = 'autocare:qa-incident:' + accountId;
  const [incident, setIncident] = useState(blank);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [localStatus, setLocalStatus] = useState('');
  const parsed = incidentSchema.safeParse(incident);
  const ownActiveVehicle = data.vehicles.some(car => car.id === incident.vehicleId && !car.archived);
  const endpoint = 'signature27/vault';

  useEffect(() => {
    try {
      const result = incidentSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null'));
      if (result.success) setIncident(result.data);
    } catch {setLocalStatus('storage');}
  }, [key]);

  function save() {
    if (!parsed.success) return;
    try {
      localStorage.setItem(key, JSON.stringify(parsed.data));
      setLocalStatus('saved');
    } catch {setLocalStatus('storage');}
  }

  async function addPhoto(file?: File) {
    if (!file) return;
    const validType = file.type === 'image/png' || file.type === 'image/jpeg';
    if (!validType || file.size < 8 || file.size > 700 * 1024) {setLocalStatus('photo'); return;}
    const bytes = await file.arrayBuffer();
    const header = new Uint8Array(bytes);
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value);
    const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
    if (file.type === 'image/png' ? !png : !jpeg) {setLocalStatus('photo'); return;}
    const photo = {mime: file.type as Photo['mime'], bytes: encodeBytes(bytes)};
    setIncident(value => value.photos.length >= 2 ? value : {...value, photos: [...value.photos, photo]});
    setLocalStatus('');
  }

  async function share() {
    if (!parsed.success) return;
    const files = [new File([JSON.stringify({
      occurredAt: parsed.data.occurredAt, notes: parsed.data.notes,
    }, null, 2)], 'AutoCare-Accident.json', {type: 'application/json'}),
    ...parsed.data.photos.map(({bytes, mime}, index) => new File([decodeBytes(bytes)],
      'AutoCare-' + (index + 1) + (mime === 'image/png' ? '.png' : '.jpg'), {type: mime}))];
    try {
      if (navigator.canShare?.({files})) await navigator.share({files, title: 'AutoCare Accident Assist'});
      else for (const file of files) downloadFile(file);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setLocalStatus('share');
    }
  }

  async function cloud(action: 'backup' | 'restore' | 'delete') {
    setStatus('');
    setBusy(true);
    try {
      if (action === 'backup' && parsed.success) {
        const body = await encryptIncident(parsed.data, password, accountId);
        await signatureRequest(accountId, endpoint, {method: 'PUT', body});
      }
      if (action === 'restore') {
        const envelope = await signatureRequest<unknown>(accountId, endpoint);
        if (!envelope) {setStatus('empty'); return;}
        const draft = await decryptIncident(envelope, password, accountId);
        setIncident(data.vehicles.some(car => car.id === draft.vehicleId && !car.archived)
          ? draft : {...draft,vehicleId:''});
        setLocalStatus('');
      }
      if (action === 'delete') await signatureRequest(accountId, endpoint, {method: 'DELETE'});
      setPassword('');
      setStatus(action);
    } catch {setStatus('error');}
    finally {setBusy(false);}
  }

  const localMessage = {
    saved: t('Dosar salvat pe acest dispozitiv.', 'Draft saved on this device.'),
    storage: t('Stocarea locală este indisponibilă.', 'Local storage is unavailable.'),
    photo: t('Alege o fotografie JPEG sau PNG de maximum 700 KB.', 'Choose a JPEG or PNG photo up to 700 KB.'),
    share: t('Distribuirea nu a reușit.', 'Sharing failed.'),
  };
  return <>
    {show!=='cloud'&&<ToolPanel id="signature27-accident" icon={<Camera size={20}/>} title="Accident Assist">
      <p>{t('Notează incidentul și atașează până la două fotografii. Distribuirea pornește numai la cererea ta.', 'Record the incident and attach up to two photos. Sharing starts only when you choose it.')}</p>
      <div className="ac-driver-form">
        <CarSelect cars={data.vehicles} value={incident.vehicleId} change={vehicleId => setIncident(value => ({...value, vehicleId}))} t={t}/>
        <label>{t('Data și ora locală', 'Local date and time')}<input type="datetime-local" value={incident.occurredAt} onChange={event => setIncident({...incident, occurredAt: event.target.value})}/></label>
      </div>
      <label>{t('Note private', 'Private notes')}<textarea rows={4} maxLength={4000} value={incident.notes} onChange={event => setIncident({...incident, notes: event.target.value})}/></label>
      <div className="ac-driver-form">
        <label>{t('Alege fotografie', 'Choose photo')}<input type="file" accept="image/jpeg,image/png" disabled={incident.photos.length >= 2} onChange={event => {void addPhoto(event.target.files?.[0]); event.target.value = '';}}/></label>
        <label>{t('Fă o fotografie', 'Take photo')}<input type="file" accept="image/jpeg,image/png" capture="environment" disabled={incident.photos.length >= 2} onChange={event => {void addPhoto(event.target.files?.[0]); event.target.value = '';}}/></label>
      </div>
      <ul className="ac-driver-list">{incident.photos.map((_, index) => <li key={index}>
        <span>{t('Fotografie', 'Photo')} {index + 1}</span><button type="button" onClick={() => setIncident({...incident, photos: incident.photos.filter((_, position) => position !== index)})}>{t('Elimină', 'Remove')}</button>
      </li>)}</ul>
      <div className="row">
        <button type="button" className="button primary" disabled={!parsed.success} onClick={save}>{t('Salvează pe dispozitiv', 'Save on this device')}</button>
        <button type="button" className="button" disabled={!parsed.success} onClick={share}>{t('Distribuie dosarul', 'Share incident file')}</button>
        {onPassport && <button type="button" className="button" disabled={!ownActiveVehicle} onClick={() => onPassport(incident.vehicleId)}>
          {t('Deschide pașaportul vehiculului','Open vehicle passport')}
        </button>}
        <button type="button" className="button" onClick={() => {
          try {localStorage.removeItem(key); setIncident(blank()); setLocalStatus('');} catch {setLocalStatus('storage');}
        }}>{t('Șterge dosarul local', 'Delete local draft')}</button>
      </div>
      {localStatus && <p role="status">{localMessage[localStatus as keyof typeof localMessage]}</p>}
      {show==='accident'&&onRelated&&<button type="button" className="button" onClick={onRelated}>{t('Deschide copia în AutoCare Cloud','Open backup in AutoCare Cloud')}</button>}
    </ToolPanel>}
    {cloudEnabled&&show!=='accident' && <ToolPanel id="signature27-cloud" icon={<LockKeyhole size={20}/>} title="AutoCare Cloud">
      <p>{t('Dosarul Accident Assist, inclusiv pozele, se criptează în browser. Păstrează parola. Ai nevoie de ea pentru restaurare.', 'The Accident Assist file and its photos are encrypted in your browser. Keep the passphrase for recovery.')}</p>
      {show==='cloud'&&<div className="row"><span>{parsed.success&&ownActiveVehicle?t('Dosar disponibil pe acest dispozitiv','Draft available on this device'):t('Pentru backup, salvează întâi dosarul în Accident Assist.','To create a backup, first save your draft in Accident Assist.')}</span>
        {onRelated&&<button type="button" onClick={onRelated}>Accident Assist</button>}</div>}
      <label>{t('Parolă de criptare (minimum 12 caractere)', 'Encryption passphrase (at least 12 characters)')}
        <input type="password" autoComplete="new-password" value={password} maxLength={200} onChange={event => setPassword(event.target.value)}/>
      </label>
      <div className="row">
        <button className="button primary" type="button" disabled={busy || password.length < 12 || !parsed.success || !ownActiveVehicle} onClick={() => {
          if (window.confirm(t('Înlocuiești copia online a dosarului?', 'Replace the online copy of the incident file?'))) void cloud('backup');
        }}>{t('Salvează copia criptată', 'Save encrypted copy')}</button>
        <button className="button" type="button" disabled={busy || password.length < 12} onClick={() => {
          if (window.confirm(t('Încarci copia online în formularul curent?', 'Load the online copy into the current form?'))) void cloud('restore');
        }}>{show==='cloud'?t('Restaurează copia','Restore backup'):t('Restaurează în formular', 'Restore to form')}</button>
        <button className="button" type="button" disabled={busy} onClick={() => {
          if (window.confirm(t('Ștergi definitiv copia online?', 'Permanently delete the online copy?'))) void cloud('delete');
        }}>{t('Șterge copia online', 'Delete online copy')}</button>
      </div>
      {status && <p role="status">{({
        backup: t('Copia criptată a fost salvată.', 'Encrypted copy saved.'),
        restore: show==='cloud'?t('Copia este pregătită. O poți salva pe acest dispozitiv.','The copy is ready. You can save it to this device.'):t('Copia a fost încărcată în formular.', 'The copy was loaded into the form.'),
        delete: t('Copia online a fost ștearsă.', 'Online copy deleted.'),
        empty: t('Nu există o copie online.', 'No online copy exists.'),
        error: t('Operațiunea nu a reușit. Verifică parola și conexiunea.', 'The action failed. Check your passphrase and connection.'),
      })[status]}</p>}
      {show==='cloud'&&status==='restore'&&<button type="button" onClick={save}>{t('Salvează dosarul restaurat pe dispozitiv','Save restored draft to this device')}</button>}
      {show==='cloud'&&localStatus&&<p role="status">{localMessage[localStatus as keyof typeof localMessage]}</p>}
    </ToolPanel>}
  </>;
}
