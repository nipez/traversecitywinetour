/**
 * Shared winery map coordinates used by /plan-your-day and the homepage map.
 * Do NOT replace these with data-wineries.json lat/lng — those values are
 * inaccurate and place pins in the bay. Keep this file as the single source
 * of truth for interactive map markers.
 *
 * Coordinates verified against OpenStreetMap Nominatim where a winery POI
 * exists; remaining entries keep curated landfall positions.
 *
 * `slug` matches /wineries/<slug> detail pages so /plan-your-day?stops=<slug>
 * can resolve deep links. Extra cideries/breweries/unmapped wineries live in
 * js/planner-extra-stops.js (plan-your-day only — not the homepage map).
 */
(function (global) {
  var W = [
    // OLD MISSION
    { id: "cgt", slug: "chateau-grand-traverse", n: "Chateau Grand Traverse", p: "old-mission", lat: 44.86489, lng: -85.52002, hrs: "10am–6pm", close: 18, open: 10 },
    { id: "cc", slug: "chateau-chantal", n: "Chateau Chantal", p: "old-mission", lat: 44.91964, lng: -85.50202, hrs: "11am–7pm", close: 19, open: 11 },
    { id: "pc", slug: "peninsula-cellars", n: "Peninsula Cellars", p: "old-mission", lat: 44.8542, lng: -85.52737, hrs: "10am–6pm", close: 18, open: 10 },
    { id: "be", slug: "brys-estate", n: "Brys Estate", p: "old-mission", lat: 44.88659, lng: -85.50987, hrs: "11am–6pm", close: 18, open: 11 },
    { id: "2l", slug: "2-lads-winery", n: "2 Lads Winery", p: "old-mission", lat: 44.93434, lng: -85.4960, hrs: "12–6pm", close: 18, open: 12 },
    { id: "bh", slug: "bowers-harbor-vineyards", n: "Bowers Harbor Vineyards", p: "old-mission", lat: 44.89145, lng: -85.51766, hrs: "10:30am–6pm", close: 18, open: 10.5 },
    { id: "hv", slug: "hawthorne-vineyards", n: "Hawthorne Vineyards", p: "old-mission", lat: 44.82636, lng: -85.56104, hrs: "11am–6pm", close: 18, open: 11 },
    { id: "lfc", slug: "left-foot-charley", n: "Left Foot Charley", p: "old-mission", lat: 44.75629, lng: -85.64522, hrs: "12–6pm", close: 18, open: 12 },
    { id: "mv", slug: "mari-vineyards", n: "Mari Vineyards", p: "old-mission", lat: 44.80853, lng: -85.56553, hrs: "11am–6pm", close: 18, open: 11 },
    { id: "bn", slug: "bonobo-winery", n: "Bonobo Winery", p: "old-mission", lat: 44.86042, lng: -85.52337, hrs: "11am–7pm", close: 19, open: 11 },
    // LEELANAU
    { id: "bsf", slug: "black-star-farms", n: "Black Star Farms", p: "leelanau", lat: 44.93268, lng: -85.6364, hrs: "10am–6pm", close: 18, open: 10 },
    { id: "45n", slug: "forty-five-north", n: "45 North Vineyard", p: "leelanau", lat: 45.0006, lng: -85.68311, hrs: "11am–6pm", close: 18, open: 11 },
    { id: "lm", slug: "l-mawby", n: "L. Mawby", p: "leelanau", lat: 44.91379, lng: -85.65228, hrs: "12–5pm", close: 17, open: 12 },
    { id: "cic", slug: "ciccone-vineyard", n: "Ciccone Vineyard", p: "leelanau", lat: 44.906833419582, lng: -85.64860498661, hrs: "12–5pm", close: 17, open: 12 },
    { id: "db", slug: "dune-bird-winery", n: "Dune Bird Winery", p: "leelanau", lat: 45.059624, lng: -85.6954617, hrs: "Fri–Sun 12–7pm", close: 19, open: 12 },
    { id: "lc", slug: "leelanau-cellars", n: "Leelanau Cellars", p: "leelanau", lat: 45.05523, lng: -85.58838, hrs: "10am–6pm", close: 18, open: 10 },
    { id: "bl", slug: "bel-lago", n: "Bel Lago Vineyard", p: "leelanau", lat: 44.883908, lng: -85.725219, hrs: "12–5pm", close: 17, open: 12 },
    { id: "sl", slug: "shady-lane-cellars", n: "Shady Lane Cellars", p: "leelanau", lat: 44.89181, lng: -85.66247, hrs: "11am–6pm", close: 18, open: 11 },
    { id: "vt", slug: "verterra-winery", n: "Verterra Winery", p: "leelanau", lat: 45.02303, lng: -85.75952, hrs: "11am–6pm", close: 18, open: 11 },
    { id: "bb", slug: "brengman-brothers", n: "Brengman Brothers", p: "leelanau", lat: 44.83649, lng: -85.66735, hrs: "11am–7pm", close: 19, open: 11 },
    { id: "rv", slug: "raftshol-vineyards", n: "Raftshol Vineyards", p: "leelanau", lat: 45.00869, lng: -85.61908, hrs: "12–6pm", close: 18, open: 12 },
    { id: "wv", slug: "willow-vineyard", n: "Willow Vineyards", p: "leelanau", lat: 44.906743792594, lng: -85.640468339834, hrs: "12–5pm", close: 17, open: 12 },
    { id: "gh", slug: "good-harbor-vineyards", n: "Good Harbor Vineyards", p: "leelanau", lat: 44.975, lng: -85.715, hrs: "11am–5pm", close: 17, open: 11 },
  ];

  var WMap = {};
  var bySlug = {};
  W.forEach(function (w) {
    WMap[w.id] = w;
    if (w.slug) bySlug[w.slug] = w;
  });

  /** Resolve a share-URL token (short id or page slug) to a stop id. */
  function resolveStopToken(token) {
    if (!token) return null;
    var t = String(token).trim();
    if (!t) return null;
    if (WMap[t]) return t;
    if (bySlug[t]) return bySlug[t].id;
    return null;
  }

  /** Same divIcon HTML used on /plan-your-day (minus itinerary number state). */
  function wineryIcon(w, actionLabel) {
    var cls = w.p === "old-mission" ? "om" : "ll";
    var action = actionLabel || "Click to filter tours";
    return L.divIcon({
      className: "",
      html:
        '<div class="winery-pin" data-id="' +
        w.id +
        '"><div class="pin-tooltip"><div class="tt-name">' +
        w.n +
        '</div><div class="tt-sub">' +
        w.hrs +
        '</div><div class="tt-action">' +
        action +
        '</div></div><div class="pin-dot ' +
        cls +
        '"></div></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }

  global.TCWT_WINERIES = W;
  global.TCWT_WINERY_MAP = WMap;
  global.TCWT_STOP_BY_SLUG = bySlug;
  global.TCWT_resolveStopToken = resolveStopToken;
  global.TCWT_wineryIcon = wineryIcon;
})(window);
