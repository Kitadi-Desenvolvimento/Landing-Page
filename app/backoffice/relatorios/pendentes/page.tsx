import { listarPendentes } from "../actions";
import Pendentes from "./tabela";

export default async function PendentesPage() {
  const pendentes = await listarPendentes();
  return <Pendentes iniciais={pendentes} />;
}
