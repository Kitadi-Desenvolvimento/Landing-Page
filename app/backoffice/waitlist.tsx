"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { DashboardProduct } from "./dashboard-data";
import { formatPaymentDate } from "./dashboard-data";

type WaitlistEntry = {
  id: string;
  product_slug: string;
  name: string;
  phone: string;
  email: string;
  created_at: string;
};

function isWaitlistResponse(value: unknown): value is { entries: WaitlistEntry[]; count: number } {
  if (typeof value !== "object" || value === null || !("entries" in value) ||
      !Array.isArray(value.entries) || !("count" in value) ||
      typeof value.count !== "number") return false;
  return value.entries.every((entry: unknown) =>
    typeof entry === "object" && entry !== null &&
    ["id", "product_slug", "name", "phone", "email", "created_at"].every(
      (key) => key in entry && typeof (entry as Record<string, unknown>)[key] === "string",
    ),
  );
}

export default function Waitlist({ products }: { products: DashboardProduct[] }) {
  const [product, setProduct] = useState("");
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["waitlist", product, page],
    queryFn: async (): Promise<{ entries: WaitlistEntry[]; count: number }> => {
      const params = new URLSearchParams({ product, page: String(page) });
      const response = await fetch(`/api/backoffice/waitlist?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível carregar a lista de espera. Verifique a migração no Supabase e tente novamente.");
      const body: unknown = await response.json();
      if (!isWaitlistResponse(body)) throw new Error("A resposta da lista de espera é inválida.");
      return body;
    },
  });
  const titles = new Map(products.map((item) => [item.slug, item.title]));

  return (
    <section>
      <h2 className="text-2xl font-bold text-[#342c2d]">Lista de espera</h2>
      <p className="mt-2 text-sm text-[#766b66]">Pessoas interessadas em serem contactadas sobre os produtos.</p>
      <label className="mt-6 block max-w-sm text-xs font-semibold text-[#5e5552]">
        Filtrar por produto
        <select className="mt-2 block w-full rounded-xl border border-[#e9e3e0] bg-white px-3 py-3" onChange={(event) => { setProduct(event.target.value); setPage(0); }} value={product}>
          <option value="">Todos os produtos</option>
          {products.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}
        </select>
      </label>
      {query.isLoading ? <p className="mt-6 text-sm">A carregar…</p> : null}
      {query.isError ? <div className="mt-6 text-sm text-[#a43832]" role="alert">{query.error.message} <button className="underline" onClick={() => query.refetch()} type="button">Tentar novamente</button></div> : null}
      {query.data ? (
        <>
          <p className="mt-6 text-xs text-[#766b66]">{query.data.count} inscrições</p>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-[#eee9e6] bg-white">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-[#fcfbfa] text-xs text-[#766b66]"><tr>{["Produto", "Nome", "Telefone", "E-mail", "Inscrição"].map((heading) => <th className="px-4 py-3" key={heading}>{heading}</th>)}</tr></thead>
              <tbody>
                {query.data.entries.map((entry) => (
                  <tr className="border-t border-[#eee9e6]" key={entry.id}>
                    <td className="px-4 py-3">{titles.get(entry.product_slug) ?? entry.product_slug}</td>
                    <td className="px-4 py-3">{entry.name}</td>
                    <td className="px-4 py-3">{entry.phone}</td>
                    <td className="px-4 py-3">{entry.email}</td>
                    <td className="px-4 py-3">{formatPaymentDate(entry.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {query.data.entries.length === 0 ? <p className="p-5 text-sm text-[#766b66]">Ainda não há inscrições para este filtro.</p> : null}
          </div>
          <div className="mt-4 flex items-center gap-4 text-sm">
            <button className="text-[#762838] disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)} type="button">Anterior</button>
            <span>Página {page + 1}</span>
            <button className="text-[#762838] disabled:opacity-40" disabled={(page + 1) * 50 >= query.data.count} onClick={() => setPage(page + 1)} type="button">Seguinte</button>
          </div>
        </>
      ) : null}
    </section>
  );
}
