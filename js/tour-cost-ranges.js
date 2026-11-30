/**
 * Traverse City wine tour cost estimator — editable planning ranges.
 *
 * Edit this file to update dollar bands. Do not invent operator-specific
 * "live" rates as fact. Prefer ranges already published on /wine-tours,
 * /tours/*, /wine-tour-guides/*, and journal tasting/tipping guides.
 *
 * Fields marked source: "conservative" are planning bands when the repo
 * has no public party-bus (or similar) dollar amount — always shown as
 * estimates that must be confirmed with a driver.
 */
(function (global) {
  const TourCostRanges = {
    version: "2026-03",
    disclaimer:
      "Estimates only — confirm live rates with your driver or operator before you deposit. Tasting fees are usually paid separately at each winery. Tip norms vary; some packages already include gratuity.",

    tastingFeePerPersonPerStop: {
      low: 5,
      high: 15,
      note: "Typical flight fees cited in our first-timer and group guides ($5–$15). Some rooms waive or credit with a bottle purchase.",
      sources: [
        "/journal/first-timers-guide-wine-tasting-traverse-city",
        "/journal/traverse-city-group-wine-tour-guide",
        "/journal/old-mission-vs-leelanau",
      ],
    },

    tipPercentOfTransport: {
      low: 15,
      high: 20,
      note: "Common U.S. driver etiquette from our tipping guide. Check whether gratuity is already included in a quote.",
      sources: ["/journal/tipping-wine-tour-driver-traverse-city"],
    },

    /**
     * Area nudges longer Leelanau / dual-peninsula days (more drive time).
     * Applied to transport only.
     */
    areas: {
      "old-mission": {
        label: "Old Mission Peninsula",
        transportMultiplier: { low: 1, high: 1 },
        defaultHours: 4,
        defaultStops: 3,
      },
      leelanau: {
        label: "Leelanau Peninsula",
        transportMultiplier: { low: 1.05, high: 1.12 },
        defaultHours: 5,
        defaultStops: 4,
      },
      both: {
        label: "Both peninsulas",
        transportMultiplier: { low: 1.1, high: 1.2 },
        defaultHours: 6,
        defaultStops: 4,
      },
    },

    /**
     * Transport modes. `byHours` maps hour → { low, high } vehicle totals
     * (or hourly for designated_driver). Pricing is group/vehicle unless
     * pricingMode is "per_person".
     */
    transport: {
      suv: {
        id: "suv",
        label: "Sedan / SUV (private)",
        shortLabel: "Private SUV",
        pricingMode: "vehicle",
        capacityHint: "Best for about 2–7 guests",
        minGuests: 1,
        maxGuests: 7,
        source: "published",
        note: "Anchored to published private SUV packages on /wine-tours and /tours/private-suv-wine-tour (e.g. Suburban from ~$375/3 hrs; Wagoneer-style packages ~$420–$630; longer days scale up).",
        byHours: {
          3: { low: 350, high: 450 },
          4: { low: 420, high: 560 },
          5: { low: 500, high: 650 },
          6: { low: 580, high: 780 },
          8: { low: 720, high: 980 },
        },
      },
      sprinter: {
        id: "sprinter",
        label: "Sprinter / limo van",
        shortLabel: "Sprinter / limo",
        pricingMode: "vehicle",
        capacityHint: "Best for about 6–14 guests",
        minGuests: 4,
        maxGuests: 14,
        source: "published",
        note: "Anchored to published private van/Sprinter and limo shuttle ranges on /wine-tours and /wine-tour-guides/limo-bus-tours (e.g. from ~$499/4 hrs; luxury Sprinter examples ~$699–$799/4 hrs; shuttle/limo 4-hour examples ~$549–$799).",
        byHours: {
          3: { low: 420, high: 650 },
          4: { low: 499, high: 799 },
          5: { low: 600, high: 950 },
          6: { low: 700, high: 1100 },
          8: { low: 900, high: 1400 },
        },
      },
      party_bus: {
        id: "party_bus",
        label: "Party bus / large bus",
        shortLabel: "Party bus",
        pricingMode: "vehicle",
        capacityHint: "Best for about 12–28 guests",
        minGuests: 10,
        maxGuests: 28,
        source: "conservative",
        note: "Conservative planning band — the repo cites vans/buses and limo shuttles but not a single fixed party-bus rate card. Confirm capacity and quote with operators on /wine-tour-guides/limo-bus-tours.",
        byHours: {
          3: { low: 650, high: 1100 },
          4: { low: 750, high: 1400 },
          5: { low: 900, high: 1650 },
          6: { low: 1050, high: 1900 },
          8: { low: 1300, high: 2400 },
        },
      },
      designated_driver: {
        id: "designated_driver",
        label: "Own car / designated driver",
        shortLabel: "Designated driver",
        pricingMode: "hourly",
        capacityHint: "Typically 1–6 in your vehicle",
        minGuests: 1,
        maxGuests: 6,
        source: "published",
        hourly: { low: 59, high: 75 },
        minimumHours: 5,
        note: "Anchored to Designated Driver TC published from-price on /wine-tours and /tours/designated-driver-wine-tour (from $59/hr, commonly a multi-hour minimum — confirm live).",
      },
    },

    hourOptions: [3, 4, 5, 6, 8],
    stopOptions: [2, 3, 4, 5, 6],
    defaultPartySize: 6,
    defaultTransport: "suv",
    defaultArea: "old-mission",
  };

  global.TourCostRanges = TourCostRanges;
})(typeof window !== "undefined" ? window : globalThis);
