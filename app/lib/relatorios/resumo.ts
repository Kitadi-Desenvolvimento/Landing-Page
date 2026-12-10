import { calcularSemaforo, type CorSemaforo, type PendenteSemaforo } from "./semaforo.ts";

export type TipoCausa =
  | "dependencia_terceiros"
  | "falta_recurso"
  | "prioridade_mudou"
  | "esquecimento"
  | "outro";

type PendenteBase = PendenteSemaforo & {
  tarefa: string;
};

export type PendenteResumo =
  | (PendenteBase & { estado: "feito" })
  | (PendenteBase & {
      estado: "parcial" | "nao_feito";
      motivo: string;
      tipoCausa: TipoCausa;
      novaData: string;
      precisaDo: boolean;
      precisaDoDetalhe?: string | null;
      incluirTop3: boolean;
    });

export type DadosResumo = {
  /** Data de calendário em Luanda, no formato AAAA-MM-DD. */
  data: string;
  nome: string;
  funcao: string;
  pendentesOntem: readonly PendenteResumo[];
  resultados: readonly { descricao: string; valor?: string | null }[];
  pendentesAbertos: readonly { tarefa: string; dono: string; prazo: string; proximoPasso: string }[];
  bloqueios: readonly {
    descricao: string;
    urgencia: "baixa" | "media" | "alta";
    mitigacao: string;
    precisaDo: boolean;
  }[];
  top3: readonly { tarefa: string; resultadoEsperado: string }[];
};

const causas: Record<TipoCausa, string> = {
  dependencia_terceiros: "Dependência de terceiros",
  falta_recurso: "Falta de recurso",
  prioridade_mudou: "Prioridade mudou",
  esquecimento: "Esquecimento",
  outro: "Outro",
};

const urgencias = { baixa: "Baixa", media: "Média", alta: "Alta" } as const;
const cores: Record<CorSemaforo, string> = { verde: "🟢", amarelo: "🟡", vermelho: "🔴" };

function dataPortuguesa(data: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data.startsWith("0000-")) {
    throw new Error("A data do relatório ou do prazo é inválida.");
  }
  const instante = new Date(`${data}T00:00:00Z`);
  if (Number.isNaN(instante.getTime()) || instante.toISOString().slice(0, 10) !== data) {
    throw new Error("A data do relatório ou do prazo é inválida.");
  }
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function descreverPendente(pendente: PendenteResumo) {
  if (pendente.estado === "feito") return `- Feito — ${pendente.tarefa}`;

  const estado = pendente.estado === "parcial" ? "Parcial" : "Não feito";
  const causa = causas[pendente.tipoCausa];
  if (
    !pendente.motivo.trim() ||
    !causa ||
    typeof pendente.precisaDo !== "boolean" ||
    typeof pendente.incluirTop3 !== "boolean" ||
    (pendente.precisaDo && !pendente.precisaDoDetalhe?.trim())
  ) {
    throw new Error("Preencha a justificação e a necessidade de apoio da Direcção.");
  }
  const apoio = pendente.precisaDo ? `Sim — ${pendente.precisaDoDetalhe?.trim()}` : "Não";
  return [
    `- ${estado} — ${pendente.tarefa}`,
    `  Motivo: ${pendente.motivo.trim()}`,
    `  Tipo de causa: ${causa}`,
    `  Nova data: ${dataPortuguesa(pendente.novaData)}`,
    `  Precisa da DO: ${apoio}`,
    `  Incluir no Top 3 de amanhã: ${pendente.incluirTop3 ? "Sim" : "Não"}`,
  ].join("\n");
}

export function gerarResumo(dados: DadosResumo): string {
  if (
    dados.resultados.length < 1 || dados.resultados.length > 3 ||
    dados.resultados.some((resultado) => !resultado.descricao.trim())
  ) {
    throw new Error("Indique entre um e três resultados do dia.");
  }
  if (
    dados.top3.length !== 3 ||
    dados.top3.some((item) => !item.tarefa.trim() || !item.resultadoEsperado.trim())
  ) {
    throw new Error("Preencha exactamente três tarefas e os respectivos resultados esperados.");
  }
  if (dados.pendentesOntem.some((pendente) => !pendente.tarefa.trim())) {
    throw new Error("A tarefa de um pendente de ontem está em falta.");
  }
  const semaforo = calcularSemaforo(dados.pendentesOntem);
  const pendentes = dados.pendentesOntem.map(descreverPendente);
  const resultados = dados.resultados.map(({ descricao, valor }) =>
    `- ${descricao}${valor?.trim() ? ` — ${valor.trim()}` : ""}`,
  );
  const abertos = dados.pendentesAbertos.map(({ tarefa, dono, prazo, proximoPasso }) =>
    `- ${tarefa} | Dono: ${dono} | Prazo: ${dataPortuguesa(prazo)} | Próximo passo: ${proximoPasso}`,
  );
  const bloqueios = dados.bloqueios.map(({ descricao, urgencia, mitigacao, precisaDo }) => {
    const nomeUrgencia = urgencias[urgencia];
    if (!nomeUrgencia || typeof precisaDo !== "boolean") {
      throw new Error("A urgência ou a necessidade de apoio da Direcção é inválida.");
    }
    return `- ${descricao} | Urgência: ${nomeUrgencia} | Mitigação: ${mitigacao} | Precisa da DO: ${precisaDo ? "Sim" : "Não"}`;
  });
  const top3 = dados.top3.map(({ tarefa, resultadoEsperado }, indice) =>
    `${indice + 1}. ${tarefa} — Resultado esperado: ${resultadoEsperado}`,
  );

  return [
    `🔵 RELATÓRIO DIÁRIO | ${dataPortuguesa(dados.data)}`,
    `${dados.nome} | ${dados.funcao}`,
    `Estado: ${cores[semaforo.cor]} — ${semaforo.motivo}`,
    "",
    `🔁 PENDENTES DE ONTEM: ${semaforo.feitos}/${semaforo.total}`,
    ...(pendentes.length ? pendentes : ["—"]),
    "",
    "💥 RESULTADOS DO DIA",
    ...resultados,
    "",
    "⏳ PENDENTES ABERTOS",
    ...(abertos.length ? abertos : ["—"]),
    "",
    "⚠️ BLOQUEIOS / RISCOS",
    ...(bloqueios.length ? bloqueios : ["—"]),
    "",
    "🔜 TOP 3 AMANHÃ",
    ...top3,
  ].join("\n");
}
