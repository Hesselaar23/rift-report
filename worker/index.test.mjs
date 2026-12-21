import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { liveNow } from './index.js';

const live = { windows: [{ slug: 'a', from: '2027-02-11T10:00:00.000Z', to: '2027-02-15T12:00:00.000Z' }] };
const assets = (body) => ({ fetch: async () => new Response(JSON.stringify(body)) });

test('liveNow: only windows that include the moment', () => {
  assert.deepEqual(liveNow(live, Date.parse('2027-02-12T00:00:00Z')).map((w) => w.slug), ['a']);
  assert.deepEqual(liveNow(live, Date.parse('2027-02-16T00:00:00Z')), []);
  assert.deepEqual(liveNow(null, Date.now()), []);
});

test('the timer starts the update only while an event is live', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 204 }); };
  const log = console.log;
  console.log = () => {};
  try {
    const env = { ASSETS: assets(live), GITHUB_TOKEN: 't' };
    await worker.scheduled({ scheduledTime: Date.parse('2027-03-01T00:00:00Z') }, env);
    assert.equal(calls.length, 0);
    await worker.scheduled({ scheduledTime: Date.parse('2027-02-13T00:00:00Z') }, env);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.github.com/repos/Hesselaar23/rift-report/actions/workflows/update.yml/dispatches');
    assert.equal(calls[0].init.headers.authorization, 'Bearer t');
    assert.deepEqual(JSON.parse(calls[0].init.body), { ref: 'main' });
    await worker.scheduled({ scheduledTime: Date.parse('2027-02-13T00:00:00Z') }, { ASSETS: assets(live) });
    assert.equal(calls.length, 1, 'no token, no request');
  } finally {
    globalThis.fetch = realFetch;
    console.log = log;
  }
});

test('the old address redirects to the same page at the new one', async () => {
  const env = { ASSETS: { fetch: async () => new Response('site') } };
  const res = await worker.fetch(new Request('https://riftbound.hesselaar.dev/events/houston-rq?x=1#top'), env);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://riftreport.hesselaar.dev/events/houston-rq?x=1#top');
  const same = await worker.fetch(new Request('https://riftreport.hesselaar.dev/og.png'), env);
  assert.equal(await same.text(), 'site');
});

test('an event folded into another redirects there, with the pages under it', async () => {
  const go = (path) => worker.fetch(new Request(`https://riftreport.hesselaar.dev${path}`), { ASSETS: assets({}) });
  let res = await go('/event/best-ofs-for-the-north-american-championship');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://riftreport.hesselaar.dev/event/vegas-rc');
  res = await go('/event/best-ofs-for-the-north-american-championship/player/a-turtle');
  assert.equal(res.headers.get('location'), 'https://riftreport.hesselaar.dev/event/vegas-rc/player/a-turtle');
});
