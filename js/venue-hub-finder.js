/**
 * Area + open-today (+ optional attr) finder for /breweries/, /cideries/, and /wineries/.
 * Requires: Leaflet, js/map-basemap.js, js/venue-map-data.js, js/hours.js (optional for open-today).
 *
 * Markup:
 *  <div data-venue-hub data-hub-kind="brewery|cidery|winery">
 *    filter buttons [data-hub-area], optional [data-hub-attr], open-today toggle #hubOpenToday
 *    #hubFinderCount, #hubFinderGrid .venue-card[data-area-filter][data-hours-slug][data-hub-attrs]
 *    #hubFinderMap
 *  </div>
 *
 * URL params (winery hub): ?area=old-mission|leelanau|other
 *   &open=1  &attr=lodging,lake-view,sparkling  (&style=sparkling aliases sparkling attr)
 */
(function (global) {
  var root = document.querySelector("[data-venue-hub]");
  if (!root) return;

  var kind = root.getAttribute("data-hub-kind") || "brewery";
  var state = {
    area: "all",
    openToday: false,
    attrs: [],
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

  function cards() {
    return Array.prototype.slice.call(root.querySelectorAll(".venue-card[data-hours-slug]"));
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

  function matchesArea(card) {
    if (state.area === "all") return true;
    return (card.getAttribute("data-area-filter") || "") === state.area;
  }

  function matchesAttrs(card) {
    if (!state.attrs.length) return true;
    var have = (card.getAttribute("data-hub-attrs") || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return state.attrs.every(function (attr) {
      return have.indexOf(attr) >= 0;
    });
  }

  function filteredCards() {
    return cards().filter(function (card) {
      if (!matchesArea(card)) return false;
      if (!matchesAttrs(card)) return false;
      if (state.openToday && !isOpenToday(card)) return false;
      return true;
    });
  }

  function setAreaButtons() {
    root.querySelectorAll("[data-hub-area]").forEach(function (btn) {
      var active = btn.getAttribute("data-hub-area") === state.area;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function setAttrButtons() {
    root.querySelectorAll("[data-hub-attr]").forEach(function (btn) {
      var id = btn.getAttribute("data-hub-attr") || "";
      var active = state.attrs.indexOf(id) >= 0;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function nounForCount(n) {
    if (kind === "cidery") return n === 1 ? "cidery" : "cideries";
    if (kind === "winery") return n === 1 ? "winery" : "wineries";
    return n === 1 ? "brewery" : "breweries";
  }

  function updateCount(list) {
    var el = document.getElementById("hubFinderCount");
    if (!el) return;
    var noun = nounForCount(list.length);
    var suffix = state.openToday ? " open today" : "";
    var areaLabel = "";
    if (state.area === "in-town") areaLabel = " in town";
    else if (state.area === "old-mission") areaLabel = " on Old Mission";
    else if (state.area === "leelanau") areaLabel = " on Leelanau";
    else if (state.area === "nearby") areaLabel = " nearby";
    else if (state.area === "other") areaLabel = " (other)";
    var attrLabel = "";
    if (state.attrs.length) {
      var labels = {
        lodging: "with lodging",
        "lake-view": "with lake views",
        sparkling: "with sparkling",
      };
      attrLabel =
        " — " +
        state.attrs
          .map(function (a) {
            return labels[a] || a;
          })
          .join(", ");
    }
    el.textContent = list.length + " " + noun + areaLabel + suffix + attrLabel;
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
    var empty = document.getElementById("hubFinderEmpty");
    if (empty) empty.hidden = list.length > 0;
  }

  function pinHtml(color) {
    var shape =
      kind === "cidery" ? "pin-diamond" : kind === "brewery" ? "pin-square" : "pin-circle";
    return (
      '<div class="venue-map-pin" data-kind="' +
      esc(kind) +
      '"><div class="venue-map-dot ' +
      shape +
      '" style="background:' +
      color +
      '"></div></div>'
    );
  }

  function ensureMap() {
    var el = document.getElementById("hubFinderMap");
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

  function venuesForKind() {
    var all = global.TCWT_MAP_VENUES || [];
    return all.filter(function (v) {
      return v.kind === kind;
    });
  }

  function pathForVenue(v) {
    if (v.link) return v.link;
    if (kind === "cidery") return "/cideries/" + v.slug;
    if (kind === "winery") return "/wineries/" + v.slug;
    return "/breweries/" + v.slug;
  }

  function pinColor() {
    if (kind === "cidery") return "#B86B2A";
    if (kind === "winery") return "#4A0E1B";
    return "#3D4F6F";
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
    var color = pinColor();
    var bounds = [];
    venuesForKind().forEach(function (v) {
      if (!bySlug[v.slug]) return;
      if (typeof v.lat !== "number" || typeof v.lng !== "number") return;
      var icon = global.L.divIcon({
        className: "",
        html: pinHtml(color),
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        popupAnchor: [0, -10],
      });
      var path = pathForVenue(v);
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
  }

  function allowedAreas() {
    var set = {};
    root.querySelectorAll("[data-hub-area]").forEach(function (btn) {
      set[btn.getAttribute("data-hub-area")] = true;
    });
    return set;
  }

  function allowedAttrs() {
    var set = {};
    root.querySelectorAll("[data-hub-attr]").forEach(function (btn) {
      set[btn.getAttribute("data-hub-attr")] = true;
    });
    return set;
  }

  function readUrlState() {
    if (kind !== "winery") return;
    var params = new URLSearchParams(global.location.search || "");
    var areas = allowedAreas();
    var area = (params.get("area") || params.get("trail") || "all").toLowerCase();
    if (areas[area]) state.area = area;
    state.openToday = params.get("open") === "1" || params.get("openToday") === "1";
    var attrs = allowedAttrs();
    var raw = (params.get("attr") || "").toLowerCase();
    var list = raw
      ? raw.split(/[,+\s]+/).filter(Boolean)
      : [];
    var style = (params.get("style") || "").toLowerCase();
    if (style === "sparkling" && attrs.sparkling && list.indexOf("sparkling") < 0) {
      list.push("sparkling");
    }
    state.attrs = list.filter(function (a) {
      return !!attrs[a];
    });
    var openToggle = document.getElementById("hubOpenToday");
    if (openToggle) openToggle.checked = state.openToday;
  }

  function writeUrlState() {
    if (kind !== "winery" || state.syncingUrl) return;
    if (!global.history || !global.history.replaceState) return;
    var params = new URLSearchParams(global.location.search || "");
    if (state.area && state.area !== "all") params.set("area", state.area);
    else {
      params.delete("area");
      params.delete("trail");
    }
    if (state.openToday) params.set("open", "1");
    else {
      params.delete("open");
      params.delete("openToday");
    }
    if (state.attrs.length) params.set("attr", state.attrs.join(","));
    else params.delete("attr");
    // Drop legacy style= when we own the sparkling attr (avoid duplicate filters).
    if (params.get("style") === "sparkling") params.delete("style");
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
    writeUrlState();
  }

  root.querySelectorAll("[data-hub-area]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.area = btn.getAttribute("data-hub-area") || "all";
      setAreaButtons();
      render();
    });
  });

  root.querySelectorAll("[data-hub-attr]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-hub-attr") || "";
      if (!id) return;
      var idx = state.attrs.indexOf(id);
      if (idx >= 0) state.attrs.splice(idx, 1);
      else state.attrs.push(id);
      setAttrButtons();
      render();
    });
  });

  var openToggle = document.getElementById("hubOpenToday");
  if (openToggle) {
    openToggle.addEventListener("change", function () {
      state.openToday = !!openToggle.checked;
      render();
    });
  }

  readUrlState();
  setAreaButtons();
  setAttrButtons();
  // Map needs layout; defer one frame after fonts/leaflet.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(render, 0);
    });
  } else {
    setTimeout(render, 0);
  }
})(window);
