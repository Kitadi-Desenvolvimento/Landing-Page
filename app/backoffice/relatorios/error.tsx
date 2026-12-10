"use client";

export default function RelatoriosError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section><h1 className="text-xl font-bold">Não foi possível carregar os relatórios</h1><p className="mt-3 text-sm">Confirme o acesso e se as migrações dos relatórios foram aplicadas.</p><button className="mt-4 rounded-full bg-[#510f1d] px-5 py-3 text-sm text-white" onClick={reset}>Tentar novamente</button></section>;
}
