import webpush from "web-push";
import { isPushEndpoint } from "./push-endpoint.mjs";
export async function deliver(data){
webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.NEXT_PUBLIC_VAPID_KEY,process.env.VAPID_PRIVATE_KEY);
let failures = 0;
for (let i = 0; i < data.length; i += 8) {
  await Promise.all(
    data.slice(i, i + 8).map(async ({ subscription, tag }) => {
      try {
        if (!isPushEndpoint(subscription.endpoint)) throw Error();
        await webpush.sendNotification(subscription, JSON.stringify({ tag }), { TTL: 60, timeout: 5000 });
      } catch {
        failures++;
      }
    }),
  );
}

return failures;
}
