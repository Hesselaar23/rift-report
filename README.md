# Rift Report: Riftbound deck, meta and player explorer

Browse every Riftbound Regional Qualifier (RQ) and Regional Championship (RC) that Riot has
published results for: **legend meta breakdowns, full decklists, rosters, and a page per player**
with all of their published placements. All data comes from **official Riot Organized Play** pages
on playriftbound.com.

Live at **https://riftreport.hesselaar.dev**. It updates itself every 3 hours, and every 5 minutes
while an event is going on. The home page lists the next five events Riot has announced.

## How the data flows

```
playriftbound.com/en-us/news/   (all-news index, one page)
        │  results articles = slugs containing top-decks / best-decks / best-ofs
        ▼
pipeline/scrape.mjs             Playwright: the article tables render client-side
        ▼
pipeline/lib/parse.mjs          tables → legend meta + decks
        ▼
data/articles/<slug>.json       committed cache, one per article (only rewritten when content changes)
data/events.registry.json       one entry per article: slug, name, kind, city, location, date
data/rosters/<event>.json       optional full rosters (see "Event pages" below)
data/standings/<event>.json     official standings from the event page (see "Event pages" below)
data/cards.json                 card art index from Riot's official card gallery (kept if the gallery fails)
data/decklists/<event>.json     each player's decklist text from the event page (see "Event pages" below)
data/prices.json                card prices (TCGplayer market price via tcgcsv.com, refreshed when it publishes): by
                                card name (its cheapest printing, for deck prices) and by collector code (each version),
                                plus every printing Riot's gallery lacks (promos, Nexus Night and prize-wall cards,
                                metal cards, signatures, the basic runes' alternate arts) and each set's release date
data/fx.json                    the ECB's daily dollar rate, to show those prices in euros (dollars small after them)
data/legends.json               legend card codes ("unl-193") → names ("Vex, Gloomist"), from the same gallery
data/card-details.json         each printing's type, rarity, domains, costs, text, set and artist, from the same gallery
data/announcements/<slug>.json  events announced in organized-play news (tables of dates, city, venue); an article
                                is read once, and one that lists events is read again every run
data/schedule.json              hand-written upcoming events and event ids (see "Upcoming events" below)
data/discovered-events.json     event pages found automatically for scheduled events, and links checked and rejected
data/venues.json                each scheduled event's venue location (OpenStreetMap, looked up once), for the event search
data/errata/*.json              official card errata (new and printed text), one file per errata article linked from
                                playriftbound.com Rules and Releases; each article is fetched once
        ▼
pipeline/lib/site.mjs           events + players (+ legends filled in from champions)
        ▼
web/src/data/site.json          bundled: event list, legend art, player count, upcoming events
web/public/data/live.json       when each upcoming or unfinished event may be going on (read by the 5-minute timer)
web/public/data/players.json    fetched by the home, players and player pages: every player's results
web/public/data/cards.json      fetched when a card is opened: its details, newest errata, every version (alt art,
                                signature, reprints) and each version's market price. The basic runes list the Origins
                                rune and every alternate art. Versions Riot's gallery lacks show TCGplayer's picture,
                                else RiftHunt's (credited), else that of a twin sold another way (prize wall / Best Of
                                metal, serial-numbered), else for a metal card Riot's picture of the standard card (the
                                same art), else "No picture of this version yet"
data/rifthunt-pictures.json     pictures and artists from RiftHunt (rifthunt.com, a free fan card database: free for any
                                use, link back appreciated), fetched with new prices, for versions TCGplayer has no
                                picture of
web/public/data/events/*.json   fetched per event: decks, legend table, roster
```

`npm run update` (`pipeline/update.mjs`) does all of it. A run with nothing new changes no files.
If one article fails to load or parse, its last good cache is kept and the rest still update.
The run fails outright only when the index can't be loaded or every article fails.

### Scheduled run

`.github/workflows/update.yml` runs every 3 hours (GitHub may start it late), and on demand
(`gh workflow run update.yml`). It tests, updates, builds `web/`, deploys with
`wrangler deploy`, then commits any data changes back to `main`. It needs two repo secrets:
`CLOUDFLARE_API_TOKEN` (from the "Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID`.

### Every 5 minutes during events

GitHub's schedule is unreliable (runs come hours late or not at all), so a Cloudflare timer does
the live updates: `worker/index.js`, deployed with the site, wakes every 5 minutes, reads
`data/live.json` and, only while an event may be going on, starts the workflow through GitHub's
API. Outside events it does nothing. An event's window runs from its first day's midnight at UTC+14
to its last day's midnight at UTC-12 (the dates are local to a venue anywhere in the world), and
closes early once its standings are final. While an event is live, its page on the site fetches
the standings again every 5 minutes and shows a "Live" badge.

The timer needs one Cloudflare secret, `GITHUB_TOKEN`: a fine-grained GitHub token for this
repository only, with **Actions: Read and write**. Store it with
`npx wrangler secret put GITHUB_TOKEN` (or in the Cloudflare dashboard: Workers → rift-report →
Settings → Variables and Secrets). Without it the timer only logs that an event is live.

## Things you may want to edit by hand

**Upcoming events.** Riot's announcements are read automatically (the tables in organized-play
news, such as "Riftbound 2027 Premier Play"). To add an event they haven't announced, or to give
one an event id so its standings update live, add it to `data/schedule.json`:

```json
{ "entries": [
  { "slug": "madrid-regional-2027", "name": "Riftbound Regional Madrid", "kind": "REGIONAL",
    "city": "Madrid", "location": "Madrid, Spain", "start": "2027-02-05", "end": "2027-02-07",
    "confirmed": false, "rosterEventId": "…" }
] }
```

**Finding event pages.** From two weeks before an event until it ends, every update looks for its
page on playriftbound.com: Riot's event search around the venue (in case Riot lists the event), and
event page links in Riot's news index and in news articles naming the city ("eyes-on-madrid-…").
A page counts only when it says it's a Regional, Continental or World Championship, starting within
the event's dates, in its city or within 60 km of the venue. The id goes to
`data/discovered-events.json` and the live standings start. Riot marked the Las Vegas
Championship unlisted and linked it nowhere public before the event, so this can find nothing; then
put the event page link in `data/schedule.json` as `rosterEventId` (the full link or just the number).

`confirmed: false` shows "Not confirmed by Riot yet". When Riot announces an event in the same city
within a month of it, the announcement's details replace the hand-written ones, but the slug and
event ids are kept. An entry with `rosterEventId` (an event on playriftbound.com/events) or
`locatorEventId` (an event on the old organized-play site) is added to the registry, so its standings
are fetched from then on; its results article later attaches to that entry.

**New events.** When a new results article appears, the updater adds a registry entry derived
from its title (for example "Lille's Top Decks" becomes `lille-rq`, "Lille Regional Qualifier",
kind from whether the title says "Championship"), and logs `new event: …`. Entries are never
overwritten afterwards, so you can fix the name, kind, location or date in
`data/events.registry.json` and it sticks. Changing `slug` changes the event's URL.

**Merging players.** Players are matched cautiously: same handle (case-insensitive, team prefix
stripped) = same player. Each run logs likely splits:

```
possible duplicate: "alanzq" ↔ "dsg alanzq" (add to data/aliases.json to merge)
```

To merge, map the variant key to the canonical key in `data/aliases.json`:

```json
{ "alan zq": "alanzq" }
```

**Team prefixes.** `data/team-prefixes.json` lists team tags that are stripped from the front of a
handle ("CTCG Collin K" → "collin k"). Add a tag there when a team's players show up split.

**Card art.** Images come from Riot's official card gallery
(riftbound.leagueoflegends.com/en-us/card-gallery) and are loaded straight from Riot's image CDN at
the size needed. The daily run refreshes `data/cards.json`, so new sets get art automatically; cards
it can't match (usually typos in an article) show as a name tile.

**Legends.** Some articles (e.g. Houston) list only the champion. The legend is then filled in
when exactly one known legend matches that champion, and the site marks it "from champion".

**Event pages.** An event's page on playriftbound.com (`/en-US/events/<id>`) has its player list and,
once rounds are played, the official standings: every player's final rank, Swiss record, Day 2 and
top cut finish, and legend (no card lists). Add the event's id as `"rosterEventId"` to its registry
entry. The next run fetches the roster once into `data/rosters/<event>.json`, and fetches the
standings into `data/standings/<event>.json` on every run until the event is COMPLETED. With
standings, the event shows a champion, a standings table and a legend breakdown even before Riot
publishes decklists, and every player in it gets their placement on their player page.
The standings also hold every match each player played (round, opponent, result, game score) and the
top cut bracket.

**Events on the old organized-play site.** Events from before Riot's own event platform (the
European Regional Championship in Stuttgart, and most likely the Regional Qualifiers) ran on
locator.riftbound.uvsgames.com. Add the id from its event page (`/events/<id>`) as
`"locatorEventId"` to the registry entry. The next run fetches the same standings from that site's
public API (`pipeline/lib/locator.mjs`) into `data/standings/<event>.json`, until the event is
complete. Players are named by their event handle. The old site keeps decklists behind an organizer
login, so these events have no decklists beyond Riot's article.

**Decklists from event pages.** When an event is COMPLETED and its decks are public
(`deckVisibility: FULL_LIST`), the updater fetches each player's deck once into
`data/decklists/<event>.json`, as the text the player submitted. It goes through Riot's events API
the way the event page does: a persisted query (`GetRbOpponentDeck`) sent by its ID with the page's
client headers, all in `pipeline/lib/eventdecks.mjs`. Those values come from Riot's site code, so a
redeploy of that site can change them; the updater then logs `decklists: … stopped after 5 failed
requests` and the rest of the run carries on. To find the new values, open an event page, look in its
scripts for the query manifest (`"name":"GetRbOpponentDeck"`, its `id`) and the `Esports Web` client
version. The text is parsed when the site is built, tolerant of the ways players type lists
("3x Defy", "Defy x3", missing or renamed headers). An article's decks, when Riot publishes one,
take precedence over these. An event whose results aren't published yet (like the NA Regional
Championship, `vegas-rc`) is an entry with no `articleSlug`; it shows its roster only. When Riot
publishes its results article, the updater registers that article as a new entry: move its
`articleSlug` onto the existing entry and delete the new one, so the roster and the decks share one page.

## Local commands

```bash
npm install && npx playwright install chromium   # first time
npm test                                         # pipeline + route tests
npm run update                                   # scrape + regenerate data (~30 s)
npm install --prefix web && npm run dev --prefix web   # app with hot reload → http://localhost:5173
```

## Layout

```
pipeline/           updater, scraper and pure helpers (parse, official, identity, registry, site) + tests
data/               committed caches and owner-edited registry/aliases/prefixes
web/                React + Vite + Tailwind + shadcn/ui app (pages: /, /events, /event/<slug>, /players, /player/<slug>,
                    /event/<slug>/player/<slug>; old #/ links still work). The build also writes data/seo/
                    (per-page summaries) and sitemap.xml (web/scripts/seo.mjs)
worker/             the 5-minute timer that starts the update while an event is going on
wrangler.jsonc      Cloudflare Worker serving web/dist on riftreport.hesselaar.dev: each page gets its own title,
                    description and summary (worker/pages.js); plus the timer
```

## Deploying by hand

```bash
npm run build --prefix web && npx wrangler deploy   # needs `wrangler login` once
```

Fan-made; not affiliated with or endorsed by Riot Games. Linked from the hesselaar.dev portfolio.

**Deck prices.** Every deck shows what it costs to buy: the cheapest printing of each card at
TCGplayer's market price, from [TCGCSV](https://tcgcsv.com)'s free daily copy of TCGplayer's catalog
(no key needed; `pipeline/lib/prices.mjs`). The updater checks TCGCSV's `last-updated.txt` each run and
downloads the Riftbound sets only when it changed; if TCGCSV is down, the cached `data/prices.json` stays.
The total covers the legend, chosen champion, main deck, battlefields and runes; the sideboard is priced
separately, and cards with no price are counted rather than guessed.
