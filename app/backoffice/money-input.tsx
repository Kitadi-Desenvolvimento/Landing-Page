"use client";

import type { InputHTMLAttributes } from "react";
import { formatKzInput, parseKzMinorUnits } from "../lib/money";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "type" | "value"> & {
  defaultValue?: number | string;
  value?: string;
};

function initialValue(value: number | string | undefined) {
  if (value === undefined) return "";
  const minorUnits = parseKzMinorUnits(value);
  return minorUnits === null ? String(value) : formatKzInput(minorUnits);
}

export default function MoneyInput({
  defaultValue,
  inputMode = "decimal",
  value,
  ...props
}: Props) {
  return (
    <input
      {...props}
      autoComplete="off"
      defaultValue={value === undefined ? initialValue(defaultValue) : undefined}
      inputMode={inputMode}
      placeholder="0,00"
      type="text"
      value={value}
    />
  );
}
