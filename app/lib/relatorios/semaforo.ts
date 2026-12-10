export type EstadoPendente = "feito" | "parcial" | "nao_feito";
export type CorSemaforo = "verde" | "amarelo" | "vermelho";

export type PendenteSemaforo = {
  estado: EstadoPendente;
  /** Adiamentos registados no Top 3 anterior, antes da avaliação actual. */
  vezesAdiada: number;
};

export type ResultadoSemaforo = {
  cor: CorSemaforo;
  motivo: string;
  feitos: number;
  total: number;
};

export function calcularSemaforo(pendentes: readonly PendenteSemaforo[]): ResultadoSemaforo {
  let feitos = 0;
  let parciais = 0;
  let naoFeitos = 0;
  let maisAdiado = 0;

  for (const pendente of pendentes) {
    if (!Number.isSafeInteger(pendente.vezesAdiada) || pendente.vezesAdiada < 0) {
      throw new Error("O número de adiamentos do pendente é inválido.");
    }

    switch (pendente.estado) {
      case "feito":
        feitos += 1;
        break;
      case "parcial":
        parciais += 1;
        break;
      case "nao_feito":
        naoFeitos += 1;
        break;
      default:
        throw new Error("O estado do pendente é inválido.");
    }

    // O adiamento actual conta para o semáforo, mesmo antes de existir uma continuação.
    const adiamentos = pendente.vezesAdiada + (pendente.estado === "feito" ? 0 : 1);
    if (!Number.isSafeInteger(adiamentos)) {
      throw new Error("O número de adiamentos do pendente é inválido.");
    }
    maisAdiado = Math.max(maisAdiado, adiamentos);
  }

  const cor: CorSemaforo = naoFeitos >= 2 || maisAdiado >= 3
    ? "vermelho"
    : parciais > 0 || naoFeitos > 0
      ? "amarelo"
      : "verde";
  const total = pendentes.length;
  const partes = total === 0
    ? ["Sem pendentes de ontem"]
    : [`${feitos} de ${total} ${total === 1 ? "pendente cumprido" : "pendentes cumpridos"}`];
  if (parciais > 0) partes.push(`${parciais} ${parciais === 1 ? "parcial" : "parciais"}`);
  if (naoFeitos > 0) partes.push(`${naoFeitos} ${naoFeitos === 1 ? "não feito" : "não feitos"}`);
  if (maisAdiado >= 3) partes.push("há um pendente adiado 3 ou mais vezes");

  return {
    cor,
    motivo: partes.join("; "),
    feitos,
    total,
  };
}
