/**
 * Interactive peninsula wine-trail planner for /old-mission-peninsula and
 * /leelanau-peninsula. Reuses Leaflet + js/map-basemap.js + js/venue-map-data.js
 * (JSON-LD coordinates) and optional js/hours.js for Open today.
 *
 * Markup root: [data-peninsula-trail="old-mission|leelanau"]
 * Filters: [data-ptp-attr], #ptpOpenToday
 * Results: #ptpCount, #ptpGrid .ptp-card[data-hours-slug][data-ptp-attrs][data-ptp-kind],
 *          #ptpEmpty, #ptpMap
 * Routes:  [data-add-route] with data-route-stops="slug,slug"
 */
(function (global) {
  var root = document.querySelector("[data-peninsula-trail]");
  if (!root) return;

  var peninsula = (root.getAttribute("data-peninsula-trail") || "").toLowerCase();
  var state = {
    attrs: [],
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

  function cards() {
    return Array.prototype.slice.call(root.querySelectorAll(".ptp-card[data-hours-slug]"));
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

  function matchesAttrs(card) {
    if (!state.attrs.length) return true;
    var have = (card.getAttribute("data-ptp-attrs") || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return state.attrs.every(function (attr) {
      return have.indexOf(attr) >= 0;
    });
  }

  function filteredCards() {
    return cards().filter(function (card) {
      if (!matchesAttrs(card)) return false;
      if (state.openToday && !isOpenToday(card)) return false;
      return true;
    });
  }

  function setAttrButtons() {
    root.querySelectorAll("[data-ptp-attr]").forEach(function (btn) {
      var id = btn.getAttribute("data-ptp-attr") || "";
      var active = state.attrs.indexOf(id) >= 0;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function updateCount(list) {
    var el = document.getElementById("ptpCount");
    if (!el) return;
    var w = 0;
    var c = 0;
    list.forEach(function (card) {
      if ((card.getAttribute("data-ptp-kind") || "winery") === "cidery") c += 1;
      else w += 1;
    });
    var parts = [];
    if (w) parts.push(w + (w === 1 ? " winery" : " wineries"));
    if (c) parts.push(c + (c === 1 ? " cidery" : " cideries"));
    var base = parts.length ? parts.join(" · ") : "0 stops";
    var suffix = state.openToday ? " open today" : "";
    var attrLabel = "";
    if (state.attrs.length) {
      var labels = {
        "lake-view": "with lake views",
        sparkling: "with sparkling",
        food: "with food on site",
      };
      attrLabel =
        " — " +
        state.attrs
          .map(function (a) {
            return labels[a] || a;
          })
          .join(", ");
    }
    el.textContent = base + suffix + attrLabel;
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
    var empty = document.getElementById("ptpEmpty");
    if (empty) empty.hidden = list.length > 0;
  }

  function pinHtml(kind, color) {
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

  function pinColor(kind) {
    if (kind === "cidery") return "#B86B2A";
    if (peninsula === "leelanau") return "#2D5A3D";
    return "#8B3A3A";
  }

  function ensureMap() {
    var el = document.getElementById("ptpMap");
    if (!el || !global.L || !global.TCWT_MAP) return null;
    if (state.map) return state.map;
    var center = peninsula === "leelanau" ? [44.95, -85.7] : [44.88, -85.53];
    state.map = global.L.map(el, {
      center: center,
      zoom: 10,
      minZoom: 8,
      maxZoom: global.TCWT_MAP.MAX_ZOOM,
      scrollWheelZoom: false,
    });
    global.TCWT_MAP.addBasemap(state.map);
    return state.map;
  }

  function venuesBySlug() {
    var all = global.TCWT_MAP_VENUES || [];
    var map = {};
    all.forEach(function (v) {
      if (v && v.slug) map[v.slug] = v;
    });
    return map;
  }

  function syncMap(list) {
    var map = ensureMap();
    if (!map) return;
    Object.keys(state.markers).forEach(function (id) {
      map.removeLayer(state.markers[id]);
    });
    state.markers = {};
    var bySlug = venuesBySlug();
    var bounds = [];
    list.forEach(function (card) {
      var slug = card.getAttribute("data-hours-slug");
      var v = bySlug[slug];
      if (!v || typeof v.lat !== "number" || typeof v.lng !== "number") return;
      var kind = card.getAttribute("data-ptp-kind") || v.kind || "winery";
      var color = pinColor(kind);
      var icon = global.L.divIcon({
        className: "",
        html: pinHtml(kind, color),
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        popupAnchor: [0, -10],
      });
      var path =
        v.link ||
        (kind === "cidery" ? "/cideries/" + slug : "/wineries/" + slug);
      var marker = global.L.marker([v.lat, v.lng], { icon: icon });
      var addBtn =
        '<button type="button" class="my-day-add" data-add-to-day="' +
        esc(slug) +
        '" data-add-to-day-name="' +
        esc(v.name) +
        '" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>';
      marker.bindPopup(
        '<div class="map-leaflet-popup"><div class="map-tooltip-name"><a href="' +
          esc(path) +
          '">' +
          esc(v.name) +
          "</a></div>" +
          '<div class="map-tooltip-detail">' +
          esc(v.address || "") +
          "</div>" +
          '<div class="map-tooltip-actions" style="margin-top:10px">' +
          addBtn +
          "</div></div>"
      );
      marker.on("popupopen", function () {
        syncMyDayButtons(marker.getPopup().getElement());
      });
      marker.addTo(map);
      state.markers[slug] = marker;
      bounds.push([v.lat, v.lng]);
    });
    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 12);
    }
    syncMyDayButtons(root);
  }

  function syncMyDayButtons(scope) {
    (scope || document).querySelectorAll("[data-add-to-day]").forEach(function (btn) {
      if (btn.dataset.ptpWired === "1") return;
      btn.dataset.ptpWired = "1";
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!global.TCWT_MyDay) return;
        var stop = btn.getAttribute("data-add-to-day");
        if (
          btn.getAttribute("data-view-when-added") === "true" &&
          global.TCWT_MyDay.hasStop(stop)
        ) {
          global.location.href = "/plan-your-day";
          return;
        }
        global.TCWT_MyDay.toggleStop(stop);
      });
    });
    if (global.TCWT_MyDay && typeof global.TCWT_MyDay.syncButtons === "function") {
      global.TCWT_MyDay.syncButtons(global.TCWT_MyDay.read());
    }
  }

  function allowedAttrs() {
    var set = {};
    root.querySelectorAll("[data-ptp-attr]").forEach(function (btn) {
      set[btn.getAttribute("data-ptp-attr")] = true;
    });
    return set;
  }

  function readUrlState() {
    var params = new URLSearchParams(global.location.search || "");
    state.openToday = params.get("open") === "1" || params.get("openToday") === "1";
    var attrs = allowedAttrs();
    var raw = (params.get("attr") || "").toLowerCase();
    var list = raw ? raw.split(/[,+\s]+/).filter(Boolean) : [];
    var style = (params.get("style") || "").toLowerCase();
    if (style === "sparkling" && attrs.sparkling && list.indexOf("sparkling") < 0) {
      list.push("sparkling");
    }
    state.attrs = list.filter(function (a) {
      return !!attrs[a];
    });
    var openToggle = document.getElementById("ptpOpenToday");
    if (openToggle) openToggle.checked = state.openToday;
  }

  function writeUrlState() {
    if (state.syncingUrl) return;
    if (!global.history || !global.history.replaceState) return;
    var params = new URLSearchParams(global.location.search || "");
    if (state.openToday) params.set("open", "1");
    else {
      params.delete("open");
      params.delete("openToday");
    }
    if (state.attrs.length) params.set("attr", state.attrs.join(","));
    else params.delete("attr");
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

  root.querySelectorAll("[data-ptp-attr]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-ptp-attr") || "";
      if (!id) return;
      var idx = state.attrs.indexOf(id);
      if (idx >= 0) state.attrs.splice(idx, 1);
      else state.attrs.push(id);
      setAttrButtons();
      render();
    });
  });

  var openToggle = document.getElementById("ptpOpenToday");
  if (openToggle) {
    openToggle.addEventListener("change", function () {
      state.openToday = !!openToggle.checked;
      render();
    });
  }

  function parseStops(raw) {
    return String(raw || "")
      .split(/[,+\s]+/)
      .map(function (s) {
        return s.trim().toLowerCase();
      })
      .filter(Boolean);
  }

  document.querySelectorAll("[data-add-route]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var stops = parseStops(btn.getAttribute("data-route-stops") || "");
      if (!stops.length) return;
      if (global.TCWT_MyDay && typeof global.TCWT_MyDay.setStops === "function") {
        global.TCWT_MyDay.setStops(stops);
        global.location.href = "/plan-your-day";
        return;
      }
      global.location.href = "/plan-your-day?stops=" + encodeURIComponent(stops.join(","));
    });
  });

  readUrlState();
  setAttrButtons();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(render, 0);
    });
  } else {
    setTimeout(render, 0);
  }
})(window);
