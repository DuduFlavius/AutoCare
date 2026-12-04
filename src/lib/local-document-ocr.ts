import { copyFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { AppError } from './service';
import { scanFieldsFromText } from './scan-fields';

const dependencies = join(process.cwd(),'node_modules');
let modelFolder: Promise<string> | undefined;
let active: symbol | undefined;

function prepareModels() {
  modelFolder ??= (async () => {
    const dir = join(tmpdir(), 'autocare-ocr-models-v1');
    await mkdir(dir, {recursive:true, mode:0o700});
    for (const language of ['ron','eng']) {
      const file = language + '.traineddata.gz';
      const source = join(dependencies,'@tesseract.js-data',language);
      await copyFile(join(source,'4.0.0_best_int',file),join(dir,file));
    }
    return dir;
  })().catch(error=>{ modelFolder = undefined; throw error; });
  return modelFolder;
}

async function readPdf(bytes: Buffer, recognize: (image: Buffer) => Promise<string>) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const fontPath=join(dependencies,'pdfjs-dist','standard_fonts')+'/';
  const job = getDocument({data:new Uint8Array(bytes), useSystemFonts:true, standardFontDataUrl:fontPath,
    enableXfa:false, disableFontFace:true, maxImageSize:16_000_000, stopAtErrors:true});
  try {
    const pdf = await job.promise;
    const pages = [];
    for (let i=1;i<=pdf.numPages;i++) {
      const page = await pdf.getPage(i);
      try {
        const content = await page.getTextContent();
        const text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('');
        const fields = scanFieldsFromText(text);
        if (fields.date && fields.number && (fields.amountRon !== null || fields.expiresAt !== null)) {
          pages.push(text);
          continue;
        }
        const original = page.getViewport({scale:1});
        const viewport = page.getViewport({scale:Math.min(3,1800/Math.max(original.width,original.height))});
        const {canvas,context} = (pdf.canvasFactory as {create(width:number,height:number):{
          canvas: HTMLCanvasElement & {toBuffer(type:'image/png'):Buffer}; context: CanvasRenderingContext2D;
        }}).create(Math.ceil(viewport.width),Math.ceil(viewport.height));
        await page.render({canvas,canvasContext:context,viewport}).promise;
        const scanned = await recognize(canvas.toBuffer('image/png'));
        pages.push(scanned.trim() ? scanned : text);
      } finally { page.cleanup(); }
    }
    return pages.join('\n');
  } finally { await job.destroy(); }
}

export async function localDocumentOcr(bytes: Buffer, mime: string) {
  if (active) throw new AppError(429, 'Scanarea este ocupată. Încearcă din nou în câteva secunde.');
  const request = Symbol();
  active = request;
  let worker: Worker | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let expired = false;
  const operation = async () => {
    const recognize = async (input: Buffer) => {
      if (expired) throw new Error('OCR_TIMEOUT');
      worker ??= await createWorker(['ron','eng'],OEM.LSTM_ONLY,{
        langPath:await prepareModels(),cacheMethod:'none',
        workerPath:join(dependencies,'tesseract.js','src','worker-script','node','index.js'),
        corePath:join(dependencies,'tesseract.js-core','tesseract-core-lstm.wasm.js'),
        errorHandler:()=>{},
      });
      if (expired) throw new Error('OCR_TIMEOUT');
      await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
      return (await worker.recognize(input)).data.text;
    };
    if (mime!=='application/pdf') {
      const prepared=await sharp(bytes,{limitInputPixels:24_000_000}).rotate().resize({
        width:1800,height:1800,fit:'inside',withoutEnlargement:true,
      }).flatten({background:'white'}).grayscale().normalize().png().toBuffer();
      const parse=async(image:Buffer)=>scanFieldsFromText(await recognize(image));
      const first=await parse(prepared);
      const signal=(fields:ReturnType<typeof scanFieldsFromText>)=>
        Number(fields.category!=='Alt document')+Number(fields.number!==null)+Number(fields.date!==null)+
        Number(fields.expiresAt!==null)+Number(fields.amountRon!==null)+Number(fields.odometer!==undefined);
      if (signal(first)>=2 || first.odometer!==undefined) return first;
      const candidates=[first];
      for(const rotation of [90,270,180]) {
        const image=await sharp(prepared).rotate(rotation).png().toBuffer();
        candidates.push(await parse(image));
      }
      const strongest=Math.max(...candidates.map(signal));
      const winners=candidates.filter(fields=>signal(fields)===strongest);
      return strongest>=2 && new Set(winners.map(fields=>JSON.stringify(fields))).size===1
        ? winners[0] : first;
    }
    return scanFieldsFromText(await readPdf(bytes,recognize));
  };
  const processing = operation().finally(async ()=>{
    try { await worker?.terminate(); } finally { if (active === request) active = undefined; }
  });
  try {
    return await Promise.race([processing,new Promise<never>((_,reject)=>{
      timeout = setTimeout(()=>{ expired=true; if (active === request) active=undefined; void worker?.terminate().catch(()=>{}); reject(new Error('OCR_TIMEOUT')); },20_000);
    })]);
  } catch {
    throw new AppError(422,'Citirea documentului nu a reușit. Poți continua cu completarea manuală.');
  } finally { clearTimeout(timeout); }
}
