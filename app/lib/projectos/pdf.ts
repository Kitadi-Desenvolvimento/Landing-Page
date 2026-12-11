import { z } from "zod";
import { criarPdfDocumento } from "../pdf-documento.ts";
import { dipSchema } from "./dip.ts";
import { secoesDip, type DadosDocumento } from "./conteudo.ts";
import { licoesSchema, secoesLicoes, type ExecucaoLicoes } from "./licoes.ts";

const documentoSchema = z.object({
  codigo: z.string().trim().min(1),
  versao: z.number().int().positive(),
  codigoVerificacao: z.string().trim().min(1),
  cliente: z.string().trim().min(1),
  nomes: z.record(z.string(), z.string()),
  aprovadoPor: z.string().trim().min(1),
  aprovadoEm: z.iso.datetime({ offset: true }),
});

export async function criarPdfDip(input: { dip: unknown; documento: DadosDocumento }) {
  const dip = dipSchema.parse(input.dip);
  const documento = documentoSchema.parse(input.documento);
  return criarPdfDocumento({
    titulo: "Documento de início do projecto",
    tituloFicheiro: `Documento de início ${documento.codigo} v${documento.versao}`,
    cabecalho: [{ texto: `${documento.codigo} | ${dip.identificacao.nome} | Versão ${documento.versao}` }],
    secoes: secoesDip(dip, documento),
  });
}

export async function criarPdfLicoes(input: { dip: unknown; licoes: unknown; execucao: ExecucaoLicoes; documento: DadosDocumento }) {
  const dip = dipSchema.parse(input.dip);
  const licoes = licoesSchema.parse(input.licoes);
  const documento = documentoSchema.parse(input.documento);
  return criarPdfDocumento({
    titulo: "Lições aprendidas",
    tituloFicheiro: `Lições aprendidas ${documento.codigo}`,
    cabecalho: [{ texto: `${documento.codigo} | ${dip.identificacao.nome} | Documento de início v${documento.versao}` }],
    secoes: secoesLicoes(dip, licoes, input.execucao, documento),
  });
}
