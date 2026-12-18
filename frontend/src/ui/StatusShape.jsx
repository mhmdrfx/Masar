import React from "react";

// Status reads by shape first, colour second: ring, dot, triangle, square.
const SHAPES = [
  ["M9 2A7 7 0 1 1 9 16A7 7 0 1 1 9 2ZM9 5A4 4 0 1 0 9 13A4 4 0 1 0 9 5Z", "var(--mute)"],
  ["M9 3A6 6 0 1 1 9 15A6 6 0 1 1 9 3Z", "var(--good)"],
  ["M9 2L17 16H1Z", "var(--warn)"],
  ["M3 3H15V15H3Z", "var(--bad)"],
];

export default function StatusShape({ level, size = 18, label }) {
  const [d, fill] = SHAPES[level];
  return (
    <svg
      className="shape"
      width={size}
      height={size}
      viewBox="0 0 18 18"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={d} fill={fill} fillRule="evenodd" />
    </svg>
  );
}
