import React from "react";
import { SHAPES } from "../lib/shapes.js";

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
