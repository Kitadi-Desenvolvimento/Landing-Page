import assert from "node:assert/strict";
import test from "node:test";
import { calcularAvanco, compararOrcamento, compararPrazos } from "../app/lib/projectos/calculos.ts";
import { validarDip, validarEtapaDip } from "../app/lib/projectos/dip.ts";
import { novoRascunho, rascunhoDipSchema } from "../app/lib/projectos/rascunho.ts";
import { criarPdfDip } from "../app/lib/projectos/pdf.ts";
import { secoesDip } from "../app/lib/projectos/conteudo.ts";
import { PDFDocument } from "@cantoo/pdf-lib";

const pessoa = "11111111-1111-4111-8111-111111111111";
const cliente = "22222222-2222-4222-8222-222222222222";
const entrega = "33333333-3333-4333-8333-333333333333";
const marco = "44444444-4444-4444-8444-444444444444";

function dipValido() {
  return {
    identificacao: { nome: "Projecto", clienteId: cliente, area: "Consultoria", patrocinadorId: pessoa, gestorId: pessoa, inicio: "2027-01-01", fim: "2027-02-01", prioridade: "alta" },
    contexto: "Contexto", justificacao: "Justificação", alinhamentoEstrategico: "OKR",
    objectivos: [{ id: "55555555-5555-4555-8555-555555555555", descricao: "Melhorar", indicador: "Taxa", meta: "10", unidade: "%" }],
    ambito: { dentro: "Implementação", fora: "Suporte" },
    entregaveis: [{ id: entrega, descricao: "Relatório", responsavelId: pessoa, prazo: "2027-01-31" }],
    marcos: [{ id: marco, descricao: "Entrega", responsavelId: pessoa, data: "2027-01-31" }],
    equipa: [{ userId: pessoa, papel: "Gestor" }],
    raci: [{ entregavelId: entrega, responsavelId: pessoa, aprovadorId: pessoa, consultados: [], informados: [] }],
    orcamento: { categorias: [{ nome: "Serviços", valorCentimos: 10000 }], reservaCentimos: 0 },
    partesInteressadas: "Cliente", riscos: [], riscosObservacoes: "Sem riscos identificados", pressupostos: "Acesso disponível",
    restricoes: "Prazo", criteriosSucesso: "Entrega aceite", governacaoComunicacao: "Reunião semanal",
    gestaoAlteracoes: "Aprovação do patrocinador",
  };
}

function documentoValido() {
  return {
    codigo: "KG-PRJ-2027-001", versao: 1, codigoVerificacao: "ABC123",
    cliente: "Empresa Exemplo", nomes: { [pessoa]: "Ana Silva" },
    aprovadoPor: "Ana Silva", aprovadoEm: "2027-01-01T10:00:00Z",
  };
}

test("o rascunho mantém a etapa actual para continuar mais tarde", () => {
  const draft = novoRascunho(cliente, pessoa, pessoa);
  assert.equal(draft.etapaWizard, 0);
  const saved = rascunhoDipSchema.parse({ ...draft, etapaWizard: 3 });
  assert.equal(saved.etapaWizard, 3);
  const previous = { ...draft };
  delete previous.etapaWizard;
  assert.equal(rascunhoDipSchema.parse(previous).etapaWizard, undefined);
});

test("o documento de início inclui as secções e os nomes aprovados e gera um PDF", async () => {
  const secoes = secoesDip(dipValido(), documentoValido());
  assert.equal(secoes.length, 18);
  assert.match(secoes.find((s) => s.titulo === "Responsabilidades por entrega").itens[0], /Ana Silva/);
  assert.match(secoes.find((s) => s.titulo === "Aprovação").itens.join(" "), /ABC123/);
  const bytes = await criarPdfDip({ dip: dipValido(), documento: documentoValido() });
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() >= 1);
  assert.equal(pdf.getTitle(), "Documento de início KG-PRJ-2027-001 v1");
  await assert.rejects(() => criarPdfDip({ dip: dipValido(), documento: { ...documentoValido(), nomes: {} } }), /identificar/);
});

test("a validação do DIP indica campos em falta e aceita um documento completo", () => {
  assert.equal(validarDip(dipValido()).valido, true);
  const dip = dipValido();
  dip.contexto = "  ";
  dip.identificacao.fim = "2026-12-01";
  const resultado = validarDip(dip);
  assert.equal(resultado.valido, false);
  assert.ok(resultado.erros.some((erro) => erro.campo === "contexto"));
  assert.ok(resultado.erros.some((erro) => erro.campo === "identificacao.fim"));
});

test("a validação por etapa só bloqueia pelos campos dessa etapa", () => {
  const dip = dipValido();
  dip.contexto = "";
  assert.deepEqual(validarEtapaDip(dip, 0).erros.map((erro) => erro.campo), ["contexto"]);
  assert.equal(validarEtapaDip(dip, 1).valido, true);
  assert.equal(validarEtapaDip(dip, 2).valido, true);
  dip.equipa = [];
  assert.deepEqual(validarEtapaDip(dip, 1).erros.map((erro) => erro.campo), ["equipa"]);
  assert.equal(validarEtapaDip(dip, 5).valido, false);

  const datasEOrcamento = dipValido();
  datasEOrcamento.marcos = [];
  datasEOrcamento.orcamento.categorias = [];
  assert.deepEqual(validarEtapaDip(datasEOrcamento, 3).erros.map((erro) => erro.campo), ["marcos", "orcamento.categorias"]);
  assert.equal(validarEtapaDip(datasEOrcamento, 4).valido, true);

  const cuidados = dipValido();
  cuidados.partesInteressadas = "";
  cuidados.riscosObservacoes = "";
  assert.deepEqual(validarEtapaDip(cuidados, 4).erros.map((erro) => erro.campo), ["partesInteressadas", "riscosObservacoes"]);
});

test("a equipa e a matriz RACI devem corresponder aos entregáveis e marcos", () => {
  const dip = dipValido();
  dip.marcos[0].responsavelId = cliente;
  dip.raci[0].entregavelId = marco;
  const resultado = validarDip(dip);
  assert.equal(resultado.valido, false);
  assert.ok(resultado.erros.some((erro) => erro.campo === "marcos.0.responsavelId"));
  assert.ok(resultado.erros.some((erro) => erro.campo === "raci"));
});

test("o avanço atribui peso igual a cada marco e não inventa percentagem sem marcos", () => {
  assert.equal(calcularAvanco([]), null);
  assert.equal(calcularAvanco(["concluido", "concluido", "em_curso", "atrasado"]), 50);
  assert.equal(calcularAvanco(["concluido"]), 100);
  assert.throws(() => calcularAvanco(["desconhecido"]));
});

test("o desvio do orçamento usa cêntimos exactos e trata referência zero", () => {
  assert.deepEqual(compararOrcamento(10000, 12500), {
    planeado: 10000, realizado: 12500, desvio: 2500, percentual: 25,
  });
  assert.deepEqual(compararOrcamento(0, 100), {
    planeado: 0, realizado: 100, desvio: 100, percentual: null,
  });
  assert.equal(compararOrcamento(10000, 7500).desvio, -2500);
  assert.throws(() => compararOrcamento(1.5, 0));
  assert.throws(() => compararOrcamento(0, -1));
});

test("o desvio de prazo compara dias civis, incluindo anos bissextos", () => {
  assert.equal(compararPrazos("2028-02-28", "2028-03-01").desvioDias, 2);
  assert.equal(compararPrazos("2027-01-16", "2027-01-15").desvioDias, -1);
  assert.throws(() => compararPrazos("2027-02-29", "2027-03-01"));
});
