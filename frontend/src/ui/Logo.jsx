import React from "react";

const WAVE =
  "M18 72C18 42 25 24 35 24C45 24 47 52 50 52C53 52 55 24 65 24C75 24 82 42 82 72C74 72 69 58 65 40C61 52 57 69 50 69C43 69 39 52 35 40C31 58 26 72 18 72Z";

export default function Logo({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d={WAVE} fill="var(--accent)" transform="translate(-10 -7.6) scale(1.2)" />
    </svg>
  );
}
