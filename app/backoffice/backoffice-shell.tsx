"use client";

import { useState, type ReactNode } from "react";
import { dashboardNavigation, type BackofficeRole, type DashboardSection } from "./dashboard-data";
import { caminhoSecao, podeAbrirSecao } from "./navigation";
import NameButton from "./name-button";
import NotificationBell from "./notification-bell";

const titulos: Record<DashboardSection, string> = {
  overview: "Visão geral", payments: "Pagamentos", attendees: "Participantes",
  waitlist: "Lista de espera", objectives: "Objectivos", relatorios: "Relatórios", projectos: "Projectos",
  orcamentacao: "Orçamentação",
  commercial: "Área comercial", funnel: "Funil do site", products: "Catálogo",
  vouchers: "Vouchers", team: "Equipa e acessos",
};

export default function BackofficeShell({
  role, email, activeSection, onNavigate, children,
}: {
  role: BackofficeRole;
  email: string;
  activeSection: DashboardSection;
  onNavigate?: (section: DashboardSection, targetId?: string | null) => void;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const visible = dashboardNavigation.filter((item) => podeAbrirSecao(role, item.id));

  function navigate(section: DashboardSection, targetId: string | null = null) {
    if (!podeAbrirSecao(role, section)) return;
    setSidebarOpen(false);
    if (onNavigate) onNavigate(section, targetId);
    else window.location.assign(caminhoSecao(section, targetId));
  }

  function navItem(item: (typeof dashboardNavigation)[number]) {
    const active = activeSection === item.id;
    const className = `flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[12px] font-semibold transition-colors ${
      active ? "bg-[#f5eeeb] text-[#5a1b29]" : "text-[#77706d] hover:bg-[#faf8f7] hover:text-[#392f30]"
    }`;
    const contents = <><Icon name={item.id} /><span className="flex-1">{item.label}</span>{active ? <span className="h-5 w-[3px] rounded-full bg-[#a8792f]" /> : null}</>;
    return onNavigate
      ? <button aria-current={active ? "page" : undefined} className={className} key={item.id} onClick={() => navigate(item.id)} type="button">{contents}</button>
      : <a aria-current={active ? "page" : undefined} className={className} key={item.id} href={caminhoSecao(item.id)}>{contents}</a>;
  }

  return (
    <div className="min-h-svh bg-[#f7f5f3] text-[#252021] lg:flex">
      {sidebarOpen ? <button aria-label="Fechar menu" className="fixed inset-0 z-30 bg-[#211d1e]/40 lg:hidden" onClick={() => setSidebarOpen(false)} type="button" /> : null}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[270px] flex-col overflow-y-auto border-r border-[#ece7e4] bg-white px-5 py-6 transition-transform lg:sticky lg:top-0 lg:h-svh lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <a aria-label="Kitadi — abrir site" className="flex items-center gap-3 px-2" href="/" rel="noreferrer" target="_blank">
          <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-2xl bg-[#510f1d] text-[18px] font-bold text-[#e2bd72]">K</span>
          <span><span className="block text-[15px] font-bold tracking-[0.12em] text-[#351018]">KITADI</span><span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#a99d99]">Gestão e crescimento</span></span>
        </a>
        <div className="mt-10"><p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#afa5a1]">Workspace</p><nav aria-label="Navegação do back office" className="mt-3 space-y-1">{visible.filter((item) => item.group === "workspace").map(navItem)}</nav></div>
        <div className="mt-8"><p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#afa5a1]">Gestão</p><nav aria-label="Gestão" className="mt-3 space-y-1">{visible.filter((item) => item.group === "manage").map(navItem)}</nav></div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[#ece7e4] bg-white/90 px-5 backdrop-blur-md sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <button aria-label="Abrir menu" className="flex size-10 items-center justify-center rounded-xl border border-[#eee8e5] text-[#510f1d] lg:hidden" onClick={() => setSidebarOpen(true)} type="button"><Icon name="menu" /></button>
            <div className="min-w-0"><p className="truncate text-[11px] font-medium text-[#a29793]">Back office <span className="mx-1.5">/</span> {titulos[activeSection]}</p><h1 className="mt-0.5 truncate text-[17px] font-bold text-[#302829]">{titulos[activeSection]}</h1></div>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <span className="hidden items-center gap-2 rounded-full border border-[#eee8e5] px-3 py-2 text-[11px] font-semibold text-[#756d69] sm:inline-flex"><span className="size-1.5 rounded-full bg-[#66836c]" />Pagamentos, produtos e analytics reais</span>
            <NotificationBell onOpen={navigate} />
            <NameButton email={email} />
          </div>
        </header>
        <main className="mx-auto max-w-[1480px] px-5 py-7 sm:px-8 sm:py-9 lg:px-10">{children}</main>
      </div>
    </div>
  );
}

export function Icon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
    payments: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 10h18M7 15h3" /></>,
    objectives: <><path d="M5 19V5m0 14h15" /><path d="m8 15 3-4 3 2 5-6" /><circle cx="19" cy="7" r="1" /></>,
    relatorios: <><path d="M6 3h9l3 3v15H6zM14 3v4h4M9 11h6M9 15h6M9 19h4" /></>,
    projectos: <><path d="M3 7h7l2 2h9v10H3z" /><path d="M3 7V5h7l2 2" /></>,
    orcamentacao: <><path d="M4 19V5m0 14h16" /><path d="m7 15 3-4 3 2 5-7" /><circle cx="18" cy="6" r="1" /></>,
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
  return <svg aria-hidden="true" className="size-[17px] shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">{paths[name] ?? paths.overview}</svg>;
}
