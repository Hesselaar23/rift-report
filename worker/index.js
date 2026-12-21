// The site is static files (web/dist). This Worker only adds a timer: every 5 minutes it reads
// data/live.json (written by the update) and, while an event may be going on, starts the update
// workflow on GitHub, so standings refresh every few minutes during events and stay on the
// workflow's own 3-hourly schedule otherwise.
// Needs the secret GITHUB_TOKEN: a fine-grained token with "Actions: read and write" on this repository.

import { fillShell, isPagePath, pageFor } from './pages.js';

const REPO = 'Hesselaar23/rift-report';
const WORKFLOW = 'update.yml';

/** @param {{ windows?: { slug: string, from: string, to: string }[] }} live @param {number} now */
export function liveNow(live, now) {
  return (live?.windows ?? []).filter((w) => Date.parse(w.from) <= now && now <= Date.parse(w.to));
}

const HOST = 'riftreport.hesselaar.dev';
const OLD_HOSTS = new Set(['riftbound.hesselaar.dev']);
/** Events folded into another: their old addresses (and pages under them) lead to the event they joined. */
const MOVED_EVENTS = { 'best-ofs-for-the-north-american-championship': 'vegas-rc' };

/** One of the app's pages: index.html with this page's title, description and summary. */
async function page(url, env) {
  const asset = (path) => env.ASSETS.fetch(new Request(new URL(path, url)));
  const getJSON = async (path) => {
    const res = await asset(path);
    return res.ok ? res.json() : null;
  };
  const [shellRes, p] = await Promise.all([asset('/'), pageFor(url.pathname, getJSON)]);
  const shell = await shellRes.text();
  return new Response(p.meta ? fillShell(shell, p.meta, p.body) : shell, {
    status: p.status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' },
  });
}

export default {
  // every request is a static file; anything else gets the static 404 as before.
  // The site's old address sends visitors on to the same page at the new one.
  fetch(request, env) {
    const url = new URL(request.url);
    if (OLD_HOSTS.has(url.hostname)) {
      url.hostname = HOST;
      return Response.redirect(url.toString(), 301);
    }
    const moved = url.pathname.match(/^\/event\/([a-z0-9-]+)(\/.*)?$/);
    if (moved && MOVED_EVENTS[moved[1]]) {
      url.pathname = `/event/${MOVED_EVENTS[moved[1]]}${moved[2] ?? ''}`;
      return Response.redirect(url.toString(), 301);
    }
    if ((request.method === 'GET' || request.method === 'HEAD') && isPagePath(url.pathname)) return page(url, env);
    return env.ASSETS.fetch(request);
  },

  async scheduled(controller, env, ctx) {
    const res = await env.ASSETS.fetch('https://assets.invalid/data/live.json');
    const live = res.ok ? liveNow(await res.json(), controller.scheduledTime) : [];
    if (!live.length) return;
    if (!env.GITHUB_TOKEN) {
      console.log(`live: ${live.map((w) => w.slug).join(', ')}, but the GITHUB_TOKEN secret is not set`);
      return;
    }
    const gh = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'rift-report-timer',
        'x-github-api-version': '2022-11-28',
      },
      body: JSON.stringify({ ref: 'main' }),
    });
    console.log(`live: ${live.map((w) => w.slug).join(', ')} → update started: HTTP ${gh.status}`);
  },
};
