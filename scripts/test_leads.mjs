import assert from "node:assert/strict";
import { parseLeadBody } from "../functions/_shared/leads.js";
import {
  formatLeadConfirmation,
  looksInvalidEmail,
  sendLeadConfirmation,
} from "../functions/_shared/confirm.js";
import {
  DEFAULT_ALERT_TO,
  DEFAULT_FROM,
  DEFAULT_REPLY_TO,
  emailSetupStatus,
  resolveLeadAlertTo,
  resolveLeadsFrom,
  resolveLeadsReplyTo,
} from "../functions/_shared/email-config.js";
import {
  escapeHtml,
  formatLeadNotify,
  notifyOperator,
} from "../functions/_shared/notify.js";
import {
  formatNewLeadDigest,
  listNewLeads,
  requestedDateFromPayload,
} from "../functions/_shared/digest.js";
import { authorizeDigest } from "../functions/_shared/admin-auth.js";
import { onRequestPost as leadsOnRequestPost } from "../functions/api/leads.js";
import { onRequestPost as digestOnRequestPost } from "../functions/api/admin/digest.js";

// --- email config: TC domain + replyable defaults ---
{
  assert.match(DEFAULT_FROM, /@traversecitywinetour\.com/);
  assert.equal(DEFAULT_REPLY_TO, "nick@solutionstud.io");
  assert.equal(DEFAULT_ALERT_TO, "nick@solutionstud.io");
  assert.equal(resolveLeadsFrom({}), DEFAULT_FROM);
  assert.equal(resolveLeadsReplyTo({}), DEFAULT_REPLY_TO);
  assert.equal(resolveLeadAlertTo({}), DEFAULT_ALERT_TO);
  assert.equal(
    resolveLeadsFrom({ LEADS_FROM_EMAIL: "TCWT <hello@traversecitywinetour.com>" }),
    "TCWT <hello@traversecitywinetour.com>"
  );
  assert.equal(
    resolveLeadsFrom({ NOTIFY_FROM_EMAIL: "Legacy <legacy@traversecitywinetour.com>" }),
    "Legacy <legacy@traversecitywinetour.com>"
  );
  assert.equal(
    resolveLeadAlertTo({ LEAD_ALERT_TO: "ops@example.com" }),
    "ops@example.com"
  );
  assert.equal(
    resolveLeadsReplyTo({ LEADS_REPLY_TO: "reply@example.com" }),
    "reply@example.com"
  );
  const setup = emailSetupStatus(
    {
      RESEND_API_KEY: "re_secret_should_never_leak",
      LEADS_FROM_EMAIL: "Traverse City Wine Tour <hello@traversecitywinetour.com>",
      LEADS_REPLY_TO: "nick@solutionstud.io",
      LEAD_ALERT_TO: "nick@solutionstud.io",
    },
    { last_send_error: "notify email_failed (lead abcd1234…)" }
  );
  assert.equal(setup.resend_configured, true);
  assert.equal(setup.from, "Traverse City Wine Tour <hello@traversecitywinetour.com>");
  assert.equal(setup.reply_to, "nick@solutionstud.io");
  assert.equal(setup.alert_to, "nick@solutionstud.io");
  assert.match(setup.last_send_error, /email_failed/);
  assert.equal(JSON.stringify(setup).includes("re_secret"), false);
}

function expectError(body, message) {
  const result = parseLeadBody(JSON.stringify(body));
  assert.equal(result.error, message, JSON.stringify(result));
}

expectError({}, "Unknown lead type");
expectError({ type: "newsletter", email: "not-an-email", consent: true }, "A valid email is required");
expectError({ type: "newsletter", email: "a@b.com" }, "Consent is required");
expectError({ type: "lodging", email: "a@b.com", consent: true, name: "Jane" }, "Property name is required");

const honey = parseLeadBody(JSON.stringify({
  type: "newsletter",
  email: "bot@example.com",
  consent: true,
  hp: "https://spam.test",
}));
assert.equal(honey.honeypot, true);

for (const domain of ["tourist-network.com", "touristsun.com", "touristsector.com"]) {
  const spamMsg = parseLeadBody(JSON.stringify({
    type: "tour",
    email: `spam@${domain}`,
    name: "Directory Bot",
    consent: true,
    message: `Please add us — see https://www.${domain}/listing`,
  }));
  assert.equal(spamMsg.honeypot, true, `should drop spam domain ${domain}`);
}

const spamPhone = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Directory Bot",
  consent: true,
  phone: "1000000000",
  message: "Please list our company",
}));
assert.equal(spamPhone.honeypot, true, "should drop fake phone 1000000000");

const spamPhoneFormatted = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Directory Bot",
  consent: true,
  phone: "1-000-000-0000",
  message: "Please list our company",
}));
assert.equal(spamPhoneFormatted.honeypot, true, "should drop formatted fake phone via digit normalize");

const phoneOnlyInMessage = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Riley",
  consent: true,
  phone: "231-555-0142",
  message: "Conf number reference 1000000000 for our hotel",
}));
assert.equal(phoneOnlyInMessage.lead?.type, "tour", "digits in message alone must not trip phone spam");
assert.equal(phoneOnlyInMessage.honeypot, undefined);

const legitTour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Riley",
  consent: true,
  phone: "231-555-0142",
  message: "Looking for a Saturday Old Mission tour for 6",
}));
assert.equal(legitTour.lead?.type, "tour");
assert.equal(legitTour.honeypot, undefined);

const ok = parseLeadBody(JSON.stringify({
  type: "bach_kit",
  email: "moh@example.com",
  name: "Alex",
  consent: true,
  bride_name: "Sam",
  weekend: "September 2026",
  extra: "ignore me",
}));
assert.equal(ok.lead.type, "bach_kit");
assert.equal(ok.lead.email, "moh@example.com");
assert.equal(ok.lead.payload.bride_name, "Sam");
assert.equal(ok.lead.payload.extra, undefined);

const lodging = parseLeadBody(JSON.stringify({
  type: "lodging",
  email: "host@example.com",
  name: "Jane",
  consent: "on",
  property_name: "Bay Inn",
  notes: "  lake view  ",
}));
assert.equal(lodging.lead.payload.property_name, "Bay Inn");
assert.equal(lodging.lead.payload.notes, "lake view");

const wineWeekend = parseLeadBody(JSON.stringify({
  type: "lodging",
  email: "guest@example.com",
  name: "Sam",
  consent: true,
  payload: {
    intent: "wine_weekend",
    lead_source: "stay_finder",
    property_name: "Chateau Chantal Bed & Breakfast",
    location: "Old Mission Peninsula",
    property_type: "bb",
    tier: "inquiry",
    preferred_date: "mid-September",
    party_size: "2",
    itinerary: "1. Chateau Chantal",
    itinerary_stops: "chateau-chantal",
    planner_url: "https://traversecitywinetour.com/plan-your-day?stops=chateau-chantal",
    notes: "Anniversary trip",
  },
}));
assert.equal(wineWeekend.lead.payload.intent, "wine_weekend");
assert.equal(wineWeekend.lead.payload.lead_source, "stay_finder");
assert.equal(wineWeekend.lead.payload.property_name, "Chateau Chantal Bed & Breakfast");
assert.equal(wineWeekend.lead.payload.itinerary_stops, "chateau-chantal");
assert.equal(wineWeekend.lead.payload.planner_url.includes("plan-your-day"), true);

const tour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Riley",
  consent: true,
  operator: "Grand Traverse Limo",
  party_size: "8",
  preferred_date: "2026-09-12",
  message: "Hotel pickup at Park Place",
}));
assert.equal(tour.lead.type, "tour");
assert.equal(tour.lead.payload.operator, "Grand Traverse Limo");
assert.equal(tour.lead.payload.party_size, "8");

const plannerTour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "planner@example.com",
  name: "Casey",
  consent: true,
  payload: {
    operator: "Driver for planned itinerary",
    party_size: "4",
    preferred_date: "2026-10-03",
    phone: "231-555-0100",
    start_time: "11:00 (11:00 AM)",
    itinerary: "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery",
    planner_url: "https://traversecitywinetour.com/plan-your-day?stops=cgt,be,bn&start=11:00",
    message: "Hotel pickup at Park Place",
    ignore_me: "nope",
  },
}));
assert.equal(plannerTour.lead.type, "tour");
assert.equal(plannerTour.lead.payload.operator, "Driver for planned itinerary");
assert.equal(plannerTour.lead.payload.itinerary, "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery");
assert.equal(
  plannerTour.lead.payload.planner_url,
  "https://traversecitywinetour.com/plan-your-day?stops=cgt,be,bn&start=11:00"
);
assert.equal(plannerTour.lead.payload.start_time, "11:00 (11:00 AM)");
assert.equal(plannerTour.lead.payload.phone, "231-555-0100");
assert.equal(plannerTour.lead.payload.ignore_me, undefined);

const wineryTour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Morgan",
  consent: true,
  source_page: "/wineries/willow-vineyard",
  payload: {
    operator: "Driver quote including Willow Vineyard",
    winery: "Willow Vineyard",
    winery_slug: "willow-vineyard",
    party_size: "6",
    preferred_date: "2026-08-15",
    phone: "231-555-0199",
    itinerary: "1. Willow Vineyard",
    planner_url: "https://traversecitywinetour.com/plan-your-day?stops=willow-vineyard",
    message: "Include nearby Shady Lane if possible",
    ignore_me: "nope",
  },
}));
assert.equal(wineryTour.lead.type, "tour");
assert.equal(wineryTour.lead.payload.winery, "Willow Vineyard");
assert.equal(wineryTour.lead.payload.winery_slug, "willow-vineyard");
assert.equal(wineryTour.lead.payload.operator, "Driver quote including Willow Vineyard");
assert.equal(wineryTour.lead.payload.itinerary, "1. Willow Vineyard");
assert.equal(
  wineryTour.lead.payload.planner_url,
  "https://traversecitywinetour.com/plan-your-day?stops=willow-vineyard"
);
assert.equal(wineryTour.lead.payload.party_size, "6");
assert.equal(wineryTour.lead.payload.ignore_me, undefined);
assert.equal(wineryTour.lead.source_page, "/wineries/willow-vineyard");

const breweryTour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Jordan",
  consent: true,
  source_page: "/breweries/hop-lot-brewing",
  payload: {
    operator: "Tour including Hop Lot Brewing",
    venue: "Hop Lot Brewing",
    venue_slug: "hop-lot-brewing",
    venue_type: "brewery",
    party_size: "8",
    preferred_date: "2026-09-05",
    message: "Add nearby Tandem Ciders if possible",
    ignore_me: "nope",
  },
}));
assert.equal(breweryTour.lead.type, "tour");
assert.equal(breweryTour.lead.payload.venue, "Hop Lot Brewing");
assert.equal(breweryTour.lead.payload.venue_slug, "hop-lot-brewing");
assert.equal(breweryTour.lead.payload.venue_type, "brewery");
assert.equal(breweryTour.lead.payload.operator, "Tour including Hop Lot Brewing");
assert.equal(breweryTour.lead.payload.ignore_me, undefined);
assert.equal(breweryTour.lead.source_page, "/breweries/hop-lot-brewing");

const cideryTour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Sam",
  consent: true,
  source_page: "/cideries/tandem-ciders",
  payload: {
    operator: "Tour including Tandem Ciders",
    venue: "Tandem Ciders",
    venue_slug: "tandem-ciders",
    venue_type: "cidery",
    party_size: "4",
    preferred_date: "2026-07-18",
  },
}));
assert.equal(cideryTour.lead.payload.venue_type, "cidery");
assert.equal(cideryTour.lead.payload.venue_slug, "tandem-ciders");

const guideTour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "guest@example.com",
  name: "Taylor",
  consent: true,
  source_page: "/wine-tour-guides/private-group-tours",
  payload: {
    operator: "Private / group tour quote",
    interest: "Private or group wine tour",
    party_size: "10",
    preferred_date: "2026-08-22",
    phone: "231-555-0144",
    ignore_me: "nope",
  },
}));
assert.equal(guideTour.lead.type, "tour");
assert.equal(guideTour.lead.payload.interest, "Private or group wine tour");
assert.equal(guideTour.lead.payload.operator, "Private / group tour quote");
assert.equal(guideTour.lead.payload.ignore_me, undefined);
assert.equal(guideTour.lead.source_page, "/wine-tour-guides/private-group-tours");

expectError({ type: "tour", email: "a@b.com", consent: true }, "Name is required");

const estimatorTour = parseLeadBody(JSON.stringify({
  type: "tour",
  email: "estimator@example.com",
  name: "Jamie",
  consent: true,
  source_page: "/wine-tours",
  payload: {
    operator: "Cost estimator quote",
    interest: "Wine tour cost estimate → exact quote",
    party_size: "8",
    preferred_date: "2026-09-19",
    phone: "231-555-0177",
    transport_type: "Sprinter / limo van",
    duration_hours: "5",
    winery_stops: "4",
    area: "Leelanau Peninsula",
    estimate_total: "$1,020 – $1,620",
    estimate_per_person: "$128 – $203",
    estimate_breakdown:
      "Transport (Sprinter / limo van): $630 – $1,064 · Tasting fees (~4 stops × 8 guests): $160 – $480 · Tip (15–20% of transport): $95 – $213 · Total: $885 – $1,757 · Per person: $111 – $220",
    message: "Hotel pickup downtown",
    ignore_me: "nope",
  },
}));
assert.equal(estimatorTour.lead.type, "tour");
assert.equal(estimatorTour.lead.payload.operator, "Cost estimator quote");
assert.equal(estimatorTour.lead.payload.transport_type, "Sprinter / limo van");
assert.equal(estimatorTour.lead.payload.duration_hours, "5");
assert.equal(estimatorTour.lead.payload.winery_stops, "4");
assert.equal(estimatorTour.lead.payload.area, "Leelanau Peninsula");
assert.equal(estimatorTour.lead.payload.estimate_total, "$1,020 – $1,620");
assert.equal(estimatorTour.lead.payload.estimate_per_person, "$128 – $203");
assert.match(estimatorTour.lead.payload.estimate_breakdown, /Transport \(Sprinter/);
assert.equal(estimatorTour.lead.payload.party_size, "8");
assert.equal(estimatorTour.lead.payload.ignore_me, undefined);
assert.equal(estimatorTour.lead.source_page, "/wine-tours");

const estimatorNotify = formatLeadNotify(
  {
    id: "lead-est-1",
    type: "tour",
    email: "estimator@example.com",
    name: "Jamie",
    source_page: "/wine-tours",
    payload: estimatorTour.lead.payload,
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(estimatorNotify.subject, /Tour inquiry/);
assert.match(estimatorNotify.text, /transport_type: Sprinter \/ limo van/);
assert.match(estimatorNotify.text, /estimate_total: \$1,020/);
assert.match(estimatorNotify.text, /Source page: \/wine-tours/);

const itineraryLead = parseLeadBody(JSON.stringify({
  type: "itinerary",
  email: "TEST-itinerary@example.com",
  consent: true,
  source_page: "/plan-your-day",
  payload: {
    party_size: "4",
    preferred_date: "2026-09-20",
    start_time: "11:00 (11:00 AM)",
    itinerary: "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery",
    itinerary_stops: "chateau-grand-traverse,brys-estate,bonobo-winery",
    planner_url: "https://traversecitywinetour.com/plan-your-day?stops=chateau-grand-traverse,brys-estate,bonobo-winery&start=11:00",
    newsletter_opt_in: "true",
    ignore_me: "nope",
  },
}));
assert.equal(itineraryLead.lead.type, "itinerary");
assert.equal(itineraryLead.lead.email, "test-itinerary@example.com");
assert.equal(itineraryLead.lead.name, null);
assert.equal(itineraryLead.lead.payload.party_size, "4");
assert.equal(itineraryLead.lead.payload.preferred_date, "2026-09-20");
assert.equal(itineraryLead.lead.payload.start_time, "11:00 (11:00 AM)");
assert.equal(
  itineraryLead.lead.payload.itinerary,
  "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery"
);
assert.equal(
  itineraryLead.lead.payload.itinerary_stops,
  "chateau-grand-traverse,brys-estate,bonobo-winery"
);
assert.equal(
  itineraryLead.lead.payload.planner_url,
  "https://traversecitywinetour.com/plan-your-day?stops=chateau-grand-traverse,brys-estate,bonobo-winery&start=11:00"
);
assert.equal(itineraryLead.lead.payload.newsletter_opt_in, "true");
assert.equal(itineraryLead.lead.payload.ignore_me, undefined);
assert.equal(itineraryLead.lead.source_page, "/plan-your-day");

expectError({
  type: "itinerary",
  email: "a@b.com",
  consent: true,
  payload: {},
}, "A plan link or itinerary is required");

expectError({ type: "advertise", email: "a@b.com", consent: true }, "Name is required");

const advertise = parseLeadBody(JSON.stringify({
  type: "advertise",
  email: "ops@winery.example",
  name: "Jordan Lee",
  consent: true,
  payload: {
    company: "Bayview Cellars",
    budget: "Sponsored Profile (~$150/month)",
    message: "Interested in Old Mission placement for harvest season.",
  },
}));
assert.equal(advertise.lead.type, "advertise");
assert.equal(advertise.lead.name, "Jordan Lee");
assert.equal(advertise.lead.payload.company, "Bayview Cellars");
assert.equal(advertise.lead.payload.budget, "Sponsored Profile (~$150/month)");
assert.equal(advertise.lead.payload.message, "Interested in Old Mission placement for harvest season.");

expectError(
  { type: "operator_listing", email: "a@b.com", consent: true },
  "Name is required"
);
expectError(
  {
    type: "operator_listing",
    email: "ops@tour.example",
    name: "Alex Owner",
    consent: true,
    payload: { request_type: "Claim this listing", message: "Please claim" },
  },
  "Company is required"
);
expectError(
  {
    type: "operator_listing",
    email: "ops@tour.example",
    name: "Alex Owner",
    consent: true,
    payload: { company: "Magic Shuttle Bus", message: "Please claim" },
  },
  "Please choose a request type"
);
expectError(
  {
    type: "operator_listing",
    email: "ops@tour.example",
    name: "Alex Owner",
    consent: true,
    payload: {
      company: "Magic Shuttle Bus",
      request_type: "Not a real request",
      message: "Please claim",
    },
  },
  "Please choose a request type"
);
expectError(
  {
    type: "operator_listing",
    email: "ops@tour.example",
    name: "Alex Owner",
    consent: true,
    payload: {
      company: "Magic Shuttle Bus",
      request_type: "Claim this listing",
    },
  },
  "A message is required"
);

const operatorListing = parseLeadBody(
  JSON.stringify({
    type: "operator_listing",
    email: "ops@tour.example",
    name: "Alex Owner",
    consent: true,
    source_page: "/tour-companies/magic-shuttle-bus/",
    payload: {
      company: "Magic Shuttle Bus",
      company_slug: "magic-shuttle-bus",
      phone: "231-555-0100",
      request_type: "Claim this listing",
      message: "I operate this company and want to claim the listing.",
    },
  })
);
assert.equal(operatorListing.lead.type, "operator_listing");
assert.equal(operatorListing.lead.name, "Alex Owner");
assert.equal(operatorListing.lead.payload.company, "Magic Shuttle Bus");
assert.equal(operatorListing.lead.payload.company_slug, "magic-shuttle-bus");
assert.equal(operatorListing.lead.payload.request_type, "Claim this listing");
assert.equal(operatorListing.lead.payload.phone, "231-555-0100");
assert.equal(operatorListing.lead.source_page, "/tour-companies/magic-shuttle-bus/");

expectError({ type: "contact", email: "a@b.com", consent: true, name: "Pat" }, "Please choose a topic");
expectError({
  type: "contact",
  email: "a@b.com",
  consent: true,
  name: "Pat",
  topic: "General question",
}, "A message is required");
expectError({
  type: "contact",
  email: "a@b.com",
  consent: true,
  name: "Pat",
  topic: "Not a real topic",
  message: "Hello",
}, "Please choose a topic");

const contact = parseLeadBody(JSON.stringify({
  type: "contact",
  email: "owner@cellars.example",
  name: "Pat Rivera",
  consent: true,
  topic: "Winery / brewery / cidery listing",
  business_name: "Bayview Cellars",
  website: "https://bayview.example",
  message: "Please correct our winter hours.",
  ignore_me: "nope",
}));
assert.equal(contact.lead.type, "contact");
assert.equal(contact.lead.name, "Pat Rivera");
assert.equal(contact.lead.payload.topic, "Winery / brewery / cidery listing");
assert.equal(contact.lead.payload.business_name, "Bayview Cellars");
assert.equal(contact.lead.payload.website, "https://bayview.example");
assert.equal(contact.lead.payload.message, "Please correct our winter hours.");
assert.equal(contact.lead.payload.ignore_me, undefined);

// --- notify formatting ---
const notify = formatLeadNotify(
  {
    id: "lead-123",
    type: "bach_kit",
    email: "moh@example.com",
    name: "Alex",
    source_page: "/bachelorette.html",
    utm_source: "ig",
    utm_medium: "social",
    utm_campaign: "bach2026",
    payload: { bride_name: "Sam", weekend: "September 2026" },
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.equal(notify.kind, "lead");
assert.equal(notify.replyTo, "moh@example.com");
assert.match(notify.subject, /Bachelorette planning kit/);
assert.match(notify.subject, /moh@example.com/);
assert.match(notify.text, /ID: lead-123/);
assert.match(notify.text, /bride_name: Sam/);
assert.match(notify.text, /utm_source: ig/);
assert.match(notify.text, /https:\/\/traversecitywinetour.com\/admin\/leads/);

const contactNotify = formatLeadNotify(
  {
    id: "lead-contact-1",
    type: "contact",
    email: "owner@cellars.example",
    name: "Pat Rivera",
    source_page: "/contact",
    payload: {
      topic: "Winery / brewery / cidery listing",
      business_name: "Bayview Cellars",
      website: "https://bayview.example",
      message: "Please correct our winter hours.",
    },
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(contactNotify.subject, /Contact message \(Winery \/ brewery \/ cidery listing\)/);
assert.match(contactNotify.subject, /owner@cellars.example/);
assert.match(contactNotify.text, /topic: Winery \/ brewery \/ cidery listing/);
assert.match(contactNotify.text, /message: Please correct our winter hours/);
assert.match(contactNotify.text, /business_name: Bayview Cellars/);
assert.ok(
  contactNotify.text.indexOf("topic:") < contactNotify.text.indexOf("message:"),
  "topic should appear before message in notify body"
);

const tourNotify = formatLeadNotify(
  {
    id: "lead-tour-1",
    type: "tour",
    email: "planner@example.com",
    name: "Casey",
    source_page: "/plan-your-day",
    payload: {
      operator: "Driver for planned itinerary",
      party_size: "4",
      preferred_date: "2026-10-03",
      start_time: "11:00 (11:00 AM)",
      itinerary: "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery",
      planner_url: "https://traversecitywinetour.com/plan-your-day?stops=cgt,be,bn&start=11:00",
      message: "Hotel pickup",
    },
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(tourNotify.subject, /Tour inquiry/);
assert.match(tourNotify.text, /itinerary: 1\. Chateau Grand Traverse/);
assert.match(tourNotify.text, /planner_url: https:\/\/traversecitywinetour.com\/plan-your-day/);
assert.match(tourNotify.text, /start_time: 11:00/);
assert.ok(
  tourNotify.text.indexOf("itinerary:") < tourNotify.text.indexOf("planner_url:"),
  "itinerary should appear before planner_url in notify body"
);

const itineraryNotify = formatLeadNotify(
  {
    id: "lead-itinerary-1",
    type: "itinerary",
    email: "test-itinerary@example.com",
    name: null,
    source_page: "/plan-your-day",
    payload: {
      party_size: "4",
      preferred_date: "2026-09-20",
      start_time: "11:00 (11:00 AM)",
      itinerary: "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery",
      planner_url: "https://traversecitywinetour.com/plan-your-day?stops=chateau-grand-traverse,brys-estate,bonobo-winery&start=11:00",
      newsletter_opt_in: "true",
    },
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(itineraryNotify.subject, /Saved itinerary/);
assert.match(itineraryNotify.subject, /test-itinerary@example.com/);
assert.match(itineraryNotify.text, /Type: itinerary/);
assert.match(itineraryNotify.text, /planner_url: https:\/\/traversecitywinetour.com\/plan-your-day/);
assert.match(itineraryNotify.text, /newsletter_opt_in: true/);
assert.match(itineraryNotify.text, /Source page: \/plan-your-day/);
assert.ok(
  itineraryNotify.text.indexOf("itinerary:") < itineraryNotify.text.indexOf("planner_url:"),
  "itinerary should appear before planner_url in notify body"
);

const wineryTourNotify = formatLeadNotify(
  {
    id: "lead-winery-tour-1",
    type: "tour",
    email: "guest@example.com",
    name: "Morgan",
    source_page: "/wineries/willow-vineyard",
    payload: {
      operator: "Tour including Willow Vineyard",
      winery: "Willow Vineyard",
      winery_slug: "willow-vineyard",
      party_size: "6",
      preferred_date: "2026-08-15",
      message: "Include nearby Shady Lane if possible",
    },
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(wineryTourNotify.subject, /Tour inquiry/);
assert.match(wineryTourNotify.text, /winery: Willow Vineyard/);
assert.match(wineryTourNotify.text, /winery_slug: willow-vineyard/);
assert.match(wineryTourNotify.text, /Source page: \/wineries\/willow-vineyard/);
assert.ok(
  wineryTourNotify.text.indexOf("winery:") < wineryTourNotify.text.indexOf("winery_slug:"),
  "winery should appear before winery_slug in notify body"
);

const breweryTourNotify = formatLeadNotify(
  {
    id: "lead-brewery-tour-1",
    type: "tour",
    email: "guest@example.com",
    name: "Jordan",
    source_page: "/breweries/hop-lot-brewing",
    payload: {
      operator: "Tour including Hop Lot Brewing",
      venue: "Hop Lot Brewing",
      venue_slug: "hop-lot-brewing",
      venue_type: "brewery",
      party_size: "8",
      preferred_date: "2026-09-05",
      message: "Add nearby Tandem Ciders if possible",
    },
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(breweryTourNotify.subject, /Tour inquiry/);
assert.match(breweryTourNotify.text, /venue: Hop Lot Brewing/);
assert.match(breweryTourNotify.text, /venue_slug: hop-lot-brewing/);
assert.match(breweryTourNotify.text, /venue_type: brewery/);
assert.match(breweryTourNotify.text, /Source page: \/breweries\/hop-lot-brewing/);
assert.ok(
  breweryTourNotify.text.indexOf("venue:") < breweryTourNotify.text.indexOf("venue_slug:"),
  "venue should appear before venue_slug in notify body"
);

const guideTourNotify = formatLeadNotify(
  {
    id: "lead-guide-tour-1",
    type: "tour",
    email: "guest@example.com",
    name: "Taylor",
    source_page: "/wine-tour-guides/private-group-tours",
    payload: {
      operator: "Private / group tour quote",
      interest: "Private or group wine tour",
      party_size: "10",
      preferred_date: "2026-08-22",
    },
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(guideTourNotify.text, /interest: Private or group wine tour/);
assert.match(guideTourNotify.text, /Source page: \/wine-tour-guides\/private-group-tours/);
assert.ok(
  guideTourNotify.text.indexOf("interest:") < guideTourNotify.text.indexOf("party_size:"),
  "interest should appear before party_size in notify body"
);

assert.equal(escapeHtml("<script>"), "&lt;script&gt;");

// --- notifyOperator: unconfigured (no throw) ---
{
  const result = await notifyOperator({}, { subject: "test", text: "hello" });
  assert.equal(result.status, "unconfigured");
  assert.equal(result.emailed, false);
}

// --- notifyOperator: Resend success path (mocked fetch) ---
{
  const originalFetch = globalThis.fetch;
  let called = null;
  globalThis.fetch = async (url, init) => {
    called = { url, init };
    return new Response(JSON.stringify({ id: "re_test" }), { status: 200 });
  };
  try {
    const result = await notifyOperator(
      {
        RESEND_API_KEY: "re_test_key",
        LEAD_ALERT_TO: "ops@example.com",
        LEADS_FROM_EMAIL: "TCWT <hello@traversecitywinetour.com>",
      },
      {
        kind: "lead",
        subject: "Lead: test",
        text: "body",
        replyTo: "guest@example.com",
      }
    );
    assert.equal(result.emailed, true);
    assert.equal(result.status, "emailed");
    assert.equal(called.url, "https://api.resend.com/emails");
    const body = JSON.parse(called.init.body);
    assert.deepEqual(body.to, ["ops@example.com"]);
    assert.equal(body.from, "TCWT <hello@traversecitywinetour.com>");
    assert.equal(body.reply_to, "guest@example.com");
    assert.equal(body.subject, "Lead: test");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- notifyOperator: Resend fail + webhook success ---
{
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("resend.com")) {
      return new Response("nope", { status: 500 });
    }
    return new Response("ok", { status: 200 });
  };
  try {
    const result = await notifyOperator(
      {
        RESEND_API_KEY: "re_bad",
        NOTIFY_WEBHOOK_URL: "https://hooks.example.com/lead",
      },
      { subject: "Lead: webhook", text: "body" }
    );
    assert.equal(result.emailed, false);
    assert.equal(result.webhooked, true);
    assert.equal(result.status, "webhooked");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- event_submission lead type ---
expectError(
  {
    type: "event_submission",
    email: "a@b.com",
    consent: true,
    name: "Pat",
    venue: "Test Winery",
    event_title: "Harvest dinner",
    event_start: "2027-09-12",
  },
  "Event details are required"
);
expectError(
  {
    type: "event_submission",
    email: "a@b.com",
    consent: true,
    venue: "Test Winery",
    event_title: "Harvest dinner",
    event_start: "2027-09-12",
    event_details: "5–8pm on the patio",
  },
  "Name is required"
);

const eventSubmission = parseLeadBody(
  JSON.stringify({
    type: "event_submission",
    email: "events@example.com",
    name: "Pat Rivera",
    consent: true,
    source_page: "/events",
    payload: {
      venue: "Mari Vineyards",
      venue_type: "Winery",
      event_title: "Winterfest",
      event_start: "2026-12-12",
      event_end: "2026-12-12",
      event_url: "https://example.com/winterfest",
      price: "Free",
      event_details: "3–6 PM carolers and tree lighting",
      ignore_me: "nope",
    },
  })
);
assert.equal(eventSubmission.lead.type, "event_submission");
assert.equal(eventSubmission.lead.name, "Pat Rivera");
assert.equal(eventSubmission.lead.payload.venue, "Mari Vineyards");
assert.equal(eventSubmission.lead.payload.event_title, "Winterfest");
assert.equal(eventSubmission.lead.payload.event_start, "2026-12-12");
assert.equal(eventSubmission.lead.payload.event_details, "3–6 PM carolers and tree lighting");
assert.equal(eventSubmission.lead.payload.ignore_me, undefined);
assert.equal(eventSubmission.lead.source_page, "/events");

const eventNotify = formatLeadNotify(
  {
    id: "lead-ev-1",
    type: "event_submission",
    email: "events@example.com",
    name: "Pat Rivera",
    source_page: "/events",
    payload: eventSubmission.lead.payload,
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(eventNotify.subject, /Event submission/);
assert.match(eventNotify.text, /event_title: Winterfest/);
assert.match(eventNotify.text, /venue: Mari Vineyards/);
assert.match(eventNotify.text, /Source page: \/events/);

// --- gift_inquiry lead type ---
expectError(
  {
    type: "gift_inquiry",
    email: "a@b.com",
    consent: true,
    name: "Jordan",
    party_size: "5–7 people",
  },
  "Recipient name is required"
);
expectError(
  {
    type: "gift_inquiry",
    email: "a@b.com",
    consent: true,
    name: "Jordan",
    recipient_name: "Alex",
  },
  "Group size is required"
);
expectError(
  {
    type: "gift_inquiry",
    email: "a@b.com",
    consent: true,
    recipient_name: "Alex",
    party_size: "5–7 people",
  },
  "Name is required"
);

const giftInquiry = parseLeadBody(
  JSON.stringify({
    type: "gift_inquiry",
    email: "giver@example.com",
    name: "Jordan Lee",
    consent: true,
    source_page: "/gift-a-wine-tour",
    payload: {
      recipient_name: "Alex Rivera",
      party_size: "5–7 people",
      preferred_area: "Old Mission Peninsula",
      timing_window: "Spring 2027",
      notes: "Anniversary surprise, hotel pickup preferred",
      ignore_me: "nope",
    },
  })
);
assert.equal(giftInquiry.lead.type, "gift_inquiry");
assert.equal(giftInquiry.lead.name, "Jordan Lee");
assert.equal(giftInquiry.lead.payload.recipient_name, "Alex Rivera");
assert.equal(giftInquiry.lead.payload.party_size, "5–7 people");
assert.equal(giftInquiry.lead.payload.preferred_area, "Old Mission Peninsula");
assert.equal(giftInquiry.lead.payload.timing_window, "Spring 2027");
assert.equal(giftInquiry.lead.payload.notes, "Anniversary surprise, hotel pickup preferred");
assert.equal(giftInquiry.lead.payload.ignore_me, undefined);
assert.equal(giftInquiry.lead.source_page, "/gift-a-wine-tour");

const giftNotify = formatLeadNotify(
  {
    id: "lead-gift-1",
    type: "gift_inquiry",
    email: "giver@example.com",
    name: "Jordan Lee",
    source_page: "/gift-a-wine-tour",
    payload: giftInquiry.lead.payload,
  },
  "https://traversecitywinetour.com/admin/leads"
);
assert.match(giftNotify.subject, /Gift wine tour inquiry/);
assert.match(giftNotify.text, /recipient_name: Alex Rivera/);
assert.match(giftNotify.text, /preferred_area: Old Mission Peninsula/);
assert.match(giftNotify.text, /Source page: \/gift-a-wine-tour/);

// --- submitter confirmation formatting ---
{
  const tourConfirm = formatLeadConfirmation(
    {
      id: "lead-tour-c1",
      type: "tour",
      email: "planner@example.com",
      name: "Casey",
      payload: {
        party_size: "4",
        preferred_date: "2026-10-03",
        operator: "Driver for planned itinerary",
        planner_url: "https://traversecitywinetour.com/plan-your-day?stops=cgt",
      },
    },
    "https://traversecitywinetour.com"
  );
  assert.ok(tourConfirm);
  assert.match(tourConfirm.subject, /We got your wine tour request/);
  assert.match(tourConfirm.text, /Preferred date: 2026-10-03/);
  assert.match(tourConfirm.text, /Group size: 4/);
  assert.match(tourConfirm.text, /not a booking/i);
  assert.match(tourConfirm.html, /Traverse City Wine Tour/);
  assert.match(tourConfirm.html, /Preferred date: 2026-10-03/);
  assert.match(tourConfirm.html, /wine-tours/);
  assert.ok(!/guaranteed|confirmed booking|final price/i.test(tourConfirm.text));
}

{
  const itineraryConfirm = formatLeadConfirmation({
    type: "itinerary",
    email: "guest@example.com",
    name: null,
    payload: {
      preferred_date: "2026-09-20",
      itinerary: "1. Chateau Grand Traverse · 2. Brys Estate",
      planner_url: "https://traversecitywinetour.com/plan-your-day?stops=cgt,be",
    },
  });
  assert.match(itineraryConfirm.subject, /plan is saved/i);
  assert.match(itineraryConfirm.text, /Your plan link:/);
  assert.match(itineraryConfirm.html, /plan-your-day\?stops=cgt,be/);
}

{
  const giftConfirm = formatLeadConfirmation({
    type: "gift_inquiry",
    email: "giver@example.com",
    name: "Jordan Lee",
    payload: {
      recipient_name: "Alex Rivera",
      party_size: "5–7 people",
      preferred_area: "Old Mission Peninsula",
      timing_window: "Spring 2027",
    },
  });
  assert.match(giftConfirm.subject, /gift wine tour inquiry/i);
  assert.match(giftConfirm.text, /Recipient: Alex Rivera/);
  assert.match(giftConfirm.text, /Hi Jordan,/);
  assert.match(giftConfirm.html, /gift-a-wine-tour/);
}

{
  const newsletterConfirm = formatLeadConfirmation({
    type: "newsletter",
    email: "reader@example.com",
    payload: {},
  });
  assert.match(newsletterConfirm.subject, /You're on the Traverse City Wine Tour list/);
  assert.match(newsletterConfirm.text, /unsubscribe/i);
}

{
  const operatorConfirm = formatLeadConfirmation({
    type: "operator_listing",
    email: "ops@tour.example",
    name: "Alex Owner",
    payload: {
      company: "Magic Shuttle Bus",
      company_slug: "magic-shuttle-bus",
      request_type: "Claim this listing",
      message: "Please claim the listing.",
    },
  });
  assert.match(operatorConfirm.subject, /listing request/i);
  assert.match(operatorConfirm.text, /Magic Shuttle Bus/);
  assert.match(operatorConfirm.text, /Claim this listing/);
  assert.match(operatorConfirm.text, /tour-companies\/magic-shuttle-bus\//);
}

{
  const weekendConfirm = formatLeadConfirmation({
    type: "lodging",
    email: "guest@example.com",
    name: "Sam",
    payload: {
      intent: "wine_weekend",
      property_name: "The Inn at Black Star Farms",
      location: "Leelanau Peninsula",
      preferred_date: "October weekend",
      party_size: "2",
      itinerary: "Black Star Farms → L. Mawby",
      itinerary_stops: "black-star-farms,l-mawby",
    },
  });
  assert.match(weekendConfirm.subject, /wine weekend request/i);
  assert.match(weekendConfirm.text, /Preferred stay: The Inn at Black Star Farms/);
  assert.match(weekendConfirm.text, /My Day stops: Black Star Farms → L\. Mawby/);
  assert.ok(!/My Day stops: black-star-farms,l-mawby/.test(weekendConfirm.text));
  assert.match(weekendConfirm.html, /where-to-stay/);

  const weekendFallback = formatLeadConfirmation({
    type: "lodging",
    email: "guest2@example.com",
    name: "Sam",
    payload: {
      intent: "wine_weekend",
      property_name: "No preference yet",
      location: "Other (specify in notes)",
      itinerary_stops: "chateau-chantal",
    },
  });
  assert.match(weekendFallback.text, /My Day stops: chateau-chantal/);

  const listingConfirm = formatLeadConfirmation({
    type: "lodging",
    email: "host@example.com",
    name: "Jane",
    payload: {
      property_name: "Bay Inn",
      property_type: "bb",
      location: "Old Mission Peninsula",
      tier: "featured",
    },
  });
  assert.match(listingConfirm.subject, /lodging listing request/i);
  assert.match(listingConfirm.text, /asking to be listed/i);
}

{
  const weekendNotify = formatLeadNotify(
    {
      id: "lead-ww-1",
      type: "lodging",
      email: "guest@example.com",
      name: "Sam",
      payload: {
        intent: "wine_weekend",
        lead_source: "stay_finder",
        property_name: "Chateau Chantal Bed & Breakfast",
        location: "Old Mission Peninsula",
      },
    },
    "https://example.com/admin/leads"
  );
  assert.match(weekendNotify.text, /Intent: wine_weekend/);
  assert.match(weekendNotify.text, /Lead source: stay_finder/);
  assert.match(weekendNotify.text, /Location: Old Mission Peninsula/);
}

assert.equal(
  formatLeadConfirmation({ type: "tour", email: "not-an-email", payload: {} }),
  null
);
assert.equal(looksInvalidEmail("a@b"), true);
assert.equal(looksInvalidEmail("ok@example.com"), false);

// --- sendLeadConfirmation: unconfigured → skipped (no throw) ---
{
  const result = await sendLeadConfirmation(
    {},
    { id: "x", type: "tour", email: "a@b.com", payload: { party_size: "2" } }
  );
  assert.equal(result.status, "skipped");
  assert.equal(result.emailed, false);
}

// --- sendLeadConfirmation: Resend success path (mocked fetch) ---
{
  const originalFetch = globalThis.fetch;
  let called = null;
  globalThis.fetch = async (url, init) => {
    called = { url, init };
    return new Response(JSON.stringify({ id: "re_confirm" }), { status: 200 });
  };
  try {
    const result = await sendLeadConfirmation(
      {
        RESEND_API_KEY: "re_test_key",
        LEADS_REPLY_TO: "nick@solutionstud.io",
        LEADS_FROM_EMAIL: "TCWT <hello@traversecitywinetour.com>",
      },
      {
        id: "lead-c1",
        type: "contact",
        email: "visitor@example.com",
        name: "Pat",
        payload: { topic: "General question", message: "Hello" },
      },
      "http://127.0.0.1:8788"
    );
    assert.equal(result.status, "sent");
    assert.equal(result.emailed, true);
    assert.equal(called.url, "https://api.resend.com/emails");
    const body = JSON.parse(called.init.body);
    assert.deepEqual(body.to, ["visitor@example.com"]);
    assert.equal(body.reply_to, "nick@solutionstud.io");
    assert.equal(body.from, "TCWT <hello@traversecitywinetour.com>");
    assert.match(body.subject, /We got your message/);
    assert.match(body.text, /General question/);
    assert.match(body.html, /Message received/);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- sendLeadConfirmation: Resend failure → failed (still no throw) ---
{
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("nope", { status: 500 });
  try {
    const result = await sendLeadConfirmation(
      { RESEND_API_KEY: "re_bad" },
      {
        id: "lead-c2",
        type: "newsletter",
        email: "reader@example.com",
        payload: {},
      }
    );
    assert.equal(result.status, "failed");
    assert.equal(result.emailed, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- notifyOperator default FROM uses TC domain (not onboarding@resend.dev) ---
{
  const originalFetch = globalThis.fetch;
  let called = null;
  globalThis.fetch = async (url, init) => {
    called = { url, init };
    return new Response(JSON.stringify({ id: "re_default_from" }), { status: 200 });
  };
  try {
    const result = await notifyOperator(
      { RESEND_API_KEY: "re_test_key" },
      { kind: "lead", subject: "Lead: default-from", text: "body" }
    );
    assert.equal(result.emailed, true);
    const body = JSON.parse(called.init.body);
    assert.deepEqual(body.to, ["nick@solutionstud.io"]);
    assert.match(body.from, /@traversecitywinetour\.com/);
    assert.doesNotMatch(body.from, /onboarding@resend\.dev/);
    assert.equal(body.reply_to, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- digest helpers ---
{
  assert.equal(
    requestedDateFromPayload({ preferred_date: "2026-10-17", weekend: "October 2026" }),
    "2026-10-17"
  );
  assert.equal(requestedDateFromPayload({ weekend: "October 2026" }), "October 2026");
  assert.equal(requestedDateFromPayload({}), "");

  const digest = formatNewLeadDigest(
    [
      {
        id: "lead-d1",
        type: "tour",
        email: "guest@example.com",
        name: "Riley",
        created_at: "2026-09-28T14:24:45.591Z",
        payload: { preferred_date: "2026-10-03", operator: "TASTE TC" },
      },
      {
        id: "lead-d2",
        type: "bach_kit",
        email: "moh@example.com",
        name: "Alex",
        created_at: "2026-08-28T16:35:31.192Z",
        payload: { weekend: "October 2026", bride_name: "Sam" },
      },
    ],
    "https://traversecitywinetour.com/admin/leads"
  );
  assert.match(digest.subject, /2 new leads/);
  assert.match(digest.text, /guest@example.com/);
  assert.match(digest.text, /Requested date: 2026-10-03/);
  assert.match(digest.text, /Requested date: October 2026/);
  assert.match(digest.text, /https:\/\/traversecitywinetour.com\/admin\/leads/);
  assert.match(digest.html, /<table/);
  assert.match(digest.html, /Riley/);
}

{
  assert.equal(
    authorizeDigest(
      new Request("https://example.com", {
        headers: { Authorization: "Bearer digest-secret" },
      }),
      { DIGEST_TOKEN: "digest-secret", ADMIN_TOKEN: "admin-secret" }
    ),
    true
  );
  assert.equal(
    authorizeDigest(
      new Request("https://example.com", {
        headers: { Authorization: "Bearer admin-secret" },
      }),
      { DIGEST_TOKEN: "digest-secret", ADMIN_TOKEN: "admin-secret" }
    ),
    true
  );
  assert.equal(
    authorizeDigest(
      new Request("https://example.com", {
        headers: { Authorization: "Bearer nope" },
      }),
      { DIGEST_TOKEN: "digest-secret" }
    ),
    false
  );
}

// --- digest endpoint dry_run (mocked D1, no Resend call) ---
{
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response("should not send", { status: 500 });
  };
  try {
    const db = {
      prepare(sql) {
        return {
          all: async () => ({
            results: [
              {
                id: "lead-dry-1",
                type: "tour",
                email: "dry@example.com",
                name: "Dry Run",
                created_at: "2026-10-01T12:00:00.000Z",
                status: "new",
                payload: JSON.stringify({ preferred_date: "2026-10-20" }),
              },
            ],
          }),
          bind() {
            return this;
          },
        };
      },
    };
    const response = await digestOnRequestPost({
      request: new Request("https://traversecitywinetour.com/api/admin/digest?dry_run=1", {
        method: "POST",
        headers: { Authorization: "Bearer digest-test" },
      }),
      env: {
        DB: db,
        DIGEST_TOKEN: "digest-test",
        NOTIFY_EMAIL: "nickperez@gmail.com",
        PUBLIC_SITE_URL: "https://traversecitywinetour.com",
        RESEND_API_KEY: "re_should_not_be_used",
      },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.dry_run, true);
    assert.equal(body.count, 1);
    assert.equal(body.sent, false);
    assert.equal(body.emailed, false);
    assert.equal(body.webhooked, false);
    assert.equal(body.subject, undefined);
    assert.equal(body.text, undefined);
    assert.equal(body.html, undefined);
    assert.equal(body.to, undefined);
    assert.equal(body.leads, undefined);
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes("dry@example.com"), false);
    assert.equal(serialized.includes("Dry Run"), false);
    assert.equal(serialized.includes("2026-10-20"), false);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- digest endpoint: zero new leads → nothing sent ---
{
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response("nope", { status: 500 });
  };
  try {
    const db = {
      prepare() {
        return {
          all: async () => ({ results: [] }),
          bind() {
            return this;
          },
        };
      },
    };
    const response = await digestOnRequestPost({
      request: new Request("https://traversecitywinetour.com/api/admin/digest", {
        method: "POST",
        headers: { Authorization: "Bearer digest-test" },
      }),
      env: { DB: db, DIGEST_TOKEN: "digest-test", RESEND_API_KEY: "re_x" },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.count, 0);
    assert.equal(body.sent, false);
    assert.equal(body.emailed, false);
    assert.equal(body.webhooked, false);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- digest endpoint: scheduled success sends and returns count-only flags ---
{
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  let resendBody = null;
  globalThis.fetch = async (url, init) => {
    fetchCalls += 1;
    if (String(url).includes("resend.com")) {
      resendBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: "re_digest" }), { status: 200 });
    }
    return new Response("unexpected", { status: 500 });
  };
  try {
    const db = {
      prepare() {
        return {
          all: async () => ({
            results: [
              {
                id: "lead-send-1",
                type: "tour",
                email: "send@example.com",
                name: "Send Me",
                created_at: "2026-10-02T12:00:00.000Z",
                status: "new",
                payload: JSON.stringify({ preferred_date: "2026-11-01" }),
              },
            ],
          }),
          bind() {
            return this;
          },
        };
      },
    };
    const response = await digestOnRequestPost({
      request: new Request("https://traversecitywinetour.com/api/admin/digest", {
        method: "POST",
        headers: { Authorization: "Bearer digest-test" },
      }),
      env: {
        DB: db,
        DIGEST_TOKEN: "digest-test",
        NOTIFY_EMAIL: "nickperez@gmail.com",
        RESEND_API_KEY: "re_test",
        PUBLIC_SITE_URL: "https://traversecitywinetour.com",
      },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.dry_run, false);
    assert.equal(body.count, 1);
    assert.equal(body.sent, true);
    assert.equal(body.emailed, true);
    assert.equal(body.webhooked, false);
    assert.equal(body.to, undefined);
    assert.equal(body.subject, undefined);
    assert.equal(body.text, undefined);
    assert.equal(body.html, undefined);
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes("send@example.com"), false);
    assert.equal(serialized.includes("Send Me"), false);
    assert.equal(fetchCalls, 1);
    assert.match(resendBody.subject, /1 new lead/);
    assert.match(resendBody.text, /send@example.com/);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- digest endpoint: provider failure returns 502 without PII in JSON ---
{
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("provider boom with secrets", { status: 500 });
  try {
    const db = {
      prepare() {
        return {
          all: async () => ({
            results: [
              {
                id: "lead-fail-1",
                type: "tour",
                email: "fail@example.com",
                name: "Fail Case",
                created_at: "2026-10-03T12:00:00.000Z",
                status: "new",
                payload: "{}",
              },
            ],
          }),
          bind() {
            return this;
          },
        };
      },
    };
    const response = await digestOnRequestPost({
      request: new Request("https://traversecitywinetour.com/api/admin/digest", {
        method: "POST",
        headers: { Authorization: "Bearer digest-test" },
      }),
      env: {
        DB: db,
        DIGEST_TOKEN: "digest-test",
        RESEND_API_KEY: "re_test",
      },
    });
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.count, 1);
    assert.equal(body.sent, false);
    assert.equal(body.emailed, false);
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes("fail@example.com"), false);
    assert.equal(serialized.includes("Fail Case"), false);
    assert.equal(serialized.includes("provider boom"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

{
  const leads = await listNewLeads({
    prepare() {
      return {
        all: async () => ({
          results: [
            {
              id: "a",
              type: "tour",
              email: "a@example.com",
              name: "A",
              created_at: "2026-01-01T00:00:00.000Z",
              status: "new",
              payload: "{}",
            },
          ],
        }),
      };
    },
  });
  assert.equal(leads.length, 1);
  assert.deepEqual(leads[0].payload, {});
}

// --- mocked new-lead POST proves operator alert path is invoked ---
{
  const originalFetch = globalThis.fetch;
  const sqlCalls = [];
  let resendBodies = [];

  globalThis.fetch = async (url, init) => {
    if (String(url).includes("resend.com")) {
      resendBodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "re_alert" }), { status: 200 });
    }
    return new Response("unexpected", { status: 500 });
  };

  const db = {
    prepare(sql) {
      const call = { sql, binds: null };
      sqlCalls.push(call);
      return {
        bind(...args) {
          call.binds = args;
          return {
            async first() {
              if (/COUNT\(\*\)/.test(sql)) return { count: 0 };
              return null;
            },
            async run() {
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  };

  try {
    const response = await leadsOnRequestPost({
      request: new Request("https://traversecitywinetour.com/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "tour",
          email: "alert-proof@example.com",
          name: "Alert Proof",
          consent: true,
          source_page: "/wine-tours",
          payload: {
            operator: "TASTE TC",
            party_size: "4",
            preferred_date: "2026-10-03",
            message: "Mocked alert-path proof — do not email businesses",
          },
        }),
      }),
      env: {
        DB: db,
        RESEND_API_KEY: "re_test_key",
        LEAD_ALERT_TO: "nick@solutionstud.io",
        LEADS_REPLY_TO: "nick@solutionstud.io",
        LEADS_FROM_EMAIL: "Traverse City Wine Tour <hello@traversecitywinetour.com>",
        PUBLIC_SITE_URL: "https://traversecitywinetour.com",
      },
    });

    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.ok(body.id);

    // Operator notify + submitter confirmation both hit Resend.
    assert.ok(resendBodies.length >= 1, "Resend should be called for operator alert");
    const operatorMail = resendBodies.find((b) =>
      Array.isArray(b.to) && b.to.includes("nick@solutionstud.io")
    );
    assert.ok(operatorMail, "operator alert must email nick@solutionstud.io");
    assert.match(operatorMail.subject, /Tour inquiry/);
    assert.match(operatorMail.text, /alert-proof@example.com/);
    assert.match(operatorMail.text, /https:\/\/traversecitywinetour.com\/admin\/leads/);
    assert.match(operatorMail.from, /hello@traversecitywinetour\.com/);
    assert.equal(operatorMail.reply_to, "alert-proof@example.com");

    const confirmMail = resendBodies.find((b) =>
      Array.isArray(b.to) && b.to.includes("alert-proof@example.com")
    );
    assert.ok(confirmMail, "submitter confirmation must email the guest");
    assert.equal(confirmMail.reply_to, "nick@solutionstud.io");

    const notifyUpdate = sqlCalls.find(
      (c) => /UPDATE leads SET notified_at/.test(c.sql) && /notify_status/.test(c.sql)
    );
    assert.ok(notifyUpdate, "notify_status column must be updated after alert");
    assert.equal(notifyUpdate.binds[1], "emailed");
    assert.equal(notifyUpdate.binds[2], body.id);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// --- Resend rejection still saves the lead (never 500 to visitor) ---
{
  const originalFetch = globalThis.fetch;
  const sqlCalls = [];

  globalThis.fetch = async (url) => {
    if (String(url).includes("resend.com")) {
      return new Response(
        JSON.stringify({
          statusCode: 403,
          message: "The traversecitywinetour.com domain is not verified.",
          name: "validation_error",
        }),
        { status: 403 }
      );
    }
    return new Response("unexpected", { status: 500 });
  };

  const db = {
    prepare(sql) {
      const call = { sql, binds: null };
      sqlCalls.push(call);
      return {
        bind(...args) {
          call.binds = args;
          return {
            async first() {
              if (/COUNT\(\*\)/.test(sql)) return { count: 0 };
              return null;
            },
            async run() {
              return { meta: { changes: 1 } };
            },
            async all() {
              return { results: [] };
            },
          };
        },
      };
    },
  };

  try {
    const response = await leadsOnRequestPost({
      request: new Request("https://traversecitywinetour.com/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "tour",
          email: "group17@example.com",
          name: "Group Lead",
          consent: true,
          source_page: "/wine-tours",
          payload: {
            party_size: "17",
            preferred_date: "2026-11-14",
            message: "17-person group — Resend must fail without losing the lead",
          },
        }),
      }),
      env: {
        DB: db,
        RESEND_API_KEY: "re_unverified_domain",
        LEADS_FROM_EMAIL: "Traverse City Wine Tour <hello@traversecitywinetour.com>",
        LEADS_REPLY_TO: "nick@solutionstud.io",
        LEAD_ALERT_TO: "nick@solutionstud.io",
        PUBLIC_SITE_URL: "https://traversecitywinetour.com",
      },
    });

    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.ok(body.id);

    const insert = sqlCalls.find((c) => /INSERT INTO leads/.test(c.sql));
    assert.ok(insert, "lead must still be inserted when Resend fails");
    assert.equal(insert.binds[2], "group17@example.com");

    const notifyUpdate = sqlCalls.find(
      (c) => /UPDATE leads SET notified_at/.test(c.sql) && /notify_status/.test(c.sql)
    );
    assert.ok(notifyUpdate, "notify_status must record the Resend failure");
    assert.equal(notifyUpdate.binds[0], null);
    assert.equal(notifyUpdate.binds[1], "email_failed");
    assert.equal(notifyUpdate.binds[2], body.id);

    const confirmUpdate = sqlCalls.find(
      (c) => /UPDATE leads SET confirmed_at/.test(c.sql) && /confirm_status/.test(c.sql)
    );
    assert.ok(confirmUpdate, "confirm_status must record the Resend failure");
    assert.equal(confirmUpdate.binds[0], null);
    assert.equal(confirmUpdate.binds[1], "failed");
    assert.equal(confirmUpdate.binds[2], body.id);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

console.log("lead validation + notify + confirmation + digest tests passed");
