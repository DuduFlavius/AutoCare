import {reportLayout} from './report-layout';
import {estimateMarket,type StoredSignatureEntry} from './signature28';

type Vehicle={brand:string;model:string;year:number;odometer:number;engine?:string|null};
type MarketOptions=Parameters<typeof estimateMarket>[3];

export async function signature28Report(kind:'market'|'obd'|'battery',vehicle:Vehicle,entries:StoredSignatureEntry[],
  language:'ro'|'en',currency:'RON'|'EUR',options:MarketOptions) {
  const en=language==='en';
  const t=(ro:string,english:string)=>en?english:ro;
  const locale=en?'en-GB':'ro-RO';
  const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'Europe/Bucharest'});
  const title=kind==='market'?'AutoCare Market Value':kind==='battery'?'AutoCare Battery Monitor':'AutoCare OBD Connect';
  const report=await reportLayout({title,subtitle:[vehicle.brand,vehicle.model,vehicle.year,vehicle.engine].filter(Boolean).join(' · '),
    generated:date.format(new Date()),period:vehicle.odometer.toLocaleString(locale)+' km',edition:'AUTOCARE SIGNATURE',en});
  const dash='—';
  if(kind==='market') {
    const data=estimateMarket(entries.filter(row=>row.kind==='market'),vehicle,currency,options);
    const money=(value:number)=>value.toLocaleString(locale,{style:'currency',currency,maximumFractionDigits:0});
    report.paragraph(t('Estimare din prețurile cerute în oferte comparabile.','Estimate based on asking prices in comparable listings.'));
    if(data.latest) {
      report.metrics([[t('Mediana ofertelor','Median asking price'),money(data.latest.median)],
        [t('Interval de preț','Price range'),money(data.latest.low)+' – '+money(data.latest.high)],
        [t('Luna evaluării','Valuation month'),data.latest.month]]);
      report.table([{label:t('Lună','Month'),ratio:.25},{label:t('Interval','Range'),ratio:.5},{label:t('Oferte','Listings'),ratio:.25}],
        data.history.map(row=>[row.month,money(row.low)+' – '+money(row.high),String(row.count)]));
    }else report.paragraph(t('Date insuficiente pentru o evaluare.','Insufficient data for a valuation.'));
    report.table([{label:t('Data','Date'),ratio:.2},{label:t('Preț','Asking price'),ratio:.23},{label:t('Sursă','Source'),ratio:.57}],
      data.candidates.slice(0,100).map(row=>[row.date,money(row.price),row.url]));
  } else if(kind==='battery') {
    const rows=entries.filter((row):row is Extract<StoredSignatureEntry,{kind:'battery'|'obd'}>=>
      row.kind==='battery'||row.kind==='obd'&&row.voltage!==null).slice(0,100);
    const context={resting:t('În repaus','Resting'),running:t('Motor pornit','Engine running'),unknown:t('Necunoscut','Unknown')};
    report.paragraph(t('Tensiuni măsurate. Starea de sănătate necesită un test separat.','Measured voltages. Battery health requires separate testing.'));
    if(!rows.length)report.paragraph(t('Nicio măsurătoare salvată.','No saved readings.'));
    report.table([{label:t('Data','Date'),ratio:.26},{label:t('Tensiune','Voltage'),ratio:.22},{label:t('Sursă și context','Source and context'),ratio:.52}],
      rows.map(row=>[row.date,row.voltage==null?dash:row.voltage.toLocaleString(locale)+' V',
        row.kind==='battery'?t('Manual','Manual')+' · '+context[row.context]:row.source==='adapter-live'?t('Adaptor conectat','Connected adapter'):
        row.source==='adapter-export'?t('Export adaptor','Adapter export'):t('Raport service','Workshop report')]));
  } else {
    const rows=entries.filter(row=>row.kind==='obd').slice(0,100);
    const source={'adapter-live':t('Adaptor conectat','Connected adapter'),'adapter-export':t('Export adaptor','Adapter export'),
      'workshop-report':t('Raport service','Workshop report')};
    report.paragraph(t('Raport de citiri. Codurile DTC necesită confirmarea cauzei.','Readout report. DTCs require confirmation of the cause.'));
    if(!rows.length)report.paragraph(t('Nicio diagnoză salvată.','No saved diagnoses.'));
    report.table([{label:t('Data și sursa','Date and source'),ratio:.27},{label:'DTC',ratio:.31},{label:t('Parametri înregistrați','Recorded parameters'),ratio:.42}],
      rows.map(row=>[row.date+'\n'+source[row.source],row.codes.join(', ')||dash,
        [row.rpm==null?null:row.rpm+' rpm',row.coolant==null?null:row.coolant+' °C',row.voltage==null?null:row.voltage+' V',
          row.load==null?null:row.load+'%',row.speed==null?null:row.speed+' km/h'].filter(Boolean).join(' · ')||dash]));
  }
  return report.finish();
}
