import OrcamentacaoLista from "./orcamentacao-lista";
import { listarOrcamentos } from "./actions";

export default async function OrcamentacaoPage() {
  return <OrcamentacaoLista dados={await listarOrcamentos()} />;
}
