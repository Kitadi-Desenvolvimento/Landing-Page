import { NextResponse, type NextRequest } from "next/server";
import { criarPdfDocumento } from "../../../../../lib/pdf-documento";
import { minorUnitsToKzDecimal } from "../../../../../lib/money";
import { nomesCategoriasOrcamento } from "../../../../../lib/orcamentacao/calculos";
import { dadosExportacaoOrcamento } from "../../../../../backoffice/orcamentacao/actions";
import { createSupabaseServerClient } from "../../../../../lib/supabase/server";

function dinheiro(centimos: number) {
  return `${minorUnitsToKzDecimal(centimos)} Kz`;
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createSupabaseServerClient();
  const { data } = await db.auth.getUser();
  const role = data.user?.app_metadata.role;
  if (!data.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (role !== "admin" && role !== "manager") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  try {
    const dataBudget = await dadosExportacaoOrcamento(id);
    const budget = dataBudget.orcamento;
    const client = dataBudget.opcoes.clientes.find((item) => item.id === budget.cliente_id)?.nome ?? "—";
    const project = budget.projecto_id
      ? dataBudget.opcoes.projectos.find((item) => item.id === budget.projecto_id)
      : null;
    const owner = dataBudget.opcoes.responsaveis.find((item) => item.id === budget.responsavel_id)?.nome ?? "Utilizador do Backoffice";
    const categories = (["facilitadores", "merchandising", "logistica"] as const).map((category) => ({
      titulo: nomesCategoriasOrcamento[category],
      itens: [
        ...budget.itens.filter((item) => item.categoria === category).map((item) =>
          `${item.descricao} · ${dinheiro(item.precoUnitarioCentimos)} × ${item.quantidade} = ${dinheiro(item.subtotalCentimos)}`,
        ),
        `Subtotal: ${dinheiro(
          category === "facilitadores" ? budget.total_facilitadores_centimos
            : category === "merchandising" ? budget.total_merchandising_centimos
              : budget.total_logistica_centimos,
        )}`,
      ],
    }));
    const components = budget.componentes.map((component) => ({
      titulo: component.descricao,
      itens: [
        `Valor bruto: ${dinheiro(component.valorBrutoCentimos)}`,
        ...component.impostos.map((tax) =>
          `${tax.nome} · ${tax.modo === "manual" ? "valor introduzido manualmente" : `${tax.natureza} · ${tax.percentagem}% · base ${tax.baseTipo === "valor_bruto" ? "no valor bruto" : "manual"}`} · ${dinheiro(tax.valorCentimos)}`,
        ),
        `Valor disponível: ${dinheiro(component.valorDisponivelCentimos)}`,
      ],
    }));
    const pdf = await criarPdfDocumento({
      titulo: `Orçamento ${budget.codigo}`,
      tituloFicheiro: budget.codigo,
      cabecalho: [
        { texto: `Código: ${budget.codigo}` },
        { texto: `Nome: ${budget.nome}` },
        { texto: `Cliente: ${client}` },
        { texto: `Projecto: ${project ? `${project.codigo} · ${project.nome}` : "Sem projecto associado"}` },
        { texto: `Data de criação: ${new Date(budget.criado_em).toLocaleDateString("pt-AO", { timeZone: "Africa/Luanda" })}` },
        { texto: `Data do evento: ${budget.data_evento ?? "—"}` },
        { texto: `Responsável: ${owner}` },
        { texto: `Estado: ${budget.estado === "finalizado" ? "Finalizado" : "Em elaboração"}` },
        { texto: `Descrição: ${budget.descricao || "—"}` },
      ],
      secoes: [
        ...categories,
        {
          titulo: "Resumo operacional",
          itens: [
            `Subtotal base: ${dinheiro(budget.subtotal_base_centimos)}`,
            `Despesas Extras (${budget.percentagem_despesas_extras}%): ${dinheiro(budget.despesas_extras_centimos)}`,
            `Valor Total: ${dinheiro(budget.valor_total_centimos)}`,
          ],
        },
        { titulo: "Componente Financeira e Fiscal", itens: components.flatMap((component) => [`${component.titulo}:`, ...component.itens]) },
        { titulo: "Observações", itens: [budget.observacoes || "—"] },
      ],
    });
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${budget.codigo}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("[orcamentacao] PDF export failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "export_failed" }, { status: 500 });
  }
}
