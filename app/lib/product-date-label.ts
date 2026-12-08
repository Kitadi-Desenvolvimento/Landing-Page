const writtenDate = /\b(?:0?[1-9]|[12]\d|3[01])\s+(?:de\s+)?(?:jan(?:eiro)?|fev(?:ereiro)?|mar(?:ço|co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)(?:\s+(?:de\s+)?\d{4})?(?!\p{L})/iu;
const numericDate = /\b(?:0?[1-9]|[12]\d|3[01])[\/.-](?:0?[1-9]|1[0-2])(?:[\/.-]\d{2,4})?\b|\b\d{4}-\d{2}-\d{2}\b/u;

export function productDateLabel(label: string): string | null {
  const trimmed = label.trim();
  return writtenDate.test(trimmed) || numericDate.test(trimmed) ? trimmed : null;
}
