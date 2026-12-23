import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";

const providers = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]);
const {
  NEXT_PUBLIC_SUPABASE_URL: url,
  SUPABASE_SERVICE_ROLE_KEY: key,
  NEXT_PUBLIC_VAPID_KEY: publicKey,
  VAPID_PRIVATE_KEY: privateKey,
  VAPID_SUBJECT: subject,
} = process.env;
if (!url || !key || !publicKey || !privateKey || !subject) throw Error("Missing scheduler configuration");
webpush.setVapidDetails(subject, publicKey, privateKey);
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await db.rpc("claim_due_push");
if (error) throw Error("Unable to load reminders");
let failures = 0;
for (let i = 0; i < data.length; i += 8) {
  await Promise.all(
    data.slice(i, i + 8).map(async ({ subscription, tag }) => {
      try {
        const endpoint = new URL(subscription.endpoint);
        if (
          endpoint.protocol !== "https:" ||
          endpoint.port ||
          endpoint.username ||
          endpoint.password ||
          !providers.has(endpoint.hostname)
        )
          throw Error();
        await webpush.sendNotification(subscription, JSON.stringify({ tag }), { TTL: 60, timeout: 5000 });
      } catch {
        failures++;
      }
    }),
  );
}
console.log("Claimed", data.length, "failed", failures);
if (failures) process.exitCode = 1;
