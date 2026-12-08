import { passportEnabled } from '@/lib/premium-release-flags';
import { readMechanicShare } from '@/lib/mechanic-shares';
import {passportSource} from '@/lib/passport-source';
import { reportLayout } from '@/lib/report-layout';

export const dynamic = 'force-dynamic';
const headers = {'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow', 'Referrer-Policy':'no-referrer'};
export async function GET(req: Request, {params}: {params:Promise<{token:string}>}) {
  if(!passportEnabled()) return new Response('Unavailable',{status:404,headers});
  try {
    const {snapshot,expiresAt} = await readMechanicShare((await params).token);
    const en = new URL(req.url).searchParams.get('language') === 'en';
    const locale = en ? 'en-GB' : 'ro-RO';
    const t = (ro:string,english:string) => en ? english : ro;
    const money = new Intl.NumberFormat(locale,{style:'currency',currency:'RON'});
    const date = new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'Europe/Bucharest'});
    const layout = await reportLayout({
      title:t('Pașaport digital auto','Digital vehicle passport'),subtitle:snapshot.vehicle,
      edition:'AUTOCARE PREMIUM',generated:date.format(new Date()),
      period:t('Link activ până la ','Link available until ')+date.format(expiresAt),en,
    });
    layout.paragraph(t('Extras informativ. Înregistrări selectate de proprietar.','Informational extract. Records selected by the owner.'));
    if(snapshot.records.some(row=>row.ocrFields)) layout.paragraph(t('Surse externe verificate: indisponibile.','Independently verified external sources: unavailable.'));
    layout.section('01',t('Istoricul distribuit','Shared history'));
    layout.table([{label:t('Înregistrare','Record'),ratio:.45},{label:t('Dată','Date'),ratio:.18},
      {label:t('Kilometraj','Mileage'),ratio:.17},{label:t('Cost','Cost'),ratio:.20,right:true}],
      snapshot.records.map(row=>[row.title+' · '+row.category+(row.ocrFields?'\n'+passportSource(row,en):''),row.date??'—',
        row.odometer==null?'—':row.odometer.toLocaleString(locale)+' km',
        row.amountBani===undefined?'—':money.format(row.amountBani/100)]));
    return new Response(await layout.finish(),{headers:{...headers,'Content-Type':'application/pdf',
      'X-Content-Type-Options':'nosniff','Content-Disposition':'attachment; filename="autocare-passport.pdf"'}});
  } catch {
    return new Response('Unavailable',{status:404,headers});
  }
}
