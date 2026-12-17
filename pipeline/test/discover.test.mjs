import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  needingDiscovery, searchUrl, searchResults, eventIdsIn, eventFromPage, isScheduledEvent, bestMatch, cityArticles,
  withDiscovered, coordsFrom, venueQuery,
} from '../lib/discover.mjs';
import { eventPage } from './fixtures/riot-event-page.mjs';

const madrid = { slug: 'madrid-regional-2027', name: 'Riftbound Regional Madrid', kind: 'REGIONAL', city: 'Madrid', location: 'Madrid, Spain', venue: 'IFEMA Madrid', start: '2027-02-05', end: '2027-02-07' };
const ifema = { lat: 40.4664, lng: -3.6172 };

test('discovery window: from two weeks before an event until two days after; only events without an id', () => {
  const s = [madrid, { ...madrid, slug: 'b', rosterEventId: '1' }];
  assert.deepEqual(needingDiscovery(s, '2027-01-20T00:00:00Z'), []);
  assert.deepEqual(needingDiscovery(s, '2027-01-23T00:00:00Z').map((e) => e.slug), ['madrid-regional-2027']);
  assert.deepEqual(needingDiscovery(s, '2027-02-10T00:00:00Z'), []);
});

test('the search asks for premier events near the venue from the day before', () => {
  const u = new URL(searchUrl(ifema, madrid));
  const v = JSON.parse(u.searchParams.get('variables'));
  assert.deepEqual(v.filter.rb.coords, { latitude: 40.4664, longitude: -3.6172 });
  assert.equal(v.filter.rb.startDate, '2027-02-04T00:00:00.000Z');
  assert.deepEqual(v.filter.rb.types, ['REGIONAL', 'CONTINENTAL', 'WORLD_CHAMPIONSHIP']);
  assert.equal(venueQuery(madrid), 'IFEMA Madrid, Madrid, Spain');
  assert.deepEqual(coordsFrom([{ lat: '40.4664', lon: '-3.6172' }]), ifema);
  assert.equal(coordsFrom([]), null);
});

test('search results; an API error throws', () => {
  const body = { data: { competeTournamentSearch: { edges: [{ node: { tournament: {
    id: '42', name: 'Riftbound Regional Madrid', startsAt: '2027-02-05T08:00:00Z', config: { tournamentType: 'REGIONAL' },
    tournamentLocation: { city: 'Madrid', latitude: 40.46, longitude: -3.61 }, registrantCounts: [{ count: 900, status: 'REGISTERED' }],
  } } }] } } };
  assert.deepEqual(searchResults(body), [{ id: '42', name: 'Riftbound Regional Madrid', type: 'REGIONAL', startsAt: '2027-02-05T08:00:00Z', city: 'Madrid', lat: 40.46, lng: -3.61, registered: 900 }]);
  assert.throws(() => searchResults({ errors: [{ message: 'PersistedQueryNotFound' }] }), /PersistedQueryNotFound/);
});

test('event page links and the event\'s own details from its page', () => {
  assert.deepEqual(eventIdsIn('<a href="https://playriftbound.com/en-US/events/117670866933751199">x</a> \\"/en-US/events/117670866933751199\\" /events/123'), ['117670866933751199']);
  const html = eventPage({ id: '117800000000000001', name: 'Riftbound Regional Madrid', startsAt: '2027-02-05T08:00:00Z', city: 'Madrid', lat: 40.46, lng: -3.61 });
  assert.deepEqual(eventFromPage(html, '117800000000000001'), {
    id: '117800000000000001', name: 'Riftbound Regional Madrid', type: 'REGIONAL', startsAt: '2027-02-05T08:00:00Z', city: 'Madrid', lat: 40.46, lng: -3.61, registered: 300,
  });
  assert.equal(eventFromPage(html, '999'), null);
});

test('a match: premier type, within the dates, same city or near the venue', () => {
  const f = { id: '1', name: 'x', type: 'REGIONAL', startsAt: '2027-02-05T08:00:00Z', city: 'Madrid', lat: 40.46, lng: -3.61, registered: 1 };
  assert.ok(isScheduledEvent(f, madrid, null));
  assert.ok(isScheduledEvent({ ...f, startsAt: '2027-02-04T23:00:00Z' }, madrid, null), 'a day early (time zones)');
  assert.ok(isScheduledEvent({ ...f, city: 'Ifema' }, madrid, ifema), 'another city name, near the venue');
  assert.ok(!isScheduledEvent({ ...f, city: 'Ifema' }, madrid, null));
  assert.ok(!isScheduledEvent({ ...f, type: 'NEXUS_NIGHT' }, madrid, null));
  assert.ok(!isScheduledEvent({ ...f, startsAt: '2027-02-12T08:00:00Z' }, madrid, null));
  assert.ok(!isScheduledEvent({ ...f, city: 'Barcelona', lat: 41.38, lng: 2.17 }, madrid, ifema));
  assert.equal(bestMatch([{ ...f, id: 'a', registered: 100 }, { ...f, id: 'b', registered: 900 }]).id, 'b');
  assert.equal(bestMatch([]), null);
});

test('news articles naming the city; discovered ids fill the schedule', () => {
  const index = JSON.stringify(['/en-us/news/announcements/eyes-on-madrid-what-to-know/', '/en-us/news/organizedplay/madrids-top-decks', '/en-us/news/announcements/madridista']);
  assert.deepEqual(cityArticles(index, 'Madrid'), ['https://playriftbound.com/en-us/news/announcements/eyes-on-madrid-what-to-know/']);
  assert.deepEqual(withDiscovered([madrid], { found: { 'madrid-regional-2027': { rosterEventId: '42' } } })[0].rosterEventId, '42');
});
