/**
 * Interactive "What will our wine tour cost?" estimator.
 * Mounts on [data-cost-estimator]. Requires /js/tour-cost-ranges.js first.
 * Quote CTA reuses window.openTourQuoteModal from /js/leads.js when available.
 */
(function () {
  const uid = (function () {
    let n = 0;
    return function (prefix) {
      n += 1;
      return prefix + "-" + n;
    };
  })();

  function money(n) {
    return "$" + Math.round(n).toLocaleString("en-US");
  }

  function moneyRange(low, high) {
    if (low === high) return money(low);
    return money(low) + " – " + money(high);
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function interpolateHours(byHours, hours) {
    const keys = Object.keys(byHours || {})
      .map(Number)
      .sort((a, b) => a - b);
    if (!keys.length) return { low: 0, high: 0 };
    if (byHours[hours]) return { ...byHours[hours] };
    if (hours <= keys[0]) return { ...byHours[keys[0]] };
    if (hours >= keys[keys.length - 1]) return { ...byHours[keys[keys.length - 1]] };
    let lower = keys[0];
    let upper = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i += 1) {
      if (hours >= keys[i] && hours <= keys[i + 1]) {
        lower = keys[i];
        upper = keys[i + 1];
        break;
      }
    }
    const t = (hours - lower) / (upper - lower || 1);
    return {
      low: byHours[lower].low + (byHours[upper].low - byHours[lower].low) * t,
      high: byHours[lower].high + (byHours[upper].high - byHours[lower].high) * t,
    };
  }

  function computeEstimate(cfg, inputs) {
    const party = clamp(Number(inputs.partySize) || cfg.defaultPartySize, 1, 50);
    const hours = Number(inputs.hours) || 4;
    const stops = clamp(Number(inputs.stops) || 3, 1, 8);
    const areaKey = inputs.area || cfg.defaultArea;
    const area = cfg.areas[areaKey] || cfg.areas["old-mission"];
    const transportKey = inputs.transport || cfg.defaultTransport;
    const transport = cfg.transport[transportKey] || cfg.transport.suv;

    let transportLow = 0;
    let transportHigh = 0;
    let minimumHoursApplied = null;
    if (transport.pricingMode === "hourly") {
      const minHours = transport.minimumHours || hours;
      const billHours = Math.max(hours, minHours);
      if (hours < minHours) minimumHoursApplied = minHours;
      transportLow = transport.hourly.low * billHours;
      transportHigh = transport.hourly.high * billHours;
    } else {
      const band = interpolateHours(transport.byHours, hours);
      transportLow = band.low;
      transportHigh = band.high;
    }

    const mult = area.transportMultiplier || { low: 1, high: 1 };
    transportLow *= mult.low;
    transportHigh *= mult.high;

    const tasting = cfg.tastingFeePerPersonPerStop;
    const tastingLow = tasting.low * stops * party;
    const tastingHigh = tasting.high * stops * party;

    const tip = cfg.tipPercentOfTransport;
    const tipLow = transportLow * (tip.low / 100);
    const tipHigh = transportHigh * (tip.high / 100);

    const totalLow = transportLow + tastingLow + tipLow;
    const totalHigh = transportHigh + tastingHigh + tipHigh;

    return {
      party,
      hours,
      stops,
      areaKey,
      areaLabel: area.label,
      transportKey,
      transportLabel: transport.label,
      transportSource: transport.source,
      transportNote: transport.note,
      minimumHoursApplied,
      transport: { low: transportLow, high: transportHigh },
      tasting: { low: tastingLow, high: tastingHigh },
      tip: { low: tipLow, high: tipHigh },
      total: { low: totalLow, high: totalHigh },
      perPerson: {
        low: totalLow / party,
        high: totalHigh / party,
      },
      capacityHint: transport.capacityHint || "",
      disclaimer: cfg.disclaimer,
    };
  }

  function injectStyles() {
    if (document.getElementById("tour-cost-estimator-styles")) return;
    const style = document.createElement("style");
    style.id = "tour-cost-estimator-styles";
    // Compound .tce element.class selectors beat journal .article-body p/h2/ul li rules.
    style.textContent = `
      .tce { --tce-burgundy:#4A0E1B; --tce-wine:#722F37; --tce-gold:#C9A96E; --tce-gold-light:#D4BC8B; --tce-cream:#F5F0E8; --tce-text:#3A3330; --tce-muted:#7A7068; --tce-white:#FEFCF9; font-family:'Outfit',sans-serif; color:var(--tce-text); font-size:16px; line-height:1.5; }
      .tce *, .tce *::before, .tce *::after { box-sizing:border-box; }
      .tce .tce-shell { background:linear-gradient(165deg, rgba(245,240,232,0.95) 0%, rgba(254,252,249,1) 45%, rgba(201,169,110,0.08) 100%); border:1px solid rgba(74,14,27,0.1); border-radius:12px; padding:28px 28px 24px; min-height:520px; }
      .tce .tce-header { margin:0 0 22px; padding:0; }
      .tce .tce-tag { font-family:'Outfit',sans-serif; font-size:0.68rem; letter-spacing:0.22em; text-transform:uppercase; color:var(--tce-gold); margin:0 0 10px; padding:0; }
      .tce h2.tce-title { font-family:'Playfair Display',serif; font-size:clamp(1.55rem, 2.8vw, 2.1rem); font-weight:500; color:var(--tce-burgundy); line-height:1.2; margin:0 0 10px; padding:0; }
      .tce p.tce-lead { margin:0; padding:0; font-family:'Outfit',sans-serif; font-size:0.95rem; line-height:1.65; color:var(--tce-muted); max-width:42rem; }
      .tce .tce-grid { display:grid; grid-template-columns:1.05fr 0.95fr; gap:24px; align-items:start; margin:0; padding:0; }
      .tce .tce-controls { display:grid; gap:16px; margin:0; padding:0; }
      .tce .tce-field { margin:0; padding:0; }
      .tce .tce-field > span { display:block; font-family:'Outfit',sans-serif; font-size:0.72rem; font-weight:600; letter-spacing:0.05em; text-transform:uppercase; color:var(--tce-burgundy); margin:0 0 7px; padding:0; }
      .tce .tce-field label { display:block; font-family:'Outfit',sans-serif; font-size:0.72rem; font-weight:600; letter-spacing:0.05em; text-transform:uppercase; color:var(--tce-burgundy); margin:0 0 7px; padding:0; line-height:1.4; }
      .tce .tce-field select,
      .tce .tce-field input[type="number"] { width:100%; padding:12px 14px; border:1px solid rgba(74,14,27,0.16); border-radius:6px; background:var(--tce-white); color:var(--tce-text); font-family:'Outfit',sans-serif; font-size:0.95rem; line-height:1.4; min-height:48px; margin:0; }
      .tce .tce-field select:focus,
      .tce .tce-field input[type="number"]:focus { outline:2px solid rgba(201,169,110,0.55); outline-offset:1px; border-color:var(--tce-gold); }
      .tce p.tce-hint { margin:6px 0 0; padding:0; font-family:'Outfit',sans-serif; font-size:0.78rem; line-height:1.45; color:var(--tce-muted); min-height:1.2em; }
      .tce .tce-segment { display:grid; grid-template-columns:repeat(auto-fit,minmax(0,1fr)); gap:8px; margin:0; padding:0; }
      .tce .tce-segment input { position:absolute; opacity:0; pointer-events:none; }
      .tce .tce-segment label { display:flex; align-items:center; justify-content:center; text-align:center; min-height:46px; padding:10px 8px; margin:0; border:1px solid rgba(74,14,27,0.14); border-radius:6px; background:var(--tce-white); color:var(--tce-text); font-family:'Outfit',sans-serif; font-size:0.78rem; font-weight:500; letter-spacing:0.02em; text-transform:none; line-height:1.3; cursor:pointer; transition:border-color 0.2s, background 0.2s, color 0.2s; }
      .tce .tce-segment input:focus-visible + label { outline:2px solid rgba(201,169,110,0.7); outline-offset:2px; }
      .tce .tce-segment input:checked + label { background:var(--tce-burgundy); border-color:var(--tce-burgundy); color:var(--tce-cream); }
      .tce .tce-results { background:var(--tce-white); border:1px solid rgba(74,14,27,0.08); border-radius:10px; padding:22px 20px; margin:0; position:sticky; top:96px; }
      .tce .tce-total-label { font-family:'Outfit',sans-serif; font-size:0.68rem; letter-spacing:0.16em; text-transform:uppercase; color:var(--tce-muted); margin:0 0 6px; padding:0; }
      .tce p.tce-total { font-family:'Playfair Display',serif; font-size:clamp(1.7rem, 3vw, 2.15rem); font-weight:500; color:var(--tce-burgundy); line-height:1.15; margin:0 0 6px; padding:0; min-height:2.4rem; }
      .tce p.tce-pp { margin:0 0 18px; padding:0; font-family:'Outfit',sans-serif; font-size:0.95rem; line-height:1.5; color:var(--tce-muted); min-height:1.4em; }
      .tce p.tce-pp strong { color:var(--tce-burgundy); font-weight:600; }
      .tce ul.tce-breakdown { list-style:none; margin:0 0 16px; padding:0; border-top:1px solid rgba(74,14,27,0.08); }
      .tce ul.tce-breakdown li { display:flex; justify-content:space-between; align-items:baseline; gap:12px; margin:0; padding:11px 0; border-bottom:1px solid rgba(74,14,27,0.06); font-family:'Outfit',sans-serif; font-size:0.88rem; line-height:1.4; color:var(--tce-text); position:static; }
      .tce ul.tce-breakdown li::before,
      .tce ul.tce-breakdown li::after { content:none; display:none; }
      .tce ul.tce-breakdown li span:first-child { color:var(--tce-muted); font-weight:400; }
      .tce ul.tce-breakdown li span:last-child { color:var(--tce-burgundy); font-weight:500; text-align:right; white-space:nowrap; }
      .tce p.tce-note { margin:0 0 16px; padding:0; font-family:'Outfit',sans-serif; font-size:0.78rem; line-height:1.55; color:var(--tce-muted); }
      .tce p.tce-note[data-source="conservative"] { color:#8a5a2b; }
      .tce button.tce-cta { display:inline-flex; align-items:center; justify-content:center; width:100%; min-height:50px; padding:14px 20px; margin:0; border:none; border-radius:6px; background:var(--tce-gold); color:var(--tce-burgundy); font-family:'Outfit',sans-serif; font-size:0.82rem; font-weight:600; letter-spacing:0.06em; text-transform:uppercase; line-height:1.3; cursor:pointer; transition:background 0.25s, transform 0.25s; }
      .tce button.tce-cta:hover { background:var(--tce-gold-light); transform:translateY(-1px); }
      .tce button.tce-cta:focus-visible { outline:2px solid var(--tce-burgundy); outline-offset:2px; }
      .tce p.tce-secondary { display:block; margin:12px 0 0; padding:0; text-align:center; font-family:'Outfit',sans-serif; font-size:0.8rem; line-height:1.5; color:var(--tce-muted); }
      .tce p.tce-secondary a { color:var(--tce-burgundy); font-weight:600; text-decoration:none; border-bottom:1px solid var(--tce-gold); }
      @media (max-width:860px) {
        .tce .tce-shell { padding:22px 18px; min-height:0; }
        .tce .tce-grid { grid-template-columns:1fr; gap:18px; }
        .tce .tce-results { position:static; }
        .tce .tce-segment { grid-template-columns:1fr 1fr; }
      }
      @media (prefers-reduced-motion: reduce) {
        .tce button.tce-cta { transition:none; }
        .tce button.tce-cta:hover { transform:none; }
      }
    `;
    document.head.appendChild(style);
  }

  function buildMarkup(cfg, idBase) {
    const areaOpts = Object.entries(cfg.areas)
      .map(([key, area]) => `<option value="${key}">${area.label}</option>`)
      .join("");
    const transportOpts = Object.values(cfg.transport)
      .map((t) => `<option value="${t.id}">${t.label}</option>`)
      .join("");
    const hourSeg = cfg.hourOptions
      .map(
        (h, i) =>
          `<input type="radio" name="${idBase}-hours" id="${idBase}-h-${h}" value="${h}"${i === 1 ? " checked" : ""}><label for="${idBase}-h-${h}">${h} hrs</label>`
      )
      .join("");
    const stopSeg = cfg.stopOptions
      .map(
        (s, i) =>
          `<input type="radio" name="${idBase}-stops" id="${idBase}-s-${s}" value="${s}"${i === 1 ? " checked" : ""}><label for="${idBase}-s-${s}">${s}</label>`
      )
      .join("");

    return `
      <div class="tce-shell">
        <div class="tce-header">
          <div class="tce-tag">Group trip planner</div>
          <h2 class="tce-title" id="${idBase}-heading">What will our wine tour cost?</h2>
          <p class="tce-lead">Pick your group size, hours, peninsula, and transport. We’ll show a planning range for transport, typical tasting fees, and tip — then help you request an exact driver quote.</p>
        </div>
        <div class="tce-grid">
          <div class="tce-controls" role="group" aria-labelledby="${idBase}-heading">
            <div class="tce-field">
              <label for="${idBase}-party">Group size</label>
              <input type="number" id="${idBase}-party" name="party_size" min="1" max="50" value="${cfg.defaultPartySize}" inputmode="numeric">
              <p class="tce-hint" data-tce="capacity"></p>
            </div>
            <div class="tce-field">
              <span id="${idBase}-hours-label">Tour length</span>
              <div class="tce-segment" role="radiogroup" aria-labelledby="${idBase}-hours-label">${hourSeg}</div>
            </div>
            <div class="tce-field">
              <span id="${idBase}-stops-label">Winery stops</span>
              <div class="tce-segment" role="radiogroup" aria-labelledby="${idBase}-stops-label">${stopSeg}</div>
            </div>
            <div class="tce-field">
              <label for="${idBase}-area">Peninsula / area</label>
              <select id="${idBase}-area" name="area">${areaOpts}</select>
            </div>
            <div class="tce-field">
              <label for="${idBase}-transport">Transport type</label>
              <select id="${idBase}-transport" name="transport">${transportOpts}</select>
              <p class="tce-hint" data-tce="transport-note"></p>
            </div>
          </div>
          <div class="tce-results" aria-live="polite">
            <div class="tce-total-label">Estimated total</div>
            <p class="tce-total" data-tce="total">—</p>
            <p class="tce-pp">About <strong data-tce="per-person">—</strong> per person</p>
            <ul class="tce-breakdown">
              <li><span>Transport</span><span data-tce="transport-cost">—</span></li>
              <li><span>Typical tasting fees</span><span data-tce="tasting-cost">—</span></li>
              <li><span>Tip (15–20%)</span><span data-tce="tip-cost">—</span></li>
            </ul>
            <p class="tce-note" data-tce="disclaimer"></p>
            <button type="button" class="tce-cta" data-tce="quote">Get an exact quote</button>
            <p class="tce-secondary">Or compare published operator ranges on <a href="/wine-tours">Wine Tours</a>.</p>
          </div>
        </div>
      </div>
    `;
  }

  function readInputs(root, idBase) {
    const hoursEl = root.querySelector(`input[name="${idBase}-hours"]:checked`);
    const stopsEl = root.querySelector(`input[name="${idBase}-stops"]:checked`);
    return {
      partySize: root.querySelector(`#${idBase}-party`)?.value,
      hours: hoursEl ? hoursEl.value : 4,
      stops: stopsEl ? stopsEl.value : 3,
      area: root.querySelector(`#${idBase}-area`)?.value,
      transport: root.querySelector(`#${idBase}-transport`)?.value,
    };
  }

  function renderEstimate(root, estimate) {
    root.querySelector('[data-tce="total"]').textContent = moneyRange(
      estimate.total.low,
      estimate.total.high
    );
    root.querySelector('[data-tce="per-person"]').textContent = moneyRange(
      estimate.perPerson.low,
      estimate.perPerson.high
    );
    root.querySelector('[data-tce="transport-cost"]').textContent = moneyRange(
      estimate.transport.low,
      estimate.transport.high
    );
    root.querySelector('[data-tce="tasting-cost"]').textContent = moneyRange(
      estimate.tasting.low,
      estimate.tasting.high
    );
    root.querySelector('[data-tce="tip-cost"]').textContent = moneyRange(
      estimate.tip.low,
      estimate.tip.high
    );
    const capacity = root.querySelector('[data-tce="capacity"]');
    if (capacity) capacity.textContent = estimate.capacityHint || "";
    const note = root.querySelector('[data-tce="transport-note"]');
    if (note) {
      if (estimate.minimumHoursApplied) {
        note.textContent =
          "A " + estimate.minimumHoursApplied + "-hour minimum applies.";
      } else if (estimate.transportSource === "conservative") {
        note.textContent =
          "Conservative planning range — confirm with your driver.";
      } else {
        note.textContent =
          "Based on published from-ranges on this site — confirm live.";
      }
    }
    const disclaimer = root.querySelector('[data-tce="disclaimer"]');
    if (disclaimer) {
      disclaimer.textContent = estimate.disclaimer;
      disclaimer.dataset.source = estimate.transportSource || "published";
    }
  }

  function estimateSummary(estimate) {
    return [
      `Transport (${estimate.transportLabel}): ${moneyRange(estimate.transport.low, estimate.transport.high)}`,
      `Tasting fees (~${estimate.stops} stops × ${estimate.party} guests): ${moneyRange(estimate.tasting.low, estimate.tasting.high)}`,
      `Tip (15–20% of transport): ${moneyRange(estimate.tip.low, estimate.tip.high)}`,
      `Total: ${moneyRange(estimate.total.low, estimate.total.high)}`,
      `Per person: ${moneyRange(estimate.perPerson.low, estimate.perPerson.high)}`,
    ].join(" · ");
  }

  function openQuote(estimate) {
    const payload = {
      operator: "Cost estimator quote",
      interest: "Wine tour cost estimate → exact quote",
      label: `${estimate.party} guests · ${estimate.hours} hrs · ${estimate.areaLabel} · ${estimate.transportLabel}`,
      partySize: String(estimate.party),
      estimator: {
        transport_type: estimate.transportLabel,
        duration_hours: String(estimate.hours),
        winery_stops: String(estimate.stops),
        area: estimate.areaLabel,
        estimate_total: moneyRange(estimate.total.low, estimate.total.high),
        estimate_per_person: moneyRange(estimate.perPerson.low, estimate.perPerson.high),
        estimate_breakdown: estimateSummary(estimate),
      },
    };

    if (typeof window.openTourQuoteModal === "function") {
      window.openTourQuoteModal({
        operator: payload.operator,
        interest: payload.interest,
        label: payload.label,
        partySize: payload.partySize,
        estimator: payload.estimator,
      });
      return;
    }

    const target = document.getElementById("tour-inquiry");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      const party = document.getElementById("tour-party");
      if (party) party.value = estimate.party;
      const message = document.getElementById("tour-message");
      if (message) {
        message.value = estimateSummary(estimate);
      }
    }
  }

  function mount(el, cfg) {
    const idBase = uid("tce");
    el.classList.add("tce");
    el.setAttribute("role", "region");
    el.setAttribute("aria-labelledby", idBase + "-heading");
    el.innerHTML = buildMarkup(cfg, idBase);

    const areaSelect = el.querySelector(`#${idBase}-area`);
    const transportSelect = el.querySelector(`#${idBase}-transport`);
    if (areaSelect) areaSelect.value = cfg.defaultArea;
    if (transportSelect) transportSelect.value = cfg.defaultTransport;

    let latest = null;
    const refresh = () => {
      latest = computeEstimate(cfg, readInputs(el, idBase));
      renderEstimate(el, latest);
    };

    el.addEventListener("change", refresh);
    el.addEventListener("input", refresh);
    el.querySelector('[data-tce="quote"]').addEventListener("click", () => {
      if (!latest) refresh();
      openQuote(latest);
    });

    refresh();
  }

  function init() {
    const nodes = document.querySelectorAll("[data-cost-estimator]");
    if (!nodes.length) return;
    const cfg = window.TourCostRanges;
    if (!cfg) {
      console.error("TourCostRanges missing — load /js/tour-cost-ranges.js first");
      return;
    }
    injectStyles();
    nodes.forEach((node) => mount(node, cfg));
  }

  // Expose compute for tests / debugging
  window.TourCostEstimator = {
    computeEstimate,
    moneyRange,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
