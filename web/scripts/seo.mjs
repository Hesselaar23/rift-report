// After `vite build`: the small summaries the Worker reads to give each page its own title,
// description and text (dist/data/seo/), and dist/sitemap.xml. See src/lib/pageMeta.ts.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { playerShard, seoEvent, seoPlayer, sitemap } from '../src/lib/pageMeta.ts';

const web = join(import.meta.dirname, '..');
const dist = join(web, 'dist');
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

const site = read(join(web, 'src/data/site.json'));
const events = site.events.map((e) => seoEvent(read(join(dist, 'data/events', `${e.slug}.json`))));
const players = read(join(dist, 'data/players.json')).map(seoPlayer);
const index = { events, playerCount: players.length, deckCount: site.events.reduce((n, e) => n + e.deckCount, 0) };

const out = join(dist, 'data/seo');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'players'), { recursive: true });
writeFileSync(join(out, 'events.json'), JSON.stringify(index));
const shards = new Map();
for (const p of players) {
  const k = playerShard(p.slug);
  if (!shards.has(k)) shards.set(k, {});
  shards.get(k)[p.slug] = p;
}
for (const [k, v] of shards) writeFileSync(join(out, 'players', `${k}.json`), JSON.stringify(v));
writeFileSync(join(dist, 'sitemap.xml'), sitemap(index, players.map((p) => p.slug)));
console.log(`seo: ${events.length} events, ${players.length} players in ${shards.size} files, sitemap written`);
