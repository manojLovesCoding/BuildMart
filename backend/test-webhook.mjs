/* global process, console, fetch */

import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";

const WEBHOOK_URL = "http://localhost:5000/api/webhooks/razorpay";
const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

if (!secret) {
  console.error("ERROR: RAZORPAY_WEBHOOK_SECRET is missing from .env");
  process.exit(1);
}

// Both requests must use the same event ID and exact raw body.
const eventId = `evt_${randomUUID().replaceAll("-", "")}`;

const payload = {
  entity: "event",
  account_id: "test_account",
  event: "test.webhook",
  contains: [],
  payload: {},
  created_at: Math.floor(Date.now() / 1000),
};

const rawBody = JSON.stringify(payload);

const signature = createHmac("sha256", secret).update(rawBody).digest("hex");

async function sendWebhook(label) {
  try {
    console.log(`${label}: Sending webhook...`);

    const response = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Razorpay-Signature": signature,
        "x-razorpay-event-id": eventId,
      },
      body: rawBody,
    });

    const result = await response.json();

    console.log(`${label}: HTTP ${response.status}`);
    console.log(`${label}:`, result);

    return {
      status: response.status,
      result,
    };
  } catch (error) {
    console.error(`${label}: Request failed`, error);

    return {
      status: 0,
      result: null,
    };
  }
}

console.log("========== WEBHOOK CONCURRENCY TEST ==========");
console.log("Event ID:", eventId);
console.log("Sending two simultaneous requests...\n");

const results = await Promise.all([
  sendWebhook("REQUEST 1"),
  sendWebhook("REQUEST 2"),
]);

console.log("\n========== TEST RESULT ==========");

const successfulResponses = results.filter((result) => result.status === 200);

const processedResponses = results.filter(
  (result) => result.result?.message === "Webhook processed successfully.",
);

const duplicateResponses = results.filter(
  (result) =>
    result.result?.message ===
    "Webhook event is already processed or being processed.",
);

if (
  successfulResponses.length === 2 &&
  processedResponses.length === 1 &&
  duplicateResponses.length === 1
) {
  console.log("PASS: Both requests received HTTP 200.");
  console.log("PASS: Exactly one request processed the webhook.");
  console.log("PASS: The simultaneous duplicate was acknowledged.");
} else {
  console.log("FAIL: Unexpected concurrent webhook behaviour.");
  console.log("Successful responses:", successfulResponses.length);
  console.log("Processed responses:", processedResponses.length);
  console.log("Duplicate responses:", duplicateResponses.length);
}
