/**
 * Render sample confirmation HTML/text for PR review.
 * Usage: CONFIRM_SAMPLE_DIR=/opt/cursor/artifacts node scripts/render_confirmation_samples.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatLeadConfirmation } from "../functions/_shared/confirm.js";

const target = process.env.CONFIRM_SAMPLE_DIR || "/opt/cursor/artifacts";

const samples = [
  {
    file: "confirm-tour",
    lead: {
      type: "tour",
      email: "casey@example.com",
      name: "Casey",
      payload: {
        preferred_date: "2026-10-03",
        party_size: "4",
        start_time: "11:00 (11:00 AM)",
        operator: "Driver for planned itinerary",
        itinerary: "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery",
        planner_url: "https://traversecitywinetour.com/plan-your-day?stops=cgt,be,bn&start=11:00",
      },
    },
  },
  {
    file: "confirm-itinerary",
    lead: {
      type: "itinerary",
      email: "guest@example.com",
      payload: {
        preferred_date: "2026-09-20",
        party_size: "4",
        itinerary: "1. Chateau Grand Traverse · 2. Brys Estate · 3. Bonobo Winery",
        planner_url:
          "https://traversecitywinetour.com/plan-your-day?stops=chateau-grand-traverse,brys-estate,bonobo-winery&start=11:00",
      },
    },
  },
  {
    file: "confirm-gift",
    lead: {
      type: "gift_inquiry",
      email: "jordan@example.com",
      name: "Jordan Lee",
      payload: {
        recipient_name: "Alex Rivera",
        party_size: "5–7 people",
        preferred_area: "Old Mission Peninsula",
        timing_window: "Spring 2027",
        notes: "Anniversary surprise, hotel pickup preferred",
      },
    },
  },
];

mkdirSync(target, { recursive: true });

for (const sample of samples) {
  const built = formatLeadConfirmation(sample.lead, "https://traversecitywinetour.com");
  if (!built) throw new Error(`No confirmation for ${sample.file}`);
  writeFileSync(join(target, `${sample.file}.html`), built.html);
  writeFileSync(join(target, `${sample.file}.txt`), `Subject: ${built.subject}\n\n${built.text}\n`);
  console.log("wrote", sample.file, "→", built.subject);
}
