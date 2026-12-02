import assert from 'node:assert/strict';
import test from 'node:test';
import { emailTemplates, renderEmail } from '../src/lib/email-templates';
import { englishEmailCopy } from '../src/lib/email-copy-en';
import { mailSubjects } from '../src/lib/mail-subjects';
import { mailTopics } from '../src/lib/mail-topics';

test('Mail Studio has 150 reusable bilingual templates and 300 nonduplicate subjects in each language', () => {
  assert.equal(Object.keys(emailTemplates).length, 150);
  const knownTopics = new Set<string>(mailTopics.map(item => item.id));
  const normalize = (value: string) => value.toLocaleLowerCase().trim().replace(/[.!?]+$/, '');
  for (const language of ['ro', 'en'] as const) {
    assert.equal(new Set(mailSubjects.map(subject => normalize(subject[language]))).size, 300);
    for (const entry of mailSubjects) {
      const template = emailTemplates[entry.template];
      assert.ok(knownTopics.has(entry.topic), entry.id);
      const translation = englishEmailCopy[entry.template];
      assert.ok(translation?.title && translation.body && translation.cta, entry.id);
      const mail = renderEmail(entry.template, { language, subject: entry[language] }, 'https://www.autocareapp.ro');
      assert.equal(mail.subject, entry[language], entry.id);
      assert.match(mail.html, new RegExp('<html lang="' + language + '">'));
      assert.ok(mail.text.includes(language === 'en' ? translation.body : template.body), entry.id);
    }
  }
});
