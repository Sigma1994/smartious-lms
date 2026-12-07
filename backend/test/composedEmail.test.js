const test = require('node:test');
const assert = require('node:assert');
const { renderComposedEmail, personalise, paragraphsOf, senderFrom, firstName } = require('../src/lib/composedEmail');

test('no Dear is added: the letter starts with what the writer typed', () => {
  const { html, text } = renderComposedEmail({ subject: 'S', bodyText: 'Dear Mrs Otieno,\n\nThank you.', recipientName: 'Achieng Otieno', sender: { name: 'Jane Wanjiru', title: 'Director of Studies' } });
  assert.equal((html.match(/Dear /g) || []).length, 1);
  assert.ok(text.startsWith('Dear Mrs Otieno,'));
});

test('closing comes from the sender', () => {
  const { html, text } = renderComposedEmail({ subject: 'S', bodyText: 'Hello,\n\nBody.', sender: { name: 'Jane Wanjiru', title: 'Director of Studies' } });
  assert.match(html, /Kind regards,/);
  assert.match(html, /Jane Wanjiru/);
  assert.match(text, /Kind regards,\n\nJane Wanjiru\nDirector of Studies\nSmartious Homeschool & eSchool/);
});

test('a typed closing is replaced, not repeated', () => {
  assert.deepEqual(paragraphsOf('Dear A,\n\nBody.\n\nWarm regards,'), ['Dear A,', 'Body.']);
  assert.deepEqual(paragraphsOf('Dear A,\n\nBody.\n\nKind regards,\nJane\nDean'), ['Dear A,', 'Body.']);
  assert.deepEqual(paragraphsOf('Dear A,\n\nBody.\nBest regards,\nJane'), ['Dear A,', 'Body.']);
  // "Regards" in the middle of a sentence stays
  assert.deepEqual(paragraphsOf('Dear A,\n\nRegards to the family, we hope all is well.\n\nSee you soon.'), ['Dear A,', 'Regards to the family, we hope all is well.', 'See you soon.']);
  const { html } = renderComposedEmail({ subject: 'S', bodyText: 'Dear A,\n\nBody.\n\nWarm regards,', sender: { name: 'J' } });
  assert.equal((html.match(/regards/gi) || []).length, 1);
});

test('{first name} greets each recipient', () => {
  assert.equal(personalise('Dear {first name},', 'Achieng Otieno'), 'Dear Achieng,');
  assert.equal(personalise('Dear {First Name},', 'Mrs Otieno'), 'Dear Mrs Otieno,');
  assert.equal(personalise('Dear {name},', 'Achieng Otieno'), 'Dear Achieng Otieno,');
  assert.equal(personalise('Dear {first name},', ''), 'Dear Sir or Madam,');
  assert.equal(personalise('Dear {first name},', '', 'Colleague'), 'Dear Colleague,');
  assert.equal(firstName('Dr Amina Hassan'), 'Dr Amina');
});

test('sender title: job title first, else the role title', () => {
  assert.deepEqual(senderFrom({ firstName: 'Jane', lastName: 'W', role: 'dos', jobTitle: 'Head of Academics' }), { name: 'Jane W', title: 'Head of Academics' });
  assert.equal(senderFrom({ firstName: 'Tom', lastName: 'K', role: 'teacher' }).title, 'Teacher');
  assert.equal(senderFrom({ firstName: 'Ann', lastName: 'B', role: 'student' }).title, 'Student');
});

test('attachments are listed and text is escaped', () => {
  const { html, text } = renderComposedEmail({ subject: 'S', bodyText: 'Dear A,\n\n<b>x</b>', sender: { name: 'J' }, attachments: [{ filename: 'Invoice.pdf' }] });
  assert.match(html, /Attached to this email/);
  assert.match(html, /Invoice\.pdf/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(text, /- Invoice\.pdf/);
});
