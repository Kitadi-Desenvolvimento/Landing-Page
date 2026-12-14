import { z } from "zod";
import { categoriasOrcamento } from "./calculos";

export const etapasOrcamento = ["Dados do orçamento", "Custos operacionais", "Regras fiscais", "Observações e revisão"] as const;

export const rascunhoOrcamentoSchema = z.object({
  nome: z.string().max(160),
  clienteId: z.string().max(36),
  projectoId: z.string().max(36),
  descricao: z.string().max(5000),
  dataEvento: z.string().max(10),
  percentagemDespesasExtras: z.string().max(40),
  observacoes: z.string().max(10000),
  regrasFiscais: z.array(z.string().max(36)).max(30),
  itens: z.array(z.object({
    key: z.string().min(1).max(100),
    categoria: z.enum(categoriasOrcamento),
    descricao: z.string().max(500),
    precoUnitario: z.string().max(40),
    quantidade: z.string().max(40),
    catalogoId: z.string().max(36),
  })).max(500),
  etapa: z.number().int().min(0).max(etapasOrcamento.length - 1),
});

export type RascunhoOrcamento = z.infer<typeof rascunhoOrcamentoSchema>;
