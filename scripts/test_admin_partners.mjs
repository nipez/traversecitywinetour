import assert from "node:assert/strict";
import {
  normalizePartnerSlug,
  parsePartnerCreate,
  parsePartnerLeadTypes,
  parsePartnerUpdate,
  PARTNER_TIERS,
} from "../functions/_shared/admin-partners.js";
import {
  createPartner,
  deliveriesByLeadIds,
  ROUTABLE_LEAD_TYPES,
  updatePartner,
} from "../functions/_shared/partner-routing.js";

assert.ok(PARTNER_TIERS.has("pilot"));
assert.ok(PARTNER_TIERS.has("preferred"));
assert.ok(PARTNER_TIERS.has("exclusive"));
assert.ok(ROUTABLE_LEAD_TYPES.has("tour"));

assert.equal(normalizePartnerSlug(" Taste TC Tours "), "taste-tc-tours");
assert.equal(normalizePartnerSlug("Grand Traverse!!!"), "grand-traverse");

{
  const types = parsePartnerLeadTypes(["tour", "bach_quote", "tour"]);
  assert.equal(types.lead_types, "tour,bach_quote");
}

{
  const bad = parsePartnerLeadTypes("tour,newsletter");
  assert.equal(bad.error, "Unsupported lead type: newsletter");
}

{
  const bad = parsePartnerCreate({});
  assert.equal(bad.error, "Partner name is required");
}

{
  const bad = parsePartnerCreate({
    name: "Taste TC",
    email: "not-an-email",
  });
  assert.equal(bad.error, "A valid partner email is required");
}

{
  const ok = parsePartnerCreate({
    name: "Taste TC",
    email: "Ops@Taste.Example",
    tier: "preferred",
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.partner.slug, "taste-tc");
  assert.equal(ok.partner.email, "ops@taste.example");
  assert.equal(ok.partner.tier, "preferred");
  assert.equal(ok.partner.active, 0, "new partners default paused");
  assert.match(ok.partner.lead_types, /tour/);
  assert.match(ok.partner.lead_types, /itinerary/);
}

{
  const withSlug = parsePartnerCreate({
    name: "Taste TC",
    slug: "Custom Slug!!",
    email: "ops@taste.example",
    lead_types: "tour|itinerary",
    active: 1,
  });
  assert.equal(withSlug.partner.slug, "custom-slug");
  assert.equal(withSlug.partner.lead_types, "tour,itinerary");
  assert.equal(withSlug.partner.active, 1);
}

{
  const bad = parsePartnerUpdate({ id: "p1" });
  assert.equal(bad.error, "No partner fields to update");
}

{
  const ok = parsePartnerUpdate({
    id: "p1",
    name: "  New Name  ",
    active: "0",
    lead_types: ["tour", "wedding_corporate"],
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.patch.name, "New Name");
  assert.equal(ok.patch.active, 0);
  assert.equal(ok.patch.lead_types, "tour,wedding_corporate");
  assert.equal(Object.prototype.hasOwnProperty.call(ok.patch, "email"), false);
}

// --- in-memory D1-ish mocks ---
function makeDb(seed = { partners: [], deliveries: [] }) {
  const state = {
    partners: [...seed.partners],
    deliveries: [...seed.deliveries],
  };

  return {
    state,
    prepare(sql) {
      const text = String(sql);
      return {
        bind(...binds) {
          this._binds = binds;
          return this;
        },
        async run() {
          if (/CREATE TABLE|CREATE INDEX/i.test(text)) {
            return { meta: { changes: 0 } };
          }
          if (/INSERT INTO partners/i.test(text)) {
            const [id, slug, name, email, tier, lead_types, active] = this._binds;
            if (state.partners.some((p) => p.slug === slug)) {
              throw new Error("UNIQUE constraint failed: partners.slug");
            }
            state.partners.push({
              id,
              slug,
              name,
              email,
              tier,
              lead_types,
              active,
              last_routed_at: null,
              created_at: "2026-03-01T00:00:00.000Z",
            });
            return { meta: { changes: 1 } };
          }
          if (/UPDATE partners SET/i.test(text)) {
            const id = this._binds[this._binds.length - 1];
            const partner = state.partners.find((p) => p.id === id);
            if (!partner) return { meta: { changes: 0 } };
            // Simple assignment by scanning SET clauses is fragile; use bind order
            // matching updatePartner: optional name, email, tier, lead_types, active, id.
            const sets = text.match(/SET (.+) WHERE/i)[1].split(",").map((s) => s.trim());
            sets.forEach((clause, i) => {
              const col = clause.split("=")[0].trim();
              partner[col] = this._binds[i];
            });
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        },
        async first() {
          if (/FROM partners WHERE id/i.test(text)) {
            return state.partners.find((p) => p.id === this._binds[0]) || null;
          }
          return null;
        },
        async all() {
          if (/FROM lead_deliveries/i.test(text)) {
            const ids = new Set(this._binds);
            const results = state.deliveries
              .filter((d) => ids.has(d.lead_id))
              .map((d) => {
                const partner = state.partners.find((p) => p.id === d.partner_id) || {};
                return {
                  ...d,
                  partner_name: partner.name || null,
                  partner_slug: partner.slug || null,
                  partner_tier: partner.tier || null,
                };
              });
            return { results };
          }
          return { results: [] };
        },
      };
    },
  };
}

{
  const db = makeDb();
  const created = await createPartner(db, {
    slug: "taste-tc",
    name: "Taste TC",
    email: "ops@taste.example",
    tier: "pilot",
    lead_types: "tour,bach_quote",
    active: 0,
  });
  assert.equal(created.ok, true);
  assert.equal(created.partner.slug, "taste-tc");
  assert.equal(created.partner.active, 0);
  assert.equal(created.partner.email, "ops@taste.example");

  const conflict = await createPartner(db, {
    slug: "taste-tc",
    name: "Other",
    email: "other@example.com",
    tier: "pilot",
    lead_types: "tour",
    active: 0,
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.status, 409);

  const updated = await updatePartner(db, {
    id: created.partner.id,
    name: "Taste TC Preferred",
    tier: "preferred",
    active: 1,
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.partner.name, "Taste TC Preferred");
  assert.equal(updated.partner.tier, "preferred");
  assert.equal(updated.partner.active, 1);
  // Email unchanged and still present on row (not logged by helpers).
  assert.equal(updated.partner.email, "ops@taste.example");
}

{
  const db = makeDb({
    partners: [
      {
        id: "p1",
        slug: "taste-tc",
        name: "Taste TC",
        email: "ops@taste.example",
        tier: "preferred",
        lead_types: "tour",
        active: 1,
      },
    ],
    deliveries: [
      {
        id: "d1",
        lead_id: "lead-1",
        partner_id: "p1",
        routing_mode: "broadcast",
        status: "sent",
        error: null,
        created_at: "2026-03-10T12:00:00.000Z",
      },
      {
        id: "d2",
        lead_id: "lead-1",
        partner_id: "p1",
        routing_mode: "broadcast",
        status: "failed",
        error: "Resend 500",
        created_at: "2026-03-10T11:00:00.000Z",
      },
      {
        id: "d3",
        lead_id: "lead-2",
        partner_id: "p1",
        routing_mode: "named",
        status: "skipped",
        error: null,
        created_at: "2026-03-09T12:00:00.000Z",
      },
    ],
  });

  const map = await deliveriesByLeadIds(db, ["lead-1", "lead-2", "missing"]);
  assert.equal(map["lead-1"].length, 2);
  assert.equal(map["lead-1"][0].partner_name, "Taste TC");
  assert.equal(map["lead-1"][0].partner_tier, "preferred");
  assert.equal(map["lead-1"].find((d) => d.status === "failed").error, "Resend 500");
  assert.equal(map["lead-1"].find((d) => d.status === "sent").error, null);
  assert.equal(map["lead-2"][0].routing_mode, "named");
  assert.equal(map.missing, undefined);

  const empty = await deliveriesByLeadIds(db, []);
  assert.deepEqual(empty, {});
}

console.log("admin partners tests passed");
