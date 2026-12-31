/**
 * Interactive "Find your wine tour" finder for /tours/.
 * Requires: js/tour-finder-data.js, js/leads.js (quote modal), js/affiliate.js (optional).
 * Optional map: Leaflet + js/map-basemap.js + js/winery-map-data.js (TCWT_WINERIES).
 */
(function (global) {
  var root = document.querySelector("[data-tour-finder]");
  if (!root) return;

  var data = global.TCWT_TOUR_FINDER;
  if (!data || !data.tours || !data.tours.length) return;

  var state = {
    mode: "any",
    vehicle: "any",
    peninsula: "any",
    guests: 0,
    price: "any",
    winter: false,
    date: "",
    map: null,
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isWinterMonth(dateStr) {
    if (!dateStr) return false;
    var parts = dateStr.split("-");
    if (parts.length < 2) return false;
    var month = parseInt(parts[1], 10);
    return month === 11 || month === 12 || month === 1 || month === 2 || month === 3;
  }

  function dateInClosedRange(dateStr, ranges) {
    if (!dateStr || !ranges || !ranges.length) return false;
    for (var i = 0; i < ranges.length; i++) {
      var r = ranges[i];
      if (dateStr >= r.start && dateStr <= r.end) return true;
    }
    return false;
  }

  function matchesPrice(tour) {
    if (state.price === "any") return true;
    if (tour.priceFrom == null) return state.price === "call";
    var p = tour.priceFrom;
    if (state.price === "under-100") return p < 100;
    if (state.price === "100-400") return p >= 100 && p < 400;
    if (state.price === "400-600") return p >= 400 && p < 600;
    if (state.price === "600-plus") return p >= 600;
    if (state.price === "call") return false;
    return true;
  }

  function matches(tour) {
    if (state.mode !== "any" && tour.mode !== state.mode) return false;

    if (state.vehicle !== "any") {
      if ((tour.vehicles || []).indexOf(state.vehicle) === -1) return false;
    }

    if (state.peninsula !== "any") {
      var pens = tour.peninsulas || [];
      if (state.peninsula === "both") {
        if (pens.indexOf("both") === -1 && !(pens.indexOf("old-mission") !== -1 && pens.indexOf("leelanau") !== -1)) {
          return false;
        }
      } else if (pens.indexOf(state.peninsula) === -1 && pens.indexOf("both") === -1) {
        return false;
      }
    }

    if (state.guests > 0) {
      if (state.guests < (tour.guestMin || 1) || state.guests > (tour.guestMax || 99)) {
        return false;
      }
    }

    if (!matchesPrice(tour)) return false;

    var wantWinter = state.winter || isWinterMonth(state.date);
    if (wantWinter && tour.winter !== "yes") return false;

    if (state.date && dateInClosedRange(state.date, tour.closedRanges)) {
      // Product still listed (other operators may run) — keep, but do not exclude entirely.
      // Only exclude if the product is solely that closed operator; van page covers multiple.
    }

    return true;
  }

  function filtered() {
    return data.tours.filter(matches);
  }

  function bookingButtons(tour) {
    var html = "";
    var b = tour.booking || {};
    if (b.viator) {
      html +=
        '<a class="btn-affiliate tf-book" data-affiliate-viator="' +
        esc(b.viator) +
        '" href="' +
        esc(b.viator) +
        '">Book on Viator</a>';
    }
    if (b.gyg) {
      html +=
        '<a class="btn-affiliate tf-book" data-affiliate-gyg="' +
        esc(b.gyg) +
        '" href="' +
        esc(b.gyg) +
        '">Book on GetYourGuide</a>';
    }
    return html;
  }

  function cardHtml(tour) {
    var winterBadge =
      tour.winter === "yes"
        ? '<span class="tf-badge tf-badge-winter">Runs in winter</span>'
        : "";
    var priceClass = tour.priceFrom == null ? "tf-price-unknown" : "";
    var sourceBits = (tour.sources || [])
      .slice(0, 2)
      .map(function (s) {
        if (s.url && s.url.indexOf("http") === 0) {
          return (
            '<a href="' +
            esc(s.url) +
            '" target="_blank" rel="noopener">' +
            esc(s.label) +
            "</a>"
          );
        }
        return esc(s.label);
      })
      .join(" · ");

    return (
      '<article class="tf-card" data-tour-id="' +
      esc(tour.id) +
      '" data-peninsula="' +
      esc((tour.peninsulas || []).join(" ")) +
      '">' +
      '<div class="tf-card-top">' +
      '<div class="tf-card-type">' +
      esc(tour.typeLabel) +
      "</div>" +
      winterBadge +
      "</div>" +
      "<h3><a class=\"body-link\" href=\"" +
      esc(tour.href) +
      '">' +
      esc(tour.name) +
      "</a></h3>" +
      '<p class="tf-operator">' +
      esc(tour.operator) +
      "</p>" +
      '<p class="tf-summary">' +
      esc(tour.summary) +
      "</p>" +
      '<div class="tf-meta">' +
      "<span>" +
      esc((tour.peninsulas || []).map(penLabel).join(" · ")) +
      "</span>" +
      "<span>" +
      esc(tour.duration) +
      "</span>" +
      '<span class="' +
      priceClass +
      '">' +
      esc(tour.priceLabel) +
      "</span>" +
      "</div>" +
      (tour.winterNote
        ? '<p class="tf-winter-note">' + esc(tour.winterNote) + "</p>"
        : "") +
      '<div class="tf-actions">' +
      '<button type="button" class="btn-primary" data-tour-quote data-tour-interest="' +
      esc(tour.name) +
      '" data-operator="' +
      esc(tour.operator) +
      '" data-tour-label="' +
      esc(tour.name) +
      '">Get a Quote</button>' +
      bookingButtons(tour) +
      '<a class="btn-outline-dark" href="' +
      esc(tour.href) +
      '">Tour details</a>' +
      "</div>" +
      (sourceBits ? '<p class="tf-source">Sources: ' + sourceBits + "</p>" : "") +
      "</article>"
    );
  }

  function penLabel(p) {
    if (p === "old-mission") return "Old Mission";
    if (p === "leelanau") return "Leelanau";
    if (p === "both") return "Both peninsulas";
    return p;
  }

  function setActiveButtons(group, value) {
    root.querySelectorAll('[data-tf-group="' + group + '"] [data-tf-value]').forEach(function (btn) {
      var active = btn.getAttribute("data-tf-value") === value;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function updateCount(list) {
    var el = document.getElementById("tfCount");
    if (!el) return;
    var n = list.length;
    el.textContent =
      n === 0 ? "No matching tours" : n === 1 ? "1 tour matches" : n + " tours match";
  }

  function render() {
    var list = filtered();
    var grid = document.getElementById("tfGrid");
    var empty = document.getElementById("tfEmpty");
    if (!grid) return;

    grid.innerHTML = list.map(cardHtml).join("");
    updateCount(list);
    if (empty) empty.hidden = list.length > 0;

    // Re-wire quote triggers for dynamically rendered buttons.
    if (typeof global.openTourQuoteModal === "function") {
      grid.querySelectorAll("[data-tour-quote]").forEach(function (el) {
        el.addEventListener("click", function (event) {
          event.preventDefault();
          global.openTourQuoteModal({
            interest: el.getAttribute("data-tour-interest") || "",
            operator: el.getAttribute("data-operator") || "",
            label: el.getAttribute("data-tour-label") || "",
          });
        });
      });
    }

    if (global.TCWT_AFFILIATE) {
      grid.querySelectorAll("[data-affiliate-viator]").forEach(function (el) {
        var base = el.getAttribute("data-affiliate-viator");
        if (base && global.TCWT_AFFILIATE.buildViatorUrl) {
          el.setAttribute("href", global.TCWT_AFFILIATE.buildViatorUrl(base));
          el.setAttribute("rel", "sponsored nofollow noopener");
          el.setAttribute("target", "_blank");
        }
      });
      grid.querySelectorAll("[data-affiliate-gyg]").forEach(function (el) {
        var base = el.getAttribute("data-affiliate-gyg");
        if (base && global.TCWT_AFFILIATE.buildGygUrl) {
          el.setAttribute("href", global.TCWT_AFFILIATE.buildGygUrl(base));
          el.setAttribute("rel", "sponsored nofollow noopener");
          el.setAttribute("target", "_blank");
        }
      });
    }

    syncMapLegend();
  }

  function syncMapLegend() {
    root.querySelectorAll("[data-map-peninsula]").forEach(function (btn) {
      var active =
        state.peninsula !== "any" &&
        btn.getAttribute("data-map-peninsula") === state.peninsula;
      btn.classList.toggle("is-active", active);
    });
  }

  function readControls() {
    var guestsEl = document.getElementById("tfGuests");
    state.guests = guestsEl ? parseInt(guestsEl.value, 10) || 0 : 0;
    var dateEl = document.getElementById("tfDate");
    state.date = dateEl ? dateEl.value || "" : "";
    var winterEl = document.getElementById("tfWinter");
    state.winter = !!(winterEl && winterEl.checked);
  }

  function apply() {
    readControls();
    setActiveButtons("mode", state.mode);
    setActiveButtons("vehicle", state.vehicle);
    setActiveButtons("peninsula", state.peninsula);
    setActiveButtons("price", state.price);
    render();
  }

  function resetFilters() {
    state.mode = "any";
    state.vehicle = "any";
    state.peninsula = "any";
    state.price = "any";
    state.winter = false;
    state.date = "";
    state.guests = 0;
    var guestsEl = document.getElementById("tfGuests");
    if (guestsEl) guestsEl.value = "";
    var dateEl = document.getElementById("tfDate");
    if (dateEl) dateEl.value = "";
    var winterEl = document.getElementById("tfWinter");
    if (winterEl) winterEl.checked = false;
    apply();
  }

  root.querySelectorAll("[data-tf-group] [data-tf-value]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var group = btn.closest("[data-tf-group]");
      if (!group) return;
      var key = group.getAttribute("data-tf-group");
      var val = btn.getAttribute("data-tf-value");
      if (key === "mode") state.mode = val;
      if (key === "vehicle") state.vehicle = val;
      if (key === "peninsula") state.peninsula = val;
      if (key === "price") state.price = val;
      apply();
    });
  });

  var guestsEl = document.getElementById("tfGuests");
  if (guestsEl) guestsEl.addEventListener("input", apply);
  var dateEl = document.getElementById("tfDate");
  if (dateEl) dateEl.addEventListener("change", apply);
  var winterEl = document.getElementById("tfWinter");
  if (winterEl) winterEl.addEventListener("change", apply);

  var resetBtn = document.getElementById("tfReset");
  if (resetBtn) resetBtn.addEventListener("click", resetFilters);

  root.querySelectorAll("[data-map-peninsula]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.peninsula = btn.getAttribute("data-map-peninsula") || "any";
      apply();
      var grid = document.getElementById("tfGrid");
      if (grid) grid.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  function initMap() {
    var mapEl = document.getElementById("tfMap");
    if (!mapEl || !global.L || !global.TCWT_MAP) return;
    var wineries = global.TCWT_WINERIES;
    if (!wineries || !wineries.length) return;

    var map = L.map(mapEl, {
      center: [44.93, -85.67],
      zoom: 10,
      minZoom: 9,
      maxZoom: TCWT_MAP.MAX_ZOOM,
      scrollWheelZoom: false,
      attributionControl: true,
    });
    TCWT_MAP.addBasemap(map);
    state.map = map;

    wineries.forEach(function (w) {
      var marker = L.marker([w.lat, w.lng], {
        icon:
          typeof global.TCWT_wineryIcon === "function"
            ? global.TCWT_wineryIcon(w, "Filter by peninsula")
            : undefined,
      }).addTo(map);
      marker.on("click", function () {
        state.peninsula = w.p === "old-mission" || w.p === "leelanau" ? w.p : "any";
        apply();
      });
    });

    function layoutMap() {
      map.invalidateSize(false);
      map.setView([44.93, -85.67], 10, { animate: false });
    }
    requestAnimationFrame(function () {
      layoutMap();
      requestAnimationFrame(layoutMap);
    });
    window.addEventListener("resize", function () {
      map.invalidateSize(false);
    });
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(function () {
        map.invalidateSize(false);
      }).observe(mapEl);
    }
  }

  apply();
  initMap();
})(window);
