import { dadosConfiguracoesOrcamentacao } from "../actions";
import OrcamentacaoConfiguracoes from "../orcamentacao-configuracoes";

export default async function OrcamentacaoConfiguracoesPage() {
  return <OrcamentacaoConfiguracoes dados={await dadosConfiguracoesOrcamentacao()} />;
}
