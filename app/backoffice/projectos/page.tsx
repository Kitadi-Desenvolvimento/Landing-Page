import { listarProjectos, referenciasProjectos } from "./actions";
import ProjectosLista from "./projectos-lista";

export default async function ProjectosPage() {
  const dados = await listarProjectos();
  const referencias = dados.role === "admin" || dados.role === "manager" ? await referenciasProjectos() : null;
  return <ProjectosLista {...dados} referencias={referencias} />;
}
