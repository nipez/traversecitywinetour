/**
 * Winery-stay finder for /where-to-stay.
 * Loads data-lodging.json, filters by peninsula/type, draws Leaflet pins,
 * and opens a lodging lead form prefilled with property + My Day stops.
 */
(function (global) {
  var DATA_URL = "/data-lodging.json";
  var state = {
    properties: [],
    checked: "",
    peninsula: "all",
    type: "all",
    map: null,
    markers: {},
    selectedId: null,
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function peninsulaLabel(value) {
    if (value === "old-mission") return "Old Mission";
    if (value === "leelanau") return "Leelanau";
    if (value === "in-town") return "In town";
    return value || "";
  }

  function typeLeadValue(prop) {
    if (!prop) return "bb";
    if (prop.type === "hotel_resort") return "hotel";
    return "bb";
  }

  function locationLeadValue(prop) {
    if (!prop) return "Downtown Traverse City";
    if (prop.peninsula === "old-mission") return "Old Mission Peninsula";
    if (prop.peninsula === "leelanau") return "Leelanau Peninsula";
    if (prop.peninsula === "in-town") return "Downtown Traverse City";
    return "Other (specify in notes)";
  }

  function filtered() {
    return state.properties.filter(function (p) {
      if (state.peninsula !== "all" && p.peninsula !== state.peninsula) return false;
      if (state.type !== "all" && p.type !== state.type) return false;
      return true;
    });
  }

  function myDayPayload() {
    var stops = [];
    var start = "";
    if (global.TCWT_MyDay && typeof global.TCWT_MyDay.read === "function") {
      var data = global.TCWT_MyDay.read();
      stops = (data && data.stops) || [];
      start = (data && data.start) || "";
    }
    var names = stops.map(function (slug, i) {
      var winery =
        (global.TCWT_STOP_BY_SLUG && global.TCWT_STOP_BY_SLUG[slug]) ||
        (global.TCWT_WINERY_MAP && global.TCWT_WINERY_MAP[slug]);
      var label = winery && winery.n ? winery.n : slug;
      return i + 1 + ". " + label;
    });
    var planner = "/plan-your-day";
    if (stops.length) {
      try {
        var url = new URL("/plan-your-day", global.location.origin);
        url.searchParams.set("stops", stops.join(","));
        if (start) url.searchParams.set("start", start);
        planner = url.toString();
      } catch (err) {
        planner = "/plan-your-day?stops=" + encodeURIComponent(stops.join(","));
      }
    }
    return {
      itinerary: names.join("\n"),
      itinerary_stops: stops.join(","),
      planner_url: planner,
      stop_count: stops.length,
    };
  }

  function setActiveFilter(group, value) {
    document.querySelectorAll('[data-stay-filter-group="' + group + '"] .filter-btn').forEach(function (btn) {
      var active = btn.getAttribute("data-stay-filter") === value;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function renderCards() {
    var grid = document.getElementById("stayFinderGrid");
    var empty = document.getElementById("stayFinderEmpty");
    var countEl = document.getElementById("stayFinderCount");
    if (!grid) return;
    var list = filtered();
    if (countEl) {
      countEl.textContent =
        list.length + " stay" + (list.length === 1 ? "" : "s") +
        (state.checked ? " · facts checked " + state.checked : "");
    }
    grid.innerHTML = "";
    if (!list.length) {
      if (empty) empty.hidden = false;
      syncMap();
      return;
    }
    if (empty) empty.hidden = true;

    list.forEach(function (prop) {
      var card = document.createElement("article");
      card.className = "stay-card";
      card.id = "stay-" + prop.id;
      card.setAttribute("data-stay-id", prop.id);

      var wineryLink = prop.winery_slug
        ? '<a class="stay-card-winery" href="/wineries/' +
          esc(prop.winery_slug) +
          '">Winery page</a>'
        : "";
      var onSite = prop.on_site_winery
        ? '<span class="stay-chip stay-chip-on">On-site winery</span>'
        : '<span class="stay-chip">Near wine trail</span>';

      card.innerHTML =
        '<div class="stay-card-top">' +
        '<div class="stay-card-type">' +
        esc(prop.type_label) +
        " · " +
        esc(prop.peninsula_label) +
        "</div>" +
        "<h3 class=\"stay-card-name\">" +
        esc(prop.name) +
        "</h3>" +
        '<p class="stay-card-summary">' +
        esc(prop.summary) +
        "</p>" +
        '<div class="stay-card-meta">' +
        onSite +
        (prop.address
          ? '<span class="stay-card-address">' + esc(prop.address) + "</span>"
          : "") +
        "</div>" +
        "</div>" +
        '<div class="stay-card-actions">' +
        '<a class="stay-card-book" href="' +
        esc(prop.booking_url) +
        '" target="_blank" rel="noopener">Book on official site</a>' +
        wineryLink +
        '<button type="button" class="stay-card-plan" data-plan-weekend="' +
        esc(prop.id) +
        '">Plan a wine weekend</button>' +
        '<a class="stay-card-source" href="' +
        esc(prop.source_url) +
        '" target="_blank" rel="noopener">Source</a>' +
        "</div>";

      card.addEventListener("mouseenter", function () {
        highlightMarker(prop.id, true);
      });
      card.addEventListener("mouseleave", function () {
        highlightMarker(prop.id, false);
      });
      grid.appendChild(card);
    });

    grid.querySelectorAll("[data-plan-weekend]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openWeekendModal(btn.getAttribute("data-plan-weekend"));
      });
    });

    syncMap();
  }

  function pinHtml(prop, active) {
    var cls = "stay-pin-dot";
    if (prop.peninsula === "old-mission") cls += " om";
    else if (prop.peninsula === "leelanau") cls += " ll";
    else cls += " town";
    if (active) cls += " active";
    return (
      '<div class="stay-pin" data-id="' +
      esc(prop.id) +
      '"><div class="pin-tooltip"><div class="tt-name">' +
      esc(prop.name) +
      '</div><div class="tt-sub">' +
      esc(prop.type_label) +
      '</div></div><div class="' +
      cls +
      '"></div></div>'
    );
  }

  function ensureMap() {
    var el = document.getElementById("stayFinderMap");
    if (!el || !global.L || !global.TCWT_MAP) return null;
    if (state.map) return state.map;
    state.map = global.L.map(el, {
      center: [44.9, -85.67],
      zoom: 10,
      minZoom: 9,
      maxZoom: global.TCWT_MAP.MAX_ZOOM,
      scrollWheelZoom: false,
    });
    global.TCWT_MAP.addBasemap(state.map);
    return state.map;
  }

  function syncMap() {
    var map = ensureMap();
    if (!map) return;
    Object.keys(state.markers).forEach(function (id) {
      map.removeLayer(state.markers[id]);
    });
    state.markers = {};
    var list = filtered();
    var bounds = [];
    list.forEach(function (prop) {
      if (typeof prop.lat !== "number" || typeof prop.lng !== "number") return;
      var icon = global.L.divIcon({
        className: "",
        html: pinHtml(prop, prop.id === state.selectedId),
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      var marker = global.L.marker([prop.lat, prop.lng], { icon: icon });
      marker.on("click", function () {
        state.selectedId = prop.id;
        var card = document.getElementById("stay-" + prop.id);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "nearest" });
          card.classList.add("is-selected");
          setTimeout(function () {
            card.classList.remove("is-selected");
          }, 1600);
        }
        openWeekendModal(prop.id);
        syncMap();
      });
      marker.addTo(map);
      state.markers[prop.id] = marker;
      bounds.push([prop.lat, prop.lng]);
    });
    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 11);
    }
  }

  function highlightMarker(id, on) {
    var marker = state.markers[id];
    var prop = state.properties.find(function (p) {
      return p.id === id;
    });
    if (!marker || !prop) return;
    marker.setIcon(
      global.L.divIcon({
        className: "",
        html: pinHtml(prop, on || id === state.selectedId),
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      })
    );
  }

  function ensureWeekendModal() {
    var existing = document.getElementById("wineWeekendOverlay");
    if (existing) return existing;

    var overlay = document.createElement("div");
    overlay.id = "wineWeekendOverlay";
    overlay.className = "wine-weekend-overlay";
    overlay.setAttribute("role", "presentation");
    overlay.innerHTML =
      '<div class="wine-weekend-modal" role="dialog" aria-modal="true" aria-labelledby="wineWeekendTitle">' +
      '<div class="wine-weekend-top">' +
      '<h2 id="wineWeekendTitle">Plan a wine weekend</h2>' +
      '<button type="button" class="wine-weekend-close" aria-label="Close">' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
      "</button></div>" +
      '<div class="wine-weekend-summary">' +
      '<div class="wine-weekend-summary-label">Preferred stay</div>' +
      '<div class="wine-weekend-summary-name" id="wineWeekendPropertyLabel"></div>' +
      '<p class="wine-weekend-myday" id="wineWeekendMyDay"></p>' +
      "</div>" +
      '<form class="wine-weekend-form" id="wineWeekendForm" data-lead-form="lodging" data-success="wineWeekendSuccess">' +
      '<input type="hidden" name="intent" id="wineWeekendIntent" value="wine_weekend">' +
      '<input type="hidden" name="property_name" id="wineWeekendProperty" value="">' +
      '<input type="hidden" name="website" id="wineWeekendWebsite" value="">' +
      '<input type="hidden" name="property_type" id="wineWeekendType" value="bb">' +
      '<input type="hidden" name="location" id="wineWeekendLocation" value="">' +
      '<input type="hidden" name="tier" value="inquiry">' +
      '<input type="hidden" name="itinerary" id="wineWeekendItinerary" value="">' +
      '<input type="hidden" name="itinerary_stops" id="wineWeekendStops" value="">' +
      '<input type="hidden" name="planner_url" id="wineWeekendPlanner" value="">' +
      '<div class="form-row">' +
      '<div class="form-group"><label for="wine-weekend-name">Name</label>' +
      '<input type="text" id="wine-weekend-name" name="name" required autocomplete="name"></div>' +
      '<div class="form-group"><label for="wine-weekend-email">Email</label>' +
      '<input type="email" id="wine-weekend-email" name="email" required autocomplete="email"></div>' +
      "</div>" +
      '<div class="form-row">' +
      '<div class="form-group"><label for="wine-weekend-date">Preferred dates</label>' +
      '<input type="text" id="wine-weekend-date" name="preferred_date" placeholder="e.g. mid-September weekend"></div>' +
      '<div class="form-group"><label for="wine-weekend-party">Group size</label>' +
      '<input type="number" id="wine-weekend-party" name="party_size" min="1" max="50" placeholder="e.g. 2"></div>' +
      "</div>" +
      '<div class="form-group"><label for="wine-weekend-notes">Anything else?</label>' +
      '<textarea id="wine-weekend-notes" name="notes" placeholder="Occasion, peninsula preference, need a driver…"></textarea></div>' +
      '<p class="form-note">We\'ll help you pair lodging with tasting stops. No payment is collected here — book rooms on the property\'s official site.</p>' +
      '<button type="submit" class="form-submit">Send wine weekend plan</button>' +
      "</form>" +
      '<div class="wine-weekend-success" id="wineWeekendSuccess">' +
      "<h3>Request received</h3>" +
      "<p>Thanks — we received your wine weekend request and will follow up shortly.</p>" +
      '<button type="button" id="wineWeekendSuccessClose">Close</button>' +
      "</div></div>";

    document.body.appendChild(overlay);

    var form = overlay.querySelector("#wineWeekendForm");
    if (global.TCWT_wireLeadForm && !form.dataset.wired) {
      global.TCWT_wireLeadForm(form);
      form.dataset.wired = "1";
    }

    function close() {
      overlay.classList.remove("show");
      document.body.style.overflow = "";
    }
    overlay.querySelector(".wine-weekend-close").addEventListener("click", close);
    overlay.querySelector("#wineWeekendSuccessClose").addEventListener("click", close);
    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) close();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && overlay.classList.contains("show")) close();
    });
    return overlay;
  }

  function openWeekendModal(propertyId) {
    var prop =
      state.properties.find(function (p) {
        return p.id === propertyId;
      }) || null;
    var overlay = ensureWeekendModal();
    var form = overlay.querySelector("#wineWeekendForm");
    var success = overlay.querySelector("#wineWeekendSuccess");
    form.style.display = "";
    success.style.display = "none";
    form.reset();

    var day = myDayPayload();
    var label = prop ? prop.name : "Traverse City wine country";
    var area = prop ? locationLeadValue(prop) : "Downtown Traverse City";

    overlay.querySelector("#wineWeekendPropertyLabel").textContent = label;
    var myDayEl = overlay.querySelector("#wineWeekendMyDay");
    if (day.stop_count) {
      myDayEl.textContent =
        "My Day stops included (" + day.stop_count + "): " + day.itinerary_stops.replace(/,/g, ", ");
    } else {
      myDayEl.textContent =
        "No My Day stops saved yet — add tasting rooms from winery pages, then reopen this form.";
    }

    form.querySelector("#wineWeekendIntent").value = "wine_weekend";
    form.querySelector("#wineWeekendProperty").value = label;
    form.querySelector("#wineWeekendWebsite").value = prop ? prop.booking_url || "" : "";
    form.querySelector("#wineWeekendType").value = typeLeadValue(prop);
    form.querySelector("#wineWeekendLocation").value = area;
    form.querySelector("#wineWeekendItinerary").value = day.itinerary;
    form.querySelector("#wineWeekendStops").value = day.itinerary_stops;
    form.querySelector("#wineWeekendPlanner").value = day.planner_url;

    if (!form.dataset.wired && global.TCWT_wireLeadForm) {
      global.TCWT_wireLeadForm(form);
      form.dataset.wired = "1";
    }

    state.selectedId = propertyId || null;
    overlay.classList.add("show");
    document.body.style.overflow = "hidden";
    var nameInput = form.querySelector("#wine-weekend-name");
    if (nameInput) nameInput.focus();
  }

  function wireFilters() {
    document.querySelectorAll("[data-stay-filter-group]").forEach(function (group) {
      var key = group.getAttribute("data-stay-filter-group");
      group.querySelectorAll("[data-stay-filter]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var value = btn.getAttribute("data-stay-filter");
          if (key === "peninsula") state.peninsula = value;
          if (key === "type") state.type = value;
          setActiveFilter(key, value);
          renderCards();
        });
      });
    });

    var globalCta = document.getElementById("planWineWeekendCta");
    if (globalCta) {
      globalCta.addEventListener("click", function () {
        openWeekendModal(state.selectedId || (filtered()[0] && filtered()[0].id) || null);
      });
    }
  }

  function injectModalStyles() {
    if (document.getElementById("stay-finder-modal-styles")) return;
    var style = document.createElement("style");
    style.id = "stay-finder-modal-styles";
    style.textContent =
      ".wine-weekend-overlay{position:fixed;inset:0;z-index:220;background:rgba(44,36,32,0.55);display:none;align-items:center;justify-content:center;padding:20px;}" +
      ".wine-weekend-overlay.show{display:flex;}" +
      ".wine-weekend-modal{width:100%;max-width:560px;max-height:90vh;overflow:auto;background:var(--white,#FEFCF9);border-radius:12px;box-shadow:0 24px 60px rgba(44,36,32,0.25);}" +
      ".wine-weekend-top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:22px 24px 8px;}" +
      ".wine-weekend-top h2{font-family:'Playfair Display',serif;font-size:1.35rem;color:var(--burgundy,#4A0E1B);margin:0;}" +
      ".wine-weekend-close{background:none;border:none;cursor:pointer;color:var(--text-light,#7A7068);padding:6px;}" +
      ".wine-weekend-summary{margin:0 24px 8px;padding:14px 16px;background:rgba(201,169,110,0.1);border:1px solid rgba(201,169,110,0.25);border-radius:8px;}" +
      ".wine-weekend-summary-label{font-size:0.65rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--gold,#C9A96E);font-weight:600;margin-bottom:4px;}" +
      ".wine-weekend-summary-name{font-family:'Playfair Display',serif;font-size:1.1rem;color:var(--burgundy,#4A0E1B);}" +
      ".wine-weekend-myday{margin:8px 0 0;font-size:0.78rem;color:var(--text-light,#7A7068);line-height:1.5;}" +
      ".wine-weekend-form{padding:16px 24px 24px;}" +
      ".wine-weekend-form .form-note{font-size:0.75rem;color:var(--text-light,#7A7068);line-height:1.5;margin:4px 0 12px;}" +
      ".wine-weekend-success{display:none;padding:40px 28px;text-align:center;}" +
      ".wine-weekend-success h3{font-family:'Playfair Display',serif;color:var(--burgundy,#4A0E1B);margin-bottom:10px;}" +
      ".wine-weekend-success p{color:var(--text-light,#7A7068);margin-bottom:20px;}" +
      ".wine-weekend-success button{padding:12px 20px;border:none;border-radius:4px;background:var(--burgundy,#4A0E1B);color:var(--cream,#F5F0E8);font-family:'Outfit',sans-serif;font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;cursor:pointer;}";
    document.head.appendChild(style);
  }

  async function init() {
    injectModalStyles();
    wireFilters();
    setActiveFilter("peninsula", "all");
    setActiveFilter("type", "all");

    var grid = document.getElementById("stayFinderGrid");
    if (!grid) return;

    try {
      var res = await fetch(DATA_URL, { credentials: "same-origin" });
      if (!res.ok) throw new Error("Could not load lodging data");
      var data = await res.json();
      state.properties = Array.isArray(data.properties) ? data.properties : [];
      state.checked = data.checked || "";
      var checkedNote = document.getElementById("stayFinderChecked");
      if (checkedNote && state.checked) {
        checkedNote.textContent =
          "Property facts checked against official sites on " + state.checked + ".";
      }
      renderCards();
      // Leaflet needs a visible container size
      setTimeout(function () {
        if (state.map) state.map.invalidateSize();
      }, 80);
    } catch (err) {
      grid.innerHTML =
        '<p class="stay-finder-error">Lodging list could not load right now. Try refreshing the page.</p>';
      console.error(err);
    }
  }

  global.TCWT_StayFinder = {
    openWeekendModal: openWeekendModal,
    filtered: filtered,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
