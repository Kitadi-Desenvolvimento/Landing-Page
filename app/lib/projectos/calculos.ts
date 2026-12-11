import { z } from "zod";

const estadosMarco = z.enum(["por_iniciar", "em_curso", "concluido", "atrasado"]);
const inteiroSeguro = z.number().int().safe().nonnegative();

export function calcularAvanco(estados: readonly unknown[]) {
  const marcos = z.array(estadosMarco).parse(estados);
  if (marcos.length === 0) return null;
  return (marcos.filter((estado) => estado === "concluido").length / marcos.length) * 100;
}

export function compararOrcamento(planeadoCentimos: number, realizadoCentimos: number) {
  const planeado = inteiroSeguro.parse(planeadoCentimos);
  const realizado = inteiroSeguro.parse(realizadoCentimos);
  const desvio = realizado - planeado;
  return {
    planeado,
    realizado,
    desvio,
    percentual: planeado === 0 ? null : (desvio / planeado) * 100,
  };
}

export function compararPrazos(planeado: string, realizado: string) {
  const dataPlaneada = z.iso.date().parse(planeado);
  const dataRealizada = z.iso.date().parse(realizado);
  const dia = 24 * 60 * 60 * 1000;
  return {
    planeado: dataPlaneada,
    realizado: dataRealizada,
    desvioDias: (Date.parse(`${dataRealizada}T00:00:00Z`) - Date.parse(`${dataPlaneada}T00:00:00Z`)) / dia,
  };
}
