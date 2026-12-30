/**
 * Interactive Riesling finder for /wineries/riesling.
 * Requires: Leaflet, js/map-basemap.js, js/venue-map-data.js, js/riesling-finder-data.js,
 * optional js/hours.js + js/venue-hours-data.js for Open today.
 *
 * Markup root: [data-riesling-finder]
 * Filters: [data-rf-style], [data-rf-area], #rfOpenToday
 * Results: #rfCount, #rfGrid .rf-card[data-hours-slug][data-rf-styles][data-area-filter],
 *          #rfEmpty, #rfMap
 */
(function (global) {
  var root = document.querySelector("[data-riesling-finder]");
  var DATA = global.TCWT_RIESLING;
  if (!root || !DATA || !DATA.venues) return;

  var state = {
    style: "all",
    area: "all",
    openToday: false,
    map: null,
    markers: {},
    syncingUrl: false,
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function styleLabel(id) {
    var row = (DATA.styles || []).find(function (s) {
      return s.id === id;
    });
    return row ? row.label : id;
  }

  function cards() {
    return Array.prototype.slice.call(root.querySelectorAll(".rf-card[data-hours-slug]"));
  }

  function isOpenToday(card) {
    var H = global.TCWT_HOURS;
    if (!H) return true;
    var slug = card.getAttribute("data-hours-slug");
    var status = (card.getAttribute("data-hours-status") || "").toLowerCase();
    if (status && status !== "verified") return false;
    var meta = H.lookupVenueMeta ? H.lookupVenueMeta(slug) : null;
    if (!meta && status !== "verified") return false;
    var parsed = H.resolveVenueHours
      ? H.resolveVenueHours(
          meta || {
            hours: card.getAttribute("data-hours") || "",
            hoursStatus: status || "verified",
          }
        )
      : H.parseHours(card.getAttribute("data-hours") || "");
    var day = H.todayDayIndex ? H.todayDayIndex() : new Date().getDay();
    return H.dayStatus(parsed, day) === "open";
  }

  function matchesStyle(card) {
    if (state.style === "all") return true;
    var have = (card.getAttribute("data-rf-styles") || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return have.indexOf(state.style) >= 0;
  }

  function matchesArea(card) {
    if (state.area === "all") return true;
    return (card.getAttribute("data-area-filter") || "") === state.area;
  }

  function filteredCards() {
    return cards().filter(function (card) {
      if (!matchesArea(card)) return false;
      if (!matchesStyle(card)) return false;
      if (state.openToday && !isOpenToday(card)) return false;
      return true;
    });
  }

  function setPressed(selector, attr, value) {
    root.querySelectorAll(selector).forEach(function (btn) {
      var active = btn.getAttribute(attr) === value;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function updateCount(list) {
    var el = document.getElementById("rfCount");
    if (!el) return;
    var noun = list.length === 1 ? "winery" : "wineries";
    var bits = [list.length + " " + noun];
    if (state.style !== "all") {
      bits.push("with " + styleLabel(state.style).toLowerCase() + " Riesling");
    }
    if (state.area === "old-mission") bits.push("on Old Mission");
    else if (state.area === "leelanau") bits.push("on Leelanau");
    else if (state.area === "other") bits.push("in town / other");
    if (state.openToday) bits.push("open today");
    el.textContent = bits.join(" · ");
  }

  function applyCardVisibility(list) {
    var visible = {};
    list.forEach(function (card) {
      visible[card.getAttribute("data-hours-slug")] = true;
    });
    cards().forEach(function (card) {
      var show = !!visible[card.getAttribute("data-hours-slug")];
      card.hidden = !show;
      card.style.display = show ? "" : "none";
    });
    var empty = document.getElementById("rfEmpty");
    if (empty) empty.hidden = list.length > 0;
  }

  function pinHtml(color) {
    return (
      '<div class="venue-map-pin" data-kind="winery"><div class="venue-map-dot pin-circle" style="background:' +
      color +
      '"></div></div>'
    );
  }

  function ensureMap() {
    var el = document.getElementById("rfMap");
    if (!el || !global.L || !global.TCWT_MAP) return null;
    if (state.map) return state.map;
    state.map = global.L.map(el, {
      center: [44.86, -85.62],
      zoom: 10,
      minZoom: 8,
      maxZoom: global.TCWT_MAP.MAX_ZOOM,
      scrollWheelZoom: false,
    });
    global.TCWT_MAP.addBasemap(state.map);
    return state.map;
  }

  function syncMap(list) {
    var map = ensureMap();
    if (!map) return;
    Object.keys(state.markers).forEach(function (id) {
      map.removeLayer(state.markers[id]);
    });
    state.markers = {};
    var bySlug = {};
    list.forEach(function (card) {
      bySlug[card.getAttribute("data-hours-slug")] = true;
    });
    var venues = (global.TCWT_MAP_VENUES || []).filter(function (v) {
      return v.kind === "winery" && bySlug[v.slug];
    });
    var bounds = [];
    venues.forEach(function (v) {
      if (typeof v.lat !== "number" || typeof v.lng !== "number") return;
      var icon = global.L.divIcon({
        className: "",
        html: pinHtml("#4A0E1B"),
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        popupAnchor: [0, -10],
      });
      var path = v.link || "/wineries/" + v.slug;
      var marker = global.L.marker([v.lat, v.lng], { icon: icon });
      marker.bindPopup(
        '<div class="map-leaflet-popup"><div class="map-tooltip-name"><a href="' +
          esc(path) +
          '">' +
          esc(v.name) +
          "</a></div>" +
          '<div class="map-tooltip-detail">' +
          esc(v.address || "") +
          "</div></div>"
      );
      marker.addTo(map);
      state.markers[v.slug] = marker;
      bounds.push([v.lat, v.lng]);
    });
    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 12);
    }
    setTimeout(function () {
      map.invalidateSize();
    }, 50);
  }

  function readUrl() {
    var params = new URLSearchParams(global.location.search || "");
    var style = (params.get("style") || "all").toLowerCase();
    if (style === "dry-riesling") style = "dry";
    if (style === "semi-dry-riesling") style = "semi-dry";
    if (style === "ice-dessert") style = "ice-wine";
    if (style === "riesling") style = "all";
    var okStyle =
      style === "all" ||
      (DATA.styles || []).some(function (s) {
        return s.id === style;
      });
    if (okStyle) state.style = style;
    var area = (params.get("area") || params.get("trail") || "all").toLowerCase();
    if (["all", "old-mission", "leelanau", "other"].indexOf(area) >= 0) state.area = area;
    state.openToday = params.get("open") === "1" || params.get("openToday") === "1";
    var openToggle = document.getElementById("rfOpenToday");
    if (openToggle) openToggle.checked = state.openToday;
  }

  function writeUrl() {
    if (state.syncingUrl || !global.history || !global.history.replaceState) return;
    var params = new URLSearchParams();
    if (state.style && state.style !== "all") params.set("style", state.style);
    if (state.area && state.area !== "all") params.set("area", state.area);
    if (state.openToday) params.set("open", "1");
    var qs = params.toString();
    var next = global.location.pathname + (qs ? "?" + qs : "") + (global.location.hash || "");
    var cur = global.location.pathname + global.location.search + global.location.hash;
    if (next === cur) return;
    state.syncingUrl = true;
    global.history.replaceState(null, "", next);
    state.syncingUrl = false;
  }

  function render() {
    var list = filteredCards();
    updateCount(list);
    applyCardVisibility(list);
    syncMap(list);
    writeUrl();
  }

  root.querySelectorAll("[data-rf-style]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.style = btn.getAttribute("data-rf-style") || "all";
      setPressed("[data-rf-style]", "data-rf-style", state.style);
      render();
    });
  });

  root.querySelectorAll("[data-rf-area]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.area = btn.getAttribute("data-rf-area") || "all";
      setPressed("[data-rf-area]", "data-rf-area", state.area);
      render();
    });
  });

  var openToggle = document.getElementById("rfOpenToday");
  if (openToggle) {
    openToggle.addEventListener("change", function () {
      state.openToday = !!openToggle.checked;
      render();
    });
  }

  readUrl();
  setPressed("[data-rf-style]", "data-rf-style", state.style);
  setPressed("[data-rf-area]", "data-rf-area", state.area);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(render, 0);
    });
  } else {
    setTimeout(render, 0);
  }
})(window);
