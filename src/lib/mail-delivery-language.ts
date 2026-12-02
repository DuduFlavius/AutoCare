import { escapeHtml, renderEmail, type EmailTemplate, type TemplateInput } from './email-templates';

export const mailLanguageModes = ['account','ro','en','both'] as const;
export type MailLanguageMode = typeof mailLanguageModes[number];
export type EnglishMessage = {subject:string;message:string;ctaLabel:string};

export function renderStudioEmail(template:EmailTemplate, input:TemplateInput, mode:MailLanguageMode='account', english?:EnglishMessage|null) {
  if(mode==='account')return renderEmail(template,{...input,...(input.language==='en'?english:{})});
  if(mode==='en')return renderEmail(template,{...input,...english,language:'en'});
  const romanian=renderEmail(template,{...input,language:'ro'});
  if(mode==='ro')return romanian;
  const translated=renderEmail(template,{...input,...english,language:'en'});
  const subject=romanian.subject===translated.subject ? romanian.subject : (romanian.subject+' / '+translated.subject).slice(0,180);
  const englishBody=translated.html.slice(translated.html.indexOf('>',translated.html.indexOf('<body '))+1,translated.html.lastIndexOf('</body>'));
  const html=romanian.html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+escapeHtml(subject)+'</title>')
    .replace('</body>',()=>'<section lang="en" aria-label="English version">'+englishBody+'</section></body>');
  return {...romanian,subject,html,text:romanian.text+'\n\n—— English version ——\n\n'+translated.text};
}
