/**
 * /winery-map — Leaflet pins for every venue page in the sitemap.
 * Requires: Leaflet, js/map-basemap.js, js/venue-map-data.js
 * Optional: js/hours.js, js/my-day.js, wine-style + open-this-week events
 */
(function () {
  var VENUES = window.TCWT_MAP_VENUES;
  if (!VENUES || !VENUES.length || !window.L || !window.TCWT_MAP) return;

  var KIND_LABEL = {
    winery: "Winery",
    cidery: "Cidery",
    brewery: "Brewery",
  };
  var PEN_LABEL = {
    "old-mission": "Old Mission Peninsula",
    leelanau: "Leelanau Peninsula",
    "in-town": "In-town Traverse City",
    nearby: "Nearby",
  };
  var KIND_COLOR = {
    winery: { "old-mission": "#8B3A3A", leelanau: "#2D5A3D", "in-town": "#8B3A3A", nearby: "#2D5A3D" },
    cidery: { "old-mission": "#B86B2A", leelanau: "#B86B2A", "in-town": "#B86B2A", nearby: "#B86B2A" },
    brewery: { "old-mission": "#3D4F6F", leelanau: "#3D4F6F", "in-town": "#3D4F6F", nearby: "#3D4F6F" },
  };

  // Optional page override: set window.TCWT_MAP_DEFAULT_KINDS before this script
  // (e.g. brewery-tours defaults to brewery pins only).
  var defaultKinds = window.TCWT_MAP_DEFAULT_KINDS;
  var initialKinds =
    defaultKinds && typeof defaultKinds === "object"
      ? {
          winery: !!defaultKinds.winery,
          cidery: !!defaultKinds.cidery,
          brewery: !!defaultKinds.brewery,
        }
      : { winery: true, cidery: false, brewery: false };
  if (!initialKinds.winery && !initialKinds.cidery && !initialKinds.brewery) {
    initialKinds = { winery: true, cidery: false, brewery: false };
  }

  var state = {
    peninsula: "all",
    kinds: initialKinds,
    wineStyle: "all",
    otwDay: null,
    otwOnlyOpen: false,
    markers: {},
    map: null,
  };

  // Keep legacy global for open-this-week.js / wine-styles.js map scopes
  window.wineries = VENUES.slice();

  window.TCWT_mapKindEnabled = function (kind) {
    var k = kind || "winery";
    return !!state.kinds[k];
  };

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pinColor(v) {
    if (v.featured) return "#C9A96E";
    var byKind = KIND_COLOR[v.kind] || KIND_COLOR.winery;
    return byKind[v.peninsula] || byKind["old-mission"] || "#8B3A3A";
  }

  function pinShapeClass(kind) {
    if (kind === "cidery") return "pin-diamond";
    if (kind === "brewery") return "pin-square";
    return "pin-circle";
  }

  function venueIcon(v) {
    var color = pinColor(v);
    var shape = pinShapeClass(v.kind);
    var featuredClass = v.featured ? " is-featured" : "";
    return L.divIcon({
      className: "",
      html:
        '<div class="venue-map-pin' +
        featuredClass +
        '" data-kind="' +
        esc(v.kind) +
        '" data-peninsula="' +
        esc(v.peninsula) +
        '"' +
        (v.featured ? ' data-featured="true"' : "") +
        '><div class="venue-map-dot ' +
        shape +
        '" style="background:' +
        color +
        '"></div></div>',
      iconSize: v.featured ? [26, 26] : [22, 22],
      iconAnchor: v.featured ? [13, 13] : [11, 11],
      popupAnchor: [0, -10],
    });
  }

  function hoursMeta(v) {
    var H = window.TCWT_HOURS;
    if (H && H.lookupVenueMeta) {
      var meta = H.lookupVenueMeta(v.slug);
      if (meta) return meta;
    }
    return {
      hours: v.hours || "",
      hoursStatus: v.hoursStatus || "verified",
      hoursCheckedAt: v.hoursCheckedAt,
      hoursSchedules: v.hoursSchedules || [],
      holidayClosures: v.holidayClosures || [],
      holidayHours: v.holidayHours || [],
      holidayRanges: v.holidayRanges || [],
    };
  }

  function parsedHours(v) {
    var H = window.TCWT_HOURS;
    if (!H) return null;
    if (v._parsed) return v._parsed;
    var meta = hoursMeta(v);
    v._parsed = H.resolveVenueHours
      ? H.resolveVenueHours(meta)
      : H.parseHours(meta.hours || v.hours || "");
    return v._parsed;
  }

  function hoursStatusBadge(v) {
    var H = window.TCWT_HOURS;
    if (!H) {
      return v.hours
        ? '<span class="otw-badge unknown">Hours</span>'
        : '<span class="otw-badge unknown">Call ahead</span>';
    }
    var day =
      state.otwDay != null ? state.otwDay : H.todayDayIndex && H.todayDayIndex();
    var status = H.dayStatus(parsedHours(v), day);
    var label =
      status === "open" ? "Open" : status === "closed" ? "Closed" : "Call ahead";
    var hoursLabel = H.dayHoursLabel
      ? H.dayHoursLabel(parsedHours(v), day)
      : v.hours || "";
    return (
      '<span class="otw-badge ' +
      status +
      '">' +
      esc(label) +
      "</span>" +
      (hoursLabel
        ? '<div class="map-popup-hours-line">' + esc(hoursLabel) + "</div>"
        : "")
    );
  }

  function styleOk(v) {
    if (!window.TCWT_matchesWineStyle) return true;
    var style = state.wineStyle || "all";
    if (!style || style === "all") return true;
    // Wine-style tags only exist on winery pages. Keep cideries/breweries
    // visible when their type toggle is on — style chips filter wineries only.
    if (v.kind && v.kind !== "winery") return true;
    return window.TCWT_matchesWineStyle(v.slug || "", style);
  }

  function otwOk(v) {
    if (!state.otwOnlyOpen || !window.TCWT_HOURS) return true;
    var day =
      state.otwDay != null
        ? state.otwDay
        : window.TCWT_HOURS.todayDayIndex();
    return window.TCWT_HOURS.dayStatus(parsedHours(v), day) === "open";
  }

  function peninsulaOk(v) {
    if (state.peninsula === "all") return true;
    return v.peninsula === state.peninsula;
  }

  function kindOk(v) {
    return !!state.kinds[v.kind || "winery"];
  }

  function isVisible(v) {
    return kindOk(v) && peninsulaOk(v) && styleOk(v) && otwOk(v);
  }

  function popupHtml(v) {
    var wines = (v.wines || []).slice(0, 4);
    var winesHtml = wines.length
      ? '<div class="map-tooltip-wines">' +
        wines
          .map(function (w) {
            return '<span class="map-tooltip-wine-tag">' + esc(w) + "</span>";
          })
          .join("") +
        "</div>"
      : "";
    var pen = PEN_LABEL[v.peninsula] || v.peninsula;
    var addBtn =
      '<button type="button" class="my-day-add map-popup-add" data-add-to-day="' +
      esc(v.slug) +
      '" data-add-to-day-name="' +
      esc(v.name) +
      '" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>';

    var featuredBadge = v.featured
      ? '<span class="map-featured-badge">Featured</span>'
      : "";

    return (
      '<div class="map-leaflet-popup' +
      (v.featured ? " is-featured" : "") +
      '">' +
      '<div class="map-tooltip-peninsula ' +
      esc(v.peninsula) +
      '">' +
      esc(pen) +
      " · " +
      esc(KIND_LABEL[v.kind] || v.kind) +
      featuredBadge +
      "</div>" +
      '<div class="map-tooltip-name"><a href="' +
      esc(v.link) +
      '">' +
      esc(v.name) +
      "</a></div>" +
      '<div class="map-tooltip-type">' +
      esc(v.type || "") +
      "</div>" +
      '<div class="map-popup-status">' +
      hoursStatusBadge(v) +
      "</div>" +
      (v.address
        ? '<div class="map-tooltip-detail">' + esc(v.address) + "</div>"
        : "") +
      (v.hours && !window.TCWT_HOURS
        ? '<div class="map-tooltip-detail">' + esc(v.hours) + "</div>"
        : "") +
      winesHtml +
      '<div class="map-popup-actions">' +
      '<a class="map-popup-link" href="' +
      esc(v.link) +
      '">View details</a>' +
      addBtn +
      "</div></div>"
    );
  }

  function syncMyDayButtons(root) {
    (root || document).querySelectorAll("[data-add-to-day]").forEach(function (btn) {
      if (btn.dataset.myDayWired === "1" || btn.dataset.mapWired === "1") return;
      btn.dataset.mapWired = "1";
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!window.TCWT_MyDay) return;
        var slug = btn.getAttribute("data-add-to-day");
        if (
          btn.getAttribute("data-view-when-added") === "true" &&
          window.TCWT_MyDay.hasStop(slug)
        ) {
          window.location.href = "/plan-your-day";
          return;
        }
        window.TCWT_MyDay.toggleStop(slug);
      });
    });
    if (window.TCWT_MyDay && typeof window.TCWT_MyDay.syncButtons === "function") {
      window.TCWT_MyDay.syncButtons(window.TCWT_MyDay.read());
    }
  }

  function updateCount(visible) {
    var el = document.getElementById("mapPinCount");
    if (!el) return;
    var parts = [];
    var byKind = { winery: 0, cidery: 0, brewery: 0 };
    visible.forEach(function (v) {
      byKind[v.kind] = (byKind[v.kind] || 0) + 1;
    });
    function plural(n, one, many) {
      return n + " " + (n === 1 ? one : many);
    }
    if (state.kinds.winery) parts.push(plural(byKind.winery, "winery", "wineries"));
    if (state.kinds.cidery) parts.push(plural(byKind.cidery, "cidery", "cideries"));
    if (state.kinds.brewery) parts.push(plural(byKind.brewery, "brewery", "breweries"));
    el.textContent =
      plural(visible.length, "pin", "pins") +
      (parts.length ? " · " + parts.join(" · ") : "");
  }

  var applying = false;

  function applyFilters(opts) {
    if (applying) return [];
    applying = true;
    var visible = [];
    try {
      VENUES.forEach(function (v) {
        var marker = state.markers[v.id];
        if (!marker) return;
        var show = isVisible(v);
        if (show) {
          if (!state.map.hasLayer(marker)) marker.addTo(state.map);
          visible.push(v);
        } else if (state.map.hasLayer(marker)) {
          state.map.removeLayer(marker);
        }
      });
      updateCount(visible);
      if (!(opts && opts.silent)) {
        try {
          document.dispatchEvent(new CustomEvent("tcwt:map-filter-change"));
        } catch (err) {
          /* ignore */
        }
      }
    } finally {
      applying = false;
    }
    return visible;
  }

  function setPeninsula(filter) {
    state.peninsula = filter || "all";
    document.querySelectorAll(".map-filters [data-filter]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-filter") === state.peninsula);
    });
    applyFilters();
  }

  function setKind(kind, on) {
    if (!(kind in state.kinds)) return;
    state.kinds[kind] = !!on;
    // Keep at least one type on
    if (!state.kinds.winery && !state.kinds.cidery && !state.kinds.brewery) {
      state.kinds[kind] = true;
      var box = document.querySelector('.type-filter input[data-kind="' + kind + '"]');
      if (box) box.checked = true;
      return;
    }
    applyFilters();
  }

  function initMap() {
    var el = document.getElementById("wineryMap");
    if (!el) return;

    state.map = L.map(el, {
      center: [44.93, -85.67],
      zoom: 10,
      minZoom: 8,
      maxZoom: TCWT_MAP.MAX_ZOOM,
      scrollWheelZoom: true,
      attributionControl: true,
    });
    TCWT_MAP.addBasemap(state.map);

    VENUES.forEach(function (v) {
      if (typeof v.lat !== "number" || typeof v.lng !== "number") return;
      var marker = L.marker([v.lat, v.lng], { icon: venueIcon(v) });
      // Function popup so hours badges resolve after hours.js loads.
      marker.bindPopup(
        function () {
          return popupHtml(v);
        },
        {
          maxWidth: 300,
          className: "venue-map-popup",
        }
      );
      marker.on("popupopen", function () {
        syncMyDayButtons(marker.getPopup().getElement());
      });
      state.markers[v.id] = marker;
    });

    applyFilters();

    requestAnimationFrame(function () {
      state.map.invalidateSize(false);
      state.map.setView([44.93, -85.67], 10, { animate: false });
    });
    window.addEventListener("resize", function () {
      state.map.invalidateSize(false);
    });
  }

  function wireToolbar() {
    document.querySelectorAll(".map-filters [data-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setPeninsula(btn.getAttribute("data-filter"));
      });
    });

    document.querySelectorAll(".type-filter input[data-kind]").forEach(function (input) {
      var kind = input.getAttribute("data-kind");
      input.checked = !!state.kinds[kind];
      input.addEventListener("change", function () {
        setKind(kind, input.checked);
      });
    });

    var openToday = document.getElementById("mapOpenToday");
    if (openToday) {
      openToday.checked = !!state.otwOnlyOpen && state.otwDay === (window.TCWT_HOURS && window.TCWT_HOURS.todayDayIndex && window.TCWT_HOURS.todayDayIndex());
      openToday.addEventListener("change", function () {
        var todayIdx =
          window.TCWT_HOURS && window.TCWT_HOURS.todayDayIndex
            ? window.TCWT_HOURS.todayDayIndex()
            : new Date().getDay();
        if (openToday.checked) {
          state.otwDay = todayIdx;
          state.otwOnlyOpen = true;
        } else {
          state.otwOnlyOpen = false;
        }
        // Keep the Open this week bar in sync when present.
        try {
          document.dispatchEvent(
            new CustomEvent("tcwt:open-day", {
              detail: { day: state.otwDay, onlyOpen: state.otwOnlyOpen, source: "map-open-today" },
            })
          );
        } catch (err) {
          applyFilters();
        }
        var otwBox = document.getElementById("otwOnlyOpen");
        if (otwBox) otwBox.checked = !!state.otwOnlyOpen;
        var dayBtn = document.querySelector(
          '.otw-day[data-day="' + todayIdx + '"]'
        );
        if (openToday.checked && dayBtn) {
          document.querySelectorAll(".otw-day").forEach(function (b) {
            b.setAttribute("aria-pressed", b === dayBtn ? "true" : "false");
          });
        }
        applyFilters({ silent: true });
      });
    }

    var reset = document.getElementById("zoomReset");
    if (reset) {
      reset.addEventListener("click", function () {
        state.map.setView([44.93, -85.67], 10);
      });
    }
    var fit = document.getElementById("zoomFit");
    if (fit) {
      fit.addEventListener("click", function () {
        var bounds = [];
        VENUES.forEach(function (v) {
          if (!isVisible(v)) return;
          bounds.push([v.lat, v.lng]);
        });
        if (bounds.length > 1) {
          state.map.fitBounds(bounds, { padding: [40, 40], maxZoom: 11 });
        } else if (bounds.length === 1) {
          state.map.setView(bounds[0], 12);
        }
      });
    }
  }

  function wireEvents() {
    document.addEventListener("tcwt:open-day", function (e) {
      if (e.detail && e.detail.source === "map-open-today") return;
      state.otwDay = e.detail && e.detail.day;
      state.otwOnlyOpen = !!(e.detail && e.detail.onlyOpen);
      var openToday = document.getElementById("mapOpenToday");
      if (openToday && window.TCWT_HOURS && window.TCWT_HOURS.todayDayIndex) {
        var todayIdx = window.TCWT_HOURS.todayDayIndex();
        openToday.checked =
          !!state.otwOnlyOpen && Number(state.otwDay) === Number(todayIdx);
      }
      // OTW already owns counts; don't bounce map-filter-change back into it.
      applyFilters({ silent: true });
    });
    document.addEventListener("tcwt:wine-style", function (e) {
      state.wineStyle = (e.detail && e.detail.style) || "all";
      applyFilters({ silent: true });
    });
  }

  function boot() {
    initMap();
    wireToolbar();
    wireEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
