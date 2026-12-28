import assert from "node:assert/strict";
import {
  formatPartnerLeadEmail,
  namedPartnerHint,
  ROUTABLE_LEAD_TYPES,
  routeLeadToPartnersBestEffort,
  selectPartnersForLead,
} from "../functions/_shared/partner-routing.js";
import { formatLeadConfirmation } from "../functions/_shared/confirm.js";
import { DEFAULT_FROM } from "../functions/_shared/email-config.js";
import { parseLeadBody } from "../functions/_shared/leads.js";

assert.ok(ROUTABLE_LEAD_TYPES.has("tour"));
assert.ok(ROUTABLE_LEAD_TYPES.has("bach_quote"));
assert.ok(ROUTABLE_LEAD_TYPES.has("wedding_corporate"));
assert.ok(ROUTABLE_LEAD_TYPES.has("itinerary"));
assert.equal(ROUTABLE_LEAD_TYPES.has("newsletter"), false);
assert.equal(ROUTABLE_LEAD_TYPES.has("advertise"), false);
assert.equal(ROUTABLE_LEAD_TYPES.has("business"), false);

const partners = [
  {
    id: "p1",
    slug: "taste-tc",
    name: "Taste TC",
    email: "ops@taste.example",
    lead_types: "tour,bach_quote",
    active: 1,
    last_routed_at: "2026-03-01T10:00:00.000Z",
  },
  {
    id: "p2",
    slug: "grand-traverse-tours",
    name: "Grand Traverse Tours",
    email: "hello@gtt.example",
    lead_types: "tour,wedding_corporate,itinerary",
    active: 1,
    last_routed_at: null,
  },
  {
    id: "p3",
    slug: "inactive-co",
    name: "Inactive Co",
    email: "x@example.com",
    lead_types: "tour",
    active: 0,
    last_routed_at: null,
  },
];

const named = selectPartnersForLead(
  partners.filter((p) => p.active === 1),
  {
    type: "tour",
    payload: { operator: "Grand Traverse Tours" },
  },
  { PARTNER_ROUTING_MODE: "broadcast" }
);
assert.equal(named.routingMode, "named");
assert.equal(named.partners.length, 1);
assert.equal(named.partners[0].slug, "grand-traverse-tours");

const bySlug = selectPartnersForLead(
  partners.filter((p) => p.active === 1),
  {
    type: "tour",
    payload: { operator_slug: "taste-tc" },
  },
  {}
);
assert.equal(bySlug.routingMode, "named");
assert.equal(bySlug.partners[0].slug, "taste-tc");

const broadcast = selectPartnersForLead(
  partners.filter((p) => p.active === 1),
  { type: "tour", payload: {} },
  { PARTNER_ROUTING_MODE: "broadcast" }
);
assert.equal(broadcast.routingMode, "broadcast");
assert.equal(broadcast.partners.length, 2);

const bachOnly = selectPartnersForLead(
  partners.filter((p) => p.active === 1),
  { type: "bach_quote", payload: {} },
  { PARTNER_ROUTING_MODE: "broadcast" }
);
assert.equal(bachOnly.partners.length, 1);
assert.equal(bachOnly.partners[0].slug, "taste-tc");

const rr = selectPartnersForLead(
  partners.filter((p) => p.active === 1),
  { type: "tour", payload: {} },
  { PARTNER_ROUTING_MODE: "round_robin" }
);
assert.equal(rr.routingMode, "round_robin");
assert.equal(rr.partners.length, 1);
assert.equal(rr.partners[0].slug, "grand-traverse-tours", "NULL last_routed_at wins round robin");

const none = selectPartnersForLead([], { type: "tour", payload: {} }, {});
assert.equal(none.partners.length, 0);

// Named company that is NOT an active partner must not fall through to
// broadcast/round_robin competitors — Nick handles manually.
const namedNonPartner = selectPartnersForLead(
  partners.filter((p) => p.active === 1),
  {
    type: "tour",
    payload: { operator: "TC Wine Girl" },
  },
  { PARTNER_ROUTING_MODE: "broadcast" }
);
assert.equal(namedNonPartner.routingMode, "named");
assert.equal(namedNonPartner.partners.length, 0);

const namedNonPartnerRr = selectPartnersForLead(
  partners.filter((p) => p.active === 1),
  {
    type: "tour",
    payload: { operator_slug: "tc-wine-girl" },
  },
  { PARTNER_ROUTING_MODE: "round_robin" }
);
assert.equal(namedNonPartnerRr.routingMode, "named");
assert.equal(namedNonPartnerRr.partners.length, 0);

assert.equal(namedPartnerHint({ payload: { operator: "Homepage quote" } }), "");
assert.equal(namedPartnerHint({ payload: { company_slug: "taste-tc" } }), "taste-tc");
assert.equal(namedPartnerHint({ payload: { operator: "TC Wine Girl" } }), "TC Wine Girl");

const partnerMail = formatPartnerLeadEmail(
  {
    id: "lead-p1",
    type: "tour",
    email: "guest@example.com",
    name: "Riley",
    source_page: "/wine-tours",
    payload: { party_size: "6", preferred_date: "2027-06-12" },
  },
  partners[0],
  "broadcast"
);
assert.equal(partnerMail.replyTo, "guest@example.com");
assert.match(partnerMail.text, /Reply to the guest directly/);
assert.equal(/admin\/leads/.test(partnerMail.text), false);
assert.equal(/Operator review/.test(partnerMail.text), false);

const bachQuote = parseLeadBody(
  JSON.stringify({
    type: "bach_quote",
    email: "moh@example.com",
    name: "Alex",
    consent: true,
    weekend: "September 2026",
    group_size: "11–15 people",
    need_transport: "yes",
    need_tastings: "on",
    phone: "231-555-0101",
    pickup_area: "Downtown hotels",
  })
);
assert.equal(bachQuote.lead.type, "bach_quote");
assert.equal(bachQuote.lead.payload.quote_needs, "transport, tastings");
assert.equal(bachQuote.lead.payload.group_size, "11–15 people");

const bachMissing = parseLeadBody(
  JSON.stringify({
    type: "bach_quote",
    email: "moh@example.com",
    name: "Alex",
    consent: true,
    group_size: "7–10 people",
  })
);
assert.equal(bachMissing.error, "Target weekend or dates are required");

const wedding = parseLeadBody(
  JSON.stringify({
    type: "wedding_corporate",
    email: "planner@example.com",
    name: "Jordan",
    consent: true,
    event_type: "Wedding guest shuttle",
    party_size: "29–50",
    preferred_date: "2026-09-20",
    vehicle_preference: "Minibus / shuttle",
  })
);
assert.equal(wedding.lead.type, "wedding_corporate");
assert.equal(wedding.lead.payload.event_type, "Wedding guest shuttle");

const kitConfirm = formatLeadConfirmation(
  {
    type: "bach_kit",
    email: "moh@example.com",
    name: "Alex",
    payload: { weekend: "June 2026", group_size: "7–10 people" },
  },
  "https://traversecitywinetour.com"
);
assert.ok(kitConfirm);
assert.match(kitConfirm.text, /bachelorette#bach-quote/);
assert.match(kitConfirm.html, /Get weekend quotes/);

const quoteConfirm = formatLeadConfirmation(
  {
    type: "bach_quote",
    email: "moh@example.com",
    name: "Alex",
    payload: { weekend: "June 2026", group_size: "7–10 people", quote_needs: "transport" },
  },
  "https://traversecitywinetour.com"
);
assert.ok(quoteConfirm);
assert.match(quoteConfirm.subject, /bachelorette weekend quote/i);

const wcConfirm = formatLeadConfirmation(
  {
    type: "wedding_corporate",
    email: "planner@example.com",
    name: "Jordan",
    payload: { event_type: "Corporate wine tour / client outing", party_size: "15–28" },
  },
  "https://traversecitywinetour.com"
);
assert.ok(wcConfirm);
assert.match(wcConfirm.html, /wedding-corporate-tours/);

assert.match(DEFAULT_FROM, /@traversecitywinetour\.com/);

// Partner Resend send uses shared From + guest Reply-To.
{
  const originalFetch = globalThis.fetch;
  let called = null;
  globalThis.fetch = async (url, init) => {
    called = { url, init };
    return new Response(JSON.stringify({ id: "re_partner" }), { status: 200 });
  };

  const deliverySql = [];
  const db = {
    prepare(sql) {
      const call = { sql, binds: null };
      deliverySql.push(call);
      return {
        bind(...args) {
          call.binds = args;
          return this;
        },
        async run() {
          return { meta: { changes: 1 } };
        },
        async all() {
          if (/FROM partners/.test(call.sql) || /FROM partners/.test(sql)) {
            return {
              results: [
                {
                  id: "p1",
                  slug: "taste-tc",
                  name: "TASTE TC",
                  email: "partner@example.com",
                  tier: "preferred",
                  lead_types: "tour,bach_quote,wedding_corporate,itinerary",
                  active: 1,
                  last_routed_at: null,
                },
              ],
            };
          }
          return { results: [] };
        },
        async first() {
          return null;
        },
      };
    },
  };

  try {
    const result = await routeLeadToPartnersBestEffort(
      {
        DB: db,
        RESEND_API_KEY: "re_test",
        LEADS_FROM_EMAIL: "Traverse City Wine Tour <hello@traversecitywinetour.com>",
      },
      {
        id: "lead-route-1",
        type: "tour",
        email: "guest17@example.com",
        name: "Group of 17",
        payload: { party_size: "17" },
      }
    );
    assert.equal(result.routed, 1);
    assert.ok(called);
    const body = JSON.parse(called.init.body);
    assert.deepEqual(body.to, ["partner@example.com"]);
    assert.equal(body.reply_to, "guest17@example.com");
    assert.match(body.from, /hello@traversecitywinetour\.com/);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

console.log("partner routing + bach_quote + wedding_corporate tests passed");
