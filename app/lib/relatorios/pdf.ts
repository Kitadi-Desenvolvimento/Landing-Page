import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "@cantoo/pdf-lib";
import type { Rascunho } from "./validacao.ts";

export type RelatorioPdf = {
  data: string;
  nome: string;
  funcao: string;
  estado: string;
  semaforo: string | null;
  motivo: string | null;
  dados: Rascunho;
};

const causas: Record<string, string> = {
  dependencia_terceiros: "Dependência de terceiros", falta_recurso: "Falta de recurso",
  prioridade_mudou: "Prioridade mudou", esquecimento: "Esquecimento", outro: "Outro",
};
const urgencias: Record<string, string> = { baixa: "Baixa", media: "Média", alta: "Alta" };

function dataPT(data: string) {
  const [ano, mes, dia] = data.split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : "—";
}

export function secoesRelatorio(r: RelatorioPdf) {
  const p = r.dados.pendentes.map((item) => {
    const estado = item.estado === "feito" ? "Feito" : item.estado === "parcial" ? "Parcial" : item.estado === "nao_feito" ? "Não feito" : "Por preencher";
    const texto = [`${estado} — ${item.tarefa || "Tarefa por preencher"}`];
    if (item.estado === "parcial" || item.estado === "nao_feito") {
      texto.push(`Motivo: ${item.motivo || "—"} | Causa: ${causas[item.tipoCausa] || "—"} | Nova data: ${dataPT(item.novaData)}`);
      texto.push(`Precisa da DO: ${item.precisaDo === null ? "—" : item.precisaDo ? `Sim — ${item.precisaDoDetalhe || "—"}` : "Não"} | Incluir no Top 3: ${item.incluirTop3 ? "Sim" : "Não"}`);
    }
    return texto.join("\n");
  });
  return [
    { titulo: "Resumo revisto", itens: r.dados.resumoTexto ? [r.dados.resumoTexto] : [] },
    { titulo: "Pendentes de ontem", itens: p },
    { titulo: "Resultados do dia", itens: r.dados.resultados.map((x) => `${x.descricao || "Por preencher"}${x.valor ? ` — ${x.valor}` : ""}`) },
    { titulo: "Pendentes abertos", itens: r.dados.abertos.map((x) => `${x.tarefa || "Por preencher"} | Dono: ${x.dono || "—"} | Prazo: ${dataPT(x.prazo)} | Próximo passo: ${x.proximoPasso || "—"}`) },
    { titulo: "Bloqueios e riscos", itens: r.dados.bloqueios.map((x) => `${x.descricao || "Por preencher"} | Urgência: ${urgencias[x.urgencia] || "—"} | Mitigação: ${x.mitigacao || "—"} | Precisa da DO: ${x.precisaDo === null ? "—" : x.precisaDo ? "Sim" : "Não"}`) },
    { titulo: "Top 3 de amanhã", itens: r.dados.top3.map((x, i) => `${i + 1}. ${x.tarefa || "Por preencher"} — Resultado esperado: ${x.resultadoEsperado || "—"}`) },
  ];
}

const simbolos: Record<string, string> = {
  "🔵": "[relatório]", "🟢": "[verde]", "🟡": "[amarelo]", "🔴": "[vermelho]",
  "🔁": "[pendentes]", "💥": "[resultados]", "⏳": "[pendentes]", "⚠": "[atenção]", "🔜": "[amanhã]", "\uFE0F": "",
};

function textoPdf(value: string, font: PDFFont) {
  const suportados = new Set(font.getCharacterSet());
  return [...value.normalize("NFC")].map((c) => {
    if (c === "\t") return "    ";
    if (c === "\n") return "\n";
    if (c in simbolos) return simbolos[c];
    const codigo = c.codePointAt(0);
    if (codigo !== undefined && suportados.has(codigo)) return c;
    return codigo === undefined ? "" : `[U+${codigo.toString(16).toUpperCase().padStart(4, "0")}]`;
  }).join("");
}

function linhas(value: string, font: PDFFont, size: number, largura: number) {
  const output: string[] = [];
  for (const paragraph of textoPdf(value, font).split("\n")) {
    if (!paragraph) { output.push(""); continue; }
    let line = "";
    for (const palavra of paragraph.split(/\s+/)) {
      if (!palavra) continue;
      const proposta = line ? `${line} ${palavra}` : palavra;
      if (font.widthOfTextAtSize(proposta, size) <= largura) { line = proposta; continue; }
      if (line) { output.push(line); line = ""; }
      for (const letra of palavra) {
        if (font.widthOfTextAtSize(line + letra, size) > largura && line) { output.push(line); line = ""; }
        line += letra;
      }
    }
    if (line) output.push(line);
  }
  return output;
}

export async function criarPdfRelatorio(relatorio: RelatorioPdf) {
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(await readFile(join(process.cwd(), "public", "kitadi-logo.png")));
  const width = 595.28;
  const height = 841.89;
  const margem = 44;
  const pages = [doc.addPage([width, height])];
  let page = pages[0];
  let y = height - margem;
  const novaPagina = () => { page = doc.addPage([width, height]); pages.push(page); y = height - margem; };
  const desenhar = (text: string, options: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; indent?: number } = {}) => {
    const font = options.font ?? normal;
    const size = options.size ?? 9;
    const indent = options.indent ?? 0;
    for (const linha of linhas(text, font, size, width - margem * 2 - indent)) {
      if (y < margem + size + 8) novaPagina();
      if (linha) page.drawText(linha, { x: margem + indent, y, size, font, color: options.color ?? rgb(0.25, 0.21, 0.21) });
      y -= size + 5;
    }
  };
  const logoWidth = 125;
  const logoHeight = logoWidth * logo.height / logo.width;
  page.drawImage(logo, { x: margem, y: y - logoHeight, width: logoWidth, height: logoHeight });
  y -= Math.max(logoHeight, 30) + 22;
  desenhar("Relatório diário", { font: bold, size: 19, color: rgb(0.32, 0.06, 0.12) });
  desenhar(`${dataPT(relatorio.data)}  |  ${relatorio.nome}  |  ${relatorio.funcao || "Função não definida"}`, { size: 10 });
  const cor = relatorio.semaforo ? relatorio.semaforo.charAt(0).toUpperCase() + relatorio.semaforo.slice(1) : "Não calculado";
  desenhar(`${relatorio.estado === "submetido" ? "Submetido" : "Rascunho"}  |  Semáforo: ${cor}${relatorio.motivo ? ` — ${relatorio.motivo}` : ""}`, { size: 9, color: rgb(0.46, 0.4, 0.39) });
  y -= 10;
  for (const secao of secoesRelatorio(relatorio)) {
    if (y < margem + 65) novaPagina();
    desenhar(secao.titulo.toUpperCase(), { font: bold, size: 10, color: rgb(0.32, 0.06, 0.12) });
    if (!secao.itens.length) desenhar("—");
    for (const item of secao.itens) {
      desenhar(item, { indent: secao.titulo === "Resumo revisto" ? 0 : 8 });
      y -= 4;
    }
    y -= 7;
  }
  pages.forEach((p, index) => p.drawText(`Kitadi · ${index + 1} / ${pages.length}`, {
    x: width - margem - 90, y: 22, size: 8, font: normal, color: rgb(0.55, 0.5, 0.49),
  }));
  doc.setTitle(`Relatório diário - ${relatorio.data}`);
  return doc.save();
}
