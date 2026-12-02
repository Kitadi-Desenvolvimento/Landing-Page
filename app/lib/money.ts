const minorUnitsPerKwanza = 100;
const maximumMinorUnits = Number.MAX_SAFE_INTEGER;

function parseIntegerPart(value: string) {
  if (!value) return "0";
  if (/^\d+$/.test(value)) return value;
  if (/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+$/.test(value)) {
    return value.replace(/[ \u00a0\u202f]/g, "");
  }
  if (/^\d{1,3}(?:\.\d{3})+$/.test(value)) return value.replace(/\./g, "");
  return null;
}

export function parseKzMinorUnits(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const minorUnits = Math.round(value * minorUnitsPerKwanza);
    return Number.isSafeInteger(minorUnits) &&
      Math.abs(value * minorUnitsPerKwanza - minorUnits) < 0.0001
      ? minorUnits
      : null;
  }
  if (typeof value !== "string") return null;

  const normalized = value.trim();
  if (!normalized || normalized.startsWith("-") || normalized.startsWith("+")) return null;

  let integerText = normalized;
  let fractionText = "";
  const commaIndex = normalized.indexOf(",");
  if (commaIndex >= 0) {
    if (normalized.indexOf(",", commaIndex + 1) >= 0) return null;
    integerText = normalized.slice(0, commaIndex);
    fractionText = normalized.slice(commaIndex + 1);
    if (!/^\d{1,2}$/.test(fractionText)) return null;
  } else {
    const dotIndex = normalized.indexOf(".");
    if (dotIndex >= 0) {
      if (normalized.indexOf(".", dotIndex + 1) >= 0) {
        integerText = normalized;
      } else {
        const whole = normalized.slice(0, dotIndex);
        const fraction = normalized.slice(dotIndex + 1);
        if (fraction.length === 3 && /^\d{1,3}$/.test(whole)) {
          integerText = normalized;
        } else if (/^\d{1,2}$/.test(fraction)) {
          integerText = whole;
          fractionText = fraction;
        } else {
          return null;
        }
      }
    }
  }

  const integerDigits = parseIntegerPart(integerText);
  if (integerDigits === null) return null;
  const paddedFraction = fractionText.padEnd(2, "0");
  const minorUnits = Number(integerDigits) * minorUnitsPerKwanza +
    Number(paddedFraction || "0");
  return Number.isSafeInteger(minorUnits) && minorUnits <= maximumMinorUnits
    ? minorUnits
    : null;
}

export function minorUnitsToKz(minorUnits: number) {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new RangeError("O valor monetário excede o limite seguro.");
  }
  return minorUnits / minorUnitsPerKwanza;
}

export function minorUnitsToKzDecimal(minorUnits: number) {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new RangeError("O valor monetário excede o limite seguro.");
  }
  const sign = minorUnits < 0 ? "-" : "";
  const absolute = Math.abs(minorUnits);
  const whole = Math.floor(absolute / minorUnitsPerKwanza);
  const fraction = String(absolute % minorUnitsPerKwanza).padStart(2, "0");
  return `${sign}${whole}.${fraction}`;
}

export function formatKzInput(minorUnits: number) {
  const amountKz = minorUnitsToKz(minorUnits);
  const hasCents = minorUnits % minorUnitsPerKwanza !== 0;
  return new Intl.NumberFormat("pt-AO", {
    maximumFractionDigits: 2,
    minimumFractionDigits: hasCents ? 2 : 0,
  }).format(amountKz);
}

export function formatKzAmount(amountKz: number) {
  const minorUnits = parseKzMinorUnits(amountKz);
  if (minorUnits === null) {
    throw new RangeError("O valor monetário não tem precisão válida de cêntimos.");
  }
  return `${formatKzInput(minorUnits)} Kz`;
}

export function sumKzAmounts(amounts: number[]) {
  const totalMinorUnits = amounts.reduce((total, amountKz) => {
    const minorUnits = parseKzMinorUnits(amountKz);
    if (minorUnits === null) {
      throw new RangeError("Um dos valores monetários não tem precisão válida de cêntimos.");
    }
    const next = total + minorUnits;
    if (!Number.isSafeInteger(next)) {
      throw new RangeError("O total monetário excede o limite seguro.");
    }
    return next;
  }, 0);
  return minorUnitsToKz(totalMinorUnits);
}

export function subtractKzAmounts(leftKz: number, rightKz: number) {
  const leftMinorUnits = parseKzMinorUnits(leftKz);
  const rightMinorUnits = parseKzMinorUnits(rightKz);
  if (leftMinorUnits === null || rightMinorUnits === null) {
    throw new RangeError("Um dos valores monetários não tem precisão válida de cêntimos.");
  }
  return minorUnitsToKz(leftMinorUnits - rightMinorUnits);
}

export function roundKzAmount(amountKz: number) {
  if (!Number.isFinite(amountKz)) {
    throw new RangeError("O valor monetário não é válido.");
  }
  const minorUnits = Math.round(amountKz * minorUnitsPerKwanza);
  return minorUnitsToKz(minorUnits);
}

export function discountKzAmount(amountKz: number, percent: number) {
  const amountMinorUnits = parseKzMinorUnits(amountKz);
  if (amountMinorUnits === null || !Number.isFinite(percent)) {
    throw new RangeError("O valor ou a percentagem do desconto não é válido.");
  }
  return minorUnitsToKz(Math.round(amountMinorUnits * (100 - percent) / 100));
}
