export function minuteOfDay(time?: string | null) {
  if (!time || time === "anytime") return 1440;
  if (time === "morning") return 360;
  if (time === "afternoon") return 720;
  if (time === "night") return 1080;
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

// Keep hidden routines in their existing slots.
export function moveVisible(saved: string[], visible: string[], from: string, to: string) {
  const ordered = [...new Set([...saved, ...visible])];
  const ids = [...visible];
  if (!ids.includes(from) || !ids.includes(to)) return ordered;
  ids.splice(visible.indexOf(from), 1);
  ids.splice(visible.indexOf(to), 0, from);
  let index = 0;
  return ordered.map(id => visible.includes(id) ? ids[index++] : id);
}
