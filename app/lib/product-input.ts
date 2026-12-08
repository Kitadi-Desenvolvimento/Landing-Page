import type { ProductCrossSell, ProductData } from "../product-types";
import { maxProductPriceKz } from "../course-data";
import { formatKzAmount, parseKzMinorUnits, minorUnitsToKz } from "./money";

export type ProductVariantInput = {
  id: string;
  priceAmount: number;
};

export type ProductInput = {
  title: string;
  category: string;
  shortName: string;
  tagline: string;
  image: string;
  statusLabel: string;
  modality: string;
  edition: string;
  published: boolean;
  checkoutEnabled: boolean;
  waitlistEnabled: boolean;
  priceAmount: number | null;
  variants: ProductVariantInput[];
  crossSell: ProductCrossSell[];
};

export function parseProductInput(value: unknown): ProductInput | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const input = value as Record<string, unknown>;
  const priceMinorUnits =
    input.priceAmount === null || input.priceAmount === ""
      ? null
      : parseKzMinorUnits(input.priceAmount);
  const priceAmount = priceMinorUnits === null
    ? input.priceAmount === null || input.priceAmount === ""
      ? null
      : Number.NaN
    : minorUnitsToKz(priceMinorUnits);
  const variants = input.variants;
  const stringKeys = [
    "title",
    "category",
    "shortName",
    "tagline",
    "image",
    "statusLabel",
    "modality",
  ] as const;
  if (
    stringKeys.some(
      (key) =>
        typeof input[key] !== "string" ||
        !input[key].trim() ||
        input[key].trim().length > (key === "tagline" ? 300 : 160),
    ) ||
    typeof input.published !== "boolean"
    || typeof input.checkoutEnabled !== "boolean"
    || (input.waitlistEnabled !== undefined && typeof input.waitlistEnabled !== "boolean")
    || (input.checkoutEnabled === true && input.waitlistEnabled === true)
    || !(
      input.edition === undefined ||
      (typeof input.edition === "string" && input.edition.trim().length <= 120)
    )
    || !(
      priceAmount === null ||
      (priceMinorUnits !== null &&
        priceMinorUnits >= 0 &&
        priceAmount <= maxProductPriceKz)
    )
    || !Array.isArray(variants)
  ) {
    return null;
  }

  const parsedVariants = variants.map((variant) => {
    const priceMinorUnits = typeof variant === "object" && variant !== null && "priceAmount" in variant
      ? parseKzMinorUnits(variant.priceAmount)
      : null;
    if (
      typeof variant !== "object" ||
      variant === null ||
      !("id" in variant) ||
      typeof variant.id !== "string" ||
      !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(variant.id) ||
      !("priceAmount" in variant) ||
      priceMinorUnits === null ||
      priceMinorUnits < 0 ||
      minorUnitsToKz(priceMinorUnits) > maxProductPriceKz
    ) {
      return null;
    }
    return { id: variant.id, priceAmount: minorUnitsToKz(priceMinorUnits) };
  });
  const validVariants = parsedVariants.filter(
    (variant): variant is ProductVariantInput => variant !== null,
  );
  if (
    validVariants.length !== parsedVariants.length ||
    new Set(validVariants.map((variant) => variant.id)).size !==
      validVariants.length
  ) {
    return null;
  }

  const crossSell = readCrossSell(input.crossSell);
  if (!crossSell) return null;

  const image = (input.image as string).trim();
  if (!image.startsWith("/") || image.startsWith("//")) return null;

  return {
    title: (input.title as string).trim(),
    category: (input.category as string).trim(),
    shortName: (input.shortName as string).trim(),
    tagline: (input.tagline as string).trim(),
    image,
    statusLabel: (input.statusLabel as string).trim(),
    modality: (input.modality as string).trim(),
    edition: typeof input.edition === "string" ? input.edition.trim() : "",
    published: input.published,
    checkoutEnabled: input.checkoutEnabled,
    waitlistEnabled: input.waitlistEnabled === true,
    priceAmount,
    variants: validVariants,
    crossSell,
  };
}

function readCrossSell(value: unknown): ProductCrossSell[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 2) return null;
  const slots: ProductCrossSell[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const row = item as Record<string, unknown>;
    const slug = typeof row.slug === "string" ? row.slug.trim() : "";
    const reason = typeof row.reason === "string" ? row.reason.trim() : "";
    if (!slug && !reason) continue;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
    if (!reason || reason.length > 300) return null;
    slots.push({ slug, reason });
  }
  if (new Set(slots.map((slot) => slot.slug)).size !== slots.length) return null;
  return slots;
}

export function productSlug(title: string) {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function makeProductData(
  input: ProductInput,
  existing?: ProductData,
  slug?: string,
): ProductData {
  const next: ProductData = {
    ...existing,
    slug: slug ?? existing?.slug ?? productSlug(input.title),
    category: input.category,
    title: input.title,
    shortName: input.shortName,
    tagline: input.tagline,
    image: input.image,
    coverImage: existing?.coverImage ?? input.image,
    alt: input.title,
    statusLabel: input.statusLabel,
    imageMode: existing?.imageMode ?? "object",
    modality: input.modality,
    edition: input.edition || undefined,
    checkoutEnabled: input.checkoutEnabled,
    waitlistEnabled: input.waitlistEnabled,
    whatsappCta: existing?.whatsappCta ?? true,
    whatsappOnly: existing?.whatsappOnly ?? !existing?.course,
  };
  const crossSell = input.crossSell.filter((slot) => slot.slug !== next.slug);
  if (crossSell.length > 0) next.crossSell = crossSell;
  else delete next.crossSell;

  if (input.priceAmount !== null) {
    next.priceAmount = input.priceAmount;
    next.price = formatProductPrice(input.priceAmount);
  } else {
    delete next.priceAmount;
    delete next.price;
  }

  if (existing?.course) {
    const variantPrices = new Map(
      input.variants.map((variant) => [variant.id, variant.priceAmount]),
    );
    const updatedVariants = existing.course.variants.map((variant) => {
      const priceAmount = variantPrices.get(variant.id) ?? variant.priceAmount;
      return {
        ...variant,
        priceAmount,
        price: formatProductPrice(priceAmount),
      };
    });
    const basePriceAmount =
      input.priceAmount ??
      updatedVariants[0]?.priceAmount ??
      existing.course.priceAmount;
    next.course = {
      ...existing.course,
      slug: next.slug,
      category: input.category,
      title: input.title,
      shortName: input.shortName,
      tagline: input.tagline,
      image: input.image,
      coverImage: existing.course.coverImage ?? input.image,
      alt: input.title,
      statusLabel: input.statusLabel,
      modality: input.modality,
      priceAmount: basePriceAmount,
      price: formatProductPrice(basePriceAmount),
      variants: updatedVariants,
    };
    next.priceAmount = basePriceAmount;
    next.price = formatProductPrice(basePriceAmount);
  } else if (input.variants.length > 0) {
    throw new Error("Um produto sem detalhes de formação não pode ter variantes.");
  }

  return next;
}

export function formatProductPrice(amount: number) {
  return formatKzAmount(amount);
}
