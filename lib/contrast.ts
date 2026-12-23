export function dayColors(backgroundColor: string) {
  if (!/^#[0-9a-f]{6}$/i.test(backgroundColor)) return undefined;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(backgroundColor.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return { backgroundColor, color: 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff" };
}
