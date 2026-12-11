/**
 * Sourced wine-style tags for directory/map filters and style landing pages.
 * Only venues with a public source are tagged — see wineStyleSources in data-wineries.json.
 */
(function (global) {
  var STYLES = [
  {
    "id": "dry-riesling",
    "label": "Dry Riesling",
    "group": "riesling",
    "short": "Dry Riesling"
  },
  {
    "id": "semi-dry-riesling",
    "label": "Semi-dry Riesling",
    "group": "riesling",
    "short": "Semi-dry Riesling"
  },
  {
    "id": "sparkling",
    "label": "Sparkling",
    "group": "style",
    "short": "Sparkling"
  },
  {
    "id": "rose",
    "label": "Ros\u00e9",
    "group": "style",
    "short": "Ros\u00e9"
  },
  {
    "id": "reds",
    "label": "Reds",
    "group": "style",
    "short": "Reds"
  },
  {
    "id": "ice-dessert",
    "label": "Ice / dessert",
    "group": "style",
    "short": "Ice / dessert"
  },
  {
    "id": "cider",
    "label": "Cider",
    "group": "style",
    "short": "Cider"
  }
];
  var BY_SLUG = {
  "chateau-grand-traverse": {
    "name": "Chateau Grand Traverse",
    "peninsula": "Old Mission",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "ice-dessert",
      "rose",
      "reds"
    ],
    "source": "https://shop.cgtwines.com/search?q=riesling",
    "notes": {
      "dry-riesling": [
        "Dry Riesling"
      ],
      "semi-dry-riesling": [
        "Semidry Riesling"
      ],
      "ice-dessert": [
        "Late Harvest Riesling",
        "Riesling Ice Wine"
      ],
      "rose": [
        "Vin Gris Ros\u00e9 (homepage cellar)"
      ],
      "reds": [
        "Gamay Noir Reserve (homepage cellar)"
      ]
    }
  },
  "black-star-farms": {
    "name": "Black Star Farms",
    "peninsula": "Leelanau",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "sparkling",
      "ice-dessert",
      "rose",
      "reds"
    ],
    "source": "https://blackstarfarms.com/?s=riesling",
    "notes": {
      "dry-riesling": [
        "Arcturos Dry Riesling"
      ],
      "semi-dry-riesling": [
        "Arcturos Semi-Dry Riesling"
      ],
      "sparkling": [
        "Sparkling Wine collection"
      ],
      "ice-dessert": [
        "Dessert Wine collection"
      ],
      "rose": [
        "Ros\u00e9 (search results / shop nav)"
      ],
      "reds": [
        "Red Wine collection"
      ]
    }
  },
  "peninsula-cellars": {
    "name": "Peninsula Cellars",
    "peninsula": "Old Mission",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "ice-dessert",
      "reds",
      "cider"
    ],
    "source": "https://www.peninsulacellars.com/peninsula-cellars-wines/",
    "notes": {
      "dry-riesling": [
        "2023 Dry Riesling"
      ],
      "semi-dry-riesling": [
        "2021 Semidry Riesling"
      ],
      "ice-dessert": [
        "Late Harvest Riesling"
      ],
      "reds": [
        "Pinot Noir Reserve",
        "Cabernet Franc Reserve"
      ],
      "cider": [
        "Kingston Black hard cider"
      ]
    }
  },
  "chateau-chantal": {
    "name": "Chateau Chantal",
    "peninsula": "Old Mission",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "sparkling",
      "ice-dessert",
      "rose",
      "reds",
      "cider"
    ],
    "source": "https://www.chateauchantal.com/wp-content/uploads/2026/06/Tasting-Room-Menu-2026.pdf",
    "notes": {
      "dry-riesling": [
        "Reserve Riesling (Dry White section)"
      ],
      "semi-dry-riesling": [
        "Riesling, Semi Dry"
      ],
      "sparkling": [
        "Tonight (dry white bubbly)",
        "Celebrate (semi-dry ros\u00e9 bubbly)",
        "Spark",
        "Bubbly Cherry"
      ],
      "ice-dessert": [
        "Riesling, Late Harvest",
        "Estate Ice Wine",
        "Cabernet Franc Ice Wine"
      ],
      "rose": [
        "Dry Ros\u00e9"
      ],
      "reds": [
        "Pinot Noir",
        "Cabernet Franc Reserve"
      ],
      "cider": [
        "Naughty Cherry cider"
      ]
    }
  },
  "brys-estate": {
    "name": "Brys Estate Vineyard & Winery",
    "peninsula": "Old Mission",
    "styles": [
      "sparkling",
      "rose",
      "reds"
    ],
    "source": "https://brysestate.com/",
    "notes": {
      "sparkling": [
        "Sparkling collection"
      ],
      "rose": [
        "Ros\u00e9s collection"
      ],
      "reds": [
        "Reds collection"
      ]
    }
  },
  "bowers-harbor-vineyards": {
    "name": "Bowers Harbor Vineyards",
    "peninsula": "Old Mission",
    "styles": [
      "sparkling",
      "rose",
      "reds",
      "cider"
    ],
    "source": "https://www.bowersharbor.com/",
    "notes": {
      "sparkling": [
        "Sparkling Wine shop category"
      ],
      "rose": [
        "White & Rose shop category"
      ],
      "reds": [
        "Red Wine shop category; Pinot Noir, Merlot, Cabernet Franc named on homepage"
      ],
      "cider": [
        "Spirit Cider shop category"
      ]
    }
  },
  "2-lads-winery": {
    "name": "2 Lads Winery",
    "peninsula": "Old Mission",
    "styles": [
      "sparkling",
      "rose",
      "reds"
    ],
    "source": "https://www.2lwinery.com/",
    "notes": {
      "sparkling": [
        "Sparkling Wines shop category"
      ],
      "rose": [
        "Ros\u00e9 Wines shop category"
      ],
      "reds": [
        "Red Wines shop category"
      ]
    }
  },
  "mari-vineyards": {
    "name": "Mari Vineyards",
    "peninsula": "Old Mission",
    "styles": [
      "sparkling",
      "rose",
      "reds"
    ],
    "source": "https://www.marivineyards.com/visit/",
    "notes": {
      "sparkling": [
        "Simplicissimus Sparkling Riesling"
      ],
      "rose": [
        "Ros\u00e9 (visit page flights)"
      ],
      "reds": [
        "Estate reds / Italian-inspired reds (vineyards page)"
      ]
    }
  },
  "left-foot-charley": {
    "name": "Left Foot Charley",
    "peninsula": "Old Mission",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "sparkling",
      "ice-dessert",
      "cider",
      "reds"
    ],
    "source": "https://www.leftfootcharley.com/wine-cider/media-and-wholesale/",
    "notes": {
      "dry-riesling": [
        "Dry Riesling (tech sheets)"
      ],
      "semi-dry-riesling": [
        "2023 Longcore Riesling (labeled off-dry)"
      ],
      "sparkling": [
        "Sparkling Gitali",
        "IV Sparkling Pinot Blanc"
      ],
      "ice-dessert": [
        "Late Harvest Riesling"
      ],
      "cider": [
        "Hard cider (winery homepage)"
      ],
      "reds": [
        "Blaufr\u00e4nkisch (media list)"
      ]
    }
  },
  "l-mawby": {
    "name": "L. Mawby",
    "peninsula": "Leelanau",
    "styles": [
      "sparkling"
    ],
    "source": "https://mawby.wine/",
    "notes": {
      "sparkling": [
        "Talism\u00f8n Brut Estate Cuv\u00e9e",
        "Sex Brut Ros\u00e9",
        "Blanc Brut"
      ]
    }
  },
  "good-harbor-vineyards": {
    "name": "Good Harbor Vineyards",
    "peninsula": "Leelanau",
    "styles": [
      "dry-riesling",
      "ice-dessert",
      "sparkling",
      "rose"
    ],
    "source": "https://www.goodharbor.com/blog/what-is-riesling",
    "notes": {
      "dry-riesling": [
        "Dry Riesling (product + blog)"
      ],
      "ice-dessert": [
        "Late Harvest Riesling (blog)"
      ],
      "sparkling": [
        "Sparkling Wines shop category"
      ],
      "rose": [
        "Rose Wines shop category"
      ]
    }
  },
  "forty-five-north": {
    "name": "Forty-Five North Vineyard & Winery",
    "peninsula": "Leelanau",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "ice-dessert",
      "sparkling",
      "cider"
    ],
    "source": "https://fortyfivenorth.com/menu/",
    "notes": {
      "dry-riesling": [
        "2024 Dry Riesling"
      ],
      "semi-dry-riesling": [
        "2023 Medium Sweet Riesling"
      ],
      "ice-dessert": [
        "2024 Select Harvest Riesling",
        "Northpor+ dessert wine"
      ],
      "sparkling": [
        "Sparkling Fruit (peach & white wine blend)"
      ],
      "cider": [
        "Fresh Coast",
        "Singletrack",
        "Oakayzie",
        "45 RPM"
      ]
    }
  },
  "shady-lane-cellars": {
    "name": "Shady Lane Cellars",
    "peninsula": "Leelanau",
    "styles": [
      "sparkling",
      "reds"
    ],
    "source": "https://shadylanecellars.com/faq/",
    "notes": {
      "sparkling": [
        "Sparkling Riesling (FAQ known-for)"
      ],
      "reds": [
        "Blaufr\u00e4nkisch (FAQ known-for)"
      ]
    }
  },
  "verterra-winery": {
    "name": "Verterra Winery",
    "peninsula": "Leelanau",
    "styles": [
      "sparkling",
      "rose",
      "reds",
      "cider"
    ],
    "source": "https://www.verterrawinery.com/",
    "notes": {
      "sparkling": [
        "Sparkling shop nav"
      ],
      "rose": [
        "Ros\u00e9 shop nav"
      ],
      "reds": [
        "Pinot Noir named on homepage; Red shop nav"
      ],
      "cider": [
        "Hard Cider shop nav"
      ]
    }
  },
  "hawthorne-vineyards": {
    "name": "Hawthorne Vineyards",
    "peninsula": "Old Mission",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "ice-dessert",
      "sparkling",
      "rose",
      "reds",
      "cider"
    ],
    "source": "https://www.hawthornevineyards.com/",
    "notes": {
      "dry-riesling": [
        "Dry Riesling"
      ],
      "semi-dry-riesling": [
        "Medium Dry Riesling"
      ],
      "ice-dessert": [
        "Select Harvest Riesling",
        "Ice Wine"
      ],
      "sparkling": [
        "Bubbly Wine (shop)"
      ],
      "rose": [
        "Ros\u00e9"
      ],
      "reds": [
        "Pinot Noir",
        "Merlot / Cab Franc",
        "Lemberger"
      ],
      "cider": [
        "Splendid Cider"
      ]
    }
  },
  "tabone-vineyards": {
    "name": "Tabone Vineyards",
    "peninsula": "Old Mission",
    "styles": [
      "dry-riesling",
      "semi-dry-riesling",
      "sparkling",
      "rose",
      "cider",
      "ice-dessert"
    ],
    "source": "https://tabonevineyards.com/our-wines/",
    "notes": {
      "dry-riesling": [
        "2021 Estate Dry Riesling"
      ],
      "semi-dry-riesling": [
        "2020 Estate Semi-Sweet Riesling",
        "2022 Estate Riesling"
      ],
      "sparkling": [
        "2023 Renell Sparkling Ros\u00e9 of Pinot Meunier",
        "2022 Bubbly Chardonnay"
      ],
      "rose": [
        "2022 Ros\u00e9 of Pinot Meunier"
      ],
      "ice-dessert": [
        "2021 Estate Sweet Harvest Riesling"
      ],
      "cider": [
        "Estate heirloom cider apples (pommeau-style listing)"
      ]
    }
  },
  "aurora-cellars": {
    "name": "Aurora Cellars",
    "peninsula": "Leelanau",
    "styles": [
      "sparkling",
      "rose",
      "reds"
    ],
    "source": "https://www.auroracellars.com/shop/sparkling-wines",
    "notes": {
      "sparkling": [
        "Sparkling Wines shop category"
      ],
      "rose": [
        "Red and Ros\u00e9 Wines shop category"
      ],
      "reds": [
        "Red and Ros\u00e9 Wines shop category"
      ]
    }
  },
  "rove-estate": {
    "name": "Rove Estate",
    "peninsula": "Leelanau",
    "styles": [
      "cider"
    ],
    "source": "https://rovewinery.com/",
    "notes": {
      "cider": [
        "Cider section in site nav"
      ]
    }
  },
  "chateau-fontaine": {
    "name": "Chateau Fontaine",
    "peninsula": "Leelanau",
    "styles": [
      "sparkling"
    ],
    "source": "https://www.chateaufontaine.com/",
    "notes": {
      "sparkling": [
        "Cows on the Beach sparkling",
        "Boutain (Chardonnay with bubbly twist)"
      ]
    }
  }
};
  var LABEL = {};
  STYLES.forEach(function (s) { LABEL[s.id] = s.label; });

  function stylesForSlug(slug) {
    var row = BY_SLUG[slug];
    return row ? row.styles.slice() : [];
  }

  function hasStyle(slug, styleId) {
    return stylesForSlug(slug).indexOf(styleId) >= 0;
  }

  function matchesFilter(slug, styleId) {
    if (!styleId || styleId === 'all') return true;
    if (styleId === 'riesling') {
      return hasStyle(slug, 'dry-riesling') || hasStyle(slug, 'semi-dry-riesling');
    }
    return hasStyle(slug, styleId);
  }

  global.TCWT_WINE_STYLE_DEFS = STYLES;
  global.TCWT_WINE_STYLES = BY_SLUG;
  global.TCWT_wineStyleLabel = function (id) { return LABEL[id] || id; };
  global.TCWT_stylesForSlug = stylesForSlug;
  global.TCWT_matchesWineStyle = matchesFilter;
})(window);
