import React, { useEffect, useRef, useState } from "react";
import { stepIndex } from "../lib/access.js";

/** Button with a drop-down list. `items` is { label, run, disabled, divider }[]. */
export default function Menu({ label, items, note }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !box.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const list = [...box.current.querySelectorAll(".menu button:not(:disabled)")];
      const at = list.indexOf(document.activeElement);
      list[stepIndex(at, e.key === "ArrowDown" ? 1 : -1, list.length)]?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="menu-box" ref={box} onBlur={(e) => e.relatedTarget && !box.current.contains(e.relatedTarget) && setOpen(false)}>
      <button ref={trigger} type="button" className="btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {label}
      </button>
      {open ? (
        <div className="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={item.disabled}
              className={item.divider ? "divided" : undefined}
              onClick={() => {
                // The item is about to go, so hand the focus back first.
                trigger.current?.focus();
                setOpen(false);
                item.run();
              }}
            >
              {item.label}
            </button>
          ))}
          {note ? <p>{note}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
