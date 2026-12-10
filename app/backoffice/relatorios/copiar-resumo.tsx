"use client";

import { useState } from "react";

export default function CopiarResumo({ texto }: { texto: string }) {
  const [mensagem, setMensagem] = useState("");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setMensagem("Resumo copiado.");
    } catch {
      setMensagem("Não foi possível copiar o resumo.");
    }
  }
  return <div className="mt-4"><button className="min-h-10 rounded-full border border-[#ded7d4] px-4 text-sm font-semibold text-[#510f1d]" type="button" onClick={() => void copiar()}>Copiar resumo</button>{mensagem ? <span className="ml-3 text-sm" role="status">{mensagem}</span> : null}</div>;
}
