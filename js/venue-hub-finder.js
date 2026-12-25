/**
 * Area + open-today finder for /breweries/ and /cideries/ hubs.
 * Requires: Leaflet, js/map-basemap.js, js/venue-map-data.js, js/hours.js (optional for open-today).
 *
 * Markup:
 *  <div data-venue-hub data-hub-kind="brewery|cidery">
 *    filter buttons [data-hub-area], open-today toggle #hubOpenToday
 *    #hubFinderCount, #hubFinderGrid .venue-card[data-area-filter][data-hours-slug]
 *    #hubFinderMap
 *  </div>
 */
(function (global) {
  var root = document.querySelector("[data-venue-hub]");
  if (!root) return;

  var kind = root.getAttribute("data-hub-kind") || "brewery";
  var state = {
    area: "all",
    openToday: false,
    map: null,
    markers: {},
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

  function filteredCards() {
    return cards().filter(function (card) {
      if (!matchesArea(card)) return false;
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

  function updateCount(list) {
    var el = document.getElementById("hubFinderCount");
    if (!el) return;
    var label = kind === "cidery" ? "cidery" : "brewery";
    var plural = kind === "cidery" ? "cideries" : "breweries";
    var noun = list.length === 1 ? label : plural;
    var suffix = state.openToday ? " open today" : "";
    var areaLabel = "";
    if (state.area === "in-town") areaLabel = " in town";
    else if (state.area === "old-mission") areaLabel = " on Old Mission";
    else if (state.area === "leelanau") areaLabel = " on Leelanau";
    else if (state.area === "nearby") areaLabel = " nearby";
    el.textContent = list.length + " " + noun + areaLabel + suffix;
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
    var shape = kind === "cidery" ? "pin-diamond" : "pin-square";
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
    var color = kind === "cidery" ? "#B86B2A" : "#3D4F6F";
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
      var path =
        kind === "cidery" ? "/cideries/" + v.slug : "/breweries/" + v.slug;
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

  function render() {
    var list = filteredCards();
    updateCount(list);
    applyCardVisibility(list);
    syncMap(list);
  }

  root.querySelectorAll("[data-hub-area]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.area = btn.getAttribute("data-hub-area") || "all";
      setAreaButtons();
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

  setAreaButtons();
  // Map needs layout; defer one frame after fonts/leaflet.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(render, 0);
    });
  } else {
    setTimeout(render, 0);
  }
})(window);
