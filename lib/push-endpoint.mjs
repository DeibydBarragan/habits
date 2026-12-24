// Keep the same HTTPS origins as public.set_push_device. Edge uses regional WNS hosts.
const allowed = /^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9][a-z0-9-]{0,62}\.notify\.windows\.com)\//;

export function isPushEndpoint(value) {
  return typeof value === "string" && value.length <= 2048 && allowed.test(value);
}
