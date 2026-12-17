import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { onRequestPost as digestOnRequestPost } from "../functions/api/admin/digest.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const summarizer = path.join(root, "summarize_digest_response.py");

function runSummarizer(httpCode, body) {
  const result = spawnSync("python3", [summarizer, String(httpCode)], {
    input: body,
    encoding: "utf8",
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    combined: `${result.stdout || ""}${result.stderr || ""}`,
  };
}

function assertNoLeak(haystack, forbidden) {
  for (const needle of forbidden) {
    assert.equal(
      haystack.includes(needle),
      false,
      `log/output unexpectedly contained ${JSON.stringify(needle)}`
    );
  }
}

const PII = [
  "guest@example.com",
  "Riley Guest",
  "2026-10-20",
  "nickperez@gmail.com",
  "<table",
  "Daily digest:",
  "provider boom with customer email guest@example.com",
];

// --- summarizer: success JSON logs only status / count / flags ---
{
  const body = JSON.stringify({
    ok: true,
    dry_run: false,
    count: 2,
    sent: true,
    emailed: true,
    webhooked: false,
    // Fields that must never appear even if a buggy endpoint returns them
    to: "nickperez@gmail.com",
    subject: "Daily digest: 2 new leads still open",
    text: "Name: Riley Guest\nContact: guest@example.com",
    html: "<table><tr><td>Riley Guest</td></tr></table>",
    leads: [{ name: "Riley Guest", email: "guest@example.com", preferred_date: "2026-10-20" }],
  });
  const result = runSummarizer(200, body);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^HTTP 200$/m);
  assert.match(result.stdout, /^lead_count=2$/m);
  assert.match(result.stdout, /^sent=true$/m);
  assert.match(result.stdout, /^emailed=true$/m);
  assert.match(result.stdout, /^webhooked=false$/m);
  assertNoLeak(result.combined, PII);
}

// --- summarizer: empty queue ---
{
  const result = runSummarizer(
    200,
    JSON.stringify({
      ok: true,
      count: 0,
      sent: false,
      emailed: false,
      webhooked: false,
      dry_run: false,
      message: "No new leads — nothing to send",
    })
  );
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^lead_count=0$/m);
  assert.match(result.stdout, /^sent=false$/m);
}

// --- summarizer: non-2xx exits 1 but still never echoes body ---
{
  const leaky = JSON.stringify({
    error: "upstream failed",
    detail: "provider boom with customer email guest@example.com",
    count: 1,
    sent: false,
    emailed: false,
    webhooked: false,
  });
  const result = runSummarizer(502, leaky);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^HTTP 502$/m);
  assert.match(result.stdout, /^lead_count=1$/m);
  assert.match(result.stdout, /Digest endpoint returned 502/);
  assertNoLeak(result.combined, [
    "guest@example.com",
    "provider boom",
    "upstream failed",
  ]);
}

// --- summarizer: non-JSON body → generic error, no echo ---
{
  const html = `<html><body>Error page for guest@example.com Riley Guest</body></html>`;
  const result = runSummarizer(500, html);
  assert.equal(result.status, 1);
  assert.match(result.combined, /not valid JSON/);
  assertNoLeak(result.combined, ["guest@example.com", "Riley Guest", "<html>", "<body>"]);
}

// --- summarizer: malformed JSON shape (array) ---
{
  const result = runSummarizer(200, JSON.stringify([{ count: 1, email: "guest@example.com" }]));
  assert.equal(result.status, 1);
  assert.match(result.combined, /malformed/);
  assertNoLeak(result.combined, ["guest@example.com"]);
}

// --- endpoint dry_run: count-only, no send, no PII / rendered text ---
{
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response("should not send", { status: 500 });
  };
  try {
    const db = {
      prepare() {
        return {
          all: async () => ({
            results: [
              {
                id: "priv-1",
                type: "tour",
                email: "guest@example.com",
                name: "Riley Guest",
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
        RESEND_API_KEY: "re_unused",
      },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(
      Object.keys(body).sort(),
      ["count", "dry_run", "emailed", "ok", "sent", "webhooked"].sort()
    );
    assert.equal(body.count, 1);
    assert.equal(body.dry_run, true);
    assert.equal(body.sent, false);
    assert.equal(body.emailed, false);
    assert.equal(body.webhooked, false);
    assertNoLeak(JSON.stringify(body), PII);
    assert.equal(fetchCalled, false);

    const logged = runSummarizer(200, JSON.stringify(body));
    assert.equal(logged.status, 0);
    assertNoLeak(logged.combined, PII);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

console.log("digest privacy tests passed");
