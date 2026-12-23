import { it, expect } from "vitest";
import { PALETTE_12 } from "../lib/types";
import { dayColors } from "../lib/contrast";

it.each(PALETTE_12)("contraste de texto en %s", (background) => {
  const rgb = background
    .slice(1)
    .match(/../g)!
    .map((c) => parseInt(c, 16) / 255);
  const luminance = rgb.reduce(
    (sum, c, i) =>
      sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
    0,
  );
  const ratio =
    dayColors(background)?.color === "#fff" ? 1.05 / (luminance + 0.05) : (luminance + 0.05) / 0.05;
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});
