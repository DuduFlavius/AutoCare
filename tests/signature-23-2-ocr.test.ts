import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {PDFDocument} from 'pdf-lib';
import {localDocumentOcr} from '../src/lib/local-document-ocr';
import {scanFieldsFromText,type ScanFields} from '../src/lib/scan-fields';
import {issueScanProof,unchangedOcrFields} from '../src/lib/scan-provenance';

const samples: {title:string; lines:string[]; expected:ScanFields; format:'png'|'jpeg'|'pdf'}[] = [
  {title:'invoice',format:'pdf',lines:['FACTURĂ','NR FACTURA: AC-821','DATA EMITERII: 17.11.2026','TOTAL DE PLATA: 1.240,50 RON'],
    expected:{category:'Factură',number:'AC-821',date:'2026-11-17',expiresAt:null,amountRon:1240.5}},
  {title:'receipt',format:'jpeg',lines:['BON FISCAL','NR BON: BF-724','DATA: 05.11.2026','TOTAL: 189,40 LEI'],
    expected:{category:'Bon fiscal',number:'BF-724',date:'2026-11-05',expiresAt:null,amountRon:189.4}},
  {title:'vehicle document',format:'png',lines:['ASIGURARE RCA','NR POLITA: TEST-429','DATA EMITERII: 03.10.2026','VALABIL PANA LA: 02.10.2027','COST DOCUMENT: 570,00 RON'],
    expected:{category:'RCA',number:'TEST-429',date:'2026-10-03',expiresAt:'2027-10-02',amountRon:570}},
];
test('real OCR reads known values from a raster PDF invoice, a JPEG receipt and a PNG policy', {timeout:60_000},async()=>{
  for (const sample of samples) {
    const height=150+95*sample.lines.length;
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1250" height="'+height+'"><rect width="100%" height="100%" fill="white"/>'+
      sample.lines.map((line,i)=>'<text x="60" y="'+(95+i*95)+'" font-size="46" font-family="DejaVu Sans">'+line+'</text>').join('')+'</svg>';
    const image=sharp(Buffer.from(svg));
    let bytes=sample.format==='jpeg'?await image.rotate(2,{background:'#fff'}).jpeg({quality:72}).toBuffer():await image.png().toBuffer();
    if(sample.format==='pdf'){
      const pdf=await PDFDocument.create(), picture=await pdf.embedPng(bytes);
      pdf.addPage([625,height/2]).drawImage(picture,{x:0,y:0,width:625,height:height/2});
      bytes=Buffer.from(await pdf.save());
    }
    const before=performance.now();
    const actual=await localDocumentOcr(bytes,sample.format==='pdf'?'application/pdf':'image/'+sample.format);
    const matched=Object.keys(sample.expected).filter(key=>actual[key as keyof ScanFields]===sample.expected[key as keyof ScanFields]).length;
    console.log('OCR '+sample.title+' '+matched+'/5 exact fields in '+Math.round(performance.now()-before)+' ms',actual);
    assert.deepEqual(actual,sample.expected,sample.title);
  }
});
test('OCR parsing ignores invalid dates, unlabeled values, conflicting totals and foreign currency',()=>{
  assert.deepEqual(scanFieldsFromText('INVOICE\nDATE OF ISSUE: 31/02/2025\nTOTAL 20.00 EUR\n1,200.00\nTOTAL 13.00 RON\nAMOUNT DUE 15.00 RON'),
    {category:'Factură',number:null,date:null,expiresAt:null,amountRon:null});
});
test('OCR proof is scoped to account, car, original file, time and exactly unchanged fields',()=>{
  const past=process.env.BETTER_AUTH_SECRET;
  process.env.BETTER_AUTH_SECRET='signature-232-fixture-secret-only';
  try {
    const fields=samples[0].expected,file=Buffer.from('invoice'), proof=issueScanProof('owner','car',file,fields,1);
    assert.deepEqual(unchangedOcrFields('owner','car',file,{...fields,number:'EDIT'},proof,2),['category','date','amountRon']);
    for (const args of [['other','car',file,2],['owner','other',file,2],['owner','car',Buffer.from('other'),2],['owner','car',file,2_000_000]] as const) {
      assert.deepEqual(unchangedOcrFields(args[0],args[1],args[2],fields,proof,args[3]),[]);
    }
  } finally { if(past===undefined)delete process.env.BETTER_AUTH_SECRET;else process.env.BETTER_AUTH_SECRET=past; }
});

test('Signature 26 extracts only explicitly labeled fuel quantities and mileage', () => {
  const receipt=scanFieldsFromText('BON FISCAL\nMOTORINA\nVOLUM: 24,50 L\nTOTAL 185,00 RON');
  assert.equal(receipt.category,'Bon combustibil');
  assert.equal(receipt.liters,24.5);
  assert.equal(receipt.amountRon,185);
  assert.equal(scanFieldsFromText('ODO 172.540 KM').odometer,172540);
  assert.equal(scanFieldsFromText('ODO 172540 KM\nODO 172555 KM').odometer,undefined);
  assert.equal(scanFieldsFromText('172540').odometer,undefined);
});

test('Signature 26.1 OCR corpus covers rotated receipts, VAT, vehicle papers, odometer and degraded scans', {timeout:70_000},async()=>{
  const corpus:{name:string;lines:string[];expected:Partial<ScanFields>;angle?:number;blur?:number}[]=[
    {name:'sideways fuel JPEG',angle:90,lines:['BON FISCAL','MOTORINA','DATA: 05.11.2026','VOLUM: 24,50 L','TOTAL: 185,00 RON','TVA: 29,54 RON'],
      expected:{category:'Bon combustibil',date:'2026-11-05',amountRon:185,liters:24.5,vatRon:29.54}},
    {name:'slightly skewed service invoice',angle:-3,lines:['FACTURA SERVICE AUTO','NR FACTURA: SV-804','DATA EMITERII: 17.11.2026','TOTAL DE PLATA: 1.240,50 RON','TOTAL TVA: 198,06 RON','KILOMETRAJ: 172.540 KM'],
      expected:{category:'Factură service',number:'SV-804',date:'2026-11-17',vatRon:198.06,amountRon:1240.5,odometer:172540}},
    {name:'ITP date',lines:['INSPECTIE TEHNICA PERIODICA','VALABIL PANA LA: 28.12.2027'],
      expected:{category:'ITP',expiresAt:'2027-12-28',amountRon:null}},
    {name:'incomplete registration',lines:['CERTIFICAT DE INMATRICULARE','NR DOCUMENT: TT-298'],
      expected:{category:'Talon',number:'TT-298',date:null,expiresAt:null,amountRon:null}},
    {name:'odometer photo',lines:['ODO 172.540 KM'],expected:{category:'Evidență kilometraj',odometer:172540,amountRon:null}},
    {name:'blurred irrelevant text',blur:16,lines:['PROBA FARA VALORI'],expected:{amountRon:null,date:null,expiresAt:null,odometer:undefined}},
  ];
  for(const sample of corpus) {
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1250" height="'+(130+85*sample.lines.length)+'"><rect width="100%" height="100%" fill="white"/>'+
      sample.lines.map((line,i)=>'<text x="60" y="'+(86+85*i)+'" font-size="46" font-family="DejaVu Sans">'+line+'</text>').join('')+'</svg>';
    let pipeline=sharp(Buffer.from(svg));
    if(sample.angle) pipeline=pipeline.rotate(sample.angle,{background:'#fff'});
    if(sample.blur) pipeline=pipeline.blur(sample.blur);
    const start=performance.now();
    const actual=await localDocumentOcr(await pipeline.jpeg({quality:72}).toBuffer(),'image/jpeg');
    for(const [key,value] of Object.entries(sample.expected)) assert.equal(actual[key as keyof ScanFields],value,sample.name+' '+key);
    console.log('OCR26.1 '+sample.name+' '+Object.keys(sample.expected).length+' assertions in '+Math.round(performance.now()-start)+'ms');
  }
});

test('conflicting dates and VAT stay unconfirmed; a VAT-only line cannot become the gross total',()=>{
  const result=scanFieldsFromText('FACTURA\nDATA: 2026-11-01\nDATA: 2026-11-02\nTOTAL: 100,00 RON\nTVA: 19,00 RON\nTOTAL TVA: 21,00 RON');
  assert.equal(result.date,null);
  assert.equal(result.amountRon,100);
  assert.equal(result.vatRon,undefined);
  assert.equal(scanFieldsFromText('FACTURA\nTOTAL TVA: 19,00 RON').amountRon,null);
  assert.equal(scanFieldsFromText('FACTURA\nTOTAL: 15,00 RON\nTVA: 19,00 RON').vatRon,undefined);
});
