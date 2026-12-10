import { z } from "zod";
import { listarHoje } from "../actions";
import { hojeLuanda } from "../../../lib/relatorios/validacao";
import Hoje from "./tabela";

export default async function HojePage({ searchParams }: { searchParams: Promise<{ data?: string }> }) {
  const params = await searchParams;
  const data = params.data === undefined ? hojeLuanda() : z.iso.date().parse(params.data);
  const pessoas = await listarHoje(data);
  return <Hoje data={data} pessoas={pessoas} />;
}
