export function parseWaitlistInput(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (typeof input.productSlug !== "string" || typeof input.name !== "string" ||
      typeof input.phone !== "string" || typeof input.email !== "string") return null;
  const productSlug = input.productSlug.trim();
  const name = input.name.trim();
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productSlug) || productSlug.length > 100 ||
      name.length < 1 || name.length > 120 ||
      phone.length < 6 || phone.length > 30 || !/^[+0-9 ()-]+$/.test(phone) ||
      phone.replace(/\D/g, "").length < 6 ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { productSlug, name, phone, email };
}
