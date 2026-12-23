/**
 * Winter open planner — pick a date or winter month, list venues open that day.
 * Requires: js/venue-hours-data.js, js/hours.js, js/winter-open-venues.js
 * Optional: js/my-day.js (Add to my day), js/leads.js (driver quote)
 *
 * Mount: #winterOpenTool
 */
(function () {
  var H = window.TCWT_HOURS;
  var venues = window.TCWT_WINTER_OPEN_VENUES;
  if (!H || !venues || !venues.length) return;

  var WINTER_MONTHS = [11, 12, 1, 2, 3, 4]; // Nov–Apr
  var MONTH_LABELS = {
    11: "November",
    12: "December",
    1: "January",
    2: "February",
    3: "March",
    4: "April",
  };

  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function todayISO() {
    var c = H.detroitNow();
    return H.isoFromCarrier(c);
  }

  function parseISO(iso) {
    return H.dateCarrierFromISO(iso);
  }

  function secondSaturday(year, month) {
    var first = new Date(year, month - 1, 1);
    var dow = first.getDay();
    var firstSat = 1 + ((6 - dow + 7) % 7);
    var day = firstSat + 7;
    return year + "-" + pad2(month) + "-" + pad2(day);
  }

  function winterSeasonYears(asOfIso) {
    var c = parseISO(asOfIso) || H.detroitNow();
    var y = c._y;
    var mo = c._mo + 1;
    var startYear = mo >= 5 && mo <= 10 ? y : mo >= 11 ? y : y - 1;
    return { startYear: startYear, endYear: startYear + 1 };
  }

  function winterSeasonBounds(asOfIso) {
    var years = winterSeasonYears(asOfIso || todayISO());
    return {
      startYear: years.startYear,
      endYear: years.endYear,
      start: years.startYear + "-11-01",
      end: years.endYear + "-04-30",
    };
  }

  function isInWinterSeason(iso, asOfIso) {
    if (!iso || !parseISO(iso)) return false;
    var bounds = winterSeasonBounds(asOfIso || todayISO());
    return iso >= bounds.start && iso <= bounds.end;
  }

  /**
   * Keep dates inside the current winter season (Nov 1–Apr 30).
   * Out of range → today if today is in season, else the nearest season boundary.
   */
  function clampIsoToWinterSeason(iso, asOfIso) {
    var today = asOfIso && parseISO(asOfIso) ? asOfIso : todayISO();
    var bounds = winterSeasonBounds(today);
    if (iso && parseISO(iso) && iso >= bounds.start && iso <= bounds.end) {
      return iso;
    }
    if (today >= bounds.start && today <= bounds.end) return today;
    // Off-season (typically May–Oct): upcoming Nov 1 is the nearest boundary.
    if (today < bounds.start) return bounds.start;
    return bounds.end;
  }

  function selectedFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var date = params.get("date");
    if (date && parseISO(date)) {
      return { mode: "date", iso: clampIsoToWinterSeason(date) };
    }
    var month = params.get("month");
    if (month) {
      var key = String(month).toLowerCase().slice(0, 3);
      var map = {
        nov: 11,
        dec: 12,
        jan: 1,
        feb: 2,
        mar: 3,
        apr: 4,
        november: 11,
        december: 12,
        january: 1,
        february: 2,
        march: 3,
        april: 4,
      };
      var m = map[key] || map[month];
      if (m) {
        var years = winterSeasonYears(todayISO());
        var year = m >= 11 ? years.startYear : years.endYear;
        return {
          mode: "month",
          month: m,
          iso: clampIsoToWinterSeason(secondSaturday(year, m)),
        };
      }
    }
    return { mode: "date", iso: clampIsoToWinterSeason(todayISO()) };
  }

  function statusBadge(status) {
    if (status === "open") return { cls: "open", label: "Open" };
    if (status === "closed") return { cls: "closed", label: "Closed" };
    return { cls: "unknown", label: "Call ahead — hours not confirmed for winter" };
  }

  function kindLabel(kind) {
    if (kind === "cidery") return "Cidery";
    if (kind === "brewery") return "Brewery";
    return "Winery";
  }

  function areaRank(area) {
    if (area === "Old Mission") return 0;
    if (area === "Leelanau") return 1;
    if (area === "In-town") return 2;
    return 3;
  }

  function resolveRow(venue, carrier) {
    var meta =
      (H.lookupVenueMeta && H.lookupVenueMeta(venue.slug)) ||
      (window.TCWT_VENUE_HOURS && window.TCWT_VENUE_HOURS[venue.slug]) ||
      null;
    if (!meta) {
      return {
        venue: venue,
        status: "unknown",
        hoursLabel: H.CALL_AHEAD_LABEL,
        hoursStatus: "call-ahead",
        note: null,
      };
    }
    var resolved = H.resolveVenueHours(meta, carrier);
    var day = carrier._detroitWeekday;
    var status = H.dayStatus(resolved, day);
    var hoursLabel = H.dayHoursLabel(resolved, day);
    if (resolved.hoursStatus === "closed-season" && status === "closed") {
      hoursLabel = H.CLOSED_SEASON_LABEL;
    }
    return {
      venue: venue,
      status: status,
      hoursLabel: hoursLabel,
      hoursStatus: resolved.hoursStatus,
      note: resolved.note || null,
      checkedAt: resolved.checkedAt || meta.hoursCheckedAt || null,
      displayHours: resolved.displayHours || meta.hours || "",
    };
  }

  function nextSaturdayISO(asOfIso) {
    var c = parseISO(asOfIso) || H.detroitNow();
    var daysUntilSat = (6 - c._detroitWeekday + 7) % 7;
    var d = new Date(c._y, c._mo, c._d + daysUntilSat);
    return (
      d.getFullYear() +
      "-" +
      pad2(d.getMonth() + 1) +
      "-" +
      pad2(d.getDate())
    );
  }

  function holidayIso(monthDay, asOfIso) {
    var years = winterSeasonYears(asOfIso || todayISO());
    var parts = String(monthDay).split("-");
    var mo = parseInt(parts[0], 10);
    var day = parseInt(parts[1], 10);
    var year = mo >= 11 ? years.startYear : years.endYear;
    return year + "-" + pad2(mo) + "-" + pad2(day);
  }

  function trailLabel(area) {
    if (area === "Old Mission") return "Old Mission Peninsula";
    if (area === "Leelanau") return "Leelanau Peninsula";
    if (area === "In-town") return "In-town Traverse City";
    return "Nearby / other";
  }

  function trailOrder() {
    return ["Old Mission", "Leelanau", "In-town", "Nearby", "Traverse City"];
  }

  function injectStyles() {
    if (document.getElementById("winter-open-styles")) return;
    var css = document.createElement("style");
    css.id = "winter-open-styles";
    css.textContent =
      ".wo-tool{background:var(--cream,#F5F0E8);border:1px solid rgba(74,14,27,0.08);border-radius:12px;padding:24px;}" +
      ".wo-controls{display:flex;flex-wrap:wrap;gap:16px 24px;align-items:flex-end;margin-bottom:14px;}" +
      ".wo-field{display:flex;flex-direction:column;gap:6px;min-width:160px;}" +
      ".wo-field label{font-size:0.68rem;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:var(--text-light,#7A7068);}" +
      ".wo-field input[type=date],.wo-field select{appearance:none;border:1px solid rgba(74,14,27,0.15);background:var(--white,#FEFCF9);color:var(--text,#3A3330);font-family:'Inter',system-ui,sans-serif;font-size:0.92rem;padding:11px 12px;border-radius:6px;min-height:44px;}" +
      ".wo-quicks{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;}" +
      ".wo-quick{appearance:none;border:1px solid rgba(74,14,27,0.15);background:var(--white,#FEFCF9);color:var(--text,#3A3330);font-family:'Inter',system-ui,sans-serif;font-size:0.72rem;font-weight:600;letter-spacing:0.04em;padding:10px 12px;border-radius:4px;cursor:pointer;}" +
      ".wo-quick:hover{border-color:var(--burgundy,#4A0E1B);color:var(--burgundy,#4A0E1B);}" +
      ".wo-quick[aria-pressed='true']{background:var(--burgundy,#4A0E1B);border-color:var(--burgundy,#4A0E1B);color:var(--cream,#F5F0E8);}" +
      ".wo-months{display:flex;flex-wrap:wrap;gap:8px;}" +
      ".wo-month{appearance:none;border:1px solid rgba(74,14,27,0.15);background:var(--white,#FEFCF9);color:var(--text,#3A3330);font-family:'Inter',system-ui,sans-serif;font-size:0.72rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;padding:10px 12px;border-radius:4px;cursor:pointer;}" +
      ".wo-month:hover{border-color:var(--burgundy,#4A0E1B);color:var(--burgundy,#4A0E1B);}" +
      ".wo-month[aria-pressed='true']{background:var(--burgundy,#4A0E1B);border-color:var(--burgundy,#4A0E1B);color:var(--cream,#F5F0E8);}" +
      ".wo-filters{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:4px 0 16px;}" +
      ".wo-chip{display:inline-flex;align-items:center;gap:8px;font-size:0.78rem;color:var(--text,#3A3330);cursor:pointer;user-select:none;}" +
      ".wo-chip input{accent-color:var(--burgundy,#4A0E1B);}" +
      ".wo-meta{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:baseline;justify-content:space-between;margin-bottom:14px;}" +
      ".wo-count{font-size:0.88rem;color:var(--burgundy,#4A0E1B);font-weight:600;}" +
      ".wo-note{font-size:0.78rem;color:var(--text-light,#7A7068);line-height:1.45;max-width:40rem;}" +
      ".wo-list{display:flex;flex-direction:column;gap:10px;}" +
      ".wo-row{display:grid;grid-template-columns:1fr auto;gap:12px 16px;align-items:center;background:var(--white,#FEFCF9);border:1px solid rgba(74,14,27,0.08);border-radius:10px;padding:14px 16px;}" +
      ".wo-row.is-dim{opacity:0.55;}" +
      ".wo-name{font-family:'Inter',system-ui,sans-serif;font-size:1.05rem;font-weight:700;color:var(--burgundy,#4A0E1B);text-decoration:none;}" +
      ".wo-name:hover{color:var(--wine,#722F37);}" +
      ".wo-sub{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-top:6px;font-size:0.78rem;color:var(--text-light,#7A7068);}" +
      ".wo-badge{display:inline-flex;align-items:center;font-size:0.62rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;padding:3px 8px;border-radius:3px;}" +
      ".wo-badge.open{background:rgba(45,90,61,0.12);color:#2D5A3D;}" +
      ".wo-badge.closed{background:rgba(74,14,27,0.08);color:#6B5E54;}" +
      ".wo-badge.unknown{background:rgba(201,169,110,0.18);color:#8a6a2a;}" +
      ".wo-hours{font-size:0.82rem;color:var(--text,#3A3330);font-weight:500;}" +
      ".wo-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;}" +
      ".wo-actions .my-day-add,.wo-actions .wo-quote{min-height:40px;padding:10px 14px;font-size:0.7rem;}" +
      ".wo-quote{appearance:none;border:1px solid rgba(74,14,27,0.18);background:transparent;color:var(--burgundy,#4A0E1B);border-radius:4px;font-family:'Inter',system-ui,sans-serif;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;cursor:pointer;}" +
      ".wo-quote:hover{border-color:var(--burgundy,#4A0E1B);background:rgba(74,14,27,0.04);}" +
      ".wo-empty{padding:28px 12px;text-align:center;color:var(--text-light,#7A7068);font-size:0.9rem;}" +
      ".wo-section-label{font-size:0.68rem;letter-spacing:0.16em;text-transform:uppercase;color:var(--gold,#C9A96E);font-weight:600;margin:18px 0 8px;}" +
      ".wo-trail-label{font-size:0.78rem;font-weight:700;color:var(--burgundy,#4A0E1B);margin:12px 0 6px;}" +
      ".wo-disclaimer{margin-top:16px;font-size:0.78rem;color:var(--text-light,#7A7068);line-height:1.5;}" +
      "#winter-open-tool,#winterOpenTool{scroll-margin-top:96px;}" +
      "@media(max-width:720px){" +
      ".wo-tool{padding:16px;}" +
      ".wo-row{grid-template-columns:1fr;}" +
      ".wo-actions{justify-content:stretch;}" +
      ".wo-actions .my-day-add,.wo-actions .wo-quote{width:100%;}" +
      "#winter-open-tool,#winterOpenTool{scroll-margin-top:96px;}" +
      "}";
    document.head.appendChild(css);
  }

  function quickPickDefs(asOfIso) {
    var today = clampIsoToWinterSeason(todayISO(), asOfIso);
    var saturday = clampIsoToWinterSeason(nextSaturdayISO(today), asOfIso);
    var xmasEve = clampIsoToWinterSeason(holidayIso("12-24", asOfIso), asOfIso);
    var newYears = clampIsoToWinterSeason(holidayIso("01-01", asOfIso), asOfIso);
    return [
      { id: "today", label: "Today", iso: today },
      { id: "saturday", label: "This Saturday", iso: saturday },
      { id: "xmas-eve", label: "Christmas Eve", iso: xmasEve },
      { id: "new-years", label: "New Year's Day", iso: newYears },
    ];
  }

  function renderShell(mount, state) {
    var years = winterSeasonYears(state.iso);
    var monthBtns = WINTER_MONTHS.map(function (m) {
      var pressed = state.month === m ? "true" : "false";
      return (
        '<button type="button" class="wo-month" data-month="' +
        m +
        '" aria-pressed="' +
        pressed +
        '">' +
        MONTH_LABELS[m] +
        "</button>"
      );
    }).join("");
    var quicks = quickPickDefs(state.iso)
      .map(function (q) {
        var pressed = state.iso === q.iso && state.mode === "date" ? "true" : "false";
        return (
          '<button type="button" class="wo-quick" data-quick="' +
          q.id +
          '" data-iso="' +
          q.iso +
          '" aria-pressed="' +
          pressed +
          '">' +
          q.label +
          "</button>"
        );
      })
      .join("");

    mount.innerHTML =
      '<div class="wo-tool" id="winter-open-tool">' +
      '<div class="wo-controls">' +
      '<div class="wo-field"><label for="woDate">Open on…</label>' +
      '<input type="date" id="woDate" value="' +
      state.iso +
      '" min="' +
      years.startYear +
      '-11-01" max="' +
      years.endYear +
      '-04-30"></div>' +
      '<div class="wo-field" style="flex:1;min-width:220px;"><label>Or jump to a winter month</label>' +
      '<div class="wo-months" role="group" aria-label="Winter months">' +
      monthBtns +
      "</div></div>" +
      "</div>" +
      '<div class="wo-quicks" role="group" aria-label="Quick date picks">' +
      quicks +
      "</div>" +
      '<div class="wo-filters">' +
      '<label class="wo-chip"><input type="checkbox" id="woOnlyOpen"' +
      (state.onlyOpen ? " checked" : "") +
      "> Show only open</label>" +
      '<label class="wo-chip"><input type="checkbox" id="woWineries" checked> Wineries</label>' +
      '<label class="wo-chip"><input type="checkbox" id="woCideries" checked> Cideries</label>' +
      '<label class="wo-chip"><input type="checkbox" id="woBreweries" checked> Breweries</label>' +
      "</div>" +
      '<div class="wo-meta">' +
      '<div class="wo-count" id="woCount" aria-live="polite"></div>' +
      '<p class="wo-note">' +
      H.SEASONAL_NOTE +
      "</p>" +
      "</div>" +
      '<div class="wo-list" id="woList"></div>' +
      '<p class="wo-disclaimer">Always call ahead in winter — storms, holiday closures, and staff schedules can change published hours. Unverified rooms are marked call ahead, not guessed.</p>' +
      "</div>";
  }

  function rowHtml(row) {
    var badge = statusBadge(row.status);
    var v = row.venue;
    var dim = row.status !== "open" ? " is-dim" : "";
    var quote =
      '<button type="button" class="wo-quote" data-tour-quote data-winery-name="' +
      escapeAttr(v.name) +
      '" data-winery-slug="' +
      escapeAttr(v.slug) +
      '" data-planner-stop="' +
      escapeAttr(v.slug) +
      '">Get a driver quote</button>';
    var add =
      '<button type="button" class="my-day-add" data-add-to-day="' +
      escapeAttr(v.slug) +
      '" data-add-to-day-name="' +
      escapeAttr(v.name) +
      '" data-add-label="Add to my day" data-view-when-added="true" data-view-label="View my day" aria-pressed="false">Add to my day</button>';
    return (
      '<article class="wo-row' +
      dim +
      '" data-status="' +
      row.status +
      '" data-kind="' +
      v.kind +
      '" data-area="' +
      escapeAttr(v.area) +
      '">' +
      "<div>" +
      '<a class="wo-name" href="' +
      escapeAttr(v.path) +
      '">' +
      escapeHtml(v.name) +
      "</a>" +
      '<div class="wo-sub">' +
      '<span class="wo-badge ' +
      badge.cls +
      '">' +
      badge.label +
      "</span>" +
      "<span>" +
      escapeHtml(v.area) +
      "</span>" +
      "<span>" +
      kindLabel(v.kind) +
      "</span>" +
      '<span class="wo-hours">' +
      escapeHtml(row.hoursLabel) +
      "</span>" +
      "</div>" +
      "</div>" +
      '<div class="wo-actions">' +
      add +
      quote +
      "</div>" +
      "</article>"
    );
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, "&#39;");
  }

  function apply(mount, state) {
    var carrier = parseISO(state.iso);
    if (!carrier) return;
    var kinds = state.kinds;
    var rows = venues
      .filter(function (v) {
        return kinds[v.kind];
      })
      .map(function (v) {
        return resolveRow(v, carrier);
      })
      .sort(function (a, b) {
        var order = { open: 0, unknown: 1, closed: 2 };
        var sa = order[a.status] != null ? order[a.status] : 9;
        var sb = order[b.status] != null ? order[b.status] : 9;
        if (sa !== sb) return sa - sb;
        var ar = areaRank(a.venue.area) - areaRank(b.venue.area);
        if (ar) return ar;
        return a.venue.name.localeCompare(b.venue.name);
      });

    var open = 0;
    var closed = 0;
    var unknown = 0;
    rows.forEach(function (r) {
      if (r.status === "open") open++;
      else if (r.status === "closed") closed++;
      else unknown++;
    });

    var visible = state.onlyOpen
      ? rows.filter(function (r) {
          return r.status === "open";
        })
      : rows;

    var list = qs("#woList", mount);
    var count = qs("#woCount", mount);
    if (count) {
      var dayName = H.DAY_NAMES[carrier._detroitWeekday];
      count.textContent =
        open +
        " open · " +
        closed +
        " closed · " +
        unknown +
        " call ahead · " +
        dayName +
        ", " +
        state.iso;
    }

    if (!list) return;
    mount.querySelectorAll(".wo-quick").forEach(function (btn) {
      var iso = btn.getAttribute("data-iso");
      btn.setAttribute(
        "aria-pressed",
        state.mode === "date" && iso === state.iso ? "true" : "false"
      );
    });
    if (!visible.length) {
      list.innerHTML =
        '<div class="wo-empty">No matching venues for this date with the current filters. Try another day or include call-ahead listings.</div>';
    } else {
      var groups = {};
      visible.forEach(function (r) {
        var key = r.status;
        if (!groups[key]) groups[key] = [];
        groups[key].push(r);
      });
      var html = "";
      ["open", "unknown", "closed"].forEach(function (key) {
        var chunk = groups[key];
        if (!chunk || !chunk.length) return;
        var label =
          key === "open"
            ? "Open this day"
            : key === "unknown"
              ? "Call ahead — hours not confirmed for winter"
              : "Closed this day";
        html +=
          '<div class="wo-section-label">' + label + "</div>";
        if (key === "open") {
          var byTrail = {};
          chunk.forEach(function (r) {
            var area = r.venue.area || "Nearby";
            if (!byTrail[area]) byTrail[area] = [];
            byTrail[area].push(r);
          });
          trailOrder().forEach(function (area) {
            var trailChunk = byTrail[area];
            if (!trailChunk || !trailChunk.length) return;
            html +=
              '<div class="wo-trail-label">' +
              escapeHtml(trailLabel(area)) +
              "</div>" +
              trailChunk.map(rowHtml).join("");
          });
          Object.keys(byTrail).forEach(function (area) {
            if (trailOrder().indexOf(area) >= 0) return;
            html +=
              '<div class="wo-trail-label">' +
              escapeHtml(trailLabel(area)) +
              "</div>" +
              byTrail[area].map(rowHtml).join("");
          });
        } else {
          html += chunk.map(rowHtml).join("");
        }
      });
      list.innerHTML = html;
    }

    if (window.TCWT_MyDay && typeof window.TCWT_MyDay.syncButtons === "function") {
      window.TCWT_MyDay.syncButtons();
      // Re-wire new buttons (list is re-rendered on each date change)
      document.querySelectorAll("#woList [data-add-to-day]").forEach(function (btn) {
        if (btn.dataset.myDayWired === "1") return;
        btn.dataset.myDayWired = "1";
        btn.addEventListener("click", function (event) {
          var slug = btn.getAttribute("data-add-to-day");
          if (!slug) return;
          var viewWhenAdded = btn.getAttribute("data-view-when-added") === "true";
          if (viewWhenAdded && window.TCWT_MyDay.hasStop(slug)) {
            event.preventDefault();
            window.location.href = "/plan-your-day";
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          window.TCWT_MyDay.toggleStop(slug);
        });
      });
    }

  }

  function syncUrl(state) {
    try {
      var params = new URLSearchParams();
      if (state.mode === "month" && state.month) {
        params.set("month", MONTH_LABELS[state.month].toLowerCase().slice(0, 3));
      }
      params.set("date", state.iso);
      var qsStr = params.toString();
      // No hash — changing date/month must not jump the page.
      history.replaceState(
        null,
        "",
        window.location.pathname + (qsStr ? "?" + qsStr : "")
      );
    } catch (err) {}
  }

  function wire(mount, state) {
    mount.addEventListener("change", function (e) {
      var t = e.target;
      if (!t) return;
      if (t.id === "woDate") {
        if (!t.value || !parseISO(t.value)) return;
        var clamped = clampIsoToWinterSeason(t.value);
        state.mode = "date";
        state.month = null;
        state.iso = clamped;
        if (t.value !== clamped) t.value = clamped;
        mount.querySelectorAll(".wo-month").forEach(function (b) {
          b.setAttribute("aria-pressed", "false");
        });
        syncUrl(state);
        apply(mount, state);
      }
      if (t.id === "woOnlyOpen") {
        state.onlyOpen = !!t.checked;
        apply(mount, state);
      }
      if (t.id === "woWineries" || t.id === "woCideries" || t.id === "woBreweries") {
        state.kinds = {
          winery: !!qs("#woWineries", mount).checked,
          cidery: !!qs("#woCideries", mount).checked,
          brewery: !!qs("#woBreweries", mount).checked,
        };
        apply(mount, state);
      }
    });
    mount.addEventListener("click", function (e) {
      var quoteBtn = e.target.closest("[data-tour-quote]");
      if (
        quoteBtn &&
        mount.contains(quoteBtn) &&
        typeof window.openTourQuoteModal === "function"
      ) {
        e.preventDefault();
        window.openTourQuoteModal({
          winery: quoteBtn.getAttribute("data-winery-name") || "",
          winerySlug: quoteBtn.getAttribute("data-winery-slug") || "",
          plannerStop: quoteBtn.getAttribute("data-planner-stop") || "",
          interest: quoteBtn.getAttribute("data-tour-interest") || "",
          label: quoteBtn.getAttribute("data-tour-label") || "",
        });
        return;
      }
      var quick = e.target.closest(".wo-quick");
      if (quick && mount.contains(quick)) {
        var qIso = quick.getAttribute("data-iso");
        if (!qIso || !parseISO(qIso)) return;
        state.mode = "date";
        state.month = null;
        state.iso = clampIsoToWinterSeason(qIso);
        var qDate = qs("#woDate", mount);
        if (qDate) qDate.value = state.iso;
        mount.querySelectorAll(".wo-month").forEach(function (b) {
          b.setAttribute("aria-pressed", "false");
        });
        syncUrl(state);
        apply(mount, state);
        return;
      }
      var btn = e.target.closest(".wo-month");
      if (!btn) return;
      var m = parseInt(btn.getAttribute("data-month"), 10);
      var years = winterSeasonYears(todayISO());
      var year = m >= 11 ? years.startYear : years.endYear;
      state.mode = "month";
      state.month = m;
      state.iso = secondSaturday(year, m);
      var dateInput = qs("#woDate", mount);
      if (dateInput) dateInput.value = state.iso;
      mount.querySelectorAll(".wo-month").forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      syncUrl(state);
      apply(mount, state);
    });
  }

  function init() {
    var mount = qs("#winterOpenTool");
    if (!mount) return;
    injectStyles();
    var selected = selectedFromUrl();
    var state = {
      mode: selected.mode,
      month: selected.month || null,
      iso: selected.iso,
      onlyOpen: true,
      kinds: { winery: true, cidery: true, brewery: true },
    };
    renderShell(mount, state);
    if (state.month) {
      var btn = mount.querySelector('.wo-month[data-month="' + state.month + '"]');
      if (btn) btn.setAttribute("aria-pressed", "true");
    }
    wire(mount, state);
    apply(mount, state);

    if ((window.location.hash || "").toLowerCase().indexOf("winter-open") >= 0) {
      setTimeout(function () {
        var el = qs("#winter-open-tool");
        if (el) el.scrollIntoView({ block: "start" });
      }, 40);
    }
  }

  window.TCWT_WINTER_OPEN = {
    winterSeasonYears: winterSeasonYears,
    winterSeasonBounds: winterSeasonBounds,
    isInWinterSeason: isInWinterSeason,
    clampIsoToWinterSeason: clampIsoToWinterSeason,
    secondSaturday: secondSaturday,
    nextSaturdayISO: nextSaturdayISO,
    holidayIso: holidayIso,
    quickPickDefs: quickPickDefs,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
