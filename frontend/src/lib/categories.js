/**
 * Expense categories and their colours.
 *
 * Colours are the validated dark-mode categorical palette, assigned in a fixed order
 * (blue, orange, aqua, yellow, magenta, green). Checked against the card surface #16171D:
 * lightness band, chroma, colour-blind separation and 3:1 contrast all pass.
 * Keep the order: a colour belongs to its category, never to its rank.
 */
export const CATEGORIES = [
  { name: "Food", color: "#338ced" },
  { name: "Transportation", color: "#e76624" },
  { name: "Bills", color: "#00a888" },
  { name: "Entertainment", color: "#d28e05" },
  { name: "Health", color: "#e24d8b" },
  { name: "Other", color: "#0aac23" },
];

export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);

const UNKNOWN = { color: "#6B6E7C" };

export function categoryColor(name) {
  return (CATEGORIES.find((c) => c.name === name) || UNKNOWN).color;
}
