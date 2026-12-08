"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BackofficeRequestError, backofficeKeys, invalidateBackoffice, queryStaleTime } from "../lib/backoffice-query";
import InviteAdminForm from "./invite-admin-form";
import SignOutButton from "./sign-out-button";
import Attendees from "./attendees";
import QrCodeGenerator from "../components/QrCodeGenerator";
import { EbookCopyButton, EbookUploader } from "./ebook-tools";
import Objectives from "./objectives";
import CommandDashboard from "./command-dashboard";
import NameButton from "./name-button";
import NotificationBell from "./notification-bell";
import { ExpensesPanel, FinancePanel } from "./finance";
import { PaymentReconciliationCell, ReconciliationPanel } from "./reconciliation";
import { DateField, localInputToIso } from "./date-field";
import { ImportContactsModal } from "./import-contacts-modal";
import {
  dashboardNavigation,
  formatKz,
  formatPaymentDate,
  type DashboardProduct,
  type DashboardSection,
  type ProductAnalytics,
  type ProductSales,
  type SiteAnalyticsSummary,
  toDashboardProduct,
} from "./dashboard-data";
import type { ProductRecord } from "../product-types";
import { ScrollTable } from "./scroll-table";
import CommercialReportExport from "./commercial-report-export";
import type { CashSummary, KitadiOrder, PaymentSummary, WeeklyPaymentRevenue } from "../lib/payments/orders";
import type { FinanceData } from "../lib/finance";
import type { Withdrawal } from "../lib/payments/withdrawals";
import type { CommercialSummary } from "../lib/commercial";
import type { DragEvent, FormEvent, ReactNode } from "react";
import { messageFromApiBody } from "../lib/api-error-messages";
import { followUpAfterStageChange } from "../lib/commercial-stage";
import BlockDialog from "./block-dialog";
import VoucherManager from "./vouchers";
import MoneyInput from "./money-input";
import ServicesCatalog from "./services-catalog";
import Waitlist from "./waitlist";
import ServiceEditor from "./service-editor";
import { loadServices } from "./service-catalog-client";
import type { ServiceRecord } from "../lib/service-types";
import {
  formatKzInput,
  minorUnitsToKz,
  parseKzMinorUnits,
  sumKzAmounts,
} from "../lib/money";

const sectionTitles: Record<DashboardSection, { title: string; subtitle: string }> = {
  overview: { title: "Visão geral", subtitle: "Uma leitura rápida da actividade da Kitadi." },
  payments: { title: "Pagamentos", subtitle: "Acompanhe os recebimentos e pedidos recentes." },
  attendees: { title: "Participantes", subtitle: "Consulte inscrições pagas, exporte listas e registe presenças." },
  waitlist: { title: "Lista de espera", subtitle: "Consulte os interessados e filtre por produto." },
  objectives: { title: "Objectivos", subtitle: "Defina metas, registe o progresso diário e consulte o histórico." },
  commercial: { title: "Área comercial", subtitle: "Oportunidades e acompanhamento de potenciais clientes." },
  funnel: { title: "Funil do site", subtitle: "Visitas, contactos, checkout e pagamentos atribuídos." },
  products: { title: "Catálogo", subtitle: "Produtos e serviços da Kitadi." },
  vouchers: { title: "Vouchers", subtitle: "Crie ofertas e códigos de desconto para os clientes." },
  team: { title: "Equipa e acessos", subtitle: "Gerir funções, convites e atribuições às áreas." },
};

const workspaceNavigation = dashboardNavigation.filter((item) => item.group === "workspace");
const manageNavigation = dashboardNavigation.filter((item) => item.group === "manage");
type BackofficeRole = "admin" | "manager" | "collaborator";
const crmManualPaymentMethods = [
  "Numerário",
  "Transferência bancária",
  "Depósito",
  "Multicaixa Express",
  "Outro",
] as const;

export default function BackofficeDashboard({
  email,
  role,
  products,
  catalogReady,
  productSales,
  checkoutRevenueKz,
  manualRevenueKz,
  siteAnalytics,
  analyticsReady,
  payments,
  paymentSummary,
  paymentsReady,
  cashSummary,
  withdrawals,
  reconciliationReady,
  finance,
  financeReady,
}: {
  email: string;
  role: BackofficeRole;
  products: DashboardProduct[];
  catalogReady: boolean;
  productSales: ProductSales | null;
  checkoutRevenueKz: number | null;
  manualRevenueKz: number | null;
  siteAnalytics: SiteAnalyticsSummary | null;
  analyticsReady: boolean;
  commercialSummary: CommercialSummary | null;
  commercialReady: boolean;
  payments: KitadiOrder[];
  paymentSummary: PaymentSummary;
  paymentsReady: boolean;
  weeklyPaymentRevenue: WeeklyPaymentRevenue[] | null;
  cashSummary: CashSummary | null;
  withdrawals: Withdrawal[];
  reconciliationReady: boolean;
  finance: FinanceData | null;
  financeReady: boolean;
}) {
  const [catalogProducts, setCatalogProducts] = useState(products);
  const [activeSection, setActiveSection] = useState<DashboardSection>(
    role === "admin" ? "overview" : "objectives",
  );
  const [focus, setFocus] = useState<{ section: DashboardSection; id: string; nonce: number } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const page = sectionTitles[activeSection];
  const visibleWorkspaceNavigation = role === "admin"
    ? workspaceNavigation
    : workspaceNavigation.filter((item) => item.id === "objectives");
  const visibleManageNavigation = role === "admin"
    ? manageNavigation
    : role === "manager"
      ? dashboardNavigation.filter((item) => item.id === "team")
      : [];

  function navigate(section: DashboardSection, targetId: string | null = null) {
    const visible = role === "admin" || section === "objectives" || (role === "manager" && section === "team");
    if (!visible) return;
    setActiveSection(section);
    setFocus(targetId ? { section, id: targetId, nonce: Date.now() } : null);
    setSidebarOpen(false);
  }

  return (
    <div className="min-h-svh bg-[#f7f5f3] text-[#252021] lg:flex">
      {sidebarOpen ? (
        <button
          aria-label="Fechar menu"
          className="fixed inset-0 z-30 bg-[#211d1e]/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      ) : null}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[270px] flex-col overflow-y-auto border-r border-[#ece7e4] bg-white px-5 py-6 transition-transform lg:sticky lg:top-0 lg:h-svh lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <a aria-label="Kitadi — abrir site" className="flex items-center gap-3 px-2" href="/" rel="noreferrer" target="_blank">
          <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-2xl bg-[#510f1d] text-[18px] font-bold text-[#e2bd72]">
            K
          </span>
          <span>
            <span className="block text-[15px] font-bold tracking-[0.12em] text-[#351018]">
              KITADI
            </span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#a99d99]">
              Gestão e crescimento
            </span>
          </span>
        </a>

        <div className="mt-10">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#afa5a1]">
            Workspace
          </p>
          <nav aria-label="Navegação do back office" className="mt-3 space-y-1">
            {visibleWorkspaceNavigation.map((item) => (
              <NavButton
                active={activeSection === item.id}
                icon={item.id}
                key={item.id}
                label={item.label}
                onClick={() => navigate(item.id)}
              />
            ))}
          </nav>
        </div>

        <div className="mt-8">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#afa5a1]">
            Gestão
          </p>
          <nav aria-label="Gestão" className="mt-3 space-y-1">
            {visibleManageNavigation.map((item) => (
              <NavButton
                active={activeSection === item.id}
                icon={item.id}
                key={item.id}
                label={item.label}
                onClick={() => navigate(item.id)}
              />
            ))}
          </nav>
        </div>

      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[#ece7e4] bg-white/90 px-5 backdrop-blur-md sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-label="Abrir menu"
              className="flex size-10 items-center justify-center rounded-xl border border-[#eee8e5] text-[#510f1d] lg:hidden"
              onClick={() => setSidebarOpen(true)}
              type="button"
            >
              <Icon name="menu" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-[#a29793]">
                Back office <span className="mx-1.5">/</span> {page.title}
              </p>
              <h1 className="mt-0.5 truncate text-[17px] font-bold text-[#302829]">
                {page.title}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <span className="hidden items-center gap-2 rounded-full border border-[#eee8e5] px-3 py-2 text-[11px] font-semibold text-[#756d69] sm:inline-flex">
              <span className="size-1.5 rounded-full bg-[#66836c]" />
              Pagamentos, produtos e analytics reais
            </span>
            <NotificationBell onOpen={(section, targetId) => navigate(section, targetId)} />
            <NameButton email={email} />
          </div>
        </header>

        <main className="mx-auto max-w-[1480px] px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
          {role === "admin" && activeSection === "overview" ? (
            <CommandDashboard onNavigate={navigate} />
          ) : null}
          {role === "admin" && activeSection === "payments" ? (
            <Payments
              cashSummary={cashSummary}
              finance={finance}
              financeReady={financeReady}
              paymentSummary={paymentSummary}
              payments={payments}
              paymentsReady={paymentsReady}
              products={catalogProducts}
              reconciliationReady={reconciliationReady}
              withdrawals={withdrawals}
            />
          ) : null}
          {role === "admin" && activeSection === "attendees" ? <Attendees products={catalogProducts} /> : null}
          {role === "admin" && activeSection === "waitlist" ? <Waitlist products={catalogProducts} /> : null}
          {activeSection === "objectives" ? <Objectives focusId={focus?.section === "objectives" ? focus.id : null} focusNonce={focus?.section === "objectives" ? focus.nonce : 0} /> : null}
          {role === "admin" && activeSection === "commercial" ? (
            <Commercial focusId={focus?.section === "commercial" ? focus.id : null} focusNonce={focus?.section === "commercial" ? focus.nonce : 0} products={catalogProducts} />
          ) : null}
          {role === "admin" && activeSection === "funnel" ? (
            <Funnel analytics={siteAnalytics} analyticsReady={analyticsReady} />
          ) : null}
          {role === "admin" && activeSection === "products" ?           <Products
            catalogReady={catalogReady}
            onProductsChange={setCatalogProducts}
            products={catalogProducts}
            checkoutRevenueKz={checkoutRevenueKz}
            manualRevenueKz={manualRevenueKz}
            productSales={productSales}
            productAnalytics={siteAnalytics?.products ?? null}
            analyticsReady={analyticsReady}
          /> : null}
          {role === "admin" && activeSection === "vouchers" ? (
           <VoucherManager products={catalogProducts} />
          ) : null}
          {activeSection === "team" && role !== "collaborator" ? <Team email={email} role={role} /> : null}
        </main>
      </div>
    </div>
  );
}


function Payments({
  cashSummary,
  finance,
  financeReady,
  payments,
  paymentSummary,
  paymentsReady,
  products,
  reconciliationReady,
  withdrawals,
}: {
  cashSummary: CashSummary | null;
  finance: FinanceData | null;
  financeReady: boolean;
  payments: KitadiOrder[];
  paymentSummary: PaymentSummary;
  paymentsReady: boolean;
  products: DashboardProduct[];
  reconciliationReady: boolean;
  withdrawals: Withdrawal[];
}) {
  const ebookSlugs = new Set(
    products.filter((product) => product.data.ebook).map((product) => product.slug),
  );
  const [view, setView] = useState<"payments" | "reconciliation" | "closing" | "expenses">("payments");
  const activeView = paymentsReady ? view : "payments";
  const acceptedPayments = payments.filter((payment) =>
    payment.status === "accepted" && payment.paymentProvider !== "voucher",
  );
  return (
    <>
      <PageIntro eyebrow="Financeiro" title="Pagamentos" description="Acompanhe cada cobrança, a conciliação com a WiPay, as despesas e o fecho mensal." />
      {!paymentsReady ? (
        <div className="mt-5 rounded-2xl border border-[#e9d8b5] bg-[#fffaf0] px-4 py-3 text-[11px] leading-5 text-[#6b542d]" role="status">
          O registo de pagamentos ainda não está configurado. Aplique a migração
          <code className="mx-1 rounded bg-white px-1.5 py-0.5">20261113000000_create_payment_orders.sql</code>
          e a migração de participantes
          <code className="mx-1 rounded bg-white px-1.5 py-0.5">20261113010000_add_attendee_edition_checkin.sql</code>
          no Supabase para começar a guardar transacções e presenças.
        </div>
      ) : (
        <div aria-label="Vista de pagamentos" className="mt-6 inline-flex rounded-full border border-[#e9e3df] bg-white p-1" role="tablist">
          {([["payments", "Pagamentos"], ["reconciliation", "Conciliação"], ["closing", "Fecho e relatórios"], ["expenses", "Despesas"]] as const).map(([id, label]) => (
            <button
              aria-selected={activeView === id}
              className={`rounded-full px-5 py-2 text-[11px] font-semibold transition ${activeView === id ? "bg-[#510f1d] text-white" : "text-[#716a69] hover:bg-[#f7f3f0]"}`}
              key={id}
              onClick={() => setView(id)}
              role="tab"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {activeView === "payments" ? (
        <>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <SimpleStat label="Total recebido" value={formatKz(paymentSummary.acceptedAmountKz)} note={paymentSummary.checkoutAcceptedKz !== null && paymentSummary.manualAcceptedKz !== null ? `Checkout ${formatKz(paymentSummary.checkoutAcceptedKz)} · Manual ${formatKz(paymentSummary.manualAcceptedKz)}` : `${paymentSummary.acceptedCount} pagamentos confirmados`} />
            <SimpleStat label="Por confirmar" value={formatKz(paymentSummary.pendingAmountKz)} note={`${paymentSummary.pendingCount} pagamentos pendentes`} />
            <SimpleStat label="Pagamentos falhados" value={String(paymentSummary.failedCount)} note="rejeitados, expirados ou cancelados" />
            <SimpleStat label="Reembolsos" value={formatKz(paymentSummary.refundedAmountKz)} note={`${paymentSummary.refundedCount} pagamentos reembolsados`} />
            <SimpleStat label="Taxa de sucesso" value={`${paymentSummary.successRate.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`} note={`ticket médio ${formatKz(paymentSummary.averageTicketKz)}`} />
          </div>
          <section className="mt-5 rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6">
            <SectionHeading
              title="Transacções recentes"
              subtitle={`Resumo de ${paymentSummary.totalCount} pagamentos · lista das ${payments.length} transacções mais recentes`}
            />
            <PaymentTable ebookSlugs={ebookSlugs} orders={payments} paymentsReady={paymentsReady} />
          </section>
        </>
      ) : activeView === "closing" ? (
        <FinancePanel finance={finance} onGoToExpenses={() => setView("expenses")} onGoToReconciliation={() => setView("reconciliation")} ready={financeReady} />
      ) : activeView === "expenses" ? (
        <ExpensesPanel finance={finance} ready={financeReady} />
      ) : (
        <>
          <ReconciliationPanel
            cashSummary={cashSummary}
            products={products}
            ready={reconciliationReady}
            withdrawals={withdrawals}
          />
          {reconciliationReady ? (
            <section className="mt-5 rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6">
              <SectionHeading
                title="Entradas a conciliar"
                subtitle="Os pagamentos do checkout confirmam-se na WiPay. Os registos manuais aparecem na lista e não têm conciliação."
              />
              <PaymentTable orders={acceptedPayments} paymentsReady={paymentsReady} showReconciliation />
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

type CommercialContact = {
  id: string;
  contact_type: "person" | "company";
  name: string;
  email: string | null;
  phone: string | null;
  company_id: string | null;
  owner_id?: string | null;
};

type CommercialStaff = {
  id: string;
  name: string;
};

type CommercialPayment = {
  reference: string;
  item_type?: "product" | "service";
  service_id?: string | null;
  status: KitadiOrder["status"];
  provider_status: string | null;
  reason: string | null;
  created_at: string;
  paid_at: string | null;
  amount_kz?: number;
  product_title?: string;
  variant_label?: string;
  customer_name?: string | null;
};

type CommercialOpportunity = {
  id: string;
  contact_id: string;
  title: string;
  product_slug: string | null;
  product_title: string | null;
  service_id: string | null;
  amount_kz: number | null;
  stage: "new_contact" | "in_conversation" | "proposal_sent" | "converted" | "lost";
  lost_reason?: string | null;
  source: string;
  payment_reference: string | null;
  payment_status: KitadiOrder["status"] | null;
  payment_reason: string | null;
  notes: string;
  follow_up_at: string | null;
  days_in_stage?: number | null;
  next_step?: string | null;
  created_at: string;
  converted_at: string | null;
  contact: CommercialContact;
  payment: CommercialPayment | null;
};

type CommercialHistory = {
  id: string;
  opportunity_id: string;
  event_type: string;
  from_stage: string | null;
  to_stage: string | null;
  payment_status: string | null;
  details: string;
  changed_by_email: string;
  created_at: string;
};

const commercialStages = [
  { id: "new_contact", label: "Novos contactos", tone: "plum" },
  { id: "in_conversation", label: "Em conversa", tone: "gold" },
  { id: "proposal_sent", label: "Proposta enviada", tone: "orange" },
  { id: "converted", label: "Convertido", tone: "green" },
  { id: "lost", label: "Perdido", tone: "gray" },
] as const;

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCommercialContact(value: unknown): value is CommercialContact {
  return isObjectRecord(value) &&
    typeof value.id === "string" &&
    (value.contact_type === "person" || value.contact_type === "company") &&
    typeof value.name === "string" &&
    (typeof value.email === "string" || value.email === null) &&
    (typeof value.phone === "string" || value.phone === null) &&
    (typeof value.company_id === "string" || value.company_id === null) &&
    (!("owner_id" in value) || typeof value.owner_id === "string" || value.owner_id === null);
}

function isCommercialStaff(value: unknown): value is CommercialStaff {
  return isObjectRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isCommercialOpportunity(value: unknown): value is CommercialOpportunity {
  const paymentStatuses = ["pending", "accepted", "rejected", "expired", "canceled", "refunded"];
  return isObjectRecord(value) &&
    typeof value.id === "string" &&
    typeof value.contact_id === "string" &&
    typeof value.title === "string" &&
    typeof value.stage === "string" &&
    commercialStages.some((stage) => stage.id === value.stage) &&
    typeof value.source === "string" &&
    (typeof value.service_id === "string" || value.service_id === null) &&
    (typeof value.amount_kz === "number" || value.amount_kz === null) &&
    (typeof value.payment_reference === "string" || value.payment_reference === null) &&
    (typeof value.payment_status === "string" && paymentStatuses.includes(value.payment_status) || value.payment_status === null) &&
    typeof value.notes === "string" &&
    typeof value.created_at === "string" &&
    isCommercialContact(value.contact) &&
    (isObjectRecord(value.payment) || value.payment === null);
}

async function loadCommercialList(signal?: AbortSignal) {
  const response = await fetch("/api/backoffice/commercial", { cache: "no-store", signal });
  const result: unknown = await response.json();
  if (!response.ok) {
    throw new BackofficeRequestError(messageFromApiBody(result, "Não foi possível carregar o funil comercial."), response.status);
  }
  if (
    !isObjectRecord(result) ||
    !Array.isArray(result.opportunities) ||
    !result.opportunities.every(isCommercialOpportunity) ||
    !Array.isArray(result.contacts) ||
    !result.contacts.every(isCommercialContact)
  ) {
    throw new BackofficeRequestError("O serviço comercial devolveu dados inválidos.", response.status);
  }
  const staff = Array.isArray(result.staff) ? result.staff.filter(isCommercialStaff) : [];
  const currentUserId = typeof result.currentUserId === "string" ? result.currentUserId : "";
  return { opportunities: result.opportunities, contacts: result.contacts, staff, currentUserId };
}

function isCommercialHistory(item: unknown): item is CommercialHistory {
  return isObjectRecord(item) &&
    typeof item.id === "string" &&
    typeof item.opportunity_id === "string" &&
    typeof item.event_type === "string" &&
    typeof item.details === "string" &&
    typeof item.created_at === "string" &&
    typeof item.changed_by_email === "string";
}

async function loadCommercialDetail(id: string, signal?: AbortSignal) {
  const response = await fetch(`/api/backoffice/commercial/${id}`, { cache: "no-store", signal });
  const result: unknown = await response.json();
  if (
    !response.ok ||
    !isObjectRecord(result) ||
    !Array.isArray(result.history) ||
    !Array.isArray(result.opportunities) ||
    !result.opportunities.every(isCommercialOpportunity)
  ) {
    throw new BackofficeRequestError(messageFromApiBody(result, "Não foi possível carregar o histórico desta oportunidade."), response.status);
  }
  return {
    opportunities: result.opportunities,
    history: result.history.filter(isCommercialHistory),
  };
}

function Commercial({ products, focusId = null, focusNonce = 0 }: { products: DashboardProduct[]; focusId?: string | null; focusNonce?: number }) {
  const queryClient = useQueryClient();
  const [opportunities, setOpportunities] = useState<CommercialOpportunity[]>([]);
  const [contacts, setContacts] = useState<CommercialContact[]>([]);
  const [staff, setStaff] = useState<CommercialStaff[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    if (focusId) setSelectedId(focusId);
  }, [focusId, focusNonce]);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const commercialQuery = useQuery({
    queryKey: backofficeKeys.commercial,
    queryFn: ({ signal }) => loadCommercialList(signal),
    staleTime: queryStaleTime.operational,
    refetchInterval: 30_000,
  });
  const [draggedCard, setDraggedCard] = useState<{
    opportunityId: string;
    contactId: string;
    stage: CommercialOpportunity["stage"];
  } | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CommercialOpportunity["stage"] | null>(null);
  const lastCardDragAt = useRef(0);
  const completingFollowUp = useRef(new Set<string>());
  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [onlyFollowUp, setOnlyFollowUp] = useState(false);
  const [showLost, setShowLost] = useState(false);
  const [stageChangePrompt, setStageChangePrompt] = useState<{
    opportunityId: string;
    contactId: string;
    fromStage: CommercialOpportunity["stage"];
    toStage: CommercialOpportunity["stage"];
  } | null>(null);

  function reloadCommercial() {
    void queryClient.invalidateQueries({ queryKey: backofficeKeys.commercial });
    void invalidateBackoffice("command", "notifications");
  }

  useEffect(() => {
    if (!commercialQuery.data) return;
    setOpportunities(commercialQuery.data.opportunities);
    setContacts(commercialQuery.data.contacts);
    setStaff(commercialQuery.data.staff);
    setCurrentUserId(commercialQuery.data.currentUserId);
    setError("");
    setLoading(false);
  }, [commercialQuery.data]);

  useEffect(() => {
    if (!commercialQuery.error) return;
    setError(commercialQuery.error instanceof Error ? commercialQuery.error.message : "Não foi possível carregar o funil comercial.");
    setLoading(false);
  }, [commercialQuery.error]);

  const isOpen = (item: CommercialOpportunity) => item.stage !== "converted" && item.stage !== "lost";
  const openCount = opportunities.filter(isOpen).length;
  const convertedCount = opportunities.filter((item) => item.stage === "converted").length;
  const lostCount = opportunities.filter((item) => item.stage === "lost").length;
  const potentialAmount = sumKzAmounts(
    opportunities.filter(isOpen).map((item) => item.amount_kz ?? 0),
  );
  const dueFollowUps = opportunities
    .filter((item) => followUpState(item) !== null)
    .sort((a, b) => Date.parse(a.follow_up_at ?? "") - Date.parse(b.follow_up_at ?? ""));
  const productOptions = [
    ...new Map(
      opportunities
        .filter((item) => item.product_slug)
        .map((item) => [item.product_slug as string, item.product_title || item.product_slug as string]),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], "pt"));
  const filtersActive = Boolean(search.trim() || productFilter || sourceFilter || onlyFollowUp);
  const visibleOpportunities = opportunities.filter((item) => {
    if (productFilter && item.product_slug !== productFilter) return false;
    if (sourceFilter && item.source !== sourceFilter) return false;
    if (onlyFollowUp && !item.follow_up_at) return false;
    return matchesCommercialSearch(
      item,
      contacts.find((contact) => contact.id === item.contact.company_id)?.name ?? "",
      search,
    );
  });
  const visibleStages = commercialStages.filter((stage) => showLost || stage.id !== "lost");
  const selectedOpportunity = opportunities.find((item) => item.id === selectedId) ?? null;
  const selectedContactOpportunities = selectedOpportunity
    ? opportunities.filter((item) => item.contact_id === selectedOpportunity.contact_id)
    : [];

  async function closeFollowUp(
    item: CommercialOpportunity,
    stage: CommercialOpportunity["stage"],
    lostReason = "",
  ) {
    const response = await fetch(`/api/backoffice/commercial/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId: item.contact_id,
        fromStage: stage,
        toStage: stage,
        stageChangeReason: "",
        editOpportunityId: item.id,
        notes: item.notes ?? "",
        followUpAt: null,
        lostReason: stage === "lost" ? lostReason : "",
      }),
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      throw new Error(messageFromApiBody(result, "Não foi possível concluir o seguimento."));
    }
  }

  async function updateOpportunity(updated: CommercialOpportunity) {
    setOpportunities((current) =>
      current.map((item) => item.id === updated.id ? updated : item),
    );
    reloadCommercial();
  }

  async function completeFollowUp(item: CommercialOpportunity) {
    if (!followUpState(item) || completingFollowUp.current.has(item.id)) return;
    completingFollowUp.current.add(item.id);
    setError("");
    try {
      await closeFollowUp(item, item.stage);
      setOpportunities((current) =>
        current.map((entry) => entry.id === item.id ? { ...entry, follow_up_at: null } : entry),
      );
      reloadCommercial();
    } catch (completeError) {
      setError(completeError instanceof Error ? completeError.message : "Não foi possível concluir o seguimento.");
    } finally {
      completingFollowUp.current.delete(item.id);
    }
  }

  async function moveCardToStage(
    opportunityId: string,
    contactId: string,
    fromStage: CommercialOpportunity["stage"],
    toStage: CommercialOpportunity["stage"],
    stageChangeReason = "",
  ) {
    if (fromStage === toStage) return;
    const opportunity = opportunities.find((item) => item.id === opportunityId && item.stage === fromStage);
    if (!opportunity) {
      setError("Não foi possível encontrar esta oportunidade. Actualize o funil.");
      return;
    }

    setError("");
    try {
      const response = await fetch(`/api/backoffice/commercial/${opportunity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId,
          fromStage,
          toStage,
          stageChangeReason,
          editOpportunityId: opportunity.id,
          notes: opportunity.notes ?? "",
          followUpAt: followUpState(opportunity) ? null : opportunity.follow_up_at ? new Date(opportunity.follow_up_at).toISOString() : null,
          lostReason: toStage === "lost" ? stageChangeReason.trim() : "",
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível mover o cartão."));
      }
      setOpportunities((current) =>
        current.map((item) => {
          if (item.id !== opportunity.id) return item;
          return {
            ...item,
            stage: toStage,
            follow_up_at: followUpState(item) ? null : item.follow_up_at,
            lost_reason: toStage === "lost" ? stageChangeReason.trim() : null,
            converted_at: toStage === "converted" ? item.converted_at ?? new Date().toISOString() : item.converted_at,
          };
        }),
      );
      reloadCommercial();
    } catch (moveError) {
      setError(moveError instanceof Error ? moveError.message : "Não foi possível mover o cartão.");
    }
  }

  function handleCardDrop(event: DragEvent<HTMLElement>, toStage: CommercialOpportunity["stage"]) {
    event.preventDefault();
    setDragOverStage(null);
    const drag = draggedCard;
    setDraggedCard(null);
    if (!drag) return;
    setStageChangePrompt({
      opportunityId: drag.opportunityId,
      contactId: drag.contactId,
      fromStage: drag.stage,
      toStage,
    });
  }

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <PageIntro eyebrow="Relacionamento" title="Funil comercial" description="Acompanhe contactos manuais e oportunidades criadas a partir de inscrições no checkout." />
        <div className="flex gap-3">
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#510f1d] px-5 text-[12px] font-semibold text-white transition-colors hover:bg-[#762838]"
            onClick={() => setImportOpen(true)}
            type="button"
          >
            📥 Importar do Excel
          </button>
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#510f1d] px-5 text-[12px] font-semibold text-white transition-colors hover:bg-[#762838]"
            onClick={() => setCreateOpen(true)}
            type="button"
          >
            + Novo contacto
          </button>
        </div>
      </div>
      <div className="mb-5 mt-5 flex flex-wrap gap-2">
        {[
          [String(openCount), "oportunidades abertas"],
          [String(convertedCount), "convertidas"],
          [formatKz(potentialAmount), "valor potencial em aberto"],
          ...(lostCount ? [[String(lostCount), "perdidas"]] : []),
        ].map(([value, label]) => (
          <span className="rounded-xl border border-[#ece6e2] bg-white px-4 py-2.5 text-[11px] text-[#776e6a]" key={label}>
            <strong className="mr-1.5 text-[#352d2e]">{value}</strong>{label}
          </span>
        ))}
      </div>
      <CommercialReportExport />
      {dueFollowUps.length ? (
        <section className="mb-5 rounded-2xl border border-[#ecd9ae] bg-[#fffaf0] p-4" aria-label="Seguimentos de hoje e atrasados">
          <h3 className="text-[12px] font-bold text-[#6b542d]">
            Para contactar hoje · {dueFollowUps.length}
          </h3>
          <ul className="mt-3 grid gap-2 lg:grid-cols-2">
            {dueFollowUps.slice(0, 6).map((item) => {
              const overdue = followUpState(item) === "overdue";
              const ownerName = staff.find((person) => person.id === item.contact.owner_id)?.name ?? "Sem comercial";
              return (
                <li className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2" key={item.id}>
                  <button className="min-w-0 text-left" onClick={() => setSelectedId(item.id)} type="button">
                    <span className="block truncate text-[10px] font-semibold text-[#8c6a2c]">Responsável · {ownerName}</span>
                    <span className="block truncate text-[11px] font-bold text-[#3d3435]">{commercialPersonName(item)}</span>
                    <span className={`block truncate text-[10px] ${overdue ? "font-semibold text-red-700" : "text-[#8c6a2c]"}`}>
                      {overdue ? "Atrasado · " : "Hoje · "}{formatPaymentDate(item.follow_up_at ?? item.created_at)}
                      {item.product_title ? ` · ${item.product_title}` : ""}
                    </span>
                  </button>
                  <ContactActions compact contact={item.contact} onAction={() => { void completeFollowUp(item); }} />
                </li>
              );
            })}
          </ul>
          {dueFollowUps.length > 6 ? (
            <p className="mt-2 text-[10px] text-[#8c6a2c]">+ {dueFollowUps.length - 6} seguimentos. Use “Só com seguimento” para ver todos.</p>
          ) : null}
        </section>
      ) : null}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          aria-label="Pesquisar contactos"
          className="h-10 min-w-[220px] flex-1 rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]"
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Pesquisar nome, email, telefone ou empresa"
          type="search"
          value={search}
        />
        <select aria-label="Filtrar por produto" className="h-10 rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" onChange={(event) => setProductFilter(event.target.value)} value={productFilter}>
          <option value="">Todos os produtos</option>
          {productOptions.map(([slug, title]) => <option key={slug} value={slug}>{title}</option>)}
        </select>
        <select aria-label="Filtrar por origem" className="h-10 rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" onChange={(event) => setSourceFilter(event.target.value)} value={sourceFilter}>
          <option value="">Todas as origens</option>
          <option value="checkout">Checkout do site</option>
          <option value="manual">Manual</option>
        </select>
        <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#e7e1df] bg-white px-3 text-[11px] font-semibold text-[#514849]">
          <input checked={onlyFollowUp} onChange={(event) => setOnlyFollowUp(event.target.checked)} type="checkbox" />
          Só com seguimento
        </label>
        <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#e7e1df] bg-white px-3 text-[11px] font-semibold text-[#514849]">
          <input checked={showLost} onChange={(event) => setShowLost(event.target.checked)} type="checkbox" />
          Mostrar perdidos{lostCount ? ` (${lostCount})` : ""}
        </label>
        {filtersActive ? (
          <button
            className="h-10 rounded-xl px-3 text-[11px] font-bold text-[#762838] underline"
            onClick={() => {
              setSearch("");
              setProductFilter("");
              setSourceFilter("");
              setOnlyFollowUp(false);
            }}
            type="button"
          >
            Limpar filtros
          </button>
        ) : null}
      </div>
      <p className="mb-4 text-[10px] text-[#938783]">
        Arraste um cartão para mudar de etapa. Antes de confirmar, explique o motivo; ficará guardado no histórico e no relatório.
      </p>
      {error ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e9d8b5] bg-[#fffaf0] px-4 py-3 text-[11px] leading-5 text-[#6b542d]" role="alert">
          <span>{error}</span>
          <button className="font-bold underline" onClick={() => reloadCommercial()} type="button">Tentar novamente</button>
        </div>
      ) : null}
      <div className={`grid gap-4 ${showLost ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        {visibleStages.map((stage) => {
          const cards = groupCommercialCards(visibleOpportunities, stage.id);
          const amount = sumKzAmounts(cards.flatMap((card) =>
            card.opportunities.map((item) => item.amount_kz ?? 0),
          ));
          return (
            <section
              className={`min-w-0 rounded-[20px] border p-3 transition-colors ${
                dragOverStage === stage.id
                  ? "border-[#bd9250] bg-[#f7efe0]"
                  : "border-[#eee9e6] bg-[#f1eeec]"
              }`}
              key={stage.id}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDragOverStage(null);
                }
              }}
              onDragOver={(event) => {
                if (!draggedCard || draggedCard.stage === stage.id) return;
                event.preventDefault();
                setDragOverStage(stage.id);
              }}
              onDrop={(event) => handleCardDrop(event, stage.id)}
            >
              <div className="flex items-center gap-2 px-1 pb-3 pt-1">
                <span className={`size-2 rounded-full ${toneDot(stage.tone)}`} />
                <h3 className="text-[12px] font-bold text-[#393132]">{stage.label}</h3>
                <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#857b77]">{cards.length}</span>
              </div>
              <p className="mb-3 px-1 text-[10px] text-[#968c88]">
                {stage.id === "converted" ? "Valor convertido" : stage.id === "lost" ? "Valor perdido" : "Valor potencial"} · {formatKz(amount)}
              </p>
              <StageCardList>
                {cards.map((card) => {
                  const item = card.opportunities[0];
                  const stageItem = card.opportunities.find((entry) => entry.next_step) ?? item;
                  const cardAmount = sumKzAmounts(card.opportunities.map((current) => current.amount_kz ?? 0));
                  return (
                  <button
                    aria-label={`${commercialPersonName(item)}, arrastar para outra etapa ou abrir detalhes`}
                    className={`block w-full rounded-[15px] border border-[#ebe5e2] bg-white p-3.5 text-left shadow-[0_3px_10px_rgba(47,32,28,0.025)] transition hover:border-[#cda45c] hover:shadow-sm ${
                      draggedCard?.opportunityId === item.id ? "opacity-50" : ""
                    }`}
                    draggable
                    key={item.id}
                    onDragEnd={() => {
                      lastCardDragAt.current = Date.now();
                      setDraggedCard(null);
                      setDragOverStage(null);
                    }}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", item.id);
                      setDraggedCard({ opportunityId: item.id, contactId: card.contact.id, stage: stage.id });
                    }}
                    onClick={(event) => {
                      if (Date.now() - lastCardDragAt.current < 500) {
                        event.preventDefault();
                        return;
                      }
                      setSelectedId(item.id);
                    }}
                    type="button"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${toneAvatar(stage.tone)}`}>
                        {initials(commercialPersonName(item))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-bold text-[#3d3435]">{commercialPersonName(item)}</span>
                        <span className="mt-0.5 block truncate text-[10px] text-[#998f8b]">
                          {card.contact.contact_type === "company" ? "Empresa" : item.product_title || item.title}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] font-semibold text-[#8c6a2c]">
                          {staff.find((person) => person.id === card.contact.owner_id)?.name ?? "Sem comercial"}
                        </span>
                      </span>
                    </span>
                    {card.contact.company_id ? (
                      <span className="mt-2 block truncate text-[9px] text-[#928783]">
                        {contacts.find((contact) => contact.id === card.contact.company_id)?.name ?? "Associado a uma empresa"}
                      </span>
                    ) : null}
                    {stage.id === "lost" && item.lost_reason ? (
                      <span className="mt-2 block truncate text-[9px] text-[#928783]">Motivo: {item.lost_reason}</span>
                    ) : null}
                    {typeof stageItem.days_in_stage === "number" ? (
                      <span className="mt-2 block text-[9px] text-[#84756e]">
                        {stageItem.days_in_stage === 0 ? "Entrou hoje nesta etapa" : `Há ${stageItem.days_in_stage} ${stageItem.days_in_stage === 1 ? "dia" : "dias"} nesta etapa`}
                      </span>
                    ) : null}
                    {stageItem.next_step ? (
                      <span className="mt-2 block text-[9px] font-semibold leading-4 text-[#8c6a2c]">{stageItem.next_step}</span>
                    ) : null}
                    {(() => {
                      const state = card.opportunities.some((entry) => followUpState(entry) === "overdue")
                        ? "overdue"
                        : card.opportunities.some((entry) => followUpState(entry) === "today") ? "today" : null;
                      return state ? (
                        <span className={`mt-2 inline-block rounded-md px-1.5 py-0.5 text-[9px] font-bold ${state === "overdue" ? "bg-red-50 text-red-700" : "bg-[#f8f0df] text-[#8c6a2c]"}`}>
                          {state === "overdue" ? "Seguimento atrasado" : "Contactar hoje"}
                        </span>
                      ) : null;
                    })()}
                    <span className="mt-3 flex items-center justify-between gap-2 border-t border-[#f2eeec] pt-2.5">
                      <span className="truncate text-[9px] text-[#a39995]">
                        {card.opportunities.some((entry) => entry.payment_status === "pending")
                          ? "Tem pagamento pendente"
                          : item.payment_status
                            ? paymentStatusForCommercial(item.payment_status, item.created_at)
                            : item.source === "checkout" ? "Checkout iniciado" : "Registo manual"}
                      </span>
                      <span className="shrink-0 text-[10px] font-bold text-[#62514c]">
                        {cardAmount === 0 && card.opportunities.every((entry) => entry.amount_kz === null)
                          ? "Valor por definir"
                          : formatKz(cardAmount)}
                      </span>
                    </span>
                  </button>
                  );
                })}
                {cards.length === 0 && !loading ? (
                  <p className="rounded-xl border border-dashed border-[#d6cbc6] px-3 py-4 text-center text-[10px] text-[#938783]">{filtersActive ? "Nenhum resultado nesta etapa." : "Sem oportunidades nesta etapa."}</p>
                ) : null}
              </StageCardList>
            </section>
          );
        })}
      </div>
      {loading ? <p className="mt-4 text-[11px] text-[#938783]">A carregar oportunidades…</p> : null}
      {createOpen ? (
        <CommercialCreateModal
          currentUserId={currentUserId}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            reloadCommercial();
          }}
          products={products}
          staff={staff}
        />
      ) : null}
      {stageChangePrompt ? (
        <StageChangeReasonModal
          fromStage={stageChangePrompt.fromStage}
          toStage={stageChangePrompt.toStage}
          onCancel={() => setStageChangePrompt(null)}
          onConfirm={(reason) => {
            const prompt = stageChangePrompt;
            setStageChangePrompt(null);
            void moveCardToStage(prompt.opportunityId, prompt.contactId, prompt.fromStage, prompt.toStage, reason);
          }}
        />
      ) : null}
      {selectedOpportunity ? (
        <CommercialDetailsModal
          contacts={contacts}
          onClose={() => setSelectedId(null)}
          onContactAction={() => { void completeFollowUp(selectedOpportunity); }}
          onSaved={updateOpportunity}
          opportunity={selectedOpportunity}
          contactOpportunities={selectedContactOpportunities}
          products={products}
          staff={staff}
        />
      ) : null}
      {importOpen ? (
        <ImportContactsModal
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          onSuccess={(count) => {
            reloadCommercial();
          }}
        />
      ) : null}
    </>
  );
}

// Mostra no máximo 7 cartões; a partir daí a coluna faz scroll.
function StageCardList({ children }: { children: ReactNode }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<number>();

  useLayoutEffect(() => {
    const items = Array.from(listRef.current?.children ?? []) as HTMLElement[];
    if (items.length <= 7) {
      setMaxHeight(undefined);
      return;
    }
    setMaxHeight(items[6].offsetTop + items[6].offsetHeight - items[0].offsetTop);
  });

  return (
    <div
      className="relative -mx-1 space-y-3 overflow-y-auto px-1 pb-1 pt-1"
      ref={listRef}
      style={maxHeight ? { maxHeight: maxHeight + 8 } : undefined}
    >
      {children}
    </div>
  );
}

function commercialPersonName(opportunity: CommercialOpportunity) {
  const registered = opportunity.payment?.customer_name?.trim();
  return registered || opportunity.contact.name;
}

function groupCommercialCards(
  opportunities: CommercialOpportunity[],
  stage: CommercialOpportunity["stage"],
) {
  return opportunities
    .filter((opportunity) => opportunity.stage === stage)
    .map((opportunity) => ({
      contact: opportunity.contact,
      opportunities: [opportunity],
    }));
}

function followUpState(opportunity: CommercialOpportunity): "overdue" | "today" | null {
  if (!opportunity.follow_up_at || opportunity.stage === "converted" || opportunity.stage === "lost") {
    return null;
  }
  const due = new Date(opportunity.follow_up_at).getTime();
  if (Number.isNaN(due)) return null;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(due);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda" }).format(new Date());
  if (day < today) return "overdue";
  return day === today ? "today" : null;
}

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function matchesCommercialSearch(
  opportunity: CommercialOpportunity,
  companyName: string,
  term: string,
) {
  const query = normalizeSearch(term);
  if (!query) return true;
  const { contact } = opportunity;
  const text = normalizeSearch(
    [commercialPersonName(opportunity), contact.name, contact.email, companyName, opportunity.title, opportunity.product_title]
      .filter(Boolean)
      .join(" "),
  );
  if (text.includes(query)) return true;
  const queryDigits = query.replace(/\D/g, "");
  return queryDigits.length >= 3 && (contact.phone ?? "").replace(/\D/g, "").includes(queryDigits);
}

// Números angolanos têm 9 dígitos; o indicativo é acrescentado se faltar.
function phoneWithCountryCode(phone: string | null) {
  if (!phone) return "";
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  return digits.length === 9 ? `244${digits}` : digits;
}

function ContactActions({
  contact,
  compact = false,
  onAction,
}: {
  contact: CommercialContact;
  compact?: boolean;
  onAction?: () => void;
}) {
  const phone = phoneWithCountryCode(contact.phone);
  const actions = [
    phone.length >= 9
      ? { label: "WhatsApp", href: `https://wa.me/${phone}`, external: true }
      : null,
    phone.length >= 9 ? { label: "Ligar", href: `tel:+${phone}`, external: false } : null,
    contact.email ? { label: "Email", href: `mailto:${contact.email}`, external: false } : null,
  ].filter((action) => action !== null);
  if (!actions.length) return null;
  return (
    <span className="flex shrink-0 flex-wrap gap-1.5">
      {actions.map((action) => (
        <a
          aria-label={`${action.label} — ${contact.name}`}
          className={`rounded-full border border-[#e2d6d0] bg-white font-semibold text-[#510f1d] transition-colors hover:bg-[#f7efe9] ${compact ? "px-2.5 py-1 text-[10px]" : "px-3.5 py-2 text-[11px]"}`}
          href={action.href}
          key={action.label}
          onClick={() => onAction?.()}
          {...(action.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {action.label}
        </a>
      ))}
    </span>
  );
}

function StageChangeReasonModal({
  fromStage,
  toStage,
  onCancel,
  onConfirm,
}: {
  fromStage: CommercialOpportunity["stage"];
  toStage: CommercialOpportunity["stage"];
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const fromLabel = commercialStages.find((stage) => stage.id === fromStage)?.label ?? fromStage;
  const toLabel = commercialStages.find((stage) => stage.id === toStage)?.label ?? toStage;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#211d1e]/45 p-4">
      <form
        aria-labelledby="commercial-stage-reason-title"
        aria-modal="true"
        className="w-full max-w-[460px] rounded-[24px] bg-white p-6 shadow-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim()) onConfirm(reason.trim());
        }}
        role="dialog"
      >
        <h2 className="text-[18px] font-bold text-[#302829]" id="commercial-stage-reason-title">Registar mudança de etapa</h2>
        <p className="mt-1 text-[12px] text-[#827976]">
          A oportunidade vai passar de <strong>{fromLabel}</strong> para <strong>{toLabel}</strong>.
          Explique o motivo para que fique no histórico comercial.
        </p>
        <textarea
          autoFocus
          className="mt-4 min-h-24 w-full rounded-xl border border-[#e7e1df] px-3 py-2 text-[12px]"
          maxLength={300}
          onChange={(event) => setReason(event.target.value)}
          placeholder={toStage === "lost"
            ? "Ex.: O cliente adiou a decisão por falta de orçamento."
            : "Ex.: O cliente confirmou interesse e pediu uma proposta."}
          required
          value={reason}
        />
        <div className="mt-5 flex justify-end gap-2">
          <button className="rounded-full border border-[#e7e1df] px-4 py-2.5 text-[11px] font-semibold text-[#716a69]" onClick={onCancel} type="button">Cancelar</button>
          <button className="rounded-full bg-[#510f1d] px-5 py-2.5 text-[11px] font-semibold text-white disabled:opacity-60" disabled={!reason.trim()} type="submit">Confirmar mudança</button>
        </div>
      </form>
    </div>
  );
}

function paymentStatusForCommercial(status: KitadiOrder["status"], createdAt: string) {
  if (status === "pending") {
    const pendingFor24Hours = Date.now() - new Date(createdAt).getTime() >= 24 * 60 * 60 * 1000;
    return pendingFor24Hours ? "Não concluído · +24 h" : "Aguarda pagamento";
  }
  const labels: Record<KitadiOrder["status"], string> = {
    pending: "Aguarda pagamento",
    accepted: "Pagamento confirmado",
    rejected: "Pagamento rejeitado",
    expired: "Pagamento expirado",
    canceled: "Pagamento cancelado",
    refunded: "Pagamento reembolsado",
  };
  return labels[status];
}

function CommercialCreateModal({
  products,
  staff,
  currentUserId,
  onClose,
  onCreated,
}: {
  products: DashboardProduct[];
  staff: CommercialStaff[];
  currentUserId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [contactType, setContactType] = useState<"person" | "company">("person");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const form = new FormData(event.currentTarget);
    const selectedProduct = products.find((product) => product.slug === form.get("productSlug"));
    const amountValue = String(form.get("amountKz") ?? "").trim();
    const amountMinorUnits = amountValue ? parseKzMinorUnits(amountValue) : null;
    if (amountValue && amountMinorUnits === null) {
      setSaving(false);
      setError("Indique um valor válido em Kz, com até duas casas decimais.");
      return;
    }
    const amountKz = amountMinorUnits === null ? null : minorUnitsToKz(amountMinorUnits);
    const followUpValue = String(form.get("followUpAt") ?? "");
    const followUpAt = followUpValue ? localInputToIso(followUpValue) : null;
    if (followUpValue && !followUpAt) {
      setSaving(false);
      setError("Escolha o dia e a hora no calendário.");
      return;
    }

    try {
      const response = await fetch("/api/backoffice/commercial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact: {
            contactType: form.get("contactType"),
            name: form.get("name"),
            email: form.get("email"),
            phone: form.get("phone"),
            companyName: form.get("companyName"),
            ownerId: form.get("ownerId") || null,
          },
          opportunity: {
            title: form.get("title"),
            productSlug: selectedProduct?.slug ?? null,
            productTitle: selectedProduct?.title ?? null,
            amountKz,
            notes: form.get("notes"),
            followUpAt,
          },
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível registar o contacto. Verifique os dados e tente novamente."));
      }
      onCreated();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Não foi possível registar o contacto.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#211d1e]/45 p-4">
      <section aria-labelledby="commercial-create-title" aria-modal="true" className="my-auto w-full max-w-[700px] rounded-[24px] bg-white p-5 shadow-2xl sm:p-7" role="dialog">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">Funil comercial</p>
            <h2 className="mt-1 text-[20px] font-bold text-[#302829]" id="commercial-create-title">Novo contacto</h2>
            <p className="mt-1 text-[12px] text-[#827976]">Regista uma pessoa ou empresa e cria uma oportunidade em Novos contactos.</p>
          </div>
          <button aria-label="Fechar" className="rounded-full px-3 py-1 text-[20px] text-[#857b77] hover:bg-[#f5f2f1]" onClick={onClose} type="button">×</button>
        </div>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-[11px] font-semibold text-[#514849]">
              Tipo de contacto
              <select className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" name="contactType" onChange={(event) => setContactType(event.target.value as "person" | "company")} value={contactType}>
                <option value="person">Pessoa</option>
                <option value="company">Empresa</option>
              </select>
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Nome / empresa
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={160} name="name" required />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Email (opcional)
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={254} name="email" type="email" />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Telefone (opcional)
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={24} name="phone" type="tel" />
            </label>
            {contactType === "person" ? (
              <label className="text-[11px] font-semibold text-[#514849]">
                Empresa associada (opcional)
                <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={160} name="companyName" placeholder="O nome existente será reutilizado" />
              </label>
            ) : <div />}
            <label className="text-[11px] font-semibold text-[#514849]">
              Comercial responsável
              <select className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" defaultValue={staff.some((person) => person.id === currentUserId) ? currentUserId : ""} name="ownerId">
                <option value="">Sem comercial</option>
                {staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Produto / serviço
              <select className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" defaultValue="" name="productSlug">
                <option value="">Sem produto definido</option>
                {products.map((product) => <option key={product.slug} value={product.slug}>{product.title}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-[#514849] sm:col-span-2">
              Descrição da oportunidade
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={180} name="title" placeholder="Ex.: Interesse em formação para a equipa" required />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Valor potencial (Kz)
              <MoneyInput className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" min="0" name="amountKz" />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Próximo contacto
              <DateField className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" mode="datetime" name="followUpAt" />
            </label>
            <label className="text-[11px] font-semibold text-[#514849] sm:col-span-2">
              Notas
              <textarea className="mt-1.5 min-h-20 w-full rounded-xl border border-[#e7e1df] px-3 py-2 text-[12px]" maxLength={2000} name="notes" />
            </label>
          </div>
          {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-800" role="alert">{error}</p> : null}
          <div className="flex justify-end gap-2 border-t border-[#f0ecea] pt-4">
            <button className="rounded-full border border-[#e7e1df] px-4 py-2.5 text-[11px] font-semibold text-[#716a69]" onClick={onClose} type="button">Cancelar</button>
            <button className="rounded-full bg-[#510f1d] px-5 py-2.5 text-[11px] font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">{saving ? "A guardar…" : "Criar contacto"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CommercialDetailsModal({
  opportunity,
  contactOpportunities,
  contacts,
  products,
  staff,
  onClose,
  onContactAction,
  onSaved,
}: {
  opportunity: CommercialOpportunity;
  contactOpportunities: CommercialOpportunity[];
  contacts: CommercialContact[];
  products: DashboardProduct[];
  staff: CommercialStaff[];
  onClose: () => void;
  onContactAction: () => void;
  onSaved: (opportunity: CommercialOpportunity) => void;
}) {
  const [stage, setStage] = useState(opportunity.stage);
  const [notes, setNotes] = useState(opportunity.notes);
  const [stageChangeReason, setStageChangeReason] = useState("");
  const [followUpAt, setFollowUpAt] = useState(
    opportunity.follow_up_at ? toLocalDateTime(opportunity.follow_up_at) : "",
  );
  const [lostReason, setLostReason] = useState(opportunity.lost_reason ?? "");
  const [ownerId, setOwnerId] = useState(opportunity.contact.owner_id ?? "");
  const canEditOffer = opportunity.source === "manual" && !opportunity.payment_reference;
  const [productSlug, setProductSlug] = useState(opportunity.product_slug ?? "");
  const [amountKz, setAmountKz] = useState(() => {
    if (opportunity.amount_kz === null) return "";
    const minorUnits = parseKzMinorUnits(opportunity.amount_kz);
    return minorUnits === null ? String(opportunity.amount_kz) : formatKzInput(minorUnits);
  });
  const [history, setHistory] = useState<CommercialHistory[]>([]);
  const [detailOpportunities, setDetailOpportunities] = useState(contactOpportunities);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [blockOpen, setBlockOpen] = useState(false);
  const [registerPaymentOpen, setRegisterPaymentOpen] = useState(false);
  const queryClient = useQueryClient();
  const detailQuery = useQuery({
    queryKey: backofficeKeys.commercialDetail(opportunity.id),
    queryFn: ({ signal }) => loadCommercialDetail(opportunity.id, signal),
    staleTime: queryStaleTime.operational,
  });
  const company = opportunity.contact.company_id
    ? contacts.find((contact) => contact.id === opportunity.contact.company_id)
    : null;
  const stageChanged = stage !== opportunity.stage;
  const canRegisterPayment = opportunity.source === "manual" && !opportunity.payment_reference;

  useEffect(() => {
    if (opportunity.payment_status === "accepted") setStage("converted");
  }, [opportunity.payment_status]);

  useEffect(() => {
    if (!detailQuery.data) return;
    setDetailOpportunities(detailQuery.data.opportunities);
    setHistory(detailQuery.data.history);
    setLoadingHistory(false);
  }, [detailQuery.data]);

  useEffect(() => {
    if (!detailQuery.error) return;
    setError(detailQuery.error instanceof Error ? detailQuery.error.message : "Erro ao carregar histórico.");
    setLoadingHistory(false);
  }, [detailQuery.error]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stageChanged && !stageChangeReason.trim()) {
      setError("Explique o motivo da mudança de etapa.");
      return;
    }
    if (stage === "lost" && !stageChanged && !lostReason.trim()) {
      setError("Indique o motivo da perda.");
      return;
    }
    const followUpIso = followUpAt ? localInputToIso(followUpAt) : null;
    if (followUpAt && !followUpIso) {
      setError("Escolha o dia e a hora no calendário.");
      return;
    }
    const nextFollowUp = followUpAfterStageChange(
      opportunity.follow_up_at,
      followUpIso,
      stageChanged,
      followUpState(opportunity) !== null,
    );
    const amountValue = amountKz.trim();
    const amountMinorUnits = amountValue ? parseKzMinorUnits(amountValue) : null;
    const parsedAmount = amountMinorUnits === null ? null : minorUnitsToKz(amountMinorUnits);
    if (
      canEditOffer &&
      (amountValue !== "" && (amountMinorUnits === null || amountMinorUnits < 0 || amountMinorUnits > 200_000_000_000))
    ) {
      setError("Indique um valor válido em Kz, com até dois cêntimos, ou deixe o campo vazio.");
      return;
    }
    const selectedProduct = products.find((product) => product.slug === productSlug);
    const nextProductTitle = selectedProduct?.title
      ?? (productSlug && productSlug === opportunity.product_slug ? opportunity.product_title : null);
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/backoffice/commercial/${opportunity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: opportunity.contact_id,
          fromStage: opportunity.stage,
          toStage: stage,
          stageChangeReason: stageChanged ? stageChangeReason.trim() : "",
          editOpportunityId: opportunity.id,
          notes,
          followUpAt: nextFollowUp,
          ownerId: ownerId || null,
          lostReason: stage === "lost"
            ? stageChanged ? stageChangeReason.trim() : lostReason.trim()
            : "",
          ...(canEditOffer ? {
            productSlug: productSlug || null,
            amountKz: parsedAmount,
          } : {}),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível guardar as alterações desta oportunidade."));
      }
      if (!nextFollowUp) setFollowUpAt("");
      onSaved({
        ...opportunity,
        stage,
        lost_reason: stage === "lost" ? lostReason.trim() : null,
        notes,
        follow_up_at: nextFollowUp,
        ...(canEditOffer ? {
          product_slug: productSlug || null,
          product_title: nextProductTitle,
          amount_kz: parsedAmount,
        } : {}),
        contact: { ...opportunity.contact, owner_id: ownerId || null },
        converted_at: stage === "converted"
          ? opportunity.converted_at ?? new Date().toISOString()
          : opportunity.converted_at,
      });
      if (isObjectRecord(result) && result.updated === true) {
        try {
          await queryClient.fetchQuery({
            queryKey: backofficeKeys.commercialDetail(opportunity.id),
            queryFn: () => loadCommercialDetail(opportunity.id),
          });
        } catch {
          setError("As alterações foram guardadas, mas não foi possível actualizar o histórico.");
          return;
        }
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível guardar as alterações.");
    } finally {
      setSaving(false);
    }
  }

  async function paymentRegistered(payment: {
    reference: string;
    alreadyLinked: boolean;
    itemType: "product" | "service";
    serviceId: string | null;
    productSlug: string | null;
    productTitle: string;
    amountKz: number;
  }) {
    if (!payment.alreadyLinked) {
      const updated: CommercialOpportunity = {
        ...opportunity,
        stage: "converted",
        payment_reference: payment.reference,
        payment_status: "accepted",
        payment_reason: null,
        product_slug: payment.itemType === "product" ? payment.productSlug : null,
        product_title: payment.productTitle,
        amount_kz: payment.amountKz,
        service_id: payment.itemType === "service" ? payment.serviceId : null,
        converted_at: opportunity.converted_at ?? new Date().toISOString(),
      };
      setStage("converted");
      setDetailOpportunities((current) =>
        current.map((item) => item.id === opportunity.id ? updated : item),
      );
      onSaved(updated);
    } else {
      onSaved(opportunity);
    }

    setRegisterPaymentOpen(false);
    try {
      await queryClient.invalidateQueries({
        queryKey: backofficeKeys.commercialDetail(opportunity.id),
      });
      const detail = await queryClient.fetchQuery({
        queryKey: backofficeKeys.commercialDetail(opportunity.id),
        queryFn: () => loadCommercialDetail(opportunity.id),
        staleTime: 0,
      });
      setDetailOpportunities(detail.opportunities);
      setHistory(detail.history);
    } catch {
      setError("O pagamento foi registado, mas o histórico não foi actualizado. Não volte a registá-lo.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#211d1e]/45 p-4">
      <section aria-labelledby="commercial-detail-title" aria-modal="true" className="my-auto max-h-[92vh] w-full max-w-[760px] overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl sm:p-7" role="dialog">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">{opportunity.source === "checkout" ? "Inscrição do site" : "Registo manual"}</p>
            <h2 className="mt-1 truncate text-[20px] font-bold text-[#302829]" id="commercial-detail-title">{commercialPersonName(opportunity)}</h2>
            <p className="mt-1 text-[12px] text-[#827976]">{opportunity.title}</p>
            <p className="mt-1 text-[12px] font-semibold text-[#8c6a2c]">{staff.find((person) => person.id === (opportunity.contact.owner_id ?? ""))?.name ?? "Sem comercial"}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canRegisterPayment ? (
              <button
                className="rounded-full bg-[#66836c] px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-[#526f58]"
                onClick={() => setRegisterPaymentOpen(true)}
                type="button"
              >
                Registar pagamento
              </button>
            ) : null}
            <button className="rounded-full border border-[#e2d6c4] px-3 py-1.5 text-[10px] font-semibold text-[#762838]" onClick={() => setBlockOpen(true)} type="button">Bloquear</button>
            <button aria-label="Fechar" className="rounded-full px-3 py-1 text-[20px] text-[#857b77] hover:bg-[#f5f2f1]" onClick={onClose} type="button">×</button>
          </div>
        </div>
        <div className="mt-4">
          <ContactActions
            contact={opportunity.contact}
            onAction={() => {
              if (followUpState(opportunity) === null) return;
              const savedLocal = opportunity.follow_up_at ? toLocalDateTime(opportunity.follow_up_at) : "";
              if (followUpAt === savedLocal) setFollowUpAt("");
              onContactAction();
            }}
          />
        </div>
        <div className="mt-4 grid gap-3 rounded-2xl bg-[#faf8f7] p-4 sm:grid-cols-2">
          <DetailItem label="Tipo" value={opportunity.contact.contact_type === "company" ? "Empresa" : "Pessoa"} />
          {company ? <DetailItem label="Empresa associada" value={company.name} /> : null}
          <DetailItem label="Email" value={opportunity.contact.email || "Não indicado"} />
          <DetailItem label="Telefone" value={opportunity.contact.phone || "Não indicado"} />
          {canEditOffer ? null : <DetailItem label="Produto / serviço" value={opportunity.product_title || "Por definir"} />}
          {canEditOffer ? null : <DetailItem label="Valor potencial" value={opportunity.amount_kz === null ? "Por definir" : formatKz(opportunity.amount_kz)} />}
          <DetailItem label="Origem" value={opportunity.source === "checkout" ? "Checkout do site" : "Manual"} />
          <DetailItem label="Criado em" value={formatPaymentDate(opportunity.created_at)} />
          {opportunity.payment_reference ? <DetailItem label="Referência de pagamento" value={opportunity.payment_reference} /> : null}
          {opportunity.payment_status ? <DetailItem label="Estado do pagamento" value={paymentStatusForCommercial(opportunity.payment_status, opportunity.created_at)} /> : null}
          {opportunity.payment?.provider_status ? <DetailItem label="Estado devolvido pelo fornecedor" value={opportunity.payment.provider_status} /> : null}
          {opportunity.payment?.reason || opportunity.payment_reason ? (
            <div className="sm:col-span-2">
              <DetailItem label="O que aconteceu" value={opportunity.payment?.reason || opportunity.payment_reason || ""} />
            </div>
          ) : null}
          {opportunity.payment?.variant_label ? <DetailItem label="Opção escolhida" value={opportunity.payment.variant_label} /> : null}
          {opportunity.payment?.paid_at ? <DetailItem label="Pagamento confirmado em" value={formatPaymentDate(opportunity.payment.paid_at)} /> : null}
        </div>
        <section className="mt-5 rounded-2xl border border-[#eee9e6] p-4">
          <h3 className="text-[12px] font-bold text-[#393132]">Oportunidades e movimentos desta pessoa</h3>
          <ul className="mt-3 space-y-2">
            {detailOpportunities.map((item) => (
              <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#faf8f7] px-3 py-2" key={item.id}>
                <span className="min-w-0">
                  <span className="block truncate text-[10px] font-semibold text-[#514849]">{item.product_title || item.title}</span>
                  <span className="mt-0.5 block text-[9px] text-[#938783]">
                    {commercialStages.find((itemStage) => itemStage.id === item.stage)?.label} · {formatPaymentDate(item.created_at)}
                    {item.payment_reference ? ` · Ref. ${item.payment_reference}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-[10px] font-semibold text-[#62514c]">
                  {item.payment_status
                    ? paymentStatusForCommercial(item.payment_status, item.created_at)
                    : item.amount_kz === null ? "Sem valor" : formatKz(item.amount_kz)}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <form className="mt-5 space-y-4" onSubmit={save}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-[11px] font-semibold text-[#514849]">
              Mover esta oportunidade
              <select className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" onChange={(event) => {
                setStage(event.target.value as CommercialOpportunity["stage"]);
                setStageChangeReason("");
              }} value={stage}>
                {commercialStages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Próximo contacto
              <DateField className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" mode="datetime" onChange={(event) => setFollowUpAt(event.target.value)} value={followUpAt} />
            </label>
            {canEditOffer ? (
              <>
                <label className="text-[11px] font-semibold text-[#514849]">
                  Produto / serviço
                  <select className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" onChange={(event) => setProductSlug(event.target.value)} value={productSlug}>
                    <option value="">Sem produto definido</option>
                    {opportunity.product_slug && !products.some((product) => product.slug === opportunity.product_slug) ? (
                      <option value={opportunity.product_slug}>{opportunity.product_title || opportunity.product_slug}</option>
                    ) : null}
                    {products.map((product) => <option key={product.slug} value={product.slug}>{product.title}</option>)}
                  </select>
                </label>
                <label className="text-[11px] font-semibold text-[#514849]">
                  Valor potencial (Kz)
                  <MoneyInput className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" min="0" onChange={(event) => setAmountKz(event.target.value)} value={amountKz} />
                </label>
              </>
            ) : null}
            <label className="text-[11px] font-semibold text-[#514849] sm:col-span-2">
              Comercial responsável
              <select className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" onChange={(event) => setOwnerId(event.target.value)} value={ownerId}>
                <option value="">Sem comercial</option>
                {staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            {stageChanged ? (
              <label className="text-[11px] font-semibold text-[#514849] sm:col-span-2">
                Motivo da mudança{stage === "lost" ? " e da perda" : ""}
                <textarea className="mt-1.5 min-h-20 w-full rounded-xl border border-[#e7e1df] px-3 py-2 text-[12px]" maxLength={300} onChange={(event) => setStageChangeReason(event.target.value)} placeholder="Explique o que aconteceu e por que a etapa deve mudar." required value={stageChangeReason} />
              </label>
            ) : null}
            {stage === "lost" && !stageChanged ? (
              <label className="text-[11px] font-semibold text-[#514849] sm:col-span-2">
                Motivo da perda
                <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={300} onChange={(event) => setLostReason(event.target.value)} placeholder="Ex.: Sem orçamento" required value={lostReason} />
              </label>
            ) : null}
            <label className="text-[11px] font-semibold text-[#514849] sm:col-span-2">
              Notas e acompanhamento da oportunidade seleccionada
              <textarea className="mt-1.5 min-h-24 w-full rounded-xl border border-[#e7e1df] px-3 py-2 text-[12px]" maxLength={2000} onChange={(event) => setNotes(event.target.value)} value={notes} />
            </label>
          </div>
          {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-800" role="alert">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button className="rounded-full border border-[#e7e1df] px-4 py-2.5 text-[11px] font-semibold text-[#716a69]" onClick={onClose} type="button">Fechar</button>
            <button className="rounded-full bg-[#510f1d] px-5 py-2.5 text-[11px] font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">{saving ? "A guardar…" : "Guardar alterações"}</button>
          </div>
        </form>
        <section className="mt-6 border-t border-[#f0ecea] pt-4">
          <h3 className="text-[12px] font-bold text-[#393132]">Histórico</h3>
          {loadingHistory ? <p className="mt-2 text-[10px] text-[#938783]">A carregar histórico…</p> : null}
          {!loadingHistory && history.length === 0 ? <p className="mt-2 text-[10px] text-[#938783]">Ainda não há alterações registadas.</p> : null}
          <ol className="mt-3 space-y-3">
            {history.map((item) => (
              <li className="border-l-2 border-[#eadfd9] pl-3" key={item.id}>
                <p className="text-[10px] font-semibold text-[#514849]">
                  {detailOpportunities.find((entry) => entry.id === item.opportunity_id)?.product_title || "Oportunidade"}:{" "}
                  {item.event_type === "stage_changed" && item.from_stage && item.to_stage
                    ? `Passou de ${commercialStages.find((stageOption) => stageOption.id === item.from_stage)?.label ?? item.from_stage} para ${commercialStages.find((stageOption) => stageOption.id === item.to_stage)?.label ?? item.to_stage}. ${item.details}`
                    : item.details}
                </p>
                <p className="mt-1 text-[9px] text-[#938783]">
                  {item.changed_by_email ? `${item.changed_by_email} · ` : "Sistema · "}
                  {formatPaymentDate(item.created_at)}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </section>
      {blockOpen ? (
        <BlockDialog
          onClose={() => setBlockOpen(false)}
          subjectId={opportunity.id}
          subjectType="opportunity"
          title={opportunity.title}
        />
      ) : null}
      {registerPaymentOpen ? (
        <RegisterCrmPaymentModal
          onClose={() => setRegisterPaymentOpen(false)}
          onRegistered={paymentRegistered}
          opportunity={opportunity}
          products={products}
        />
      ) : null}
    </div>
  );
}

function RegisterCrmPaymentModal({
  opportunity,
  products,
  onClose,
  onRegistered,
}: {
  opportunity: CommercialOpportunity;
  products: DashboardProduct[];
  onClose: () => void;
  onRegistered: (payment: {
    reference: string;
    alreadyLinked: boolean;
    itemType: "product" | "service";
    serviceId: string | null;
    productSlug: string | null;
    productTitle: string;
    amountKz: number;
  }) => Promise<void>;
}) {
  const router = useRouter();
  const [itemType, setItemType] = useState<"product" | "service">(
    opportunity.service_id ? "service" : "product",
  );
  const [productSlug, setProductSlug] = useState(opportunity.product_slug ?? "");
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [serviceId, setServiceId] = useState(opportunity.service_id ?? "");
  const [serviceError, setServiceError] = useState("");
  const [serviceEditorOpen, setServiceEditorOpen] = useState(false);
  const [variantId, setVariantId] = useState(() => {
    const product = products.find((item) => item.slug === opportunity.product_slug);
    return product?.data.course?.variants[0]?.id ?? "";
  });
  const [amount, setAmount] = useState(() => {
    const minorUnits = parseKzMinorUnits(opportunity.amount_kz);
    return minorUnits === null ? "" : formatKzInput(minorUnits);
  });
  const [name, setName] = useState(opportunity.contact.name);
  const [email, setEmail] = useState(opportunity.contact.email ?? "");
  const [phone, setPhone] = useState(opportunity.contact.phone ?? "");
  const [method, setMethod] = useState<(typeof crmManualPaymentMethods)[number]>(crmManualPaymentMethods[0]);
  const [paidAt, setPaidAt] = useState(() =>
    new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Luanda" }),
  );
  const [providerReference, setProviderReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const product = products.find((item) => item.slug === productSlug);
  const selectedService = services.find((item) => item.id === serviceId);
  const variants = product?.data.course?.variants ?? [];
  const variant = variants.find((item) => item.id === variantId) ?? variants[0];
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Luanda" });

  useEffect(() => {
    let active = true;
    void loadServices(true)
      .then((loaded) => {
        if (active) setServices(loaded);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setServiceError(loadError instanceof Error ? loadError.message : "Não foi possível carregar os serviços.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  function chooseProduct(slug: string) {
    const nextProduct = products.find((item) => item.slug === slug);
    setProductSlug(slug);
    setVariantId(nextProduct?.data.course?.variants[0]?.id ?? "");
  }

  function chooseService(id: string) {
    setServiceId(id);
    const service = services.find((item) => item.id === id);
    const minorUnits = parseKzMinorUnits(service?.reference_amount_kz ?? null);
    setAmount(minorUnits === null ? "" : formatKzInput(minorUnits));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinorUnits = parseKzMinorUnits(amount);
    const amountKz = amountMinorUnits === null ? null : minorUnitsToKz(amountMinorUnits);
    const selectedProduct = products.find((item) => item.slug === productSlug);
    if (
      (itemType === "product" && !selectedProduct) ||
      (itemType === "service" && !selectedService) ||
      amountMinorUnits === null ||
      amountKz === null ||
      amountMinorUnits <= 0
    ) {
      setError("Escolha um produto ou serviço e indique o valor efectivamente recebido.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/backoffice/commercial/${opportunity.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemType,
          productSlug: itemType === "product" ? productSlug : null,
          serviceId: itemType === "service" ? serviceId : null,
          variantId: itemType === "product" ? variant?.id ?? null : null,
          amountKz,
          name,
          email,
          phone,
          method,
          providerReference,
          paidAt,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível registar o pagamento desta oportunidade."));
      }
      if (
        !isObjectRecord(result) ||
        typeof result.reference !== "string" ||
        typeof result.alreadyLinked !== "boolean"
      ) {
        throw new Error("O servidor devolveu uma confirmação de pagamento inválida.");
      }

      await onRegistered({
        reference: result.reference,
        alreadyLinked: result.alreadyLinked,
        itemType,
        serviceId: itemType === "service" ? serviceId : null,
        productSlug: itemType === "product" ? selectedProduct?.slug ?? null : null,
        productTitle: itemType === "service" ? selectedService?.name ?? "" : selectedProduct?.title ?? "",
        amountKz,
      });
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Não foi possível registar o pagamento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#211d1e]/55 p-4">
      <section
        aria-labelledby="crm-payment-title"
        aria-modal="true"
        className="my-auto max-h-[92vh] w-full max-w-[620px] overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl sm:p-7"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">Financeiro · CRM</p>
            <h2 className="mt-1 text-[20px] font-bold text-[#302829]" id="crm-payment-title">Registar pagamento recebido</h2>
            <p className="mt-1 text-[12px] text-[#827976]">
              Confirme o valor realmente recebido. O pagamento será lançado como manual e associado a esta oportunidade.
            </p>
          </div>
          <button
            aria-label="Fechar"
            className="rounded-full px-3 py-1 text-[20px] text-[#857b77] hover:bg-[#f5f2f1]"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-[11px] font-semibold text-[#514849]">
              Tipo
              <select
                className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]"
                onChange={(event) => setItemType(event.target.value as "product" | "service")}
                value={itemType}
              >
                <option value="product">Produto</option>
                <option value="service">Serviço</option>
              </select>
            </label>
            {itemType === "product" ? (
            <label className="text-[11px] font-semibold text-[#514849]">
              Produto
              <select
                className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]"
                onChange={(event) => chooseProduct(event.target.value)}
                value={productSlug}
              >
                <option value="">Escolha um produto</option>
                {products.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}
              </select>
            </label>
            ) : (
              <div>
                <label className="text-[11px] font-semibold text-[#514849]">
                  Serviço
                  <select
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]"
                    onChange={(event) => chooseService(event.target.value)}
                    value={serviceId}
                  >
                    <option value="">Escolha um serviço</option>
                    {services.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                {serviceError ? <p className="mt-1 text-[10px] text-red-700">{serviceError}</p> : null}
                {!services.length && !serviceError ? <p className="mt-1 text-[10px] text-[#938783]">Ainda não há serviços cadastrados.</p> : null}
                <button className="mt-2 text-[10px] font-semibold text-[#762838] underline" onClick={() => setServiceEditorOpen(true)} type="button">Criar serviço</button>
              </div>
            )}
            {itemType === "product" && variants.length ? (
              <label className="text-[11px] font-semibold text-[#514849]">
                Variante
                <select
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]"
                  onChange={(event) => setVariantId(event.target.value)}
                  required
                  value={variant?.id ?? ""}
                >
                  {variants.map((item) => (
                    <option key={item.id} value={item.id}>{item.label} · {item.price}</option>
                  ))}
                </select>
              </label>
            ) : <div />}
            <label className="text-[11px] font-semibold text-[#514849]">
              Valor efectivamente recebido (Kz)
              <MoneyInput
                className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]"
                min="0.01"
                onChange={(event) => setAmount(event.target.value)}
                required
                value={amount}
              />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Data do pagamento
              <DateField
                className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]"
                max={today}
                mode="date"
                onChange={(event) => setPaidAt(event.target.value)}
                required
                value={paidAt}
              />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Nome do cliente
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={120} onChange={(event) => setName(event.target.value)} required value={name} />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Email (opcional)
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={254} onChange={(event) => setEmail(event.target.value)} type="email" value={email} />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Telefone (opcional)
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={17} onChange={(event) => setPhone(event.target.value)} type="tel" value={phone} />
            </label>
            <label className="text-[11px] font-semibold text-[#514849]">
              Método
              <select className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] bg-white px-3 text-[12px]" onChange={(event) => setMethod(event.target.value as (typeof crmManualPaymentMethods)[number])} value={method}>
                {crmManualPaymentMethods.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-[#514849] sm:col-span-2">
              Referência / comprovativo (opcional)
              <input className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]" maxLength={80} onChange={(event) => setProviderReference(event.target.value)} placeholder="Ex.: número da transferência" value={providerReference} />
            </label>
          </div>
          {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-800" role="alert">{error}</p> : null}
          <div className="flex justify-end gap-2 border-t border-[#f0ecea] pt-4">
            <button className="rounded-full border border-[#e7e1df] px-4 py-2.5 text-[11px] font-semibold text-[#716a69]" disabled={saving} onClick={onClose} type="button">Cancelar</button>
            <button className="rounded-full bg-[#66836c] px-5 py-2.5 text-[11px] font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">{saving ? "A registar…" : "Confirmar pagamento recebido"}</button>
          </div>
        </form>
      </section>
      {serviceEditorOpen ? (
        <ServiceEditor
          onClose={() => setServiceEditorOpen(false)}
          onSaved={(created) => {
            setServices((current) => [...current, created]);
            setItemType("service");
            setServiceId(created.id);
            const minorUnits = parseKzMinorUnits(created.reference_amount_kz);
            setAmount(minorUnits === null ? "" : formatKzInput(minorUnits));
            setServiceEditorOpen(false);
          }}
          service={null}
        />
      ) : null}
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-[#a39995]">{label}</p>
      <p className="mt-1 break-words text-[11px] font-semibold text-[#514849]">{value}</p>
    </div>
  );
}

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function getSiteFunnelSteps(analytics: SiteAnalyticsSummary | null) {
  const visitors = analytics?.visitors ?? 0;
  const percentOfVisitors = (count: number) =>
    visitors ? Math.min(100, (count / visitors) * 100) : 0;

  return [
    {
      label: "Sessões únicas",
      count: visitors,
      percent: visitors ? 100 : 0,
      note: "sessões anónimas observadas nos últimos 30 dias",
      color: "bg-[#510f1d]",
    },
    {
      label: "Sessões que visitaram produtos",
      count: analytics?.productVisitors ?? 0,
      percent: percentOfVisitors(analytics?.productVisitors ?? 0),
      note: `${analytics?.productViews ?? 0} visualizações de páginas de produto`,
      color: "bg-[#762838]",
    },
    {
      label: "Sessões que clicaram para contactar",
      count: analytics?.contactVisitors ?? 0,
      percent: percentOfVisitors(analytics?.contactVisitors ?? 0),
      note: `${analytics?.contactClicks ?? 0} cliques em WhatsApp, email ou telefone`,
      color: "bg-[#ae7d32]",
    },
    {
      label: "Sessões que iniciaram checkout",
      count: analytics?.checkoutVisitors ?? 0,
      percent: percentOfVisitors(analytics?.checkoutVisitors ?? 0),
      note: `${analytics?.checkoutStarts ?? 0} visitas ao checkout`,
      color: "bg-[#cda45c]",
    },
    {
      label: "Sessões com pagamento atribuído",
      count: analytics?.attributedPaidVisitors ?? 0,
      percent: percentOfVisitors(analytics?.attributedPaidVisitors ?? 0),
      note: `${analytics?.attributedPaidOrders ?? 0} pagamentos confirmados associados a uma sessão do site`,
      color: "bg-[#52765e]",
    },
  ];
}

function Funnel({
  analytics,
  analyticsReady,
}: {
  analytics: SiteAnalyticsSummary | null;
  analyticsReady: boolean;
}) {
  const funnelSteps = getSiteFunnelSteps(analytics);
  const totalChannelClicks = analytics
    ? Object.values(analytics.contactsByChannel).reduce((total, count) => total + count, 0)
    : 0;
  const conversionRate = analytics?.visitors
    ? `${((analytics.attributedPaidVisitors / analytics.visitors) * 100).toFixed(1).replace(".", ",")}%`
    : "—";
  const contactSources = [
    { key: "whatsapp", label: "WhatsApp", color: "bg-[#66836c]" },
    { key: "email", label: "Email", color: "bg-[#510f1d]" },
    { key: "phone", label: "Telefone", color: "bg-[#ae7d32]" },
  ] as const;
  return (
    <>
      <PageIntro eyebrow="Aquisição e conversão" title="Funil do site" description="Métricas reais do site, sem recolher nome, email ou telefone para analytics." />
      {!analyticsReady ? (
        <div className="mt-5 rounded-2xl border border-[#e9d8b5] bg-[#fffaf0] px-4 py-3 text-[11px] leading-5 text-[#6b542d]" role="status">
          O analytics ainda não está configurado. Aplica a migração <code className="mx-1 rounded bg-white px-1.5 py-0.5">20261113050000_create_site_analytics.sql</code> no Supabase.
        </div>
      ) : null}
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SimpleStat label="Sessões únicas" value={String(analytics?.visitors ?? 0)} note="últimos 30 dias" />
        <SimpleStat label="Visualizações de produtos" value={String(analytics?.productViews ?? 0)} note="últimos 30 dias" />
        <SimpleStat label="Cliques para contacto" value={String(analytics?.contactClicks ?? 0)} note="WhatsApp, email e telefone" />
        <SimpleStat label="Conversão atribuída" value={analytics ? conversionRate : "—"} note={`${analytics?.attributedPaidOrders ?? 0} pagamentos associados`} />
      </div>
      <p className="mt-3 text-[10px] text-[#9b918d]">
        A recolha começa após a publicação da instrumentação e aplicação da migração; não há dados retroactivos.
      </p>
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <section className="rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-7">
          <SectionHeading title="Percurso de conversão" subtitle="Sessões que avançaram por cada etapa · últimos 30 dias" />
          <div className="mt-7 space-y-5">
            {funnelSteps.map((step, index) => (
              <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-3" key={step.label}>
                <div className="flex flex-col items-center">
                  <span className={`flex size-7 items-center justify-center rounded-full text-[10px] font-bold ${index === 4 ? "bg-[#e9f0e9] text-[#52765e]" : "bg-[#f4eeeb] text-[#75404a]"}`}>{index + 1}</span>
                  {index < funnelSteps.length - 1 ? <span className="mt-1 min-h-8 w-px flex-1 bg-[#e9e2de]" /> : null}
                </div>
                <div className="pb-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[12px] font-bold text-[#393132]">{step.label}</span>
                    <span className="text-[15px] font-bold text-[#393132]">{step.count}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#f1edeb]">
                    <div className={`h-full rounded-full ${step.color}`} style={{ width: `${step.percent}%` }} />
                  </div>
                  <p className="mt-1.5 text-[10px] text-[#a09793]">{step.note}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6">
          <SectionHeading title="Origem dos contactos" subtitle="Cliques registados nos últimos 30 dias" />
          <div className="mt-6 space-y-5">
            {contactSources.map((source) => {
              const count = analytics?.contactsByChannel[source.key] ?? 0;
              const percent = totalChannelClicks
                ? (count / totalChannelClicks) * 100
                : 0;
              return (
                <div key={source.label}>
                  <div className="mb-2 flex justify-between text-[11px]">
                    <span className="font-medium text-[#635a57]">{source.label}</span>
                    <span className="text-[#918783]">{count} <b className="ml-1 text-[#403738]">{percent.toFixed(0)}%</b></span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#f0ece9]">
                    <div className={`h-full rounded-full ${source.color}`} style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-7 rounded-2xl bg-[#f8f4ec] p-4">
            <p className="text-[11px] font-bold text-[#6a4b20]">Privacidade e atribuição</p>
            <p className="mt-1.5 text-[11px] leading-5 text-[#80746b]">
              São guardados eventos e um identificador aleatório da sessão. Esse identificador associa um checkout ao pagamento; dados de contacto não são enviados para o analytics.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}

function Products({
  products,
  onProductsChange,
  catalogReady,
  productSales,
  checkoutRevenueKz,
  manualRevenueKz,
  productAnalytics,
  analyticsReady,
}: {
  products: DashboardProduct[];
  onProductsChange: (products: DashboardProduct[]) => void;
  catalogReady: boolean;
  productSales: ProductSales | null;
  checkoutRevenueKz: number | null;
  manualRevenueKz: number | null;
  productAnalytics: Record<string, ProductAnalytics> | null;
  analyticsReady: boolean;
}) {
  const [editorProduct, setEditorProduct] = useState<DashboardProduct | null>(
    null,
  );
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [catalogTab, setCatalogTab] = useState<"products" | "services">("products");

  function saveProduct(product: DashboardProduct) {
    onProductsChange(
      products.some((item) => item.slug === product.slug)
        ? products.map((item) =>
            item.slug === product.slug ? product : item,
          )
        : [...products, product],
    );
    setEditorProduct(null);
    setCreatingProduct(false);
  }

  const totalSales = productSales
    ? Object.values(productSales).reduce((total, item) => total + item.sales, 0)
    : null;
  const totalRevenue = productSales
    ? sumKzAmounts(Object.values(productSales).map((item) => item.revenueKz))
    : null;
  const totalViews = productAnalytics
    ? Object.values(productAnalytics).reduce((total, item) => total + item.views, 0)
    : null;
  const totalContactClicks = productAnalytics
    ? Object.values(productAnalytics).reduce((total, item) => total + item.contactClicks, 0)
    : null;

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <PageIntro eyebrow="Catálogo Kitadi" title="Catálogo" description="Produtos da landing page, serviços e vendas confirmadas." />
      </div>
      <div className="mt-5 inline-flex rounded-full bg-[#f3efed] p-1" role="tablist" aria-label="Catálogo">
        {([["products", "Produtos"], ["services", "Serviços"]] as const).map(([id, label]) => (
          <button
            aria-selected={catalogTab === id}
            className={`rounded-full px-5 py-2 text-[11px] font-semibold transition-colors ${catalogTab === id ? "bg-white text-[#510f1d] shadow-sm" : "text-[#7a706c] hover:text-[#510f1d]"}`}
            key={id}
            onClick={() => setCatalogTab(id)}
            role="tab"
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      {catalogTab === "services" ? <ServicesCatalog /> : (
      <>
      {!catalogReady ? (
        <div
          className="mt-5 rounded-2xl border border-[#e9d8b5] bg-[#fffaf0] px-4 py-3 text-[11px] leading-5 text-[#6b542d]"
          role="status"
        >
          O catálogo está em modo de compatibilidade: a tabela de produtos ainda
          não existe no Supabase. O conteúdo actual continua visível, mas
          alterações só serão guardadas depois de aplicares a migração e
          executares o seed.
        </div>
      ) : null}
      {!analyticsReady ? (
        <div className="mt-5 rounded-2xl border border-[#e9d8b5] bg-[#fffaf0] px-4 py-3 text-[11px] leading-5 text-[#6b542d]" role="status">
          As métricas de visitas e contactos precisam da migração <code className="mx-1 rounded bg-white px-1.5 py-0.5">20261113050000_create_site_analytics.sql</code>.
        </div>
      ) : null}
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <SimpleStat label="Produtos no catálogo" value={String(products.length).padStart(2, "0")} note="programas e experiências" />
        <SimpleStat label="Visualizações" value={totalViews === null ? "—" : String(totalViews)} note="páginas de produto · 30 dias" />
        <SimpleStat label="Cliques de contacto" value={totalContactClicks === null ? "—" : String(totalContactClicks)} note="associados a produtos · 30 dias" />
        <SimpleStat
          label="Vendas confirmadas"
          value={totalSales === null ? "—" : String(totalSales)}
          note={productSales === null ? "pagamentos indisponíveis" : "total de pagamentos aceites"}
        />
        <SimpleStat
          label="Receita confirmada"
          value={totalRevenue === null ? "—" : formatKz(totalRevenue)}
          note={productSales === null ? "pagamentos indisponíveis" : checkoutRevenueKz !== null && manualRevenueKz !== null ? `Checkout ${formatKz(checkoutRevenueKz)} · Manual ${formatKz(manualRevenueKz)}` : "total de pagamentos aceites"}
        />
      </div>
      <section className="mt-5 overflow-hidden rounded-[22px] border border-[#eee9e6] bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-[#f0ecea] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h3 className="text-[14px] font-bold text-[#342c2d]">Catálogo e desempenho</h3>
            <p className="mt-1 text-[11px] text-[#9b918d]">Visitas e contactos dos últimos 30 dias; vendas e receitas acumuladas a partir dos pagamentos aceites.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <QrCodeGenerator
              className="rounded-full border border-[#e4dcd8] px-3 py-1.5 text-[10px] font-bold text-[#762838] hover:bg-[#fcfbfa]"
              label="Todos os produtos"
            />
            <span className="w-fit rounded-full bg-[#f6f1e6] px-3 py-1.5 text-[10px] font-bold text-[#8d692c]">Sincronizado com a landing</span>
            <button
              className="inline-flex min-h-9 items-center justify-center rounded-full bg-[#510f1d] px-4 text-[11px] font-semibold text-white transition-colors hover:bg-[#762838]"
              onClick={() => setCreatingProduct(true)}
              type="button"
            >
              Criar produto
            </button>
          </div>
        </div>
        <div className="hidden grid-cols-[minmax(210px,1.3fr)_repeat(5,minmax(95px,0.55fr))] border-b border-[#f0ecea] bg-[#fcfbfa] px-6 py-3 xl:grid">
          {["Produto", "Preço", "Visualizações · 30 d", "Contactos · 30 d", "Vendas", "Receita"].map((label) => (
            <p className="text-[9px] font-bold uppercase tracking-[0.09em] text-[#a39995]" key={label}>{label}</p>
          ))}
        </div>
        <div className="divide-y divide-[#f1edeb]">
          {products.map((product) => {
            const sales = productSales?.[product.slug];
            const analytics = productAnalytics?.[product.slug];
            return (
              <article className="grid gap-4 px-5 py-4 xl:grid-cols-[minmax(210px,1.3fr)_repeat(5,minmax(95px,0.55fr))] xl:items-center sm:px-6" key={product.slug}>
                <div className="flex min-w-0 items-center gap-3">
                  <Image alt="" className="size-[52px] shrink-0 rounded-xl bg-[#f5f0ed] object-cover" height={52} src={product.image} width={52} />
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-bold text-[#3a3233]">{product.title}</p>
                    <p className="mt-1 truncate text-[10px] text-[#9a908c]">{product.category} · {product.format}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="inline-flex rounded-full bg-[#f3f0ed] px-2 py-0.5 text-[9px] font-semibold text-[#766b66]">{product.statusLabel}</span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-semibold ${product.published ? "bg-[#edf4ee] text-[#52765e]" : "bg-[#f4eeee] text-[#8a5555]"}`}>
                        {product.published ? "Publicado" : "Rascunho"}
                      </span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-semibold ${product.data.checkoutEnabled === true ? "bg-[#edf4ee] text-[#52765e]" : "bg-[#f3f0ed] text-[#766b66]"}`}>
                        {product.data.waitlistEnabled ? "Lista de espera" : product.data.checkoutEnabled === true ? "Pagamento automático" : "WhatsApp"}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <button
                        className="text-[10px] font-semibold text-[#762838] hover:underline"
                        onClick={() => setEditorProduct(product)}
                        type="button"
                      >
                        Editar produto
                      </button>
                      <QrCodeGenerator label={product.title} published={product.published} slug={product.slug} />
                    </div>
                  </div>
                </div>
                <ProductMetric label="Preço" value={product.price || "Por definir"} />
                <ProductMetric label="Visualizações · 30 d" value={productAnalytics === null ? "—" : String(analytics?.views ?? 0)} />
                <ProductMetric label="Contactos · 30 d" value={productAnalytics === null ? "—" : String(analytics?.contactClicks ?? 0)} />
                <ProductMetric label="Vendas confirmadas" value={productSales === null ? "—" : String(sales?.sales ?? 0)} />
                <ProductMetric label="Receita confirmada" value={productSales === null ? "—" : formatKz(sales?.revenueKz ?? 0)} />
              </article>
            );
          })}
        </div>
      </section>
      </>
      )}
      {creatingProduct || editorProduct ? (
        <ProductEditor
          key={editorProduct?.slug ?? "new-product"}
          onClose={() => {
            setCreatingProduct(false);
            setEditorProduct(null);
          }}
          onEbookSaved={(record) => {
            const updated = toDashboardProduct(record);
            onProductsChange(
              products.map((item) => (item.slug === updated.slug ? updated : item)),
            );
            setEditorProduct(updated);
          }}
          onSaved={saveProduct}
          product={editorProduct}
        />
      ) : null}
    </>
  );
}

function ProductEditor({
  product,
  onClose,
  onSaved,
  onEbookSaved,
}: {
  product: DashboardProduct | null;
  onClose: () => void;
  onSaved: (product: DashboardProduct) => void;
  onEbookSaved: (record: ProductRecord) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const form = new FormData(event.currentTarget);
    const payload = {
      title: form.get("title"),
      category: form.get("category"),
      shortName: form.get("shortName"),
      tagline: form.get("tagline"),
      image: form.get("image"),
      statusLabel: form.get("statusLabel"),
      modality: form.get("modality"),
      edition: form.get("edition"),
      published: form.get("published") === "on",
      checkoutEnabled: form.get("salesMode") === "checkout",
      waitlistEnabled: form.get("salesMode") === "waitlist",
      crossSell: product?.data.crossSell ?? [],
      priceAmount:
        String(form.get("priceAmount") ?? "").trim() === ""
          ? null
          : form.get("priceAmount"),
      variants:
        product?.data.course?.variants.map((variant) => ({
          id: variant.id,
          priceAmount: form.get(`variantPrice_${variant.id}`),
        })) ?? [],
    };

    try {
      const response = await fetch(
        product
          ? `/api/backoffice/products/${encodeURIComponent(product.slug)}`
          : "/api/backoffice/products",
        {
          method: product ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível guardar o produto. Tente novamente."));
      }

      const record = parseProductRecord(result);
      if (!record) throw new Error("A resposta do servidor é inválida.");
      onSaved(toDashboardProduct(record));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Não foi possível guardar o produto.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#211d1e]/45 p-4">
      <section
        aria-labelledby="product-editor-title"
        aria-modal="true"
        className="my-auto w-full max-w-[620px] rounded-[24px] bg-white p-5 shadow-2xl sm:p-7"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#ae7d32]">
              Catálogo Kitadi
            </p>
            <h2 className="mt-2 text-[21px] font-bold text-[#342c2d]" id="product-editor-title">
              {product ? "Editar produto" : "Criar produto"}
            </h2>
          </div>
          <button
            aria-label="Fechar"
            className="flex size-9 items-center justify-center rounded-full bg-[#f6f2f0] text-[#625858]"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <ProductField defaultValue={product?.data.title} label="Nome" name="title" required />
            <ProductField defaultValue={product?.data.shortName} label="Nome curto" name="shortName" required />
            <ProductField defaultValue={product?.data.category} label="Categoria" name="category" required />
            <ProductField defaultValue={product?.data.modality} label="Modalidade" name="modality" required />
            <ProductField defaultValue={product?.data.statusLabel} label="Etiqueta (use uma data para mostrar faixa)" name="statusLabel" required />
            <ProductField defaultValue={product?.data.edition} label="Edição (opcional)" name="edition" />
            <ProductField defaultValue={product?.data.image} label="Imagem (caminho em /public)" name="image" required />
          </div>
          <ProductPriceField
            defaultValue={
              product?.data.course?.priceAmount ??
              product?.data.priceAmount ??
              ""
            }
            label={
              product?.data.course
                ? "Preço base (Kz)"
                : "Preço (Kz, opcional)"
            }
            name="priceAmount"
            required={Boolean(product?.data.course)}
          />
          {product?.data.course?.variants.length ? (
            <fieldset className="rounded-2xl border border-[#eee8e5] p-4">
              <legend className="px-1 text-[11px] font-semibold text-[#5e5552]">
                Preços por variante (Kz)
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {product.data.course.variants.map((variant) => (
                  <ProductPriceField
                    defaultValue={variant.priceAmount}
                    key={variant.id}
                    label={variant.label}
                    name={`variantPrice_${variant.id}`}
                    required
                  />
                ))}
              </div>
              <p className="mt-3 text-[10px] leading-5 text-[#918783]">
                O checkout cobra o preço da variante escolhida. O preço base é
                usado como valor de referência na página do produto.
              </p>
            </fieldset>
          ) : null}
          <label className="block text-[11px] font-semibold text-[#5e5552]">
            Frase de destaque
            <textarea
              className="mt-1.5 min-h-20 w-full rounded-xl border border-[#e9e3e0] px-3 py-2.5 text-[12px] font-normal outline-none focus:border-[#ae7d32]"
              defaultValue={product?.data.tagline}
              maxLength={300}
              name="tagline"
              required
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] text-[#5e5552]">
            <input
              defaultChecked={product?.published ?? true}
              className="size-4 accent-[#510f1d]"
              name="published"
              type="checkbox"
            />
            Publicar este produto na landing page
          </label>
          {product && !product.data.course ? (
            <EbookUploader onSaved={onEbookSaved} product={product} />
          ) : !product ? (
            <div className="rounded-2xl border border-[#eee8e5] bg-[#fcfbfa] p-4">
              <p className="text-[11px] font-semibold text-[#5e5552]">E-book (PDF)</p>
              <p className="mt-1 text-[10px] leading-5 text-[#918783]">
                Para vender um e-book, guarde primeiro o produto. Depois abra
                &quot;Editar produto&quot; e carregue o PDF nesta secção.
              </p>
            </div>
          ) : null}
          <fieldset className="rounded-2xl border border-[#eee8e5] bg-[#fcfbfa] p-4">
            <legend className="px-1 text-[11px] font-semibold text-[#5e5552]">Forma de adesão</legend>
            {([
              ["whatsapp", "WhatsApp"],
              ["checkout", "Pagamento automático (WiPay)"],
              ["waitlist", "Activar lista de espera"],
            ] as const).map(([value, label]) => (
              <label className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-[#5e5552]" key={value}>
                <input className="size-4 accent-[#510f1d]" defaultChecked={(product?.data.waitlistEnabled ? "waitlist" : product?.data.checkoutEnabled ? "checkout" : "whatsapp") === value} name="salesMode" type="radio" value={value} />
                {label}
              </label>
            ))}
            <p className="mt-3 text-[10px] leading-5 text-[#918783]">O WiPay requer preços válidos; a lista de espera recolhe os dados para contacto.</p>
          </fieldset>
          <p className="text-[10px] leading-5 text-[#918783]">
            Produtos novos ficam disponíveis para contacto via WhatsApp. Para a imagem, use um caminho como /produtos/imagem.png e coloque o ficheiro na pasta public. Preços em Kz, sem separadores.
          </p>
          {error ? (
            <p className="rounded-xl bg-[#fff1f0] px-3 py-2 text-[11px] text-[#a43832]" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              className="min-h-10 rounded-full border border-[#e9e3e0] px-4 text-[11px] font-semibold text-[#615856]"
              onClick={onClose}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="min-h-10 rounded-full bg-[#510f1d] px-5 text-[11px] font-semibold text-white disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? "A guardar…" : "Guardar produto"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ProductField({
  label,
  name,
  defaultValue,
  required = false,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-[11px] font-semibold text-[#5e5552]">
      {label}
      <input
        className="mt-1.5 min-h-10 w-full rounded-xl border border-[#e9e3e0] px-3 text-[12px] font-normal outline-none focus:border-[#ae7d32]"
        defaultValue={defaultValue ?? ""}
        maxLength={160}
        name={name}
        required={required}
      />
    </label>
  );
}

function ProductPriceField({
  label,
  name,
  defaultValue,
  required = false,
}: {
  label: string;
  name: string;
  defaultValue: number | string;
  required?: boolean;
}) {
  return (
    <label className="block text-[11px] font-semibold text-[#5e5552]">
      {label}
      <MoneyInput
        className="mt-1.5 min-h-10 w-full rounded-xl border border-[#e9e3e0] px-3 text-[12px] font-normal outline-none focus:border-[#ae7d32]"
        defaultValue={defaultValue}
        min={0}
        name={name}
        required={required}
      />
    </label>
  );
}

function parseProductRecord(value: unknown): ProductRecord | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("slug" in value) ||
    typeof value.slug !== "string" ||
    !("data" in value) ||
    typeof value.data !== "object" ||
    value.data === null ||
    !("published" in value) ||
    typeof value.published !== "boolean" ||
    !("sort_order" in value) ||
    typeof value.sort_order !== "number"
  ) {
    return null;
  }
  return value as ProductRecord;
}

async function loadTeamPayload(signal?: AbortSignal) {
  const response = await fetch("/api/backoffice/team", { cache: "no-store", signal });
  const result: unknown = await response.json();
  if (!response.ok || !isTeamData(result)) {
    throw new BackofficeRequestError(messageFromApiBody(result, "Não foi possível carregar a equipa."), response.status);
  }
  return result;
}

function Team({ email, role }: { email: string; role: BackofficeRole }) {
  const teamQuery = useQuery({
    queryKey: backofficeKeys.team,
    queryFn: ({ signal }) => loadTeamPayload(signal),
    staleTime: queryStaleTime.static,
  });
  const data = teamQuery.data ?? null;
  const error = teamQuery.error instanceof Error ? teamQuery.error.message : "";
  const loadTeam = useCallback(async () => {
    await invalidateBackoffice("team");
  }, []);

  return (
    <>
      <PageIntro eyebrow="Administração" title="Equipa e acessos" description="Convide pessoas, atribua funções e limite a gestão às áreas correspondentes." />
      {error ? <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}
      {!data && !error ? <p className="mt-5 text-sm text-[#817773]">A carregar equipa…</p> : null}
      <div className="mt-7 grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <section className="rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-7">
          <SectionHeading title="Acesso ao back office" subtitle="Os convites geram um link de uso único, sem envio de e-mail." />
          {data ? <InviteAdminForm areas={data.areas.filter((area) => area.active)} onInvited={loadTeam} role={role === "admin" ? "admin" : "manager"} /> : null}
        </section>
        <section className="rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-7">
          <SectionHeading title="Áreas e colaboradores" subtitle="Crie áreas e atribua-as às pessoas para organizar o acesso aos objectivos." />
          {role === "admin" ? <TeamAreaManager areas={data?.areas ?? []} onSaved={loadTeam} /> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {data?.areas.map((area) => (
              <span className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${area.active ? "bg-[#edf4ee] text-[#52765e]" : "bg-[#f3efed] text-[#847a76]"}`} key={area.id}>
                {area.name}{area.active ? "" : " · inactiva"}
              </span>
            ))}
            {data?.areas.length === 0 ? <p className="text-xs text-[#8d837f]">Ainda não há áreas.</p> : null}
          </div>
        </section>
        <section className="rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-7 xl:col-span-2">
          <SectionHeading title="Pessoas e permissões" subtitle="Administradores controlam funções e áreas; gestores só atribuem pessoas às próprias áreas." />
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {data?.users.map((user) => (
              <TeamMemberEditor
                areas={data.areas}
                currentEmail={email}
                key={user.id}
                memberships={data.memberships.filter((membership) => membership.user_id === user.id)}
                onSaved={loadTeam}
                role={data.role}
                user={user}
              />
            ))}
            {data?.users.length === 0 ? <p className="text-xs text-[#8d837f]">Ainda não há pessoas atribuídas às áreas visíveis.</p> : null}
          </div>
        </section>
        <section className="rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-7">
          <SectionHeading title="Sessão actual" />
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#faf8f7] p-4">
            <span className="flex size-10 items-center justify-center rounded-full bg-[#f0e5e2] text-[12px] font-bold text-[#652636]">{initials(email)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-bold text-[#3a3233]">{email}</p>
              <p className="mt-1 text-[10px] text-[#928884]">Sessão activa</p>
            </div>
            <span className="size-2 rounded-full bg-[#66836c]" />
          </div>
          <div className="mt-5 border-t border-[#f0ecea] pt-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#a69c98]">Sessão</p>
            <div className="mt-3">
              <SignOutButton />
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function TeamAreaManager({
  areas,
  onSaved,
}: {
  areas: TeamData["areas"];
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/backoffice/objective-areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível criar a área."));
      }
      setName("");
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível criar a área.");
    } finally {
      setSaving(false);
    }
  }

  async function saveArea(area: TeamData["areas"][number], form: HTMLFormElement) {
    setSaving(true);
    setError("");
    const formData = new FormData(form);
    try {
      const response = await fetch(`/api/backoffice/objective-areas/${encodeURIComponent(area.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(formData.get("name") ?? ""),
          active: formData.get("active") === "on",
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(messageFromApiBody(result, "Não foi possível actualizar a área."));
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível actualizar a área.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-4">
      <form onSubmit={submit}>
        <label className="block text-[10px] font-semibold text-[#817773]">
          Criar nova área
          <span className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              className="min-h-10 flex-1 rounded-xl border border-[#ded7d4] px-3 text-xs font-normal text-[#302829]"
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Comercial, Finanças"
              required
              value={name}
            />
            <button
              className="min-h-10 rounded-full bg-[#510f1d] px-4 text-[10px] font-semibold text-white disabled:opacity-50"
              disabled={saving}
              type="submit"
            >
              {saving ? "A guardar…" : "Criar área"}
            </button>
          </span>
        </label>
      </form>
      {areas.length > 0 ? (
        <div className="mt-3 divide-y divide-[#f1edeb]">
          {areas.map((area) => (
            <form
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center"
              key={area.id}
              onSubmit={(event) => {
                event.preventDefault();
                void saveArea(area, event.currentTarget);
              }}
            >
              <input
                className="min-h-9 flex-1 rounded-lg border border-[#e9e3e0] px-3 text-[11px]"
                defaultValue={area.name}
                maxLength={120}
                name="name"
                required
              />
              <label className="flex items-center gap-2 text-[10px] text-[#766d69]">
                <input defaultChecked={area.active} name="active" type="checkbox" />
                Activa
              </label>
              <button
                className="min-h-9 rounded-full border border-[#e9e3e0] px-4 text-[10px] font-semibold text-[#6d605b] disabled:opacity-50"
                disabled={saving}
                type="submit"
              >
                Guardar
              </button>
            </form>
          ))}
        </div>
      ) : <p className="mt-3 text-[10px] text-[#8d837f]">Ainda não há áreas.</p>}
      {error ? <p className="mt-2 text-[10px] text-red-700" role="alert">{error}</p> : null}
    </div>
  );
}

type TeamData = {
  users: { id: string; email: string; displayName?: string; role: string }[];
  areas: { id: string; name: string; active: boolean }[];
  memberships: { area_id: string; user_id: string }[];
  role: BackofficeRole;
};

function isTeamData(value: unknown): value is TeamData {
  return typeof value === "object" && value !== null &&
    "users" in value && Array.isArray(value.users) &&
    "areas" in value && Array.isArray(value.areas) &&
    "memberships" in value && Array.isArray(value.memberships) &&
    "role" in value && ["admin", "manager", "collaborator"].includes(String(value.role));
}

function TeamMemberEditor({
  user,
  areas,
  memberships,
  role,
  currentEmail,
  onSaved,
}: {
  user: TeamData["users"][number];
  areas: TeamData["areas"];
  memberships: TeamData["memberships"];
  role: BackofficeRole;
  currentEmail: string;
  onSaved: () => void;
}) {
  const [selectedRole, setSelectedRole] = useState(
    ["admin", "manager", "collaborator"].includes(user.role) ? user.role : "none",
  );
  const [areaIds, setAreaIds] = useState(memberships.map((membership) => membership.area_id));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function save() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/backoffice/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          ...(role === "admin" ? { role: selectedRole } : {}),
          areaIds,
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível actualizar o acesso desta pessoa."));
      }
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível actualizar o acesso.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount() {
    if (!window.confirm(`Apagar permanentemente a conta de ${user.email}? Esta acção não pode ser desfeita.`)) {
      return;
    }
    setDeleting(true);
    setError("");
    try {
      const response = await fetch("/api/backoffice/team", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível apagar a conta desta pessoa."));
      }
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível apagar a conta.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article className="rounded-2xl border border-[#eee9e6] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-all text-xs font-bold text-[#3a3233]">{user.displayName?.trim() || user.email || "Sem e-mail"}</p>
          {user.displayName?.trim() ? <p className="break-all text-[10px] text-[#8d837f]">{user.email}</p> : null}
          <p className="mt-1 text-[9px] text-[#928884]">Função: {user.role}</p>
        </div>
        {role === "admin" ? (
          <select aria-label={`Função de ${user.email}`} className="min-h-9 rounded-lg border border-[#e9e3e0] bg-white px-2 text-[10px]" onChange={(event) => setSelectedRole(event.target.value)} value={selectedRole}>
            {user.role === "none" ? <option disabled value="none">Sem acesso</option> : null}
            <option value="collaborator">Colaborador</option>
            <option value="manager">Gestor</option>
            <option value="admin">Administrador</option>
          </select>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        {areas.map((area) => (
          <label className="flex items-center gap-1.5 text-[10px] text-[#766d69]" key={area.id}>
            <input
              checked={areaIds.includes(area.id)}
              onChange={(event) => setAreaIds((current) =>
                event.target.checked
                  ? [...current, area.id]
                  : current.filter((id) => id !== area.id),
              )}
              type="checkbox"
            />
            {area.name}
          </label>
        ))}
        {areas.length === 0 ? <span className="text-[10px] text-[#928884]">Sem áreas atribuídas para gerir.</span> : null}
      </div>
      {error ? <p className="mt-2 text-[10px] text-red-700" role="alert">{error}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="min-h-8 rounded-full border border-[#e9e3e0] px-4 text-[10px] font-semibold text-[#6d605b] disabled:opacity-50" disabled={saving || deleting} onClick={() => void save()} type="button">
          {saving ? "A guardar…" : "Guardar acessos"}
        </button>
        {role === "admin" && user.email.toLowerCase() !== currentEmail.toLowerCase() ? (
          <button
            className="min-h-8 rounded-full border border-red-200 px-4 text-[10px] font-semibold text-red-700 disabled:opacity-50"
            disabled={saving || deleting}
            onClick={() => void deleteAccount()}
            type="button"
          >
            {deleting ? "A apagar…" : "Apagar conta"}
          </button>
        ) : null}
      </div>
    </article>
  );
}

function MetricCard({
  metric,
}: {
  metric: {
    label: string;
    value: string;
    change: string;
    note: string;
    icon: string;
    tone: string;
  };
}) {
  return (
    <article className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
      <div className="flex items-start justify-between">
        <p className="text-[11px] font-semibold text-[#8e8581]">{metric.label}</p>
        <span className={`flex size-9 items-center justify-center rounded-xl ${metricBackground(metric.tone)} ${metricForeground(metric.tone)}`}>
          <Icon name={metric.icon} />
        </span>
      </div>
      <p className="mt-4 text-[22px] font-bold leading-none tracking-[-0.035em] text-[#302829]">{metric.value}</p>
      <div className="mt-3 flex items-center gap-1.5 text-[10px]">
        <span className={`font-bold ${metric.tone === "orange" ? "text-[#ae7d32]" : "text-[#66836c]"}`}>{metric.change}</span>
        <span className="text-[#a19894]">{metric.note}</span>
      </div>
    </article>
  );
}

function PaymentTable({
  orders,
  paymentsReady,
  compact = false,
  ebookSlugs,
  showReconciliation = false,
}: {
  orders: KitadiOrder[];
  paymentsReady: boolean;
  compact?: boolean;
  ebookSlugs?: ReadonlySet<string>;
  showReconciliation?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filtered = orders.filter((order) => {
    const matchesQuery =
      !normalizedQuery ||
      [
        order.reference,
        order.name,
        order.email,
        order.phone,
        order.productTitle,
        order.variantLabel,
        order.providerTransactionId ?? "",
        order.paymentMethod ?? "",
        order.reason ?? "",
      ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
    const matchesStatus = statusFilter === "all" || order.status === statusFilter;
    const method = paymentMethodLabel(order.paymentMethod);
    const matchesMethod = methodFilter === "all" || method === methodFilter;
    const ageDays = (Date.now() - new Date(order.createdAt).getTime()) / 86_400_000;
    const matchesPeriod =
      periodFilter === "all" ||
      ageDays <= Number(periodFilter);
    return matchesQuery && matchesStatus && matchesMethod && matchesPeriod;
  });
  const rows = compact ? filtered.slice(0, 4) : filtered;

  return (
    <div className="mt-4">
      {!compact ? (
        <div className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_170px_170px_170px]">
          <input
            aria-label="Pesquisar pagamentos"
            className="min-h-10 rounded-xl border border-[#e9e3e0] px-3 text-[11px] outline-none focus:border-[#ae7d32]"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Pesquisar referência, cliente ou produto"
            value={query}
          />
          <select
            aria-label="Filtrar por estado"
            className="min-h-10 rounded-xl border border-[#e9e3e0] bg-white px-3 text-[11px] outline-none focus:border-[#ae7d32]"
            onChange={(event) => setStatusFilter(event.target.value)}
            value={statusFilter}
          >
            <option value="all">Todos os estados</option>
            <option value="accepted">Concluídos</option>
            <option value="pending">Pendentes</option>
            <option value="rejected">Falhados</option>
            <option value="expired">Expirados</option>
            <option value="canceled">Cancelados</option>
            <option value="refunded">Reembolsados</option>
          </select>
          <select
            aria-label="Filtrar por método de pagamento"
            className="min-h-10 rounded-xl border border-[#e9e3e0] bg-white px-3 text-[11px] outline-none focus:border-[#ae7d32]"
            onChange={(event) => setMethodFilter(event.target.value)}
            value={methodFilter}
          >
            <option value="all">Todos os métodos</option>
            {[...new Set(orders.map((order) => paymentMethodLabel(order.paymentMethod)))].map((method) => (
              <option key={method} value={method}>{method}</option>
            ))}
          </select>
          <select
            aria-label="Filtrar por período"
            className="min-h-10 rounded-xl border border-[#e9e3e0] bg-white px-3 text-[11px] outline-none focus:border-[#ae7d32]"
            onChange={(event) => setPeriodFilter(event.target.value)}
            value={periodFilter}
          >
            <option value="all">Todo o período</option>
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="365">Último ano</option>
          </select>
        </div>
      ) : null}
      <ScrollTable>
      <table className="w-full min-w-[980px] text-left">
        <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_#f0ecea]">
          <tr className="border-b border-[#f0ecea] text-[9px] font-bold uppercase tracking-[0.1em] text-[#a39995]">
            <th className="py-3 pr-4">Referência / cliente</th>
            <th className="py-3 pr-4">Produto / variante</th>
            <th className="py-3 pr-4">Método</th>
            <th className="py-3 pr-4">Data</th>
            <th className="py-3 pr-4">Valor</th>
            <th className={showReconciliation ? "py-3 pr-4" : "py-3"}>Estado</th>
            {showReconciliation ? <th className="py-3">Conciliação</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f2eeec]">
          {rows.map((order) => (
            <tr className="align-top text-[10px]" key={order.reference}>
              <td className="py-3.5 pr-4">
                <p className="font-bold text-[#4a4141]">{order.name}</p>
                <p className="mt-1 text-[9px] text-[#766d69]">{order.email}</p>
                <p className="mt-0.5 text-[9px] text-[#a19894]">{order.phone}</p>
                <p className="mt-1.5 font-semibold text-[#8b5b39]">{order.reference}</p>
                {order.providerTransactionId ? (
                  <p className="mt-0.5 text-[9px] text-[#a19894]">
                    {order.paymentProvider === "wipay" ? "WiPay" : "Ref."}: {order.providerTransactionId}
                  </p>
                ) : null}
              </td>
              <td className="py-3.5 pr-4">
                <p className="font-semibold text-[#4a4141]">{order.productTitle}</p>
                <p className="mt-1 text-[9px] text-[#968c88]">{order.variantLabel}</p>
                {order.status === "accepted" && ebookSlugs?.has(order.courseSlug) ? (
                  <>
                    <p className={`mt-1.5 text-[9px] font-semibold ${order.ebookDownloadedAt ? "text-[#52765e]" : "text-[#8d692c]"}`}>
                      {order.ebookDownloadedAt
                        ? `E-book descarregado ${formatPaymentDate(order.ebookDownloadedAt)}`
                        : "E-book ainda não descarregado"}
                    </p>
                    <EbookCopyButton reference={order.reference} />
                  </>
                ) : null}
              </td>
              <td className="py-3.5 pr-4 text-[#726966]">
                <p>{paymentMethodLabel(order.paymentMethod)}</p>
                <p className="mt-1 text-[9px] text-[#a19894]">{order.paymentProvider.toUpperCase()}</p>
              </td>
              <td className="py-3.5 pr-4 text-[#968c88]">
                <p>{formatPaymentDate(order.createdAt)}</p>
                {order.paidAt ? <p className="mt-1 text-[9px] text-[#52765e]">Pago {formatPaymentDate(order.paidAt)}</p> : null}
              </td>
              <td className="py-3.5 pr-4 font-semibold text-[#554b4b]">
                {formatKz(order.amountKz)}
                {order.studentDiscountPercent && order.originalAmountKz != null ? (
                  <p className="mt-1 text-[9px] font-normal text-[#716a69]">
                    Aluno: {order.studentDiscountPercent}% sobre {formatKz(order.originalAmountKz)}
                  </p>
                ) : null}
                {order.voucherCode ? (
                  <p className="mt-1 text-[9px] font-normal text-[#716a69]">
                    Voucher {order.voucherCode} · desconto {formatKz(order.discountAmountKz ?? 0)}
                  </p>
                ) : null}
              </td>
              <td className={showReconciliation ? "py-3.5 pr-4" : "py-3.5"}>
                <StatusBadge status={paymentStatusLabel(order.status)} />
                {order.reason ? <p className="mt-1.5 max-w-48 text-[9px] leading-4 text-[#a43832]">{order.reason}</p> : null}
                {order.providerStatus ? <p className="mt-1 text-[9px] text-[#a19894]">WiPay: {order.providerStatus}</p> : null}
              </td>
              {showReconciliation ? (
                <td className="py-3.5">
                  <PaymentReconciliationCell order={order} />
                </td>
              ) : null}
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr>
              <td className="py-8 text-center text-[11px] text-[#968c88]" colSpan={showReconciliation ? 7 : 6}>
                {paymentsReady
                  ? orders.length
                    ? "Nenhum pagamento corresponde aos filtros."
                    : "Ainda não existem pagamentos registados."
                  : "Aplique a migração da tabela de pagamentos para consultar as transacções."}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      </ScrollTable>
      {!compact && orders.length > rows.length && !normalizedQuery && statusFilter === "all" && methodFilter === "all" && periodFilter === "all" ? (
        <p className="mt-3 text-[10px] text-[#968c88]">
          A mostrar as {rows.length} transacções mais recentes. Os totais incluem o histórico completo.
        </p>
      ) : null}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const style = status === "Concluído"
    ? "bg-[#edf4ee] text-[#52765e]"
    : status === "Pendente"
      ? "bg-[#fbf2df] text-[#9a702c]"
      : status === "Falhado" || status === "Expirado" || status === "Cancelado"
        ? "bg-[#fff1f0] text-[#a43832]"
      : "bg-[#f1edeb] text-[#786e6b]";
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[9px] font-bold ${style}`}>{status}</span>;
}

function paymentStatusLabel(status: KitadiOrder["status"]) {
  const labels: Record<KitadiOrder["status"], string> = {
    pending: "Pendente",
    accepted: "Concluído",
    rejected: "Falhado",
    expired: "Expirado",
    canceled: "Cancelado",
    refunded: "Reembolsado",
  };
  return labels[status];
}

function paymentMethodLabel(method: string | null) {
  if (!method) return "A aguardar método";
  const normalized = method.toLocaleLowerCase();
  if (normalized.includes("express")) return "Express";
  if (normalized.includes("reference") || normalized.includes("referência")) return "Referência";
  if (normalized.includes("card") || normalized.includes("cartão")) return "Cartão";
  return method.replaceAll("_", " ");
}

function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">{eyebrow}</p>
      <h2 className="mt-2 text-[28px] font-bold tracking-[-0.03em] text-[#302829] sm:text-[34px]">{title}</h2>
      <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#837a76]">{description}</p>
    </div>
  );
}

function SimpleStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-[18px] border border-[#eee9e6] bg-white p-5">
      <p className="text-[11px] font-semibold text-[#918783]">{label}</p>
      <p className="mt-3 text-[20px] font-bold tracking-[-0.03em] text-[#342c2d]">{value}</p>
      <p className="mt-1.5 text-[10px] text-[#a09793]">{note}</p>
    </div>
  );
}

function SectionHeading({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="text-[13px] font-bold text-[#352d2e]">{title}</h3>
        {subtitle ? <p className="mt-1 text-[10px] leading-5 text-[#9b918d]">{subtitle}</p> : null}
      </div>
      {action && onAction ? (
        <button className="shrink-0 text-[10px] font-bold text-[#8a5b38] hover:text-[#510f1d]" onClick={onAction} type="button">
          {action} <span aria-hidden="true">→</span>
        </button>
      ) : null}
    </div>
  );
}

function ProductMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] text-[#a19894] sm:hidden">{label}</p>
      <p className="mt-1 max-w-[150px] truncate text-[10px] font-semibold text-[#655c59] sm:mt-0">{value}</p>
    </div>
  );
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: string; label: string; onClick: () => void }) {
  return (
    <button
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[12px] font-semibold transition-colors ${
        active ? "bg-[#f5eeeb] text-[#5a1b29]" : "text-[#77706d] hover:bg-[#faf8f7] hover:text-[#392f30]"
      }`}
      onClick={onClick}
      type="button"
    >
      <Icon name={icon} />
      <span className="flex-1">{label}</span>
      {active ? <span className="h-5 w-[3px] rounded-full bg-[#a8792f]" /> : null}
    </button>
  );
}

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
    payments: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 10h18M7 15h3" /></>,
    objectives: <><path d="M5 19V5m0 14h15" /><path d="m8 15 3-4 3 2 5-6" /><circle cx="19" cy="7" r="1" /></>,
    commercial: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6m3-3h-6" /></>,
    waitlist: <><path d="M4 5h16M4 10h16M4 15h10M4 20h10" /><circle cx="18" cy="18" r="3" /></>,
    funnel: <><path d="M3 4h18l-7 8v6l-4 2v-8L3 4Z" /></>,
    products: <><path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" /></>,
    team: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6m3-3h-6" /></>,
    revenue: <><path d="M4 19V5m0 14h17M8 15l4-4 3 2 6-7" /></>,
    pending: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    leads: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6m3-3h-6" /></>,
    conversion: <><path d="M4 17 10 11l4 4 7-8M15 7h6v6" /></>,
    payment: <><rect x="4" y="6" width="16" height="13" rx="2" /><path d="M4 10h16m-12 5h4" /></>,
    lead: <><path d="M4 5h16v12H8l-4 3V5Z" /><path d="M8 9h8m-8 4h5" /></>,
    booking: <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 3v4m8-4v4M4 10h16m-11 5h2" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  };
  return (
    <svg aria-hidden="true" className="size-[17px] shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
      {paths[name] ?? paths.overview}
    </svg>
  );
}

function metricBackground(tone: string) {
  return tone === "gold" ? "bg-[#f8f2e7]" : tone === "orange" ? "bg-[#fbf1e7]" : tone === "plum" ? "bg-[#f3ecee]" : "bg-[#edf3ee]";
}

function metricForeground(tone: string) {
  return tone === "gold" ? "text-[#9b732c]" : tone === "orange" ? "text-[#ad703e]" : tone === "plum" ? "text-[#782f43]" : "text-[#52765e]";
}

function toneDot(tone: string) {
  return tone === "plum" ? "bg-[#8c5263]" : tone === "gold" ? "bg-[#c79a48]" : tone === "orange" ? "bg-[#d58b55]" : tone === "gray" ? "bg-[#9a9290]" : "bg-[#66836c]";
}

function toneAvatar(tone: string) {
  return tone === "plum" ? "bg-[#f2e8eb] text-[#75404f]" : tone === "gold" ? "bg-[#f8f0df] text-[#8c6a2c]" : tone === "orange" ? "bg-[#fbede2] text-[#a36e45]" : tone === "gray" ? "bg-[#efecea] text-[#7a716d]" : "bg-[#eaf1eb] text-[#57745d]";
}

function initials(email: string) {
  const name = email.includes("@") ? email.split("@")[0] ?? "" : email;
  const parts = name.split(email.includes("@") ? /[._-]/ : /\s+/).filter(Boolean);
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2)).toUpperCase();
}
