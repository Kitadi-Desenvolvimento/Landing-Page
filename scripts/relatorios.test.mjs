import assert from "node:assert/strict";
import test from "node:test";
import { calcularSemaforo } from "../app/lib/relatorios/semaforo.ts";
import { gerarResumo } from "../app/lib/relatorios/resumo.ts";
import { validarSubmissao } from "../app/lib/relatorios/validacao.ts";
import { reconciliarContinuacoes } from "../app/lib/relatorios/continuacoes.ts";
import { caminhoSecao, podeAbrirSecao } from "../app/backoffice/navigation.ts";
import { reportDateRange } from "../app/lib/objective-periods.ts";
import { consolidarDashboard } from "../app/lib/relatorios/dashboard.ts";
import { criarPdfRelatorio, secoesRelatorio } from "../app/lib/relatorios/pdf.ts";
import { PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from "@cantoo/pdf-lib";

test("o semáforo reflecte os pendentes e conta o adiamento actual", () => {
  const pendente = (estado, vezesAdiada = 0) => ({ estado, vezesAdiada });
  assert.deepEqual(calcularSemaforo([]), {
    cor: "verde", motivo: "Sem pendentes de ontem", feitos: 0, total: 0,
  });
  assert.equal(calcularSemaforo([pendente("feito"), pendente("feito")]).cor, "verde");
  assert.equal(calcularSemaforo([pendente("feito"), pendente("parcial")]).cor, "amarelo");
  assert.equal(calcularSemaforo([pendente("nao_feito")]).cor, "amarelo");
  assert.equal(calcularSemaforo([pendente("nao_feito"), pendente("nao_feito")]).cor, "vermelho");
  assert.equal(calcularSemaforo([pendente("parcial", 2)]).cor, "vermelho");
  assert.equal(calcularSemaforo([pendente("feito", 2)]).cor, "verde");
  assert.equal(calcularSemaforo([pendente("feito", 3)]).cor, "vermelho");
  assert.equal(calcularSemaforo([pendente("parcial", 2)]).motivo,
    "0 de 1 pendente cumprido; 1 parcial; há um pendente adiado 3 ou mais vezes");
  assert.equal(calcularSemaforo([pendente("nao_feito"), pendente("nao_feito")]).motivo,
    "0 de 2 pendentes cumpridos; 2 não feitos");
  assert.throws(() => calcularSemaforo([pendente("feito", -1)]), /adiamentos/);
  assert.throws(() => calcularSemaforo([pendente("desconhecido")]), /estado/);
});

test("o resumo contém todos os dados e explica pendentes parciais e não feitos", () => {
  const resumo = gerarResumo({
    data: "2027-01-16",
    nome: "Ana",
    funcao: "Comercial",
    pendentesOntem: [
      { tarefa: "Contactar cliente", estado: "feito", vezesAdiada: 0 },
      {
        tarefa: "Enviar proposta", estado: "parcial", vezesAdiada: 0, motivo: "Falta confirmação",
        tipoCausa: "dependencia_terceiros", novaData: "2027-01-17", precisaDo: true,
        precisaDoDetalhe: "Validar preço", incluirTop3: true,
      },
      {
        tarefa: "Fechar contrato", estado: "nao_feito", vezesAdiada: 0, motivo: "Prioridade alterada",
        tipoCausa: "prioridade_mudou", novaData: "2027-01-18", precisaDo: false, incluirTop3: false,
      },
    ],
    resultados: [{ descricao: "Contactos efectuados", valor: "0" }, { descricao: "Proposta preparada" }],
    pendentesAbertos: [{ tarefa: "Aguardar resposta", dono: "Ana", prazo: "2027-01-20", proximoPasso: "Telefonar" }],
    bloqueios: [{ descricao: "Falta informação", urgencia: "alta", mitigacao: "Pedir dados", precisaDo: true }],
    top3: [
      { tarefa: "Enviar proposta", resultadoEsperado: "Proposta enviada" },
      { tarefa: "Confirmar reunião", resultadoEsperado: "Reunião marcada" },
      { tarefa: "Acompanhar cliente", resultadoEsperado: "Resposta recebida" },
    ],
  });

  assert.equal(resumo, [
    "🔵 RELATÓRIO DIÁRIO | 16/01/2027",
    "Ana | Comercial",
    "Estado: 🟡 — 1 de 3 pendentes cumpridos; 1 parcial; 1 não feito",
    "",
    "🔁 PENDENTES DE ONTEM: 1/3",
    "- Feito — Contactar cliente",
    "- Parcial — Enviar proposta",
    "  Motivo: Falta confirmação",
    "  Tipo de causa: Dependência de terceiros",
    "  Nova data: 17/01/2027",
    "  Precisa da DO: Sim — Validar preço",
    "  Incluir no Top 3 de amanhã: Sim",
    "- Não feito — Fechar contrato",
    "  Motivo: Prioridade alterada",
    "  Tipo de causa: Prioridade mudou",
    "  Nova data: 18/01/2027",
    "  Precisa da DO: Não",
    "  Incluir no Top 3 de amanhã: Não",
    "",
    "💥 RESULTADOS DO DIA",
    "- Contactos efectuados — 0",
    "- Proposta preparada",
    "",
    "⏳ PENDENTES ABERTOS",
    "- Aguardar resposta | Dono: Ana | Prazo: 20/01/2027 | Próximo passo: Telefonar",
    "",
    "⚠️ BLOQUEIOS / RISCOS",
    "- Falta informação | Urgência: Alta | Mitigação: Pedir dados | Precisa da DO: Sim",
    "",
    "🔜 TOP 3 AMANHÃ",
    "1. Enviar proposta — Resultado esperado: Proposta enviada",
    "2. Confirmar reunião — Resultado esperado: Reunião marcada",
    "3. Acompanhar cliente — Resultado esperado: Resposta recebida",
  ].join("\n"));
});

test("o resumo indica blocos opcionais vazios e rejeita datas ou justificação inválidas", () => {
  const base = {
    data: "2028-02-29", nome: "Ana", funcao: "Comercial",
    pendentesOntem: [], resultados: [{ descricao: "Resultado" }],
    pendentesAbertos: [], bloqueios: [],
    top3: [
      { tarefa: "A", resultadoEsperado: "A concluído" },
      { tarefa: "B", resultadoEsperado: "B concluído" },
      { tarefa: "C", resultadoEsperado: "C concluído" },
    ],
  };
  const resumo = gerarResumo(base);
  assert.match(resumo, /29\/02\/2028/);
  assert.match(resumo, /🔁 PENDENTES DE ONTEM: 0\/0\n—/);
  assert.match(resumo, /⏳ PENDENTES ABERTOS\n—/);
  assert.match(resumo, /⚠️ BLOQUEIOS \/ RISCOS\n—/);
  assert.throws(() => gerarResumo({ ...base, data: "2027-02-29" }), /data.*inválida/i);
  assert.throws(() => gerarResumo({ ...base, top3: base.top3.slice(0, 2) }), /três tarefas/);
  assert.throws(() => gerarResumo({ ...base, resultados: [] }), /resultados do dia/);
  assert.throws(() => gerarResumo({
    ...base,
    pendentesOntem: [{
      tarefa: "A", estado: "nao_feito", vezesAdiada: 0, motivo: "",
      tipoCausa: "outro", novaData: "2028-02-29", precisaDo: false, incluirTop3: true,
    }],
  }), /justificação/);
  assert.throws(() => gerarResumo({
    ...base,
    pendentesOntem: [{
      tarefa: "A", estado: "parcial", vezesAdiada: 0, motivo: "Aguardando",
      tipoCausa: "outro", novaData: "2028-02-29", precisaDo: true, incluirTop3: true,
    }],
  }), /Direcção/);
});

test("a validação de submissão exige justificação, prazo e continuação dos pendentes", () => {
  const top3Id = "00000000-0000-4000-8000-000000000001";
  const dados = {
    pendentes: [{
      id: "00000000-0000-4000-8000-000000000002", top3Id, tarefa: "Contactar",
      resultadoEsperado: "Resposta", vezesAdiada: 0, estado: "nao_feito",
      motivo: "Aguarda resposta", tipoCausa: "dependencia_terceiros", novaData: "2027-01-16",
      precisaDo: false, precisaDoDetalhe: "", incluirTop3: true,
    }],
    resultados: [{ descricao: "Contacto efectuado", valor: "" }], abertos: [], bloqueios: [],
    top3: [
      { tarefa: "Contactar", resultadoEsperado: "Resposta", origemId: top3Id },
      { tarefa: "B", resultadoEsperado: "B concluído", origemId: "" },
      { tarefa: "C", resultadoEsperado: "C concluído", origemId: "" },
    ],
    resumoTexto: "Resumo",
  };
  const hoje = "2027-01-16";
  assert.equal(validarSubmissao(dados, hoje).ok, true);
  for (const campo of ["motivo", "tipoCausa", "novaData"]) {
    const invalido = { ...dados, pendentes: [{ ...dados.pendentes[0], [campo]: "" }] };
    assert.equal(validarSubmissao(invalido, hoje).ok, false, campo);
  }
  assert.equal(validarSubmissao({
    ...dados, pendentes: [{ ...dados.pendentes[0], novaData: "2027-01-15" }],
  }, hoje).ok, false);
  assert.equal(validarSubmissao({
    ...dados, pendentes: [{ ...dados.pendentes[0], precisaDo: true }],
  }, hoje).ok, false);
  assert.equal(validarSubmissao({
    ...dados, top3: dados.top3.map((t) => ({ ...t, origemId: "" })),
  }, hoje).ok, false);
  const corrigidoComTop3Usado = { ...dados, pendentes: [{ ...dados.pendentes[0], estado: "feito" }] };
  assert.equal(validarSubmissao(corrigidoComTop3Usado, hoje).ok, false);
  assert.equal(validarSubmissao(corrigidoComTop3Usado, hoje, true).ok, true);
  assert.equal(validarSubmissao({ ...corrigidoComTop3Usado, resultados: [] }, hoje, true).ok, false);
  assert.equal(validarSubmissao({ ...dados, resultados: [] }, hoje).ok, false);
  assert.equal(validarSubmissao({ ...dados, top3: dados.top3.slice(0, 2) }, hoje).ok, false);
});

test("continuações ocupam vagas sem apagar tarefas livres e são removidas quando desmarcadas", () => {
  const pendente = { top3Id: "id", tarefa: "Continuar", resultadoEsperado: "Concluído", estado: "parcial", incluirTop3: true };
  const vazio = { tarefa: "", resultadoEsperado: "", origemId: "" };
  const livre = { tarefa: "Outra", resultadoEsperado: "Resultado", origemId: "" };
  const base = { pendentes: [pendente], top3: [livre, vazio] };
  const reconciliado = reconciliarContinuacoes(base);
  assert.deepEqual(reconciliado.top3, [livre, { tarefa: "Continuar", resultadoEsperado: "Concluído", origemId: "id" }]);
  assert.deepEqual(reconciliarContinuacoes({ ...reconciliado, pendentes: [{ ...pendente, incluirTop3: false }] }).top3, [livre]);
  assert.deepEqual(reconciliarContinuacoes({ ...base, top3: [livre, livre, livre] }).top3, [livre, livre, livre]);
});

test("a navegação entre relatórios e o Backoffice preserva permissões e destinos", () => {
  assert.equal(podeAbrirSecao("collaborator", "relatorios"), true);
  assert.equal(podeAbrirSecao("collaborator", "payments"), false);
  assert.equal(podeAbrirSecao("manager", "team"), true);
  assert.equal(podeAbrirSecao("manager", "commercial"), false);
  assert.equal(podeAbrirSecao("admin", "commercial"), true);
  assert.equal(caminhoSecao("relatorios"), "/backoffice/relatorios");
  assert.equal(caminhoSecao("commercial", "id com espaço"), "/backoffice?section=commercial&focus=id+com+espa%C3%A7o");
});

test("o dashboard consolida relatórios, avaliações e pessoas sem confundir registos com pessoas", () => {
  const relatorios = [
    { estado: "submetido", colaborador_id: "ana", semaforo: "verde" },
    { estado: "submetido", colaborador_id: "ana", semaforo: "amarelo" },
    { estado: "submetido", colaborador_id: "outra", semaforo: "vermelho" },
    { estado: "rascunho", colaborador_id: "bia", semaforo: null },
  ];
  assert.deepEqual(consolidarDashboard(relatorios, [{ estado: "feito" }, { estado: "parcial" }, { estado: "nao_feito" }], ["ana", "bia"]), {
    submetidos: 3, rascunhos: 1, pessoas: 2, activosSemSubmissao: 1,
    verde: 1, amarelo: 1, vermelho: 1, feitos: 1, parciais: 1, naoFeitos: 1,
  });
  assert.deepEqual(reportDateRange("week", "2027-01-03"), {
    fromDate: "2026-12-28", toDate: "2027-01-04", from: "2026-12-27T23:00:00.000Z", to: "2027-01-03T23:00:00.000Z",
  });
  assert.equal(reportDateRange("month", "2028-02-29").toDate, "2028-03-01");
  assert.equal(reportDateRange("day", "2027-02-29"), null);
});

test("o PDF preserva os blocos e o resumo revisto, com paginação e indicação de caracteres não suportados", async () => {
  const r = {
    data: "2027-01-16", nome: "João", funcao: "Comercial", estado: "submetido",
    semaforo: "amarelo", motivo: "1 parcial",
    dados: {
      resumoTexto: `Revisão do colaborador 中文\n${"Linha do relatório\n".repeat(90)}`,
      pendentes: [{ tarefa: "Enviar proposta", estado: "parcial", motivo: "Falta confirmação",
        tipoCausa: "dependencia_terceiros", novaData: "2027-01-17", precisaDo: true,
        precisaDoDetalhe: "Validar preço", incluirTop3: true }],
      resultados: [{ descricao: "Contacto efectuado", valor: "1" }],
      abertos: [{ tarefa: "Aguardar resposta", dono: "João", prazo: "2027-01-20", proximoPasso: "Telefonar" }],
      bloqueios: [{ descricao: "Falta informação", urgencia: "alta", mitigacao: "Pedir dados", precisaDo: true }],
      top3: [{ tarefa: "Enviar proposta", resultadoEsperado: "Proposta enviada" }],
    },
  };
  const sections = secoesRelatorio(r);
  assert.equal(sections.length, 6);
  assert.match(sections[1].itens[0], /Falta confirmação.*Dependência de terceiros.*17\/01\/2027/s);
  assert.match(sections[1].itens[0], /Validar preço/);
  assert.match(sections[4].itens[0], /Urgência: Alta.*Pedir dados/);
  const bytes = await criarPdfRelatorio(r);
  assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), "%PDF-");
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() > 1);
  const streams = pdf.getPages().flatMap((page) => {
    const contents = page.node.Contents();
    const refs = contents instanceof PDFArray ? Array.from({ length: contents.size() }, (_, i) => contents.lookup(i)) : [contents];
    return refs.filter((stream) => stream instanceof PDFRawStream)
      .map((stream) => Buffer.from(decodePDFRawStream(stream).decode()).toString("ascii"));
  }).join("\n");
  assert.match(streams, /5B552B344532445D/);
  assert.match(streams, /46616C746120636F6E6669726D61E7E36F/);
});
