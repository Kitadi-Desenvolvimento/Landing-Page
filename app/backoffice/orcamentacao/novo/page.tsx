import { dadosNovoOrcamento } from "../actions";
import OrcamentoEditor from "../orcamento-editor";

export default async function NovoOrcamentoPage({ searchParams }: { searchParams: Promise<{ rascunho?: string }> }) {
  const { rascunho } = await searchParams;
  return <OrcamentoEditor dados={await dadosNovoOrcamento(rascunho)} />;
}
