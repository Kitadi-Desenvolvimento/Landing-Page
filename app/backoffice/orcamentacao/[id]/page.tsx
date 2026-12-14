import { notFound } from "next/navigation";
import { ZodError } from "zod";
import { dadosEditarOrcamento } from "../actions";
import OrcamentoEditor from "../orcamento-editor";

export default async function EditarOrcamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    return <OrcamentoEditor dados={await dadosEditarOrcamento(id)} />;
  } catch (error) {
    if (error instanceof ZodError || (error instanceof Error && error.message === "Orçamento não encontrado.")) {
      notFound();
    }
    throw error;
  }
}
