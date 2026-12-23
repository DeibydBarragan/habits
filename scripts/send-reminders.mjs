import { createClient } from "@supabase/supabase-js";

import {deliver} from "../lib/deliver.mjs";
const {
  NEXT_PUBLIC_SUPABASE_URL: url,
  SUPABASE_SERVICE_ROLE_KEY: key,
  NEXT_PUBLIC_VAPID_KEY: publicKey,
  VAPID_PRIVATE_KEY: privateKey,
  VAPID_SUBJECT: subject,
} = process.env;
if (!url || !key || !publicKey || !privateKey || !subject) throw Error("Missing scheduler configuration");

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await db.rpc("claim_due_push");
if (error) throw Error("Unable to load reminders");
const failures=await deliver(data);
console.log("Claimed", data.length, "failed", failures);
if(failures) process.exitCode=1;
