import { createHash } from "node:crypto";
import { z } from "zod";
import { createSupabaseServerClient } from "../../../../../lib/supabase/server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; documento: string }> }) {
  const paramsResult = z.object({ id: z.uuid(), documento: z.uuid() }).safeParse(await params);
  if (!paramsResult.success) return Response.json({ erro: "Documento inválido." }, { status: 400 });
  const db = await createSupabaseServerClient();
  const { data: auth, error: authError } = await db.auth.getUser();
  if (authError || !auth.user) return Response.json({ erro: "Inicie sessão." }, { status: 401 });
  const { data, error } = await db.from("projecto_documentos").select("tipo,versao,pdf,sha256")
    .eq("projecto_id", paramsResult.data.id).eq("id", paramsResult.data.documento).maybeSingle();
  if (error) {
    console.error("[projectos] documento", error.code);
    return Response.json({ erro: "Não foi possível consultar o documento." }, { status: 503 });
  }
  if (!data) return Response.json({ erro: "Documento não encontrado." }, { status: 404 });
  const documento = z.object({ tipo: z.enum(["dip", "licoes"]), versao: z.number().int().positive(), pdf: z.string().regex(/^\\x[0-9a-f]+$/i), sha256: z.string().regex(/^[0-9a-f]{64}$/) }).safeParse(data);
  if (!documento.success) {
    console.error("[projectos] documento arquivado inválido");
    return Response.json({ erro: "O documento arquivado está inválido." }, { status: 500 });
  }
  const pdf = Buffer.from(documento.data.pdf.slice(2), "hex");
  if (createHash("sha256").update(pdf).digest("hex") !== documento.data.sha256) {
    console.error("[projectos] integridade do documento inválida");
    return Response.json({ erro: "A integridade do documento não pôde ser confirmada." }, { status: 500 });
  }
  const download = new URL(request.url).searchParams.get("download") === "1";
  const nome = documento.data.tipo === "dip" ? "documento-inicio" : "documento-encerramento";
  return new Response(new Uint8Array(pdf), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="kitadi-${nome}-v${documento.data.versao}.pdf"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
