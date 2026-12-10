"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function RelatoriosTabs({ admin }: { admin: boolean }) {
  const pathname = usePathname();
  const links = [
    ...(admin ? [{ href: "/backoffice/relatorios", label: "Dashboard" }] : []),
    { href: "/backoffice/relatorios/novo", label: "Novo relatório" },
    { href: "/backoffice/relatorios/meus", label: "Os meus relatórios" },
    ...(admin ? [
      { href: "/backoffice/relatorios/hoje", label: "Hoje" },
      { href: "/backoffice/relatorios/pendentes", label: "Pendentes e atrasos" },
    ] : []),
  ];
  return (
    <nav aria-label="Secções de relatórios" className="mb-6 overflow-x-auto">
      <div className="inline-flex min-w-max rounded-full border border-[#e9e3df] bg-white p-1">
        {links.map((link) => {
          const active = pathname === link.href;
          return <Link aria-current={active ? "page" : undefined} className={`rounded-full px-5 py-2 text-[11px] font-semibold transition ${active ? "bg-[#510f1d] !text-white" : "!text-[#716a69] hover:bg-[#f7f3f0]"}`} href={link.href} key={link.href}>{link.label}</Link>;
        })}
      </div>
    </nav>
  );
}
