/**
 * Cross-page "Add to my day" basket for Plan Your Day.
 * Persists stop slugs in localStorage and shows a compact indicator.
 * Planner deep links remain ?stops=<slug,slug>&start=HH:MM.
 */
(function (global) {
  var KEY = "tcwt_my_day_v1";
  var MAX = 8;
  var CHANGE = "tcwt:my-day-change";

  function normalizeStops(list) {
    var seen = {};
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (token) {
      var slug = String(token || "")
        .trim()
        .toLowerCase();
      if (!slug || seen[slug]) return;
      seen[slug] = true;
      out.push(slug);
    });
    return out.slice(0, MAX);
  }

  function read() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return { stops: [], start: "" };
      var data = JSON.parse(raw);
      return {
        stops: normalizeStops(data && data.stops),
        start: data && data.start ? String(data.start) : "",
      };
    } catch (err) {
      return { stops: [], start: "" };
    }
  }

  function write(next) {
    var data = {
      stops: normalizeStops(next && next.stops),
      start: next && next.start ? String(next.start) : "",
    };
    try {
      if (data.stops.length === 0) {
        global.localStorage.removeItem(KEY);
      } else {
        global.localStorage.setItem(KEY, JSON.stringify(data));
      }
    } catch (err) {
      // private mode / quota — still update UI from memory via event
    }
    try {
      global.dispatchEvent(new CustomEvent(CHANGE, { detail: data }));
    } catch (err2) {
      /* ignore */
    }
    renderChip(data);
    syncButtons(data);
    return data;
  }

  function hasStop(slug, data) {
    var s = String(slug || "")
      .trim()
      .toLowerCase();
    return (data || read()).stops.indexOf(s) > -1;
  }

  function addStop(slug) {
    var s = String(slug || "")
      .trim()
      .toLowerCase();
    if (!s) return read();
    var data = read();
    if (data.stops.indexOf(s) > -1) return data;
    if (data.stops.length >= MAX) return data;
    data.stops.push(s);
    return write(data);
  }

  function removeStop(slug) {
    var s = String(slug || "")
      .trim()
      .toLowerCase();
    var data = read();
    data.stops = data.stops.filter(function (x) {
      return x !== s;
    });
    return write(data);
  }

  function toggleStop(slug) {
    return hasStop(slug) ? removeStop(slug) : addStop(slug);
  }

  function setStops(slugs, start) {
    var data = read();
    return write({
      stops: normalizeStops(slugs),
      start: start != null ? String(start) : data.start,
    });
  }

  function clear() {
    return write({ stops: [], start: "" });
  }

  function plannerUrl(data) {
    // Bare planner URL so /plan-your-day hydrates from localStorage
    // without treating the chip as a share link that must not persist.
    return "/plan-your-day";
  }

  function setChipPadding(visible) {
    document.documentElement.classList.toggle("my-day-chip-visible", !!visible);
    document.body.classList.toggle("my-day-chip-visible", !!visible);
  }

  function injectStyles() {
    if (document.getElementById("my-day-styles")) return;
    var style = document.createElement("style");
    style.id = "my-day-styles";
    style.textContent =
      "html.my-day-chip-visible,body.my-day-chip-visible{padding-bottom:72px;}" +
      ".my-day-chip{position:fixed;right:16px;bottom:16px;z-index:900;display:none;align-items:center;gap:8px;padding:10px 12px 10px 14px;background:#4A0E1B;color:#F5F0E8;border-radius:999px;box-shadow:0 10px 30px rgba(74,14,27,0.28);font-family:'Outfit',sans-serif;font-size:0.78rem;font-weight:500;letter-spacing:0.02em;text-decoration:none;max-width:calc(100vw - 32px);}" +
      ".my-day-chip.show{display:inline-flex;}" +
      ".my-day-chip:hover,.my-day-chip:focus-visible{background:#6B1A2A;outline:2px solid #C9A96E;outline-offset:2px;}" +
      ".my-day-chip-count{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:#C9A96E;color:#4A0E1B;font-weight:700;font-size:0.72rem;}" +
      ".my-day-chip-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
      "button.my-day-add,a.my-day-add{appearance:none;-webkit-appearance:none;}" +
      ".my-day-add{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:14px 22px;border:none;border-radius:4px;background:#C9A96E;color:#4A0E1B;font-family:'Outfit',sans-serif;font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;cursor:pointer;transition:background 0.25s,color 0.25s,border-color 0.25s;}" +
      ".my-day-add:hover,.my-day-add:focus-visible{background:#D4BC8B;outline:2px solid #4A0E1B;outline-offset:2px;}" +
      ".my-day-add.is-added{background:transparent;color:#4A0E1B;border:1px solid rgba(74,14,27,0.2);}" +
      ".my-day-add.is-added:hover,.my-day-add.is-added:focus-visible{border-color:#4A0E1B;background:rgba(74,14,27,0.04);}" +
      ".my-day-add:disabled{opacity:0.55;cursor:not-allowed;}" +
      ".sidebar-card .my-day-add,.info-card .my-day-add,.venue-plan-actions .my-day-add{width:100%;}" +
      ".winery-tour-cta-band-actions .my-day-add{width:auto;}" +
      ".my-day-card-wrap{display:flex;flex-direction:column;height:100%;}" +
      ".my-day-card-wrap .winery-card{flex:1 1 auto;}" +
      ".my-day-card-actions{display:flex;padding:0 16px 16px;}" +
      ".my-day-card-btn{display:inline-flex;align-items:center;justify-content:center;width:100%;margin-top:0;padding:8px 12px;border:1px solid rgba(74,14,27,0.15);border-radius:4px;background:var(--white,#FEFCF9);color:#4A0E1B;font-family:'Outfit',sans-serif;font-size:0.72rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;cursor:pointer;}" +
      ".my-day-card-btn:hover,.my-day-card-btn:focus-visible{border-color:#4A0E1B;outline:2px solid #C9A96E;outline-offset:2px;}" +
      ".my-day-card-btn.is-added{background:rgba(74,14,27,0.06);}" +
      ".venue-card .my-day-card-btn{width:auto;margin-top:10px;}" +
      "@media (max-width:640px){" +
      "html.my-day-chip-visible,body.my-day-chip-visible{padding-bottom:64px;}" +
      ".my-day-chip{right:12px;bottom:max(12px, env(safe-area-inset-bottom, 0px));padding:8px 10px;gap:6px;font-size:0.7rem;}" +
      ".my-day-chip-label{max-width:9.5rem;}" +
      "}" +
      "@media print{.my-day-chip{display:none!important;}html.my-day-chip-visible,body.my-day-chip-visible{padding-bottom:0!important;}}";
    document.head.appendChild(style);
  }

  function ensureChip() {
    var chip = document.getElementById("myDayChip");
    if (chip) return chip;
    chip = document.createElement("a");
    chip.id = "myDayChip";
    chip.className = "my-day-chip";
    chip.href = "/plan-your-day";
    chip.setAttribute("aria-live", "polite");
    chip.innerHTML =
      '<span class="my-day-chip-count" id="myDayChipCount">0</span>' +
      '<span class="my-day-chip-label" id="myDayChipLabel">stops in my day</span>';
    document.body.appendChild(chip);
    return chip;
  }

  function renderChip(data) {
    data = data || read();
    // Hide on the planner itself — the panel already shows the itinerary.
    if (/^\/plan-your-day\/?$/.test(global.location.pathname.replace(/\.html$/, ""))) {
      var existing = document.getElementById("myDayChip");
      if (existing) existing.classList.remove("show");
      setChipPadding(false);
      return;
    }
    var chip = ensureChip();
    var count = data.stops.length;
    chip.href = plannerUrl(data);
    chip.classList.toggle("show", count > 0);
    setChipPadding(count > 0);
    chip.setAttribute(
      "aria-label",
      count
        ? count + " stop" + (count === 1 ? "" : "s") + " in my day — open Plan Your Day"
        : "No stops in my day yet"
    );
    var countEl = document.getElementById("myDayChipCount");
    var labelEl = document.getElementById("myDayChipLabel");
    if (countEl) countEl.textContent = String(count);
    if (labelEl) {
      labelEl.textContent =
        count === 1 ? "stop · view my day" : "stops · view my day";
    }
  }

  function labelForButton(btn, added, atMax) {
    if (added) {
      if (btn.getAttribute("data-view-when-added") === "true") {
        return btn.getAttribute("data-view-label") || "View my day";
      }
      return btn.getAttribute("data-added-label") || "Remove from my day";
    }
    if (atMax) return "Day is full (8)";
    return btn.getAttribute("data-add-label") || "Add to my day";
  }

  function syncButtons(data) {
    data = data || read();
    var atMax = data.stops.length >= MAX;
    document.querySelectorAll("[data-add-to-day]").forEach(function (btn) {
      var slug = btn.getAttribute("data-add-to-day") || "";
      var added = hasStop(slug, data);
      var viewWhenAdded = btn.getAttribute("data-view-when-added") === "true";
      btn.classList.toggle("is-added", added);
      btn.setAttribute("aria-pressed", added ? "true" : "false");
      btn.disabled = !added && atMax;
      var text = labelForButton(btn, added, !added && atMax);
      if (btn.tagName === "A" && viewWhenAdded) {
        btn.setAttribute("href", added ? "/plan-your-day" : "#");
        btn.setAttribute("role", added ? "link" : "button");
      }
      if (btn.childElementCount === 0) {
        btn.textContent = text;
      } else {
        var label = btn.querySelector("[data-add-to-day-label]");
        if (label) label.textContent = text;
        else btn.setAttribute("aria-label", text);
      }
    });
  }

  function wireAddButtons() {
    document.querySelectorAll("[data-add-to-day]").forEach(function (btn) {
      if (btn.dataset.myDayWired === "1") return;
      btn.dataset.myDayWired = "1";
      btn.addEventListener("click", function (event) {
        var slug = btn.getAttribute("data-add-to-day");
        if (!slug) return;
        var viewWhenAdded = btn.getAttribute("data-view-when-added") === "true";
        if (viewWhenAdded && hasStop(slug)) {
          // Navigate to the planner — do not remove the stop.
          event.preventDefault();
          global.location.href = "/plan-your-day";
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        toggleStop(slug);
      });
    });
  }

  function cardTitle(el) {
    var h = el.querySelector("h3, .winery-name");
    return h ? h.textContent.trim() : "";
  }

  function makeCardButton(slug, name) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "my-day-card-btn";
    btn.setAttribute("data-add-to-day", slug);
    btn.setAttribute("data-add-to-day-name", name || "");
    btn.setAttribute("data-add-label", "Add to my day");
    btn.setAttribute("data-added-label", "Added · remove");
    btn.setAttribute(
      "aria-label",
      "Add " + (name || "this stop") + " to my day"
    );
    btn.textContent = "Add to my day";
    return btn;
  }

  function enhanceDirectoryCards() {
    // Brewery / cidery cards are <div>, so a button fits cleanly.
    document.querySelectorAll(".venue-card[data-hours-slug]").forEach(function (card) {
      if (card.querySelector("[data-add-to-day]")) return;
      var slug = card.getAttribute("data-hours-slug");
      if (!slug) return;
      var body = card.querySelector(".venue-card-body") || card;
      var btn = makeCardButton(slug, cardTitle(card));
      var link = body.querySelector(".venue-link");
      if (link) link.insertAdjacentElement("afterend", btn);
      else body.appendChild(btn);
    });

    // Winery directory cards are full-card <a> links. Wrap so the Add
    // button is a sibling (valid HTML), not nested inside the anchor.
    document.querySelectorAll("a.winery-card[data-hours-slug]").forEach(function (card) {
      if (card.parentElement && card.parentElement.classList.contains("my-day-card-wrap")) {
        return;
      }
      if (card.querySelector("[data-add-to-day]")) return;
      var slug = card.getAttribute("data-hours-slug");
      if (!slug) return;

      var wrap = document.createElement("div");
      wrap.className = "my-day-card-wrap";
      card.parentNode.insertBefore(wrap, card);
      wrap.appendChild(card);

      var actions = document.createElement("div");
      actions.className = "my-day-card-actions";
      actions.appendChild(makeCardButton(slug, cardTitle(card)));
      wrap.appendChild(actions);
    });
  }

  function init() {
    injectStyles();
    enhanceDirectoryCards();
    wireAddButtons();
    renderChip();
    syncButtons();
    global.addEventListener("storage", function (event) {
      if (event.key === KEY) {
        var data = read();
        renderChip(data);
        syncButtons(data);
      }
    });
  }

  global.TCWT_MyDay = {
    KEY: KEY,
    MAX: MAX,
    CHANGE: CHANGE,
    read: read,
    write: write,
    addStop: addStop,
    removeStop: removeStop,
    toggleStop: toggleStop,
    hasStop: hasStop,
    setStops: setStops,
    clear: clear,
    plannerUrl: plannerUrl,
    syncButtons: syncButtons,
    renderChip: renderChip,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
