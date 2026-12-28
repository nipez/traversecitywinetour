import assert from "node:assert/strict";
import {
  LEAD_STATUSES,
  buildLeadWhere,
  flattenLeadForCsv,
  formatPayloadFields,
  leadsToCsv,
  parseAdminLeadFilters,
  parseLeadUpdate,
  summarizeCounts,
} from "../functions/_shared/admin-leads.js";
import {
  emailSetupStatus,
  latestLeadEmailError,
} from "../functions/_shared/email-config.js";

// --- filter parsing ---
{
  const { filters, error } = parseAdminLeadFilters(
    new URLSearchParams("type=tour&status=new&q=riley&from=2026-09-01&to=2026-09-30&limit=25")
  );
  assert.equal(error, null);
  assert.equal(filters.type, "tour");
  assert.equal(filters.status, "new");
  assert.equal(filters.q, "riley");
  assert.equal(filters.from, "2026-09-01T00:00:00.000Z");
  assert.equal(filters.to, "2026-09-30T23:59:59.999Z");
  assert.equal(filters.limit, 25);
}

{
  const { error } = parseAdminLeadFilters(new URLSearchParams("status=nope"));
  assert.equal(error, "Unknown status");
}

{
  const { error } = parseAdminLeadFilters(new URLSearchParams("type=not-a-type"));
  assert.equal(error, "Unknown lead type");
}

{
  const { error } = parseAdminLeadFilters(
    new URLSearchParams("from=2026-10-01&to=2026-09-01")
  );
  assert.equal(error, "from must be on or before to");
}

// --- WHERE builder ---
{
  const { where, binds } = buildLeadWhere({
    type: "tour",
    status: "quoted",
    q: "jordan%",
    from: "2026-01-01T00:00:00.000Z",
    to: "2026-12-31T23:59:59.999Z",
  });
  assert.match(where, /type = \?/);
  assert.match(where, /status = \?/);
  assert.match(where, /created_at >= \?/);
  assert.match(where, /created_at <= \?/);
  assert.match(where, /email LIKE \?/);
  assert.deepEqual(binds.slice(0, 2), ["tour", "quoted"]);
  // Wildcard characters stripped from search term.
  assert.equal(binds[binds.length - 1], "%jordan%");
}

{
  const { where, binds } = buildLeadWhere({ id: "lead-1" });
  assert.equal(where, "WHERE id = ?");
  assert.deepEqual(binds, ["lead-1"]);
}

// --- update parsing ---
{
  const bad = parseLeadUpdate({});
  assert.equal(bad.error, "Lead id is required");
}

{
  const bad = parseLeadUpdate({ id: "x", status: "maybe" });
  assert.equal(bad.error, "Unknown status");
}

{
  const ok = parseLeadUpdate({
    id: "lead-1",
    status: "contacted",
    notes: "  Called back — left voicemail  ",
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.patch.status, "contacted");
  assert.equal(ok.patch.notes, "Called back — left voicemail");
}

{
  const notesOnly = parseLeadUpdate({ id: "lead-1", notes: "" });
  assert.equal(notesOnly.patch.notes, null);
  assert.equal(Object.prototype.hasOwnProperty.call(notesOnly.patch, "status"), false);
}

assert.ok(LEAD_STATUSES.has("won"));
assert.ok(LEAD_STATUSES.has("spam"));

// --- payload formatting ---
{
  const rows = formatPayloadFields({
    estimate_total: "$1,020 – $1,620",
    planner_url: "https://traversecitywinetour.com/plan-your-day?stops=cgt",
    ignore_empty: "  ",
    z_custom: "tail",
    operator: "Cost estimator quote",
  });
  assert.equal(rows[0].key, "operator");
  assert.equal(rows[0].label, "Operator");
  assert.equal(rows.find((r) => r.key === "estimate_total").value, "$1,020 – $1,620");
  assert.equal(rows.find((r) => r.key === "planner_url").label, "Plan link");
  assert.equal(rows.at(-1).key, "z_custom");
  assert.equal(rows.some((r) => r.key === "ignore_empty"), false);
}

// --- counts ---
{
  const summary = summarizeCounts([
    { type: "tour", status: "new", count: 3 },
    { type: "tour", status: "won", count: 1 },
    { type: "newsletter", status: "new", count: 5 },
  ]);
  assert.equal(summary.total, 9);
  assert.equal(summary.byType.tour, 4);
  assert.equal(summary.byType.newsletter, 5);
  assert.equal(summary.byStatus.new, 8);
  assert.equal(summary.byStatus.won, 1);
}

// --- CSV ---
{
  const csv = leadsToCsv([
    {
      id: "lead-1",
      created_at: "2026-09-01T12:00:00.000Z",
      type: "tour",
      status: "new",
      email: "a@b.com",
      name: "Riley, Guest",
      source_page: "/wine-tours",
      notes: "Line1\nLine2",
      payload: {
        estimate_total: "$100",
        operator: "Cost estimator quote",
      },
    },
  ]);
  assert.match(csv, /^id,created_at,type,status,email/);
  assert.match(csv, /confirm_status/);
  assert.match(csv, /"Riley, Guest"/);
  assert.match(csv, /estimate_total: \$100/);
  assert.match(csv, /"Line1\nLine2"/);

  const flat = flattenLeadForCsv({
    id: "x",
    type: "itinerary",
    email: "x@y.com",
    confirm_status: "sent",
    confirmed_at: "2026-09-01T12:01:00.000Z",
    payload: { planner_url: "https://example.com/plan" },
  });
  assert.match(flat.payload, /planner_url: https:\/\/example.com\/plan/);
  assert.equal(flat.confirm_status, "sent");
  assert.equal(flat.confirmed_at, "2026-09-01T12:01:00.000Z");
}

// --- email setup status (non-secret admin indicator) ---
{
  const setup = emailSetupStatus({
    RESEND_API_KEY: "re_should_not_appear",
    LEADS_FROM_EMAIL: "Traverse City Wine Tour <hello@traversecitywinetour.com>",
    LEADS_REPLY_TO: "nick@solutionstud.io",
    LEAD_ALERT_TO: "nick@solutionstud.io",
  });
  assert.equal(setup.resend_configured, true);
  assert.match(setup.from, /hello@traversecitywinetour\.com/);
  assert.equal(setup.reply_to, "nick@solutionstud.io");
  assert.equal(setup.alert_to, "nick@solutionstud.io");
  assert.equal(JSON.stringify(setup).includes("re_should_not_appear"), false);

  const missing = emailSetupStatus({});
  assert.equal(missing.resend_configured, false);
  assert.match(missing.from, /@traversecitywinetour\.com/);
}

{
  const db = {
    prepare(sql) {
      assert.match(sql, /notify_status/);
      return {
        async first() {
          return {
            id: "abcdef12-3456-7890",
            notify_status: "email_failed",
            confirm_status: "failed",
            created_at: "2026-12-28T12:00:00.000Z",
          };
        },
      };
    },
  };
  const err = await latestLeadEmailError(db);
  assert.match(err, /notify email_failed/);
  assert.match(err, /confirm failed/);
  assert.match(err, /abcdef12/);
}

console.log("admin leads pipeline tests passed");
