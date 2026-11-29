"use client";

import React, { useState } from "react";
import { Plus, Minus } from "lucide-react";
import styles from "@/styles/QuantityPicker.module.css";

interface QuantityPickerProps {
  value: number;
  onChange: (newValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

const QuantityPicker: React.FC<QuantityPickerProps> = ({
  value,
  onChange,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  disabled = false,
}) => {
  // What's in the box while the user is typing. null = not editing, show `value`.
  // Kept apart from `value` so the box can be empty (or briefly below min) mid-typing.
  const [draft, setDraft] = useState<string | null>(null);

  const canDec = !disabled && value - step >= min;
  const canInc = !disabled && value + step <= max;

  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value.replace(/\D/g, ""); // whole numbers only
    setDraft(text);
    const n = Number(text);
    // Pass valid numbers on right away so totals update while typing.
    if (text !== "" && n >= min && n <= max) onChange(n);
  };

  // Leaving the box: an empty box goes back to the last valid number, out-of-range is clamped.
  const handleBlur = () => {
    if (draft !== null && draft !== "") {
      const n = Number(draft);
      if (n < min) onChange(min);
      else if (n > max) onChange(max);
    }
    setDraft(null);
  };

  const pressButton = (next: number) => {
    setDraft(null);
    onChange(next);
  };

  return (
    <div className={styles.container}>
      <button
        type="button"
        className={`${styles.button} ${styles.squareLeft}`}
        onClick={() => canDec && pressButton(value - step)}
        disabled={!canDec}
        aria-label="Decrementar"
      >
        <Minus size={15} strokeWidth={3} />
      </button>

      <input
        type="text"
        inputMode="numeric"
        className={styles.value}
        value={draft ?? String(value)}
        onChange={handleTyping}
        onBlur={handleBlur}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault(); // don't submit the surrounding form
            e.currentTarget.blur();
          }
        }}
        disabled={disabled}
        aria-label="Cantidad"
      />

      <button
        type="button"
        className={`${styles.button} ${styles.squareRight}`}
        onClick={() => canInc && pressButton(value + step)}
        disabled={!canInc}
        aria-label="Incrementar"
      >
        <Plus size={15} strokeWidth={3} />
      </button>
    </div>
  );
};

export default QuantityPicker;
