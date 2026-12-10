import { z } from "zod";
import { createSupabaseServerClient } from "../../../../lib/supabase/server";
import { criarPdfRelatorio } from "../../../../lib/relatorios/pdf";
import { carregarRelatorio } from "../../actions";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return Response.json({ erro: "Identificador inválido." }, { status: 400 });
  const db = await createSupabaseServerClient();
  const { data: auth, error: authError } = await db.auth.getUser();
  if (authError || !auth.user) return Response.json({ erro: "Inicie sessão para consultar o relatório." }, { status: 401 });
  if (!["admin", "manager", "collaborator"].includes(auth.user.app_metadata.role)) {
    return Response.json({ erro: "Não tem permissão para consultar o relatório." }, { status: 403 });
  }
  const { data: acesso, error } = await db.from("relatorios").select("id").eq("id", id).maybeSingle();
  if (error) {
    console.error("[relatorios] consulta PDF falhou", error.code);
    return Response.json({ erro: "Não foi possível consultar o relatório." }, { status: 503 });
  }
  if (!acesso) return Response.json({ erro: "Relatório não encontrado." }, { status: 404 });
  try {
    const relatorio = await carregarRelatorio(id);
    const pdf = await criarPdfRelatorio(relatorio);
    const descarregar = new URL(request.url).searchParams.get("download") === "1";
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${descarregar ? "attachment" : "inline"}; filename="kitadi-relatorio-${relatorio.data}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[relatorios] PDF falhou", error instanceof Error ? error.message : "erro desconhecido");
    return Response.json({ erro: "Não foi possível gerar o PDF. Tente novamente." }, { status: 503 });
  }
}
