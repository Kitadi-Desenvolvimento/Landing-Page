export function dataPT(data: string | null | undefined) {
  if (!data) return "—";
  const [ano, mes, dia] = data.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : "—";
}

export function horaLuanda(data: string | null | undefined) {
  return data ? new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Luanda", hour: "2-digit", minute: "2-digit" }).format(new Date(data)) : "—";
}

export function corSemaforo(cor: string | null | undefined) {
  return cor === "verde" ? "🟢" : cor === "amarelo" ? "🟡" : cor === "vermelho" ? "🔴" : "—";
}
