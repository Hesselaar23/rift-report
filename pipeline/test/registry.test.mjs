import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferKind, cityFromTitle, upsertFromArticle } from '../lib/registry.mjs';

// Inline seed: the real data/events.registry.json grows as the updater runs.
const seed = { entries: [
  { articleSlug: 'vancouvers-top-decks', slug: 'vancouver-rq', name: 'Vancouver Regional Qualifier', kind: 'RQ', city: 'Vancouver', location: 'Vancouver, Canada', date: '2026-06-04' },
  { articleSlug: 'vegas-top-decks', slug: 'vegas-rc', name: 'North American Regional Championship', kind: 'RC', city: 'Las Vegas', location: 'Las Vegas Convention Center, NV, USA', date: '2026-12-11', rosterEventId: '117670866933751199' },
] };

test('cityFromTitle strips the possessive "Top Decks" suffix', () => {
  assert.equal(cityFromTitle('Vancouver’s Top Decks'), 'Vancouver');
  assert.equal(cityFromTitle("Los Angeles' Top Decks"), 'Los Angeles');
});

test('cityFromTitle turns an all-caps heading into title case', () => {
  assert.equal(cityFromTitle('HARTFORD’S TOP DECKS'), 'Hartford');
});

test("inferKind uses the title only (RQ leads mention the Championship as a qualification target)", () => {
  assert.equal(inferKind("Best Ofs for the European Championship", ""), "RC");
  assert.equal(inferKind("Vegas’ Top Decks", "players fought for a spot at the European Regional Championship"), "RQ");
  assert.equal(inferKind("Lille’s Top Decks", ""), "RQ");
});

test('a known article never changes the registry (owner edits win)', () => {
  const { registry, added } = upsertFromArticle(seed, { articleSlug: 'vancouvers-top-decks', title: 'Totally Different', lead: '', published: '2020-01-01' });
  assert.equal(added, null);
  assert.deepEqual(registry, seed);
});

test('a new RQ article adds a derived entry', () => {
  const { registry, added } = upsertFromArticle(seed, { articleSlug: 'lilles-top-decks', title: 'Lille’s Top Decks', lead: '', published: '2026-05-02' });
  assert.deepEqual(added, { articleSlug: 'lilles-top-decks', slug: 'lille-rq', name: 'Lille Regional Qualifier', kind: 'RQ', city: 'Lille', location: 'Lille', date: '2026-05-02' });
  assert.equal(registry.entries.length, seed.entries.length + 1);
  assert.deepEqual(registry.entries.map((e) => e.articleSlug), [...registry.entries.map((e) => e.articleSlug)].sort());
  assert.equal(seed.entries.length, 2, "input not mutated");
});

test("a Championship title gives an RC entry (named from the title for the owner to tidy)", () => {
  const { added } = upsertFromArticle(seed, { articleSlug: "worlds-top-decks", title: "The World Championship Top Decks", lead: "", published: null });
  assert.equal(added.kind, "RC");
});

test("a Best Ofs article joins its championship instead of becoming an event", () => {
  const reg = { entries: [
    ...seed.entries,
    { slug: "na-rc-2026", name: "North American Regional Championship", kind: "RC", city: "Las Vegas", location: "", date: "2026-12-11" },
    { slug: "old-na-rc", name: "North American Regional Championship", kind: "RC", city: "Dallas", location: "", date: "2026-03-01" },
  ] };
  const up = upsertFromArticle(reg, { articleSlug: "best-ofs-for-the-north-american-championship", title: "Best-Ofs for the North American Championship", lead: "", published: "2026-12-17T10:00:00Z" });
  assert.equal(up.added, null);
  assert.equal(up.linked, "na-rc-2026");
  assert.equal(up.registry.entries.length, reg.entries.length);
  assert.equal(up.registry.entries.find((e) => e.slug === "na-rc-2026").articleSlug, "best-ofs-for-the-north-american-championship");
  assert.equal(up.registry.entries.find((e) => e.slug === "old-na-rc").articleSlug, undefined);
});

test("a Best Ofs article for a championship that isn't listed yet waits", () => {
  const up = upsertFromArticle(seed, { articleSlug: "best-ofs-for-the-asia-championship", title: "Best Ofs for the Asia Championship", lead: "", published: "2027-01-20" });
  assert.equal(up.added, null);
  assert.equal(up.waiting, "Asia");
  assert.equal(up.registry, seed);
});

test('a derived slug that already exists gets -2', () => {
  const { added } = upsertFromArticle(seed, { articleSlug: 'vancouvers-top-decks-2027', title: 'Vancouver’s Top Decks', lead: '', published: null });
  assert.equal(added.slug, 'vancouver-rq-2');
});

test('a title without the "City’s Top Decks" pattern still gets an entry to fix by hand', () => {
  const { added } = upsertFromArticle(seed, { articleSlug: 'worlds-best-decks', title: 'THE BEST DECKS OF WORLDS', lead: '', published: null });
  assert.deepEqual(added, { articleSlug: 'worlds-best-decks', slug: 'worlds-best-decks', name: 'The Best Decks Of Worlds', kind: 'RQ', city: '', location: '', date: null });
});
