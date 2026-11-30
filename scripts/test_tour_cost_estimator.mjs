/**
 * Node unit checks for tour cost range math (no DOM).
 * Loads js/tour-cost-ranges.js, then mirrors core compute from the estimator.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rangesSrc = readFileSync(path.join(root, "js/tour-cost-ranges.js"), "utf8");
const sandbox = { window: {}, globalThis: {} };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(rangesSrc, sandbox);
const cfg = sandbox.TourCostRanges;
assert.ok(cfg, "TourCostRanges should load");
assert.ok(cfg.transport.suv);
assert.ok(cfg.transport.party_bus.source === "conservative");
assert.equal(cfg.tastingFeePerPersonPerStop.low, 5);
assert.equal(cfg.tastingFeePerPersonPerStop.high, 15);
assert.equal(cfg.tipPercentOfTransport.low, 15);
assert.equal(cfg.tipPercentOfTransport.high, 20);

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

function compute(inputs) {
  const party = Number(inputs.partySize);
  const hours = Number(inputs.hours);
  const stops = Number(inputs.stops);
  const area = cfg.areas[inputs.area];
  const transport = cfg.transport[inputs.transport];
  let transportLow;
  let transportHigh;
  if (transport.pricingMode === "hourly") {
    const billHours = Math.max(hours, transport.minimumHours || hours);
    transportLow = transport.hourly.low * billHours;
    transportHigh = transport.hourly.high * billHours;
  } else {
    const band = interpolateHours(transport.byHours, hours);
    transportLow = band.low;
    transportHigh = band.high;
  }
  transportLow *= area.transportMultiplier.low;
  transportHigh *= area.transportMultiplier.high;
  const tastingLow = cfg.tastingFeePerPersonPerStop.low * stops * party;
  const tastingHigh = cfg.tastingFeePerPersonPerStop.high * stops * party;
  const tipLow = transportLow * (cfg.tipPercentOfTransport.low / 100);
  const tipHigh = transportHigh * (cfg.tipPercentOfTransport.high / 100);
  return {
    transportLow,
    transportHigh,
    tastingLow,
    tastingHigh,
    tipLow,
    tipHigh,
    totalLow: transportLow + tastingLow + tipLow,
    totalHigh: transportHigh + tastingHigh + tipHigh,
  };
}

const suv = compute({
  partySize: 6,
  hours: 4,
  stops: 3,
  area: "old-mission",
  transport: "suv",
});
assert.equal(suv.transportLow, 420);
assert.equal(suv.transportHigh, 560);
assert.equal(suv.tastingLow, 5 * 3 * 6);
assert.equal(suv.tastingHigh, 15 * 3 * 6);
assert.ok(suv.totalLow > suv.transportLow);
assert.ok(suv.totalHigh > suv.totalLow);

const dd = compute({
  partySize: 4,
  hours: 4,
  stops: 3,
  area: "old-mission",
  transport: "designated_driver",
});
// 5-hour minimum at $59–$75/hr when 4 hrs selected
assert.equal(dd.transportLow, 59 * 5);
assert.equal(dd.transportHigh, 75 * 5);

const ddFive = compute({
  partySize: 4,
  hours: 5,
  stops: 3,
  area: "old-mission",
  transport: "designated_driver",
});
assert.equal(ddFive.transportLow, 59 * 5);
assert.equal(ddFive.transportHigh, 75 * 5);

const leelanau = compute({
  partySize: 6,
  hours: 4,
  stops: 3,
  area: "leelanau",
  transport: "suv",
});
assert.ok(leelanau.transportLow > suv.transportLow);
assert.ok(leelanau.transportHigh > suv.transportHigh);

console.log("tour cost estimator range checks passed");
