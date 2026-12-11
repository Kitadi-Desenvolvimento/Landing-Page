import { z } from "zod";

const texto = z.string().max(10000);
const valor = z.number().int().safe().nonnegative();

export const rascunhoDipSchema = z.object({
  etapaWizard: z.number().int().min(0).max(5).optional(),
  identificacao: z.object({ nome: texto, clienteId: texto, area: texto, patrocinadorId: texto, gestorId: texto, inicio: texto, fim: texto, prioridade: z.enum(["baixa", "media", "alta"]) }),
  contexto: texto, justificacao: texto, alinhamentoEstrategico: texto,
  objectivos: z.array(z.object({ id: texto, descricao: texto, indicador: texto, meta: texto, unidade: texto })),
  ambito: z.object({ dentro: texto, fora: texto }),
  entregaveis: z.array(z.object({ id: texto, descricao: texto, responsavelId: texto, prazo: texto })),
  marcos: z.array(z.object({ id: texto, descricao: texto, responsavelId: texto, data: texto })),
  equipa: z.array(z.object({ userId: texto, papel: texto })),
  raci: z.array(z.object({ entregavelId: texto, responsavelId: texto, aprovadorId: texto, consultados: z.array(texto), informados: z.array(texto) })),
  orcamento: z.object({ categorias: z.array(z.object({ nome: texto, valorCentimos: valor })), reservaCentimos: valor }),
  partesInteressadas: texto,
  riscos: z.array(z.object({ id: texto, descricao: texto, mitigacao: texto, responsavelId: texto })),
  riscosObservacoes: texto, pressupostos: texto, restricoes: texto,
  criteriosSucesso: texto, governacaoComunicacao: texto, gestaoAlteracoes: texto,
});
export type RascunhoDip = z.infer<typeof rascunhoDipSchema>;

export function novoRascunho(clienteId: string, gestorId: string, patrocinadorId: string): RascunhoDip {
  return {
    etapaWizard: 0,
    identificacao: { nome: "", clienteId, area: "", patrocinadorId, gestorId, inicio: "", fim: "", prioridade: "media" },
    contexto: "", justificacao: "", alinhamentoEstrategico: "", objectivos: [],
    ambito: { dentro: "", fora: "" }, entregaveis: [], marcos: [], equipa: [],
    raci: [], orcamento: { categorias: [], reservaCentimos: 0 }, partesInteressadas: "",
    riscos: [], riscosObservacoes: "", pressupostos: "", restricoes: "", criteriosSucesso: "",
    governacaoComunicacao: "", gestaoAlteracoes: "",
  };
}
