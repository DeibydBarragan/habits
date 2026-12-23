import webpush from "web-push";
const providers = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]);
export async function deliver(data){
webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.NEXT_PUBLIC_VAPID_KEY,process.env.VAPID_PRIVATE_KEY);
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

return failures;
}
