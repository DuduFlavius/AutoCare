'use client';

import {useEffect, useState} from 'react';
import {Camera, ClipboardList, Cloud, LockKeyhole, Phone, ShieldCheck} from 'lucide-react';
import {SignatureDialog} from '../signature-form';
import {ActionMenu} from '../action-menu';
import {requestConfirmation} from '../premium-dialogs';
import styles from './premium-experiences.module.css';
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
  const [step,setStep]=useState(0);
  const [exporting,setExporting]=useState(false);
  const [cloudVersion,setCloudVersion]=useState(0);
  const [backup,setBackup]=useState<{savedAt:string|null;bytes:number}|null|undefined>();
  const [backupError,setBackupError]=useState(false);
  const [cloudAction,setCloudAction]=useState<'backup'|'restore'|null>(null);
  const locale=t('ro-RO','en-GB');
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

  useEffect(()=>{
    if(!cloudEnabled||show==='accident')return;
    const controller=new AbortController();
    signatureRequest<{savedAt:string|null;bytes:number}|null>(accountId,endpoint+'?summary=1',{signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted){setBackup(result);setBackupError(false);}})
      .catch(()=>{if(!controller.signal.aborted)setBackupError(true);});
    return ()=>controller.abort();
  },[accountId,cloudEnabled,show,cloudVersion]);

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

  async function exportPdf() {
    if (!parsed.success || exporting) return;
    setExporting(true);
    setLocalStatus('');
    try {
      const {incidentReport}=await import('@/lib/incident-report');
      const car=data.vehicles.find(item=>item.id===parsed.data.vehicleId);
      const bytes=await incidentReport(parsed.data,car?[car.brand,car.model,car.plate].join(' '):'',t('ro','en')==='en'?'en':'ro');
      downloadFile(new File([new Uint8Array(bytes)],'AutoCare-Accident-'+parsed.data.occurredAt.slice(0,10)+'.pdf',{type:'application/pdf'}));
    } catch {setLocalStatus('export');}
    finally {setExporting(false);}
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
      setCloudAction(null);
      if(action!=='restore')setCloudVersion(value=>value+1);
    } catch {setStatus('error');}
    finally {setBusy(false);}
  }

  const localMessage = {
    saved: t('Dosar salvat pe acest dispozitiv.', 'Draft saved on this device.'),
    storage: t('Stocarea locală este indisponibilă.', 'Local storage is unavailable.'),
    photo: t('Alege o fotografie JPEG sau PNG de maximum 700 KB.', 'Choose a JPEG or PNG photo up to 700 KB.'),
    export: t('Dosarul PDF nu a putut fi generat. Verifică fotografiile și încearcă din nou.','The PDF could not be generated. Check your photos and try again.'),
    share: t('Distribuirea nu a reușit.', 'Sharing failed.'),
  };
  return <>
    {show!=='cloud'&&<ToolPanel id="signature27-accident" icon={<Camera size={20}/>} title="Accident Assist">
      <header className={styles.hero}><ClipboardList size={23}/><div>
        <h4>{t('Dosarul incidentului','Incident file')}</h4>
        <p>{t('Dosar personal pentru consemnare și distribuire voluntară.','Personal record for documenting and voluntarily sharing an incident.')}</p>
      </div></header>
      <div className="ac-v34-incident-flow"><nav className="ac-v34-incident-steps" aria-label={t('Etapele dosarului','Incident steps')}>
        {[t('Siguranță','Safety'),t('Incident','Incident'),t('Fotografii','Photos'),t('Salvare','Save')].map((label,index)=>
          <button type="button" key={label} aria-current={step===index?'step':undefined} onClick={()=>setStep(index)}><span aria-hidden="true">{index+1}</span>{label}</button>)}
      </nav>
      <div className="ac-v34-incident-editor">
      <div className="ac-incident-emergency">
        <p>{t('Persoane rănite sau pericol imediat?','Anyone injured or in immediate danger?')}</p>
        <a className="button" href="tel:112"><Phone size={17} aria-hidden="true"/>{t('Sună la 112','Call 112')}</a>
      </div>
      {step===0&&<div className={styles.empty}>
        <strong>{t('Siguranța are prioritate','Safety comes first')}</strong>
        <p>{t('În caz de pericol sau persoane rănite, sună la 112. Completează dosarul doar când ești în siguranță. Acesta nu înlocuiește constatarea amiabilă oficială.', 'If anyone is hurt or in danger, call 112. Complete this file when you are safe. It does not replace an official accident statement.')}</p>
      </div>}
      {step===1&&<>
        <div className="ac-driver-form">
          <CarSelect cars={data.vehicles} value={incident.vehicleId} change={vehicleId=>setIncident(value=>({...value,vehicleId}))} t={t}/>
          <label>{t('Data și ora locală','Local date and time')}<input type="datetime-local" value={incident.occurredAt} onChange={event=>setIncident({...incident,occurredAt:event.target.value})}/></label>
        </div>
        <label>{t('Locul incidentului','Location')}<input maxLength={250} value={incident.location??''} onChange={event=>setIncident({...incident,location:event.target.value})}/></label>
        <details className="ac-incident-details">
          <summary>{t('Persoane, vehicule și asigurări','People, vehicles and insurance')}</summary>
          <label>{t('Persoane și vehicule implicate','People and vehicles involved')}<textarea rows={3} maxLength={700} value={incident.parties??''} onChange={event=>setIncident({...incident,parties:event.target.value})}/></label>
          <label>{t('Asigurător și poliță','Insurer and policy')}<input maxLength={500} value={incident.insurance??''} onChange={event=>setIncident({...incident,insurance:event.target.value})}/></label>
        </details>
        <label>{t('Note private','Private notes')}<textarea rows={4} maxLength={4000} value={incident.notes} onChange={event=>setIncident({...incident,notes:event.target.value})}/></label>
      </>}
      {step===2&&<>
        <div className={styles.empty}><Camera size={20}/> {t('Atașează până la două fotografii JPEG sau PNG de maximum 700 KB fiecare.', 'Attach up to two JPEG or PNG photos, each up to 700 KB.')}</div>
        <div className="ac-driver-form">
          <label className="ac-v34-photo-upload"><Camera size={19}/>{t('Alege fotografie','Choose photo')}<input className="ac-v34-file-control" type="file" accept="image/jpeg,image/png" disabled={incident.photos.length>=2} onChange={event=>{void addPhoto(event.target.files?.[0]);event.target.value='';}}/></label>
          <label className="ac-v34-photo-upload"><Camera size={19}/>{t('Fă o fotografie','Take photo')}<input className="ac-v34-file-control" type="file" accept="image/jpeg,image/png" capture="environment" disabled={incident.photos.length>=2} onChange={event=>{void addPhoto(event.target.files?.[0]);event.target.value='';}}/></label>
        </div>
        <ul className="ac-driver-list">{incident.photos.map((_,index)=><li key={index}>
          <span>{t('Fotografie','Photo')} {index+1}</span><ActionMenu label={t('Opțiuni fotografie','Photo options')}>
            <button type="button" onClick={()=>setIncident({...incident,photos:incident.photos.filter((_,position)=>position!==index)})}>{t('Elimină','Remove')}</button>
          </ActionMenu>
        </li>)}</ul>
      </>}
      {step<3&&<button type="button" className="button primary" onClick={()=>setStep(value=>value+1)}>{t('Continuă','Continue')}</button>}
      {step===3&&<><p>{parsed.success?t('Dosarul este gata de salvat.','Your file is ready to save.'):t('Completează data, ora și notițele în secțiunea Incident.','Fill in the date, time and notes in the Incident step.')}</p>
        <div className={styles.actions}>
          <button type="button" className="button primary" disabled={!parsed.success} onClick={save}>{t('Salvează pe dispozitiv','Save on this device')}</button>
          <button type="button" className="button" disabled={!parsed.success} onClick={share}>{t('Distribuie dosarul','Share incident file')}</button>
          <button type="button" className="button" disabled={!parsed.success||exporting} onClick={exportPdf}>{exporting?t('Se pregătește PDF-ul…','Preparing PDF…'):t('Descarcă PDF','Download PDF')}</button>
          {onPassport&&<button type="button" disabled={!ownActiveVehicle} onClick={()=>onPassport(incident.vehicleId)}>{t('Deschide pașaportul vehiculului','Open vehicle passport')}</button>}
          <ActionMenu label={t('Opțiuni dosar','Incident file options')}>
            <button type="button" onClick={async()=>{
              if(!await requestConfirmation(t('Ștergi dosarul local?','Delete the local draft?')))return;
              try {localStorage.removeItem(key);setIncident(blank());setLocalStatus('');setStep(0);}catch{setLocalStatus('storage');}
            }}>{t('Șterge dosarul local','Delete local draft')}</button>
          </ActionMenu>
        </div>
      </>}
      </div></div>
      {localStatus && <p role="status">{localMessage[localStatus as keyof typeof localMessage]}</p>}
      {show==='accident'&&onRelated&&<button type="button" className="button" onClick={onRelated}>{t('Deschide copia în AutoCare Cloud','Open backup in AutoCare Cloud')}</button>}
    </ToolPanel>}
    {cloudEnabled&&show!=='accident' && <ToolPanel id="signature27-cloud" icon={<LockKeyhole size={20}/>} title="AutoCare Cloud">
      <header className={styles.hero}><Cloud size={24}/><div>
        <h4>{t('Copie de siguranță Accident Assist','Accident Assist backup')}</h4>
        <p>{t('Dosarul și fotografiile sunt criptate în browser înainte de încărcare.','The file and photos are encrypted in your browser before upload.')}</p>
      </div></header>
      {backupError?<div role="alert" className={styles.empty}>{t('Starea copiei este indisponibilă.','Backup status is unavailable.')}
        <button type="button" onClick={()=>{setBackupError(false);setCloudVersion(value=>value+1);}}>{t('Reîncearcă','Retry')}</button></div>
        :backup===undefined?<p role="status">{t('Se verifică ultima copie…','Checking the latest backup…')}</p>
        :backup?<dl className={styles.metrics}>
          <div><dt>{t('Ultima copie','Latest backup')}</dt><dd>{backup.savedAt?new Date(backup.savedAt).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}):t('Dată neînregistrată','Date not recorded')}</dd></div>
          <div><dt>{t('Dimensiune criptată','Encrypted size')}</dt><dd>{(backup.bytes/1024).toLocaleString(locale,{maximumFractionDigits:1})} KB</dd></div>
          <div><ShieldCheck size={17}/><dt>{t('Criptare','Encryption')}</dt><dd>AES-GCM 256</dd></div>
        </dl>:<p className={styles.empty}>{t('Nu există încă o copie online.','No online backup yet.')}</p>}
      <div className={styles.actions}>
        <button className="button primary" type="button" disabled={busy||!parsed.success||!ownActiveVehicle} onClick={()=>{setCloudAction('backup');setPassword('');}}>{t('Creează o copie criptată','Create encrypted backup')}</button>
        <button type="button" disabled={busy||!backup} onClick={()=>{setCloudAction('restore');setPassword('');}}>{t('Restaurează copia','Restore backup')}</button>
        {onRelated&&<button type="button" onClick={onRelated}>Accident Assist</button>}
        {backup&&<ActionMenu label={t('Opțiuni copie','Backup options')} disabled={busy}><button type="button" onClick={async()=>{
          if(await requestConfirmation(t('Ștergi definitiv copia online?','Permanently delete the online backup?')))void cloud('delete');
        }}>{t('Șterge copia online','Delete online backup')}</button></ActionMenu>}
      </div>
      {cloudAction&&<SignatureDialog title={cloudAction==='backup'?t('Creează o copie criptată','Create encrypted backup'):t('Restaurează copia','Restore backup')} icon={ShieldCheck} compact busy={busy} onClose={()=>{if(!busy){setCloudAction(null);setPassword('');}}}>
      <form className="sf-body ac-v34-invite-form"  onSubmit={async event=>{
        event.preventDefault();
        if(busy||password.length<12)return;
        if(cloudAction==='backup'&&backup&&!await requestConfirmation(t('Înlocuiești copia online a dosarului?','Replace the existing online backup?')))return;
        if(cloudAction==='restore'&&!await requestConfirmation(t('Încarci copia online în formularul curent?','Load the backup into the current draft?')))return;
        await cloud(cloudAction);
      }}>
        <label>{t('Parolă de criptare (minimum 12 caractere)','Encryption passphrase (at least 12 characters)')}
          <input type="password" autoComplete={cloudAction==='backup'?'new-password':'current-password'} value={password} minLength={12} maxLength={200} required onChange={event=>setPassword(event.target.value)}/>
        </label>
        <div className={styles.actions}><button type="submit" className="primary" disabled={busy||password.length<12}>{t('Confirmă','Confirm')}</button>
          <button type="button" disabled={busy} onClick={()=>{setCloudAction(null);setPassword('');}}>{t('Renunță','Cancel')}</button></div>
      </form></SignatureDialog>}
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
