/**
 * Bookable tour catalog for /tours/ finder.
 * Facts are sourced from existing /tours/* product pages and data-tour-companies.json.
 * Do not invent prices, ratings, or winter availability — use null / "unknown" / "call for pricing".
 */
(function (global) {
  var TOURS = [
    {
      id: "magic-shuttle-old-mission-4-winery",
      name: "Old Mission 4-Winery Bus Tour",
      href: "/tours/magic-shuttle-old-mission-4-winery",
      operator: "The Magic Shuttle Bus",
      operatorSlug: "magic-shuttle-bus",
      typeLabel: "Join-In · Bus",
      mode: "join-in",
      vehicles: ["bus"],
      peninsulas: ["old-mission"],
      guestMin: 1,
      guestMax: 40,
      priceFrom: 79,
      priceUnit: "person",
      priceLabel: "From $79 per person",
      duration: "About 5 hours",
      summary:
        "Scheduled five-hour loop to four Old Mission Peninsula wineries — shared limo-style bus, Civic Center departure.",
      winter: "unknown",
      winterNote: null,
      booking: {
        viator:
          "https://www.viator.com/tours/Traverse-City/4-Hour-Traverse-City-Wine-Tour-4-Wineries/d27762-123611P7",
      },
      sources: [
        { label: "book.magicshuttlebus.com", url: "https://book.magicshuttlebus.com/tour" },
        { label: "Product page", url: "/tours/magic-shuttle-old-mission-4-winery" },
      ],
    },
    {
      id: "magic-shuttle-leelanau",
      name: "Leelanau Peninsula Wine Tour",
      href: "/tours/magic-shuttle-leelanau",
      operator: "The Magic Shuttle Bus",
      operatorSlug: "magic-shuttle-bus",
      typeLabel: "Join-In · Bus",
      mode: "join-in",
      vehicles: ["bus"],
      peninsulas: ["leelanau"],
      guestMin: 1,
      guestMax: 40,
      priceFrom: null,
      priceUnit: "person",
      priceLabel: "Call for pricing",
      duration: "About 5 hours",
      summary:
        "Scheduled Leelanau Wine Trail day with longer stops — shared bus from the Civic Center.",
      winter: "unknown",
      winterNote: null,
      booking: {
        viator:
          "https://www.viator.com/tours/Traverse-City/5-Hour-Leelanau-Peninsula-Wine-Tour-4-Wineries-on-Leelanau-Peninsula/d27762-123611P11",
      },
      sources: [
        { label: "book.magicshuttlebus.com", url: "https://book.magicshuttlebus.com/tour" },
        { label: "Product page", url: "/tours/magic-shuttle-leelanau" },
      ],
    },
    {
      id: "tc-brew-bus-join-in",
      name: "TC Brew Bus Join-In Tour",
      href: "/tours/tc-brew-bus-join-in",
      operator: "TC Brew Bus",
      operatorSlug: "tc-brew-bus",
      typeLabel: "Join-In · Mixed",
      mode: "join-in",
      vehicles: ["bus", "sprinter-van"],
      peninsulas: ["old-mission"],
      guestMin: 1,
      guestMax: 14,
      priceFrom: 82,
      priceUnit: "person",
      priceLabel: "$82 + tax per person",
      duration: "Join-in afternoon (confirm length when booking)",
      summary:
        "By-the-seat afternoon mixing Old Mission wine, a distillery stop, and a downtown brewery — without booking a private vehicle.",
      winter: "unknown",
      winterNote: null,
      booking: {},
      sources: [
        { label: "tcbrewbus.com/tours", url: "https://tcbrewbus.com/tours/" },
        { label: "Product page", url: "/tours/tc-brew-bus-join-in" },
      ],
    },
    {
      id: "movie-stars-suv-join-in",
      name: "Movie Stars SUV Join-In Tour",
      href: "/tours/movie-stars-suv-join-in",
      operator: "Movie Stars Wine Tours",
      operatorSlug: "movie-stars-wine-tours",
      typeLabel: "Semi-Private · SUV",
      mode: "join-in",
      vehicles: ["suv-limo"],
      peninsulas: ["old-mission", "leelanau"],
      guestMin: 1,
      guestMax: 7,
      priceFrom: 89,
      priceUnit: "person",
      priceLabel: "From $89 per person",
      duration: "About 4–5 hours",
      summary:
        "Skip the bus — semi-private luxury SUVs on Old Mission (and Leelanau), with downtown Traverse City pickup.",
      winter: "yes",
      winterNote:
        "Book Now catalog lists winter join-in options from $99 (confirm live product).",
      booking: {
        viator:
          "https://www.viator.com/tours/Traverse-City/Award-Winning-Traverse-City-Wine-Tour-On-Old-Mission-Peninsula/d27762-452939P1",
        gyg: "https://www.getyourguide.com/traverse-city-l32148/non-bus-vip-cadillac-escalade-old-mission-traverse-wine-tour-t875116/",
      },
      sources: [
        {
          label: "moviestarswinetours.com/book-now",
          url: "https://moviestarswinetours.com/book-now/",
        },
        { label: "Product page", url: "/tours/movie-stars-suv-join-in" },
      ],
    },
    {
      id: "private-suv-wine-tour",
      name: "Private SUV Wine Tours",
      href: "/tours/private-suv-wine-tour",
      operator: "Multiple local SUV operators",
      operatorSlug: null,
      typeLabel: "Private · SUV",
      mode: "private",
      vehicles: ["suv-limo"],
      peninsulas: ["old-mission", "leelanau", "both"],
      guestMin: 2,
      guestMax: 7,
      priceFrom: 375,
      priceUnit: "vehicle",
      priceLabel: "From $375 / 3-hour Suburban",
      duration: "Typically 3–6 hours",
      summary:
        "Your group only — Suburban, Wagoneer, or Yukon days with hotel pickup and a custom stop list.",
      winter: "yes",
      winterNote:
        "Veer Charters publishes Nov–Mar winter packages; Movie Stars lists winter catalog options.",
      booking: {},
      sources: [
        {
          label: "grandtraverserides.com/winetours",
          url: "https://www.grandtraverserides.com/winetours",
        },
        {
          label: "veercharters.com/packages",
          url: "https://www.veercharters.com/packages",
        },
        { label: "Product page", url: "/tours/private-suv-wine-tour" },
      ],
    },
    {
      id: "private-van-sprinter-wine-tour",
      name: "Private Van & Sprinter Tours",
      href: "/tours/private-van-sprinter-wine-tour",
      operator: "TC Brew Bus, TASTE TC, and others",
      operatorSlug: null,
      typeLabel: "Private · Van / Sprinter",
      mode: "private",
      vehicles: ["sprinter-van"],
      peninsulas: ["old-mission", "leelanau", "both"],
      guestMin: 4,
      guestMax: 14,
      priceFrom: 499,
      priceUnit: "vehicle",
      priceLabel: "From $499 / 4 private hours",
      duration: "Typically 4+ hours",
      summary:
        "Mercedes Sprinters and tour vans when your party is larger than an SUV but you still want a private day.",
      winter: "unknown",
      winterNote:
        "TASTE TC lists a seasonal closure 1 Nov 2026 – 15 Apr 2027; confirm other operators for winter.",
      closedRanges: [{ start: "2026-11-01", end: "2027-04-15", operator: "TASTE TC" }],
      booking: {},
      sources: [
        { label: "tcbrewbus.com/tours", url: "https://tcbrewbus.com/tours/" },
        { label: "tastetc.com", url: "https://tastetc.com/" },
        { label: "Product page", url: "/tours/private-van-sprinter-wine-tour" },
      ],
    },
    {
      id: "designated-driver-wine-tour",
      name: "Designated Driver Wine Tour",
      href: "/tours/designated-driver-wine-tour",
      operator: "Designated Driver TC (Bay Life Getaways)",
      operatorSlug: "designated-driver-tc",
      typeLabel: "Private · Your Vehicle",
      mode: "private",
      vehicles: ["own-car"],
      peninsulas: ["old-mission", "leelanau", "both"],
      guestMin: 1,
      guestMax: 14,
      priceFrom: 59,
      priceUnit: "hour",
      priceLabel: "From $59/hour (1–6 people)",
      duration: "5-hour minimum (as published)",
      summary:
        "Keep your own car — a licensed driver takes you winery to winery. A different private model than renting an SUV.",
      winter: "unknown",
      winterNote: null,
      booking: {
        viator:
          "https://www.viator.com/tours/Traverse-City/Designated-Driver-We-Drive-Your-Car-for-Wine-Tours/d27762-103711P2",
      },
      sources: [
        {
          label: "traversecityvacationpackages.com",
          url: "https://traversecityvacationpackages.com/wine-tour-traverse-city/",
        },
        { label: "Product page", url: "/tours/designated-driver-wine-tour" },
      ],
    },
  ];

  global.TCWT_TOUR_FINDER = {
    version: "2026-12-31",
    tours: TOURS,
  };
})(window);
