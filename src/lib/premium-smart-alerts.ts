import {signature30ServerEnabled, signature31ServerEnabled} from './premium-release-flags';
import {readSignatureLedger} from './signature28-server';
import {batteryAnomaly,type StoredSignatureEntry} from './signature28';
import {and, eq, inArray} from 'drizzle-orm';
import {z} from 'zod';
import {db} from './db';
import * as schema from './schema';
import {financeBudgetKey, financeOverview, financeSignals, type FinanceEntry} from './finance-overview';
import {savingsKey, savingsSchema, type VehicleSavings} from './finance-savings';
import {calendarRecordDate, isPlannedService} from './planned-service';

import {parseServiceDetails} from './service-details';

const month = z.number().int().min(1).max(12);
export const smartAlertPreferencesSchema = z.object({
  seasonal:z.boolean(), goals:z.boolean(), unusual:z.boolean(), budgets:z.boolean(),
  documents:z.boolean().optional(), maintenance:z.boolean().optional(),
  recall:z.boolean().optional(), battery:z.boolean().optional(), tread:z.boolean().optional(),
  springMonth:month, autumnMonth:month,
}).strict().refine(value=>value.springMonth!==value.autumnMonth);
type Preferences = z.infer<typeof smartAlertPreferencesSchema>;
const defaults:Preferences = {seasonal:true,goals:true,unusual:true,budgets:true,springMonth:4,autumnMonth:10};
const savedSchema = z.object({preferences:smartAlertPreferencesSchema,dismissed:z.array(z.string().max(180)).max(150)});
type Saved = z.infer<typeof savedSchema>;
export const premiumSmartAlertKey = (uid:string)=>'premium-smart-alerts:'+uid;
type AlertRecord = FinanceEntry & {title:string; expiresAt?:string|null; nextKm?:number|null};
type Vehicle = {id:string; brand:string; model:string; archived:boolean; odometer?:number};
export type SmartAlert = {
  id:string; kind:'spring'|'autumn'|'goal'|'repair'|'unusual'|'budget'|'document'|'maintenance'|'recall'|'battery'|'tread';
  vehicleId:string; vehicle:string; date:string; amountBani?:number; subject?:string; remainingKm?:number; dueDate?:string; inDeadlineCenter?:boolean;
};

export function calculatePremiumSmartAlerts(
  vehicles:Vehicle[], records:AlertRecord[], today:string, saved:Saved,
  savings:Map<string,VehicleSavings>, budgets:Record<string,number>, advanced:StoredSignatureEntry[] = [],
):SmartAlert[] {
  const out:SmartAlert[]=[];
  const excluded=new Set(saved.dismissed);
  const horizon = new Date(today+'T12:00:00Z');
  horizon.setUTCDate(horizon.getUTCDate()+30);
  const through = horizon.toISOString().slice(0,10);
  const localMonth=today.slice(0,7);
  const season = Number(today.slice(5,7))===saved.preferences.springMonth ? 'spring'
    : Number(today.slice(5,7))===saved.preferences.autumnMonth ? 'autumn' : null;
  const unique=new Map<string,AlertRecord>();
  for (const row of records) {
    const previous=unique.get(row.id);
    if (!previous || (row.revision??0)>=(previous.revision??0)) unique.set(row.id,row);
  }
  const eligible=[...unique.values()].filter(row=>!row.cancelled&&row.date&&row.date<=today);
  for (const car of vehicles.filter(vehicle=>!vehicle.archived)) {
    const vehicle=car.brand+' '+car.model;
    const rows=eligible.filter(row=>row.vehicleId===car.id);
    const add=(id:string,data:Omit<SmartAlert,'id'|'vehicle'|'vehicleId'>)=>{
      if (!excluded.has(id)) out.push({id,vehicleId:car.id,vehicle,...data});
    };
    for (const row of unique.values()) {
      if (row.cancelled || row.vehicleId !== car.id) continue;
      const isDocument = row.kind === 'document' && saved.preferences.documents !== false;
      const isMaintenance = row.kind === 'service' && saved.preferences.maintenance !== false
        && !parseServiceDetails(row.parts ?? '').completedBy;
      if (!isDocument && !isMaintenance) continue;
      const date = calendarRecordDate(row,today);
      const remainingKm = isMaintenance && row.nextKm != null && car.odometer != null
        ? row.nextKm-car.odometer : undefined;
      if ((!date || date > through) && (remainingKm === undefined || remainingKm > 500)) continue;
      add('deadline:'+row.id+':'+(row.revision??0),{
        kind:isDocument?'document':'maintenance',date:date??today,dueDate:date??undefined,subject:row.title,remainingKm,
        inDeadlineCenter:!!date && date===row.expiresAt && (remainingKm===undefined || remainingKm>500),
      });
    }
    if (season && saved.preferences.seasonal && !rows.some(row=>row.kind==='service' &&
        row.date?.startsWith(localMonth) && !isPlannedService(row,today) &&
        /\b(?:schimb|montaj|replacement|swap)\b/i.test(row.title) &&
        /(?:anvelop|pneu|tyre|tire)/i.test(row.title+' '+row.category))) {
      add('season:'+car.id+':'+season+':'+localMonth,{kind:season,date:today});
    }
    const value=savings.get(car.id);
    if (value && saved.preferences.goals) {
      for (const [kind,bucket] of [['goal',value.goal],['repair',value.repair]] as const) {
        if (bucket.targetBani>0 && bucket.savedBani>=bucket.targetBani)
          add(kind+':'+car.id+':'+bucket.targetBani,{kind,date:today,amountBani:bucket.targetBani,
            ...(kind==='goal' && value.goal.title ? {subject:value.goal.title} : {})});
      }
    }
    if (saved.preferences.unusual) for (const row of financeSignals(rows,today,car.id).unusual) {
      if (row.date?.startsWith(localMonth)) add('unusual:'+row.id+':'+(row.revision??0),{
        kind:'unusual',date:row.date,amountBani:row.amountBani,subject:rows.find(item=>item.id===row.id)?.title,
      });
    }
    const ledger=advanced.filter(row=>row.vehicleId===car.id && row.date<=today);
    if (saved.preferences.recall !== false) {
      const confirmed=ledger.filter(row=>row.kind==='recall');
      const handled=new Set<string>();
      for (const row of confirmed) {
        const code=row.campaign.trim().toUpperCase();
        if (handled.has(code)) continue;
        handled.add(code);
        if (row.resolution==='confirmed') add('recall:'+row.id,{kind:'recall',date:row.date,subject:row.campaign});
      }
    }
    if (saved.preferences.battery !== false) {
      const [recent,...earlier]=ledger.filter(row=>row.kind==='battery').filter(row=>row.context==='resting');
      if (recent && batteryAnomaly(recent.voltage,earlier.slice(0,10).map(row=>row.voltage)))
        add('battery:'+recent.id,{kind:'battery',date:recent.date,subject:recent.voltage.toFixed(2)+' V'});
    }
    if (saved.preferences.tread !== false) {
      const latest = new Map<string,Extract<StoredSignatureEntry,{kind:'tyre'}>>();
      for (const row of ledger) {
        if (row.kind !== 'tyre') continue;
        const previous = latest.get(row.position);
        if (!previous || row.date>previous.date || (row.date===previous.date && row.recordedAt>previous.recordedAt))
          latest.set(row.position,row);
      }
      for (const row of latest.values()) {
        if (row.depth<=3) add('tread:'+row.id,{kind:'tread',date:row.date,subject:row.depth.toFixed(1)+' mm'});
      }
    }
    const limit=budgets[car.id];
    if (saved.preferences.budgets && Number.isSafeInteger(limit) && limit>0) {
      const current=financeOverview(rows,today,car.id).monthBani;
      if (current>=limit) add('budget:'+car.id+':'+localMonth+':'+limit,{kind:'budget',date:today,amountBani:current-limit});
    }
  }
  return out.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}

async function currentAlerts(uid:string,today:string,storage:Pick<ReturnType<typeof db>,'select'>) {
  const cars=await storage.select().from(schema.vehicles).where(and(eq(schema.vehicles.userId,uid),eq(schema.vehicles.archived,false)));
  const stateKey=premiumSmartAlertKey(uid);
  const budgetKey=financeBudgetKey(uid);
  const keys=[stateKey,budgetKey,...cars.map(car=>savingsKey(uid,car.id))];
  const tyres = signature30ServerEnabled('tyre');
  const recall = signature31ServerEnabled('recall');
  const battery = signature31ServerEnabled('battery');
  const [records,settings,advanced]=await Promise.all([
    storage.select().from(schema.records).where(eq(schema.records.userId,uid)),
    storage.select().from(schema.settings).where(inArray(schema.settings.key,keys)),
    (tyres || recall || battery) ? readSignatureLedger(uid,undefined,storage) : [],
  ]);
  const values=new Map(settings.map(row=>[row.key,row.value]));
  const parsed=savedSchema.safeParse(values.get(stateKey));
  const saved=parsed.success?parsed.data:{preferences:defaults,dismissed:[]};
  const budget=z.record(z.string(),z.number()).safeParse(values.get(budgetKey));
  const savings=new Map<string,VehicleSavings>();
  for(const car of cars) {
    const result=savingsSchema.safeParse(values.get(savingsKey(uid,car.id)));
    if(result.success)savings.set(car.id,result.data);
  }
  const ledger = advanced.filter(row => (tyres && row.kind === 'tyre') ||
    (recall && row.kind === 'recall') || (battery && row.kind === 'battery'));
  return {saved,alerts:calculatePremiumSmartAlerts(cars,records,today,saved,savings,budget.success?budget.data:{},ledger)};
}

export async function premiumSmartAlerts(uid:string,today:string) {
  const {saved,alerts}=await currentAlerts(uid,today,db());
  return {preferences:saved.preferences,alerts};
}

export async function updatePremiumSmartAlerts(uid:string,today:string, action:{preferences:Preferences}|{dismiss:string}) {
  await db().transaction(async tx=>{
    await tx.select({id:schema.user.id}).from(schema.user).where(eq(schema.user.id,uid)).for('update');
    const {saved,alerts}=await currentAlerts(uid,today,tx);
    if ('preferences' in action) saved.preferences=action.preferences;
    else if (alerts.some(alert=>alert.id===action.dismiss)) saved.dismissed=[...saved.dismissed,action.dismiss].slice(-150);
    const key=premiumSmartAlertKey(uid);
    await tx.insert(schema.settings).values({key,value:saved}).onConflictDoUpdate({target:schema.settings.key,set:{value:saved}});
  });
  return premiumSmartAlerts(uid,today);
}
