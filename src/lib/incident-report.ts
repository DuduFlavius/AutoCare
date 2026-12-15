import {reportLayout} from './report-layout';
import {decodeBytes,incidentSchema,type Incident} from './signature27-vault';

export async function incidentReport(incident:Incident,vehicle:string,language:'ro'|'en',now=new Date()) {
  const validated=incidentSchema.parse(incident);
  const en=language==='en';
  const date=validated.occurredAt.replace('T',' ');
  const pdf=await reportLayout({
    title:en?'Incident file':'Dosarul incidentului',edition:'Accident Assist',period:date,
    subtitle:en?'Personal record. It does not replace an official accident statement.':'Dosar personal. Nu înlocuiește constatarea amiabilă oficială.',
    generated:new Intl.DateTimeFormat(en?'en-GB':'ro-RO',{dateStyle:'medium'}).format(now),en,
  });
  const fields=[
    [en?'Vehicle':'Vehicul',vehicle],
    [en?'Local date and time':'Data și ora locală',date],
    [en?'Location':'Locul incidentului',validated.location],
    [en?'People and vehicles involved':'Persoane și vehicule implicate',validated.parties],
    [en?'Insurance':'Asigurări',validated.insurance],
    [en?'Notes':'Note',validated.notes],
  ];
  for (const [label,detail] of fields) if (detail) {
    pdf.paragraph(label!,{strong:true});
    pdf.paragraph(detail);
  }
  for(const [index,photo] of validated.photos.entries()) {
    pdf.section(String(index+1),en?'Photograph':'Fotografie');
    await pdf.photo(decodeBytes(photo.bytes),photo.mime);
  }
  return pdf.saveBytes();
}
