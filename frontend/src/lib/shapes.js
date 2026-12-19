// Status reads by shape first, colour second: ring, dot, triangle, square.
// Indexed by the levels in verdict.js, drawn in an 18 by 18 box.
export const SHAPES = [
  ["M9 2A7 7 0 1 1 9 16A7 7 0 1 1 9 2ZM9 5A4 4 0 1 0 9 13A4 4 0 1 0 9 5Z", "var(--mute)"],
  ["M9 3A6 6 0 1 1 9 15A6 6 0 1 1 9 3Z", "var(--good)"],
  ["M9 2L17 16H1Z", "var(--warn)"],
  ["M3 3H15V15H3Z", "var(--bad)"],
];
