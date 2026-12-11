import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "@cantoo/pdf-lib";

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

export async function criarPdfDocumento(input: {
  titulo: string;
  tituloFicheiro: string;
  cabecalho: { texto: string; discreto?: boolean }[];
  secoes: { titulo: string; itens: string[]; semRecuo?: boolean }[];
}) {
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
  desenhar(input.titulo, { font: bold, size: 19, color: rgb(0.32, 0.06, 0.12) });
  for (const linha of input.cabecalho) {
    desenhar(linha.texto, linha.discreto ? { size: 9, color: rgb(0.46, 0.4, 0.39) } : { size: 10 });
  }
  y -= 10;
  for (const secao of input.secoes) {
    if (y < margem + 65) novaPagina();
    desenhar(secao.titulo.toUpperCase(), { font: bold, size: 10, color: rgb(0.32, 0.06, 0.12) });
    if (!secao.itens.length) desenhar("—");
    for (const item of secao.itens) {
      desenhar(item, { indent: secao.semRecuo ? 0 : 8 });
      y -= 4;
    }
    y -= 7;
  }
  pages.forEach((p, index) => p.drawText(`Kitadi · ${index + 1} / ${pages.length}`, {
    x: width - margem - 90, y: 22, size: 8, font: normal, color: rgb(0.55, 0.5, 0.49),
  }));
  doc.setTitle(input.tituloFicheiro);
  return doc.save();
}
