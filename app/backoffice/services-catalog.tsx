"use client";

import { useCallback, useEffect, useState } from "react";
import { messageFromApiBody } from "../lib/api-error-messages";
import type { ServiceRecord } from "../lib/service-types";
import { formatKz } from "./dashboard-data";
import { sumKzAmounts } from "../lib/money";
import { loadServicesWithStats, type ServiceSalesStats } from "./service-catalog-client";
import ServiceEditor from "./service-editor";

export default function ServicesCatalog() {
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [stats, setStats] = useState<ServiceSalesStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ServiceRecord | null>(null);
  const [creating, setCreating] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const loaded = await loadServicesWithStats();
      setServices(loaded.services);
      setStats(loaded.stats);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar os serviços.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function remove(service: ServiceRecord) {
    if (!window.confirm(`Apagar o serviço “${service.name}”? Se já tiver sido usado, será arquivado para preservar o histórico.`)) {
      return;
    }
    setError("");
    try {
      const response = await fetch(`/api/backoffice/services/${service.id}`, { method: "DELETE" });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível apagar o serviço."));
      }
      if (typeof result === "object" && result !== null && "archived" in result && result.archived === true) {
        setServices((current) => current.map((item) =>
          item.id === service.id ? { ...item, active: false } : item,
        ));
      } else {
        setServices((current) => current.filter((item) => item.id !== service.id));
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Não foi possível apagar o serviço.");
    }
  }

  function save(service: ServiceRecord) {
    setServices((current) => current.some((item) => item.id === service.id)
      ? current.map((item) => item.id === service.id ? service : item)
      : [...current, service].sort((a, b) => a.name.localeCompare(b.name, "pt")));
    setEditing(null);
    setCreating(false);
  }

  const totalSales = stats
    ? Object.values(stats.byService).reduce((total, item) => total + item.sales, 0)
    : null;
  const totalRevenue = stats ? sumKzAmounts([stats.checkoutRevenueKz, stats.manualRevenueKz]) : null;

  return (
    <>
      <div className="mt-7 grid gap-4 sm:grid-cols-3">
        <StatCard label="Serviços no catálogo" value={String(services.length).padStart(2, "0")} note={`${services.filter((item) => item.active).length} disponíveis`} />
        <StatCard
          label="Vendas confirmadas"
          value={totalSales === null ? "—" : String(totalSales)}
          note={stats === null ? "pagamentos indisponíveis" : "total de pagamentos aceites"}
        />
        <StatCard
          label="Receita confirmada"
          value={totalRevenue === null ? "—" : formatKz(totalRevenue)}
          note={stats === null ? "pagamentos indisponíveis" : `Checkout ${formatKz(stats.checkoutRevenueKz)} · Manual ${formatKz(stats.manualRevenueKz)}`}
        />
      </div>
      <section className="mt-5 overflow-hidden rounded-[22px] border border-[#eee9e6] bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-[#f0ecea] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h3 className="text-[14px] font-bold text-[#342c2d]">Serviços</h3>
            <p className="mt-1 text-[11px] text-[#9b918d]">Disponíveis no CRM e nos pagamentos manuais. Serviços usados são arquivados em vez de apagados.</p>
          </div>
          <button
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#510f1d] px-5 text-[11px] font-semibold text-white"
            onClick={() => setCreating(true)}
            type="button"
          >
            Criar serviço
          </button>
        </div>
        {error ? (
          <div className="flex items-center justify-between gap-3 border-b border-[#f0ecea] px-5 py-3 text-[11px] text-red-800 sm:px-6" role="alert">
            <span>{error}</span>
            <button className="font-semibold underline" onClick={() => void reload()} type="button">Tentar novamente</button>
          </div>
        ) : null}
        {loading ? <p className="px-5 py-5 text-[11px] text-[#938783]">A carregar serviços…</p> : null}
        {!loading && services.length === 0 ? <p className="px-5 py-5 text-[11px] text-[#938783]">Ainda não há serviços cadastrados.</p> : null}
        <div className="divide-y divide-[#f1edeb]">
          {services.map((service) => (
            <article className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6" key={service.id}>
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-[#3a3233]">{service.name}</p>
                <p className="mt-1 text-[10px] text-[#8b817d]">{service.description || "Sem descrição"}</p>
                <p className="mt-1 text-[10px] text-[#8b817d]">
                  Preço de referência: {service.reference_amount_kz === null ? "variável" : formatKz(service.reference_amount_kz)}
                  {" · "}
                  {service.active ? "Disponível" : "Arquivado"}
                </p>
                <p className="mt-1 text-[10px] font-semibold text-[#655c59]">
                  Vendas: {stats ? stats.byService[service.id]?.sales ?? 0 : "—"}
                  {" · "}
                  Receita: {stats ? formatKz(stats.byService[service.id]?.revenueKz ?? 0) : "—"}
                </p>
              </div>
              <div className="flex shrink-0 gap-3">
                <button className="text-[10px] font-semibold text-[#762838] hover:underline" onClick={() => setEditing(service)} type="button">Editar</button>
                <button className="text-[10px] font-semibold text-red-700 hover:underline" onClick={() => void remove(service)} type="button">Apagar</button>
              </div>
            </article>
          ))}
        </div>
      </section>
      {creating || editing ? (
        <ServiceEditor
          key={editing?.id ?? "new-service"}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={save}
          service={editing}
        />
      ) : null}
    </>
  );
}

function StatCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-[18px] border border-[#eee9e6] bg-white p-5">
      <p className="text-[11px] font-semibold text-[#918783]">{label}</p>
      <p className="mt-3 text-[20px] font-bold tracking-[-0.03em] text-[#342c2d]">{value}</p>
      <p className="mt-1.5 text-[10px] text-[#a09793]">{note}</p>
    </div>
  );
}
