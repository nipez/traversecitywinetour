/**
 * Wine-style filter chips for /wineries/ and /winery-map.
 * Requires js/wine-styles-data.js. Works alongside peninsula search and
 * js/open-this-week.js (re-applies after applyFilters when present).
 *
 * Mount: <div id="wineStyleFilter" data-wsf-scope="directory|map"></div>
 */
(function () {
  var DEFS = window.TCWT_WINE_STYLE_DEFS;
  if (!DEFS || !DEFS.length) return;

  var FILTERS = [{ id: "all", label: "All styles" }].concat(
    DEFS.map(function (s) {
      return { id: s.id, label: s.short || s.label };
    })
  );

  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }
  function qsa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function styleFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var raw = (params.get("style") || "").toLowerCase();
    if (!raw || raw === "all") return "all";
    var ok = FILTERS.some(function (f) {
      return f.id === raw;
    });
    return ok ? raw : "all";
  }

  function buildStyles() {
    if (document.getElementById("wsf-styles")) return;
    var css = document.createElement("style");
    css.id = "wsf-styles";
    css.textContent =
      ".wsf-bar{background:var(--white,#FEFCF9);border-bottom:1px solid rgba(74,14,27,0.08);padding:12px 40px 14px;}" +
      ".wsf-inner{max-width:1340px;margin:0 auto;}" +
      ".wsf-top{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px 20px;margin-bottom:10px;}" +
      ".wsf-title{font-family:'Playfair Display',serif;font-size:1.05rem;color:var(--burgundy,#4A0E1B);font-weight:600;margin:0;}" +
      ".wsf-note{font-size:0.76rem;color:var(--text-light,#6B5E54);line-height:1.45;max-width:40rem;}" +
      ".wsf-note a{color:var(--burgundy,#4A0E1B);font-weight:600;text-decoration:none;border-bottom:1px solid var(--gold,#C9A96E);}" +
      ".wsf-chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}" +
      ".wsf-chip{appearance:none;border:1px solid rgba(74,14,27,0.15);background:var(--white,#fff);color:var(--text,#3D2C29);font-family:'Outfit',sans-serif;font-size:0.7rem;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;padding:9px 13px;border-radius:4px;cursor:pointer;transition:border-color .2s,background .2s,color .2s;}" +
      ".wsf-chip:hover{border-color:var(--burgundy,#4A0E1B);color:var(--burgundy,#4A0E1B);}" +
      ".wsf-chip[aria-pressed='true']{background:var(--burgundy,#4A0E1B);border-color:var(--burgundy,#4A0E1B);color:var(--cream,#F5F0E8);}" +
      ".wsf-count{font-size:0.78rem;color:var(--burgundy,#4A0E1B);font-weight:600;margin-top:10px;}" +
      "@media(max-width:768px){.wsf-bar{padding:12px 16px;}.wsf-chip{padding:8px 11px;font-size:0.66rem;}}";
    document.head.appendChild(css);
  }

  function annotateCards() {
    qsa("a.winery-card[href], .winery-card[href]").forEach(function (card) {
      if (card.getAttribute("data-styles")) return;
      var href = card.getAttribute("href") || "";
      var m = href.match(/\/wineries\/([a-z0-9-]+)/i);
      if (!m) return;
      var styles = window.TCWT_stylesForSlug
        ? window.TCWT_stylesForSlug(m[1])
        : [];
      card.setAttribute("data-styles", styles.join(","));
      card.setAttribute("data-winery-slug", m[1]);
    });
  }

  function render(mount, state) {
    var chips = FILTERS.map(function (f) {
      return (
        '<button type="button" class="wsf-chip" data-style="' +
        f.id +
        '" aria-pressed="' +
        (state.style === f.id ? "true" : "false") +
        '">' +
        f.label +
        "</button>"
      );
    }).join("");
    mount.innerHTML =
      '<div class="wsf-bar" id="wine-style-filter">' +
      '<div class="wsf-inner">' +
      '<div class="wsf-top">' +
      '<h2 class="wsf-title">Find by wine style</h2>' +
      '<p class="wsf-note">Tags come from each winery&rsquo;s own site or menu — untagged rooms stay hidden when a style is selected. See <a href="/wineries/riesling">Michigan Riesling</a> and <a href="/wineries/sparkling">sparkling wine</a> guides.</p>' +
      "</div>" +
      '<div class="wsf-chips" role="group" aria-label="Filter by wine style">' +
      chips +
      "</div>" +
      '<div class="wsf-count" id="wsfCount" aria-live="polite"></div>' +
      "</div></div>";
  }

  function applyDirectory(state) {
    var mount = qs("#wineStyleFilter");
    var mapScope = mount && mount.getAttribute("data-wsf-scope") === "map";
    if (mapScope) {
      document.dispatchEvent(
        new CustomEvent("tcwt:wine-style", {
          detail: { style: state.style },
        })
      );
      var countEl = qs("#wsfCount");
      if (countEl && Array.isArray(window.wineries)) {
        var n = window.wineries.filter(function (w) {
          var slug = w.slug || "";
          return window.TCWT_matchesWineStyle(slug, state.style);
        }).length;
        countEl.textContent =
          state.style === "all"
            ? "Showing all map pins"
            : n + " winery pin" + (n === 1 ? "" : "s") + " match this style";
      }
      return;
    }

    annotateCards();
    var cards = qsa("a.winery-card[data-winery-slug], .winery-card[data-styles]");
    var visible = 0;
    var taggedVisible = 0;
    cards.forEach(function (card) {
      var slug =
        card.getAttribute("data-winery-slug") ||
        (card.getAttribute("href") || "").replace(/^.*\/wineries\//, "").replace(/\/$/, "");
      var match = window.TCWT_matchesWineStyle(slug, state.style);
      // Respect peninsula/search hiding: if already display:none from those, leave it
      var forcedHidden = card.dataset.wsfForced === "1";
      if (state.style === "all") {
        if (forcedHidden) {
          card.style.display = "";
          card.dataset.wsfForced = "0";
        }
        if (card.style.display !== "none") visible++;
        return;
      }
      if (!match) {
        if (card.style.display !== "none") card.dataset.wsfForced = "1";
        card.style.display = "none";
      } else {
        // Only show if not hidden by other filters — applyFilters may have set none
        if (card.dataset.wsfForced === "1") {
          card.style.display = "";
          card.dataset.wsfForced = "0";
        }
        if (card.style.display !== "none") {
          visible++;
          taggedVisible++;
        }
      }
    });

    // Section heads
    ["sec-old", "sec-lee"].forEach(function (id) {
      var sec = document.getElementById(id);
      if (!sec || sec.style.display === "none") return;
      if (state.style === "all") {
        var head = sec.querySelector(".winery-section-head");
        // leave peninsula filter ownership
        return;
      }
      var any = qsa(".winery-card", sec).some(function (c) {
        return c.style.display !== "none";
      });
      var head = sec.querySelector(".winery-section-head");
      if (head) head.style.display = any ? "" : "none";
    });

    var countEl2 = qs("#wsfCount");
    if (countEl2) {
      countEl2.textContent =
        state.style === "all"
          ? "Showing all wineries (style filter off)"
          : taggedVisible +
            " sourced winery card" +
            (taggedVisible === 1 ? "" : "s") +
            " for this style";
    }

    document.dispatchEvent(
      new CustomEvent("tcwt:wine-style", {
        detail: { style: state.style },
      })
    );
  }

  function setUrl(style) {
    try {
      var params = new URLSearchParams(window.location.search);
      if (!style || style === "all") params.delete("style");
      else params.set("style", style);
      var day = params.get("day");
      var qsStr = params.toString();
      var hash = window.location.hash || "";
      var next =
        window.location.pathname +
        (qsStr ? "?" + qsStr : "") +
        (hash || (style && style !== "all" ? "#wine-style-filter" : ""));
      history.replaceState(null, "", next);
      if (day) {
        // keep open-this-week hash preference if present
      }
    } catch (err) {}
  }

  function wire(mount, state) {
    mount.addEventListener("click", function (e) {
      var btn = e.target.closest(".wsf-chip");
      if (!btn) return;
      state.style = btn.getAttribute("data-style") || "all";
      qsa(".wsf-chip", mount).forEach(function (b) {
        b.setAttribute(
          "aria-pressed",
          b === btn ? "true" : "false"
        );
      });
      setUrl(state.style);
      // Re-run page peninsula/search first when available, then style
      if (typeof window.applyFilters === "function") {
        var q = (qs("#winerySearch") || {}).value || "";
        var pen = window.currentPen || "all";
        window.applyFilters(q, pen);
      }
      applyDirectory(state);
    });
  }

  function init() {
    buildStyles();
    var mount = qs("#wineStyleFilter");
    if (!mount) return;
    var state = { style: styleFromUrl() };
    render(mount, state);
    wire(mount, state);

    var origApply = window.applyFilters;
    if (typeof origApply === "function") {
      window.applyFilters = function () {
        origApply.apply(this, arguments);
        applyDirectory(state);
      };
    }

    // After open-this-week wraps applyFilters, still re-apply style
    document.addEventListener("tcwt:open-day", function () {
      applyDirectory(state);
    });

    applyDirectory(state);

    if (state.style && state.style !== "all") {
      var bar = qs("#wine-style-filter");
      if (bar) {
        setTimeout(function () {
          bar.scrollIntoView({ block: "start", behavior: "auto" });
        }, 60);
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
