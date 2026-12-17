// A Riot event page's tournament data, escaped like the page payload (see pipeline/lib/discover.mjs eventFromPage).
/** an event page's data, escaped like Riot's page payload */
export const eventPage = ({ id, name, type = 'REGIONAL', startsAt, city, lat, lng, count = 300 }) =>
  `<script>self.__next_f.push([1,"${JSON.stringify({ config: { tournamentType: type, roundCount: 6 } }).slice(0, -1).replace(/"/g, '\\"')},` +
  `${JSON.stringify({ id, name, organizerId: 'x', registrantCounts: [{ count, status: 'REGISTERED' }], stages: [{ startsAt: null }] }).slice(1, -1).replace(/"/g, '\\"')},` +
  `${JSON.stringify({ startsAt, status: 'REGISTRATION', tournamentLocation: { city, latitude: lat, longitude: lng } }).slice(1).replace(/"/g, '\\"')}"])</script>`;
