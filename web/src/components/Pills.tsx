"use client";

import { useId, useLayoutEffect, useRef } from "react";

/** Radio buttons that look like pills. The highlight glides to the chosen one. */
export function Pills<T extends string>({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  const group = useId();
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const chosen = row.current?.querySelector<HTMLElement>("label:has(input:checked)");
      const glide = row.current?.querySelector<HTMLElement>(".glide");
      if (!chosen || !glide) return;
      glide.style.transition = glide.style.width ? "" : "none"; // in place at first, gliding later
      glide.style.width = `${chosen.offsetWidth}px`;
      glide.style.height = `${chosen.offsetHeight}px`;
      glide.style.translate = `${chosen.offsetLeft}px ${chosen.offsetTop}px`;
    };
    place();
    const watch = new ResizeObserver(place);
    if (row.current) watch.observe(row.current);
    return () => watch.disconnect();
  }, [value]);
  return (
    <fieldset className="pills">
      <legend>{name}</legend>
      <div ref={row}>
        <span className="glide" aria-hidden />
        {options.map((option) => (
          <label key={option}>
            <input
              type="radio"
              name={group}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
