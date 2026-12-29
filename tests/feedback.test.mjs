import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { GET, POST } from '../api/feedback.js';

let sent, answer;
beforeEach(() => {
  process.env.RESEND_API_KEY = 'k'; process.env.FEEDBACK_TO = 'me@example.com'; delete process.env.APP_PASSCODE;
  sent = []; answer = () => Response.json({ id: '1' });
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return answer(); };
});
let next = 0;
const send = (body, ip = 'ip' + next++) => POST(new Request('https://x/api/feedback', { method: 'POST', headers: { 'x-real-ip': ip }, body: JSON.stringify(body) }));

test('off until it has a key and an address', async () => {
  delete process.env.FEEDBACK_TO;
  assert.equal((await GET(new Request('https://x/api/feedback'))).status, 503); assert.equal((await send({ text: 'hi' })).status, 503); assert.equal(sent.length, 0);
});
test('the key is also found under the name it was saved as', async () => {
  delete process.env.RESEND_API_KEY; process.env.Resend = 'k2';
  assert.equal((await GET(new Request('https://x/api/feedback'))).status, 200); delete process.env.Resend;
});
test('emails the words and the language, and nothing about who', async () => {
  assert.equal((await send({ text: '  bus 15 was wrong  ', lang: 'ms', to: 'other@example.com' }, '1.2.3.4')).status, 200);
  assert.deepEqual(sent[0].to, ['me@example.com']); assert.equal(sent[0].text, 'bus 15 was wrong\n\nApp language: ms'); assert.equal(sent[0].attachments, undefined);
  assert.ok(!JSON.stringify(sent).includes('1.2.3.4'));
});
test('a screenshot is attached, and anything else is refused', async () => {
  assert.equal((await send({ text: 'see', shot: '/9j/4AAQSkZJRg==' })).status, 200);
  assert.deepEqual(sent[0].attachments, [{ filename: 'screenshot.jpg', content: '/9j/4AAQSkZJRg==' }]);
  for (const shot of ['iVBORw0KGgo=', 'https://x/a.jpg', 5, '/9j/' + 'A'.repeat(1_500_000)]) assert.equal((await send({ text: 'see', shot })).status, 400);
  assert.equal(sent.length, 1);
});
test('empty, long and non-text messages are refused', async () => {
  for (const body of [{}, { text: '   ' }, { text: 'a'.repeat(1001) }, { text: 5 }, null]) assert.equal((await send(body)).status, 400);
  assert.equal(sent.length, 0);
});
test('says so when the email service fails', async () => {
  answer = () => new Response('', { status: 429 });
  assert.equal((await send({ text: 'a' })).status, 502);
});
test('one address gets five a day', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await send({ text: 'a' }, 'same')).status, 200);
  assert.equal((await send({ text: 'a' }, 'same')).status, 429); assert.equal((await send({ text: 'a' })).status, 200);
});
