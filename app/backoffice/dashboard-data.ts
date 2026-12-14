export type DashboardSection =
  | "overview"
  | "payments"
  | "attendees"
  | "waitlist"
  | "relatorios"
  | "projectos"
  | "orcamentacao"
  | "objectives"
  | "commercial"
  | "funnel"
  | "products"
  | "vouchers"
  | "team";

export type DashboardProduct = {
  slug: string;
  title: string;
  category: string;
  image: string;
  price: string;
  statusLabel: string;
  format: string;
  published: boolean;
  data: import("../product-types").ProductData;
};

export type ProductSales = Record<string, { sales: number; revenueKz: number }>;
import { formatKzAmount } from "../lib/money";
export type { ProductAnalytics, SiteAnalyticsSummary } from "../lib/site-analytics-types";

export function formatKz(value: number) {
  return formatKzAmount(value);
}

export function formatPaymentDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-PT", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Luanda",
  });
}

export function toDashboardProduct(
  product: import("../product-types").ProductRecord,
): DashboardProduct {
  return {
    ...product,
    title: product.data.title,
    category: product.data.category,
    image: product.data.coverImage ?? product.data.image,
    price: product.data.course?.price ?? product.data.price ?? "",
    statusLabel: product.data.statusLabel,
    format: product.data.modality,
  };
}

export const dashboardNavigation: {
  id: DashboardSection;
  label: string;
  group: "workspace" | "manage";
}[] = [
  { id: "overview", label: "Visão geral", group: "workspace" },
  { id: "payments", label: "Pagamentos", group: "workspace" },
  { id: "attendees", label: "Participantes", group: "workspace" },
  { id: "waitlist", label: "Lista de espera", group: "workspace" },
  { id: "objectives", label: "Objectivos", group: "workspace" },
  { id: "relatorios", label: "Relatórios", group: "workspace" },
  { id: "projectos", label: "Projectos", group: "workspace" },
  { id: "orcamentacao", label: "Orçamentação", group: "manage" },
  { id: "commercial", label: "Comercial", group: "workspace" },
  { id: "funnel", label: "Funil do site", group: "workspace" },
  { id: "products", label: "Catálogo", group: "manage" },
  { id: "vouchers", label: "Vouchers", group: "manage" },
  { id: "team", label: "Equipa e acessos", group: "manage" },
];

export type BackofficeRole = "admin" | "manager" | "collaborator";
export const dashboardMetrics = [
  {
    label: "Vendas brutas",
    value: "2.845.000 Kz",
    change: "+12,8%",
    note: "vs. período anterior",
    icon: "revenue",
    tone: "gold",
  },
  {
    label: "Pagamentos pendentes",
    value: "485.000 Kz",
    change: "5 pedidos",
    note: "aguardam confirmação",
    icon: "pending",
    tone: "orange",
  },
  {
    label: "Oportunidades abertas",
    value: "24",
    change: "+6",
    note: "novas esta semana",
    icon: "leads",
    tone: "plum",
  },
  {
    label: "Conversão do site",
    value: "—",
    change: "—",
    note: "analytics do site",
    icon: "conversion",
    tone: "green",
  },
] as const;
