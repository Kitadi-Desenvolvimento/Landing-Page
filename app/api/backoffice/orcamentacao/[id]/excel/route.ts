import { NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { dadosExportacaoOrcamento } from "../../../../../backoffice/orcamentacao/actions";
import { createSupabaseServerClient } from "../../../../../lib/supabase/server";
import { nomesCategoriasOrcamento, type CategoriaOrcamento } from "../../../../../lib/orcamentacao/calculos";

const categorias: CategoriaOrcamento[] = ["facilitadores", "merchandising", "logistica"];
const nomesFolhas: Record<CategoriaOrcamento, string> = {
  facilitadores: "Facilitadores",
  merchandising: "Merchandising",
  logistica: "Custos Logísticos",
};

function valorKz(centimos: number) {
  return centimos / 100;
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createSupabaseServerClient();
  const { data } = await db.auth.getUser();
  const role = data.user?.app_metadata.role;
  if (!data.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (role !== "admin" && role !== "manager") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  try {
    const loaded = await dadosExportacaoOrcamento(id);
    const budget = loaded.orcamento;
    const client = loaded.opcoes.clientes.find((item) => item.id === budget.cliente_id)?.nome ?? "—";
    const project = budget.projecto_id ? loaded.opcoes.projectos.find((item) => item.id === budget.projecto_id) : null;
    const owner = loaded.opcoes.responsaveis.find((item) => item.id === budget.responsavel_id)?.nome ?? "Utilizador do Backoffice";
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ["Dados Gerais", "Valor"],
      ["Código", budget.codigo],
      ["Nome", budget.nome],
      ["Cliente", client],
      ["Projecto", project ? `${project.codigo} · ${project.nome}` : "Sem projecto associado"],
      ["Descrição", budget.descricao],
      ["Data do evento", budget.data_evento ?? ""],
      ["Responsável", owner],
      ["Estado", budget.estado === "finalizado" ? "Finalizado" : "Em elaboração"],
      ["Data de criação", budget.criado_em],
      ["Observações", budget.observacoes],
    ]), "Dados Gerais");

    for (const category of categorias) {
      const entries = budget.itens.filter((item) => item.categoria === category);
      const rows: (string | number | null)[][] = [
        [nomesCategoriasOrcamento[category], "", "", ""],
        ["Descrição", "Preço unitário (Kz)", "Quantidade", "Subtotal (Kz)"],
        ...entries.map((item) => [
          item.descricao,
          valorKz(item.precoUnitarioCentimos),
          Number(item.quantidade),
          null,
        ]),
        ["Total", "", "", null],
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      entries.forEach((item, index) => {
        const row = index + 3;
        sheet[`D${row}`] = { t: "n", f: `B${row}*C${row}`, v: valorKz(item.subtotalCentimos) };
      });
      const totalRow = entries.length + 3;
      const storedTotal = category === "facilitadores"
        ? budget.total_facilitadores_centimos
        : category === "merchandising"
          ? budget.total_merchandising_centimos
          : budget.total_logistica_centimos;
      sheet[`D${totalRow}`] = {
        t: "n",
        f: entries.length ? `SUM(D3:D${totalRow - 1})` : "0",
        v: valorKz(storedTotal),
      };
      XLSX.utils.book_append_sheet(workbook, sheet, nomesFolhas[category]);
    }

    const summaryRows: (string | number | XLSX.CellObject)[][] = [
      ["Resumo operacional", "Valor (Kz)", "Representatividade"],
      ["Facilitadores", { t: "n", f: `'${nomesFolhas.facilitadores}'!D${budget.itens.filter((item) => item.categoria === "facilitadores").length + 3}`, v: valorKz(budget.total_facilitadores_centimos) }, { t: "n", f: "IFERROR(B2/B5,0)", v: budget.subtotal_base_centimos ? budget.total_facilitadores_centimos / budget.subtotal_base_centimos : 0 }],
      ["Merchandising", { t: "n", f: `'${nomesFolhas.merchandising}'!D${budget.itens.filter((item) => item.categoria === "merchandising").length + 3}`, v: valorKz(budget.total_merchandising_centimos) }, { t: "n", f: "IFERROR(B3/B5,0)", v: budget.subtotal_base_centimos ? budget.total_merchandising_centimos / budget.subtotal_base_centimos : 0 }],
      ["Custos Logísticos", { t: "n", f: `'${nomesFolhas.logistica}'!D${budget.itens.filter((item) => item.categoria === "logistica").length + 3}`, v: valorKz(budget.total_logistica_centimos) }, { t: "n", f: "IFERROR(B4/B5,0)", v: budget.subtotal_base_centimos ? budget.total_logistica_centimos / budget.subtotal_base_centimos : 0 }],
      ["Subtotal Base", { t: "n", f: "SUM(B2:B4)", v: valorKz(budget.subtotal_base_centimos) }, { t: "n", f: "SUM(C2:C4)", v: budget.subtotal_base_centimos ? 1 : 0 }],
      ["Percentagem de Despesas Extras", Number(budget.percentagem_despesas_extras), ""],
      ["Despesas Extras", { t: "n", f: "B5*B6/100", v: valorKz(budget.despesas_extras_centimos) }, ""],
      ["Valor Total", { t: "n", f: "B5+B7", v: valorKz(budget.valor_total_centimos) }, ""],
    ];
    const summary = XLSX.utils.aoa_to_sheet(summaryRows);
    for (const cell of ["C2", "C3", "C4", "C5"]) summary[cell].z = "0.00%";
    XLSX.utils.book_append_sheet(workbook, summary, "Resumo");

    const financeRows: (string | number)[][] = [[
      "Componente", "Valor Bruto (Kz)", "Imposto", "Natureza", "Base (Kz)",
      "Taxa (%)", "Modo", "Valor Fiscal (Kz)", "Efeito", "Valor Disponível (Kz)",
    ]];
    const fiscalGroups: { firstRow: number; lastRow: number; component: (typeof budget.componentes)[number] }[] = [];
    let fiscalRow = 2;
    for (const component of budget.componentes) {
      if (!component.impostos.length) {
        financeRows.push([
          component.descricao, valorKz(component.valorBrutoCentimos), "", "", "", "", "", "", "",
          valorKz(component.valorDisponivelCentimos),
        ]);
        fiscalGroups.push({ firstRow: fiscalRow, lastRow: fiscalRow, component });
        fiscalRow += 1;
        continue;
      }
      const firstRow = fiscalRow;
      for (const [index, tax] of component.impostos.entries()) {
        financeRows.push([
          index === 0 ? component.descricao : "",
          index === 0 ? valorKz(component.valorBrutoCentimos) : "",
          tax.nome,
          tax.natureza,
          valorKz(tax.baseCentimos),
          Number(tax.percentagem),
          tax.modo === "manual" ? "Manual" : "Calculado",
          valorKz(tax.valorCentimos),
          tax.efeito === "deducao" ? "Dedução" : "Acréscimo",
          index === 0 ? valorKz(component.valorDisponivelCentimos) : "",
        ]);
        fiscalRow += 1;
      }
      fiscalGroups.push({ firstRow, lastRow: fiscalRow - 1, component });
    }
    const totalFiscalRow = fiscalRow;
    financeRows.push([
      "Total das componentes",
      valorKz(budget.componentes.reduce((sum, item) => sum + item.valorBrutoCentimos, 0)),
      "", "", "", "", "", "", "",
      valorKz(budget.componentes.reduce((sum, item) => sum + item.valorDisponivelCentimos, 0)),
    ]);
    const fiscalSheet = XLSX.utils.aoa_to_sheet(financeRows);
    for (const group of fiscalGroups) {
      if (group.component.impostos.length) {
        group.component.impostos.forEach((tax, index) => {
          if (tax.modo !== "automatico") return;
          const row = group.firstRow + index;
          fiscalSheet[`H${row}`] = {
            t: "n",
            f: `ROUND(E${row}*F${row}/100,2)`,
            v: valorKz(tax.valorCentimos),
          };
        });
        const range = `H${group.firstRow}:H${group.lastRow}`;
        const effects = `I${group.firstRow}:I${group.lastRow}`;
        fiscalSheet[`J${group.firstRow}`] = {
          t: "n",
          f: `B${group.firstRow}-SUMIF(${effects},"Dedução",${range})+SUMIF(${effects},"Acréscimo",${range})`,
          v: valorKz(group.component.valorDisponivelCentimos),
        };
      } else {
        fiscalSheet[`J${group.firstRow}`] = {
          t: "n",
          f: `B${group.firstRow}`,
          v: valorKz(group.component.valorDisponivelCentimos),
        };
      }
    }
    fiscalSheet[`B${totalFiscalRow}`] = {
      t: "n",
      f: totalFiscalRow > 2 ? `SUM(B2:B${totalFiscalRow - 1})` : "0",
      v: valorKz(budget.componentes.reduce((sum, item) => sum + item.valorBrutoCentimos, 0)),
    };
    fiscalSheet[`J${totalFiscalRow}`] = {
      t: "n",
      f: totalFiscalRow > 2 ? `SUM(J2:J${totalFiscalRow - 1})` : "0",
      v: valorKz(budget.componentes.reduce((sum, item) => sum + item.valorDisponivelCentimos, 0)),
    };
    XLSX.utils.book_append_sheet(workbook, fiscalSheet, "Componente Fiscal");

    const output = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });
    return new NextResponse(output, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${budget.codigo}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("[orcamentacao] Excel export failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "export_failed" }, { status: 500 });
  }
}
