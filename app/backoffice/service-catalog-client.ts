"use client";

import { messageFromApiBody } from "../lib/api-error-messages";
import type { ServiceRecord } from "../lib/service-types";

export function isServiceRecord(value: unknown): value is ServiceRecord {
  return typeof value === "object" &&
    value !== null &&
    "id" in value && typeof value.id === "string" &&
    "name" in value && typeof value.name === "string" &&
    "description" in value && typeof value.description === "string" &&
    "active" in value && typeof value.active === "boolean" &&
    "reference_amount_kz" in value &&
      (typeof value.reference_amount_kz === "number" || value.reference_amount_kz === null) &&
    "created_at" in value && typeof value.created_at === "string" &&
    "updated_at" in value && typeof value.updated_at === "string";
}

export type ServiceSalesStats = {
  byService: Record<string, { sales: number; revenueKz: number }>;
  checkoutRevenueKz: number;
  manualRevenueKz: number;
};

function isServiceSalesStats(value: unknown): value is ServiceSalesStats {
  return typeof value === "object" &&
    value !== null &&
    "byService" in value && typeof value.byService === "object" && value.byService !== null &&
    "checkoutRevenueKz" in value && typeof value.checkoutRevenueKz === "number" &&
    "manualRevenueKz" in value && typeof value.manualRevenueKz === "number";
}

export async function loadServices(activeOnly = false, signal?: AbortSignal) {
  return (await loadServicesWithStats(activeOnly ? "?active=true" : "", signal)).services;
}

export async function loadServicesWithStats(query = "?stats=true", signal?: AbortSignal) {
  const response = await fetch(
    `/api/backoffice/services${query}`,
    { cache: "no-store", signal },
  );
  const result: unknown = await response.json();
  if (!response.ok) {
    throw new Error(messageFromApiBody(result, "Não foi possível carregar os serviços."));
  }
  if (
    typeof result !== "object" ||
    result === null ||
    !("services" in result) ||
    !Array.isArray(result.services) ||
    !result.services.every(isServiceRecord)
  ) {
    throw new Error("O servidor devolveu uma lista de serviços inválida.");
  }
  const stats = "stats" in result && isServiceSalesStats(result.stats) ? result.stats : null;
  return { services: result.services, stats };
}
