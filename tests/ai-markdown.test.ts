import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {AiMarkdown} from '../src/components/application/ai-markdown';

test('Premium workspace links open in the app and unapproved relative URLs remain text', () => {
  const rendered = renderToStaticMarkup(createElement(AiMarkdown,{text:[
    '[Scan](/cont?tab=AutoCare+AI&scan=1)',
    '[Digital Passport](/cont?tab=Premium#premium-mechanic-folder)',
    '[Redirect](//untrusted.example)',
    '[Action](/api/v1/billing/checkout)',
  ].join('\n\n')}));
  assert.match(rendered, /href="\/cont\?tab=AutoCare\+AI&amp;scan=1"/);
  assert.match(rendered, /href="\/cont\?tab=Premium#premium-mechanic-folder"/);
  assert.doesNotMatch(rendered,/href="(?:\/\/untrusted|\/api)/);
});
