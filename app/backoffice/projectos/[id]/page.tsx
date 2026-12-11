import { carregarProjecto } from "../actions";
import ProjectoDetalhe from "../projecto-detalhe";

export default async function ProjectoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectoDetalhe dados={await carregarProjecto(id)} />;
}
