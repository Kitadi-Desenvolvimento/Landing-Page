"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatKzInput, parseKzMinorUnits } from "../../lib/money";
import { validarDip, validarEtapaDip } from "../../lib/projectos/dip";
import { novoRascunho, rascunhoDipSchema, type RascunhoDip } from "../../lib/projectos/rascunho";
import { guardarProjecto, type carregarProjecto } from "./actions";
import ProjectWizardDialog from "./wizard-dialog";
import useWizardToast from "./use-wizard-toast";

type Dados = Awaited<ReturnType<typeof carregarProjecto>>;
const etapas = ["Sobre o projecto", "Quem participa", "O que será feito", "Datas e orçamento", "Cuidados a ter", "Rever respostas"];
const field = "mt-1 block min-h-10 w-full rounded-xl border border-[#e9e3e0] bg-white px-3 py-2 text-[12px] text-[#302829]";
const button = "rounded-full border border-[#e9e3e0] px-4 py-2 text-[11px] font-semibold text-[#762838] hover:bg-[#faf6f4]";
const fieldHelp: Record<string, { guidance: string; example: string }> = {
  "Nome do projecto": { guidance: "Dê um nome curto que explique o principal resultado do projecto.", example: "Implementação do sistema de controlo de despesas" },
  Área: { guidance: "Indique a área da organização que será mais directamente abrangida.", example: "Finanças e Contabilidade" },
  "Data de início": { guidance: "Escolha a data prevista para começar o trabalho do projecto.", example: "16/01/2027" },
  "Data de fim": { guidance: "Escolha a data prevista para terminar o trabalho do projecto.", example: "30/06/2027" },
  "Prioridade": { guidance: "Escolha a importância do projecto em relação aos outros trabalhos.", example: "Alta, quando a data de entrega é urgente ou afecta uma prioridade da Direcção." },
  Contexto: { guidance: "Explique a situação actual e o que levou à criação deste projecto.", example: "As despesas são registadas em folhas separadas e a equipa demora vários dias a consolidá-las." },
  "Por que este projecto deve ser feito?": { guidance: "Explique o problema que será resolvido ou o benefício esperado.", example: "Um registo único reduzirá erros e permitirá à Direcção acompanhar os custos." },
  "A que objectivo da organização está ligado?": { guidance: "Indique qual objectivo da Kitadi será apoiado por este projecto.", example: "Melhorar a eficiência operacional e a qualidade da informação financeira." },
  Membro: { guidance: "Escolha uma pessoa que participará directamente no trabalho.", example: "Seleccione a pessoa que ficará responsável por coordenar a implementação." },
  Papel: { guidance: "Descreva em poucas palavras a responsabilidade desta pessoa.", example: "Coordenadora da implementação" },
  Objectivo: { guidance: "Descreva uma mudança concreta que o projecto pretende alcançar.", example: "Reduzir o tempo de processamento das despesas." },
  Indicador: { guidance: "Indique como será medida a concretização do objectivo.", example: "Tempo médio entre a entrega e a aprovação de uma despesa." },
  "Meta numérica": { guidance: "Introduza o valor que pretende atingir usando apenas números.", example: "2 (para atingir uma média de dois dias)" },
  Unidade: { guidance: "Indique a unidade usada para interpretar a meta, se for necessária.", example: "dias, percentagem ou Kz" },
  "O que será incluído?": { guidance: "Liste o trabalho e os resultados que fazem parte deste projecto.", example: "Configurar o sistema, importar os dados actuais e formar a equipa financeira." },
  "O que não será feito neste projecto?": { guidance: "Indique o que fica fora para evitar dúvidas sobre o alcance do trabalho.", example: "A manutenção do sistema depois dos primeiros 90 dias." },
  "O que será entregue?": { guidance: "Descreva um resultado concreto que poderá ser verificado no fim.", example: "Sistema de registo de despesas configurado e disponível para a equipa." },
  "Quem ficará responsável?": { guidance: "Escolha a pessoa que vai garantir que esta entrega fica pronta.", example: "Seleccione a pessoa responsável por configurar o sistema." },
  Prazo: { guidance: "Indique a data em que esta entrega deverá estar concluída.", example: "31/03/2027" },
  "Quem vai fazer esta entrega?": { guidance: "Escolha quem executará o trabalho para produzir esta entrega.", example: "A pessoa responsável pela configuração do sistema." },
  "Quem deve confirmar que está pronta?": { guidance: "Escolha quem irá rever e confirmar que a entrega está concluída.", example: "O gestor do projecto ou a pessoa que solicitou a entrega." },
  "Quem deve ser ouvido?": { guidance: "Seleccione as pessoas cuja opinião deve ser considerada antes de concluir a entrega.", example: "A equipa que utilizará o novo sistema." },
  "Quem deve ser mantido a par?": { guidance: "Seleccione as pessoas que precisam de receber actualizações sobre a entrega.", example: "A Direcção e a equipa financeira." },
  "Etapa importante": { guidance: "Descreva um ponto importante que assinala progresso no projecto.", example: "Aprovação do protótipo do sistema." },
  Responsável: { guidance: "Escolha quem acompanhará esta etapa e actualizará o seu estado.", example: "Seleccione a pessoa que coordena a execução da etapa." },
  "Data prevista": { guidance: "Indique quando espera concluir esta etapa.", example: "16/02/2027" },
  Categoria: { guidance: "Agrupe o gasto numa categoria fácil de compreender.", example: "Licenças de software ou formação da equipa." },
  "Valor previsto (Kz)": { guidance: "Introduza o montante previsto para esta categoria.", example: "250 000 Kz" },
  "Reserva para imprevistos (Kz)": { guidance: "Se necessário, indique um valor reservado para despesas inesperadas.", example: "50 000 Kz; deixe vazio se não houver reserva." },
  Risco: { guidance: "Descreva algo que pode acontecer e prejudicar o projecto.", example: "O fornecedor pode atrasar a entrega do equipamento." },
  "Como prevenir ou reduzir este risco?": { guidance: "Explique o que a equipa fará para evitar o risco ou reduzir o seu impacto.", example: "Confirmar o prazo com o fornecedor semanalmente e identificar uma alternativa." },
  "Responsável pelo risco": { guidance: "Escolha quem irá acompanhar este risco e as medidas de prevenção.", example: "Seleccione a pessoa responsável pela relação com o fornecedor." },
  "Quem será afectado ou precisa de acompanhar o projecto?": { guidance: "Liste as pessoas ou grupos que serão afectados ou precisam de acompanhar o trabalho.", example: "Equipa financeira, Direcção e fornecedor do sistema." },
  "Há outros riscos? Se não, indique que não existem.": { guidance: "Registe riscos adicionais ou confirme que não identificou outros.", example: "Não foram identificados outros riscos além do atraso do fornecedor." },
  "O que estamos a considerar como verdadeiro?": { guidance: "Registe condições que a equipa assume que estarão garantidas.", example: "A equipa financeira terá disponibilidade para testar o sistema em Março." },
  "Que limites existem?": { guidance: "Indique restrições de prazo, orçamento, equipa ou tecnologia.", example: "O orçamento não pode ultrapassar 500 000 Kz." },
  "Como saberemos que o projecto correu bem?": { guidance: "Descreva resultados observáveis que demonstram que o projecto teve sucesso.", example: "Pelo menos 90% das despesas serão registadas no novo sistema até Junho." },
  "Como e quando a equipa vai comunicar?": { guidance: "Explique como a equipa partilhará actualizações e com que frequência.", example: "Reunião semanal e resumo enviado à Direcção no fim de cada mês." },
  "Como serão avaliadas as mudanças ao plano?": { guidance: "Explique quem avalia alterações e como a decisão será registada.", example: "O gestor avalia o impacto no prazo e orçamento; a pessoa que aprova confirma mudanças importantes." },
};

type FieldContextValue = {
  openHelp: (label: string) => void;
  isInvalid: (path: string) => boolean;
};
const FieldContext = createContext<FieldContextValue | null>(null);

function HelpButton({ label }: { label: string }) {
  const context = useContext(FieldContext);
  if (!context) throw new Error("A ajuda dos campos só pode ser usada dentro do formulário do projecto.");
  return <button className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold text-[#762838] underline underline-offset-2 hover:bg-[#faf6f4]" type="button" onClick={() => context.openHelp(label)}>Como preencher?</button>;
}

function Obrigatorio({ required }: { required: boolean }) {
  return <span aria-hidden="true" className="font-normal text-[#a33b4c]">{required ? " *" : " (opcional)"}</span>;
}
function Campo({ label, value, onChange, type = "text", required = true, path }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; path: string }) {
  const id = useId();
  const context = useContext(FieldContext);
  if (!context) throw new Error("Os campos só podem ser usados dentro do formulário do projecto.");
  const invalid = context.isInvalid(path);
  return <div className="block text-[11px] font-semibold text-[#5e5552]"><div className="flex items-center justify-between gap-2"><label htmlFor={id}>{label}<Obrigatorio required={required} /></label><HelpButton label={label} /></div><input id={id} className={`${field} ${invalid ? "border-red-500 ring-1 ring-red-300" : ""}`} type={type} required={required} aria-required={required} aria-invalid={invalid} value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}
function Texto({ label, value, onChange, required = true, path }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; path: string }) {
  const id = useId();
  const context = useContext(FieldContext);
  if (!context) throw new Error("Os campos só podem ser usados dentro do formulário do projecto.");
  const invalid = context.isInvalid(path);
  return <div className="block text-[11px] font-semibold text-[#5e5552]"><div className="flex items-center justify-between gap-2"><label htmlFor={id}>{label}<Obrigatorio required={required} /></label><HelpButton label={label} /></div><textarea id={id} className={`${field} min-h-24 ${invalid ? "border-red-500 ring-1 ring-red-300" : ""}`} required={required} aria-required={required} aria-invalid={invalid} value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}
function Pessoa({ label, value, onChange, pessoas, required = true, path }: { label: string; value: string; onChange: (value: string) => void; pessoas: Dados["pessoas"]; required?: boolean; path: string }) {
  const id = useId();
  const context = useContext(FieldContext);
  if (!context) throw new Error("Os campos só podem ser usados dentro do formulário do projecto.");
  const invalid = context.isInvalid(path);
  return <div className="block text-[11px] font-semibold text-[#5e5552]"><div className="flex items-center justify-between gap-2"><label htmlFor={id}>{label}<Obrigatorio required={required} /></label><HelpButton label={label} /></div><select id={id} className={`${field} ${invalid ? "border-red-500 ring-1 ring-red-300" : ""}`} required={required} aria-required={required} aria-invalid={invalid} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Seleccionar</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></div>;
}
function Grupo({ titulo, children, invalid = false }: { titulo: string; children: React.ReactNode; invalid?: boolean }) {
  return <section className={`space-y-3 rounded-[20px] border bg-white p-5 ${invalid ? "border-red-400 ring-1 ring-red-200" : "border-[#eee9e6]"}`}><h3 className="text-[15px] font-bold text-[#352d2e]">{titulo}</h3>{children}</section>;
}

function CampoAjudaDialog({ label, onClose }: { label: string; onClose: () => void }) {
  const info = fieldHelp[label] ?? {
    guidance: `Descreva de forma clara a informação pedida em “${label}”.`,
    example: `Exemplo: uma resposta concreta, com a pessoa, data ou resultado relacionado com ${label.toLowerCase()}.`,
  };
  return <ProjectWizardDialog
    step={0}
    steps={[]}
    title={`Como preencher: ${label}`}
    status="Orientação e exemplo prático"
    busy={false}
    showProgress={false}
    onClose={onClose}
    footer={<button className="min-h-11 rounded-full bg-[#510f1d] px-5 py-2 text-sm font-semibold text-white" type="button" onClick={onClose}>Entendi</button>}
  >
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-6 sm:px-7">
      <p className="text-sm leading-6 text-[#625858]">{info.guidance}</p>
      <div className="rounded-2xl border border-[#eee9e6] bg-[#faf8f7] p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#762838]">Exemplo</p>
        <p className="mt-2 text-sm leading-6 text-[#352d2e]">{info.example}</p>
      </div>
    </div>
  </ProjectWizardDialog>;
}

export default function Editor({ dados, onClose }: { dados: Dados; onClose: () => void }) {
  const router = useRouter();
  const { message: toastMessage, show: showToast, dismiss: dismissToast } = useWizardToast();
  const { projecto, pessoas } = dados;
  const [dip, setDip] = useState<RascunhoDip>(() => Object.keys(projecto.rascunho).length
    ? rascunhoDipSchema.parse(projecto.rascunho)
    : novoRascunho(projecto.cliente_id, projecto.gestor_id, projecto.patrocinador_id));
  const [etapa, setEtapa] = useState(() => {
    const guardada = projecto.rascunho.etapaWizard;
    return typeof guardada === "number" ? Math.min(Math.max(guardada, 0), etapas.length - 1) : 0;
  });
  const revisaoActual = useRef(projecto.revisao);
  const [categorias, setCategorias] = useState(() => dip.orcamento.categorias.map((c) => formatKzInput(c.valorCentimos)));
  const [reserva, setReserva] = useState(() => formatKzInput(dip.orcamento.reservaCentimos));
  const [mensagem, setMensagem] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [validacaoTentada, setValidacaoTentada] = useState(false);
  const [campoAjuda, setCampoAjuda] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filaGravacao = useRef<Promise<void>>(Promise.resolve());
  const ultimoRascunhoGuardado = useRef(JSON.stringify({ dip, categorias, reserva, etapa }));
  const guardarRef = useRef<(passo: number, validar?: boolean, automatico?: boolean) => Promise<boolean>>(async () => false);
  const membros = pessoas.filter((p) => dip.equipa.some((m) => m.userId === p.id));
  const errosPorEtapa = etapas.slice(0, -1).map((_, indice) => {
    const resultado = validarEtapaDip(dip, indice);
    const erros = resultado.valido ? [] : [...resultado.erros];
    if (indice === 3) {
      categorias.forEach((valor, index) => {
        if (parseKzMinorUnits(valor) === null) erros.push({ campo: `orcamento.categorias.${index}.valorCentimos`, mensagem: "Indique um valor válido." });
      });
      if (reserva.trim() && parseKzMinorUnits(reserva) === null) {
        erros.push({ campo: "orcamento.reservaCentimos", mensagem: "Indique um valor válido." });
      }
    }
    return erros;
  });
  const errosEtapa = etapa === etapas.length - 1 ? errosPorEtapa.flat() : errosPorEtapa[etapa] ?? [];
  const etapaValida = errosEtapa.length === 0;
  const contextoCampos: FieldContextValue = {
    openHelp: (label) => setCampoAjuda(label),
    isInvalid: (path) => validacaoTentada && errosEtapa.some((erro) => erro.campo === path || erro.campo.startsWith(`${path}.`)),
  };

  function dadosComOrcamento() {
    const valores = categorias.map((categoria) => {
      const valor = parseKzMinorUnits(categoria);
      if (valor === null) throw new Error("Indique um valor válido para cada categoria do orçamento.");
      return valor;
    });
    const reservaValor = parseKzMinorUnits(reserva);
    if (reservaValor === null && reserva.trim()) throw new Error("Indique um valor válido para a reserva.");
    return {
      ...dip,
      etapaWizard: etapa,
      orcamento: {
        categorias: dip.orcamento.categorias.map((c, i) => {
          if (valores[i] === undefined) throw new Error("Falta o valor de uma categoria.");
          return { ...c, valorCentimos: valores[i] };
        }),
        reservaCentimos: reservaValor ?? 0,
      },
    };
  }
  async function guardar(proximaEtapa = etapa, validar = false, automatico = false) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setMensagem(automatico ? "A guardar rascunho…" : "");
    if (!automatico) setOcupado(true);
    try {
      const actual = { ...dadosComOrcamento(), etapaWizard: proximaEtapa };
      const validacao = validarDip(actual);
      const estadoGuardado = JSON.stringify({ dip: actual, categorias, reserva, etapa: proximaEtapa });
      const gravacao = filaGravacao.current.then(async () => {
        const novaRevisao = await guardarProjecto(projecto.id, revisaoActual.current, actual);
        revisaoActual.current = novaRevisao;
        ultimoRascunhoGuardado.current = estadoGuardado;
      });
      filaGravacao.current = gravacao.then(() => {}, () => {});
      await gravacao;
      if (!automatico) {
        setValidacaoTentada(false);
        setDip(actual);
        setEtapa(proximaEtapa);
        router.refresh();
      }
      setMensagem(validar && validacao.valido
        ? "Respostas guardadas. Reveja o documento e envie-o para aprovação."
        : "Rascunho guardado. Pode continuar quando quiser.");
      return !validar || validacao.valido;
    } catch (error) {
      setMensagem(error instanceof Error ? error.message : "Não foi possível guardar o rascunho.");
      return false;
    } finally {
      if (!automatico) setOcupado(false);
    }
  }
  async function seguinte() {
    if (!etapaValida) {
      setValidacaoTentada(true);
      showToast("Preencha os campos obrigatórios assinalados ou corrija os valores inválidos antes de avançar.");
      if (etapa === etapas.length - 1) {
        const primeiraEtapaIncompleta = errosPorEtapa.findIndex((errosDaEtapa) => errosDaEtapa.length > 0);
        if (primeiraEtapaIncompleta >= 0) setEtapa(primeiraEtapaIncompleta);
      }
      return;
    }
    setValidacaoTentada(false);
    dismissToast();
    if (etapa === etapas.length - 1) {
      if (await guardar(etapa, true)) onClose();
      return;
    }
    await guardar(etapa + 1);
  }
  async function voltar() {
    if (etapa > 0) await guardar(etapa - 1);
  }
  async function guardarESair() {
    if (await guardar(etapa)) onClose();
  }
  guardarRef.current = (passo, validar, automatico) => guardar(passo, validar, automatico);
  useEffect(() => {
    const estado = JSON.stringify({ dip, categorias, reserva, etapa });
    if (estado === ultimoRascunhoGuardado.current) return;
    setMensagem("Alterações por guardar.");
    timer.current = setTimeout(() => {
      timer.current = null;
      void guardarRef.current(etapa, false, true);
    }, 800);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [dip, categorias, reserva, etapa]);
  function alterarLista<K extends "objectivos" | "entregaveis" | "marcos" | "equipa" | "raci" | "riscos">(chave: K, valor: RascunhoDip[K]) {
    setDip((actual) => ({ ...actual, [chave]: valor }));
  }
  return <FieldContext.Provider value={contextoCampos}>
    <>
    <ProjectWizardDialog
    step={etapa}
    steps={etapas}
    title={etapas[etapa]}
    status={ocupado ? "A guardar respostas…" : mensagem || "As respostas são guardadas automaticamente. Também pode guardar e sair para continuar depois."}
    busy={ocupado}
    toastMessage={toastMessage}
    onDismissToast={dismissToast}
    onClose={() => void guardarESair()}
    footer={<>
      <button className="min-h-11 text-sm font-semibold text-[#817773] disabled:opacity-50" disabled={ocupado} type="button" onClick={() => void guardarESair()}>Guardar e sair</button>
      <div className="flex flex-wrap gap-3">
        {etapa > 0 ? <button className={button} disabled={ocupado} type="button" onClick={() => void voltar()}>Voltar</button> : null}
        <button className="min-h-11 rounded-full bg-[#510f1d] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={ocupado} type="button" onClick={() => void seguinte()}>{etapa === etapas.length - 1 ? "Guardar e rever documento" : "Continuar"}</button>
      </div>
    </>}
  >
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
      {etapa < etapas.length - 1 ? <p className="mb-3 text-[11px] text-[#817773]">Os campos com <span className="font-bold text-[#a33b4c]">*</span> são obrigatórios para avançar.</p> : null}
      <fieldset disabled={ocupado} className="space-y-4 disabled:opacity-70">
      {etapa === 0 ? <p className="text-sm leading-6 text-[#756d69]">Conte-nos o que pretende fazer e por que este projecto é importante.</p> : null}
      {etapa === 1 ? <p className="text-sm leading-6 text-[#756d69]">Indique quem vai participar e o papel de cada pessoa. Estas pessoas poderão ser escolhidas como responsáveis nas próximas etapas.</p> : null}
      {etapa === 2 ? <p className="text-sm leading-6 text-[#756d69]">Explique o que pretende alcançar, o que será entregue e quem fará e aprovará cada entrega.</p> : null}
      {etapa === 3 ? <p className="text-sm leading-6 text-[#756d69]">Defina quando as etapas devem acontecer e quanto se prevê gastar.</p> : null}
      {etapa === 4 ? <p className="text-sm leading-6 text-[#756d69]">Registe o que pode correr mal e como a equipa vai prevenir ou resolver esses problemas.</p> : null}
      {etapa === 0 ? <Grupo titulo="Dados do projecto" invalid={contextoCampos.isInvalid("identificacao")}>
      <div className="grid gap-3 md:grid-cols-2">
        <Campo label="Nome do projecto" path="identificacao.nome" value={dip.identificacao.nome} onChange={(nome) => setDip({ ...dip, identificacao: { ...dip.identificacao, nome } })} />
        <Campo label="Área" path="identificacao.area" value={dip.identificacao.area} onChange={(area) => setDip({ ...dip, identificacao: { ...dip.identificacao, area } })} />
        <Campo label="Data de início" path="identificacao.inicio" type="date" value={dip.identificacao.inicio} onChange={(inicio) => setDip({ ...dip, identificacao: { ...dip.identificacao, inicio } })} />
        <Campo label="Data de fim" path="identificacao.fim" type="date" value={dip.identificacao.fim} onChange={(fim) => setDip({ ...dip, identificacao: { ...dip.identificacao, fim } })} />
        <div className="block text-[11px] font-semibold text-[#5e5552]"><div className="flex items-center justify-between gap-2"><label>Prioridade <span className="font-normal">(opcional)</span></label><HelpButton label="Prioridade" /></div><select className={field} value={dip.identificacao.prioridade} onChange={(e) => { const prioridade = e.target.value; if (prioridade === "baixa" || prioridade === "media" || prioridade === "alta") setDip({ ...dip, identificacao: { ...dip.identificacao, prioridade } }); }}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option></select></div>
      </div>
      <p className="text-[11px] text-[#817773]">Cliente: {dados.cliente} · Gestor: {pessoas.find((p) => p.id === projecto.gestor_id)?.nome} · Pessoa que aprova: {pessoas.find((p) => p.id === projecto.patrocinador_id)?.nome}</p>
    </Grupo> : null}
    {etapa === 0 ? <Grupo titulo="Contexto do projecto" invalid={["contexto", "justificacao", "alinhamentoEstrategico"].some(contextoCampos.isInvalid)}>
      <Texto label="Contexto" path="contexto" value={dip.contexto} onChange={(contexto) => setDip({ ...dip, contexto })} />
      <Texto label="Por que este projecto deve ser feito?" path="justificacao" value={dip.justificacao} onChange={(justificacao) => setDip({ ...dip, justificacao })} />
      <Texto label="A que objectivo da organização está ligado?" path="alinhamentoEstrategico" value={dip.alinhamentoEstrategico} onChange={(alinhamentoEstrategico) => setDip({ ...dip, alinhamentoEstrategico })} />
    </Grupo> : null}
    {etapa === 2 ? <Grupo titulo="Objectivos e o que será incluído" invalid={contextoCampos.isInvalid("objectivos") || contextoCampos.isInvalid("ambito")}>
      {dip.objectivos.map((o, i) => <div key={o.id} className="grid gap-3 rounded-xl bg-[#faf8f7] p-3 md:grid-cols-2">
        {(["descricao", "indicador", "meta", "unidade"] as const).map((key) => <Campo key={key} label={{ descricao: "Objectivo", indicador: "Indicador", meta: "Meta numérica", unidade: "Unidade" }[key]} path={`objectivos.${i}.${key}`} required={key !== "unidade"} value={o[key]} onChange={(v) => alterarLista("objectivos", dip.objectivos.map((x, n) => n === i ? { ...x, [key]: v } : x))} />)}
        <button className={`${button} justify-self-start`} onClick={() => alterarLista("objectivos", dip.objectivos.filter((_, n) => n !== i))} type="button">Remover</button>
      </div>)}
      <button className={button} onClick={() => alterarLista("objectivos", [...dip.objectivos, { id: crypto.randomUUID(), descricao: "", indicador: "", meta: "", unidade: "" }])} type="button">+ Objectivo</button>
      <Texto label="O que será incluído?" path="ambito.dentro" value={dip.ambito.dentro} onChange={(dentro) => setDip({ ...dip, ambito: { ...dip.ambito, dentro } })} />
      <Texto label="O que não será feito neste projecto?" path="ambito.fora" value={dip.ambito.fora} onChange={(fora) => setDip({ ...dip, ambito: { ...dip.ambito, fora } })} />
    </Grupo> : null}
    {etapa === 1 ? <Grupo titulo="Pessoas envolvidas" invalid={contextoCampos.isInvalid("equipa")}>
      {dip.equipa.map((m, i) => <div key={i} className="grid gap-3 rounded-xl bg-[#faf8f7] p-3 md:grid-cols-2">
        <Pessoa label="Membro" path={`equipa.${i}.userId`} pessoas={pessoas} value={m.userId} onChange={(userId) => alterarLista("equipa", dip.equipa.map((x, n) => n === i ? { ...x, userId } : x))} />
        <Campo label="Papel" path={`equipa.${i}.papel`} value={m.papel} onChange={(papel) => alterarLista("equipa", dip.equipa.map((x, n) => n === i ? { ...x, papel } : x))} />
        <button className={`${button} justify-self-start`} onClick={() => alterarLista("equipa", dip.equipa.filter((_, n) => n !== i))} type="button">Remover</button>
      </div>)}
      <button className={button} onClick={() => alterarLista("equipa", [...dip.equipa, { userId: "", papel: "" }])} type="button">+ Membro</button>
    </Grupo> : null}
    {etapa === 2 ? <Grupo titulo="Entregas e responsabilidades" invalid={contextoCampos.isInvalid("entregaveis") || contextoCampos.isInvalid("raci")}>
      {dip.entregaveis.map((e, i) => {
        const raci = dip.raci.find((r) => r.entregavelId === e.id);
        const raciIndex = dip.raci.findIndex((r) => r.entregavelId === e.id);
        const alterarRaci = (mudanca: Partial<RascunhoDip["raci"][number]>) => alterarLista("raci", dip.raci.map((r) => r.entregavelId === e.id ? { ...r, ...mudanca } : r));
        return <div key={e.id} className="space-y-3 rounded-xl bg-[#faf8f7] p-3">
          <div className="grid gap-3 md:grid-cols-3">
            <Campo label="O que será entregue?" path={`entregaveis.${i}.descricao`} value={e.descricao} onChange={(descricao) => alterarLista("entregaveis", dip.entregaveis.map((x, n) => n === i ? { ...x, descricao } : x))} />
            <Pessoa label="Quem ficará responsável?" path={`entregaveis.${i}.responsavelId`} pessoas={membros} value={e.responsavelId} onChange={(responsavelId) => alterarLista("entregaveis", dip.entregaveis.map((x, n) => n === i ? { ...x, responsavelId } : x))} />
            <Campo label="Prazo" path={`entregaveis.${i}.prazo`} type="date" value={e.prazo} onChange={(prazo) => alterarLista("entregaveis", dip.entregaveis.map((x, n) => n === i ? { ...x, prazo } : x))} />
          </div>
          {raci ? <div className="grid gap-3 md:grid-cols-2">
            <Pessoa label="Quem vai fazer esta entrega?" path={`raci.${raciIndex}.responsavelId`} pessoas={membros} value={raci.responsavelId} onChange={(responsavelId) => alterarRaci({ responsavelId })} />
            <Pessoa label="Quem deve confirmar que está pronta?" path={`raci.${raciIndex}.aprovadorId`} pessoas={membros} value={raci.aprovadorId} onChange={(aprovadorId) => alterarRaci({ aprovadorId })} />
            {(["consultados", "informados"] as const).map((key) => <fieldset key={key} className="text-[11px] font-semibold text-[#5e5552]"><legend className="flex items-center gap-1">{key === "consultados" ? "Quem deve ser ouvido?" : "Quem deve ser mantido a par?"} <span className="font-normal">(opcional)</span><HelpButton label={key === "consultados" ? "Quem deve ser ouvido?" : "Quem deve ser mantido a par?"} /></legend><div className="mt-1 flex flex-wrap gap-3">{membros.map((p) => <label key={p.id} className="flex items-center gap-1"><input type="checkbox" checked={raci[key].includes(p.id)} onChange={(event) => alterarRaci({ [key]: event.target.checked ? [...raci[key], p.id] : raci[key].filter((id) => id !== p.id) })} />{p.nome}</label>)}</div></fieldset>)}
          </div> : null}
          <button className={button} type="button" onClick={() => setDip({ ...dip, entregaveis: dip.entregaveis.filter((x) => x.id !== e.id), raci: dip.raci.filter((r) => r.entregavelId !== e.id) })}>Remover entrega</button>
        </div>;
      })}
      <button className={button} type="button" onClick={() => { const id = crypto.randomUUID(); setDip({ ...dip, entregaveis: [...dip.entregaveis, { id, descricao: "", responsavelId: "", prazo: "" }], raci: [...dip.raci, { entregavelId: id, responsavelId: "", aprovadorId: "", consultados: [], informados: [] }] }); }}>Adicionar entrega</button>
    </Grupo> : null}
    {etapa === 3 ? <Grupo titulo="Datas e etapas do projecto" invalid={contextoCampos.isInvalid("marcos")}>
      {dip.marcos.map((m, i) => <div key={m.id} className="grid gap-3 rounded-xl bg-[#faf8f7] p-3 md:grid-cols-3">
        <Campo label="Etapa importante" path={`marcos.${i}.descricao`} value={m.descricao} onChange={(descricao) => alterarLista("marcos", dip.marcos.map((x, n) => n === i ? { ...x, descricao } : x))} />
        <Pessoa label="Responsável" path={`marcos.${i}.responsavelId`} pessoas={membros} value={m.responsavelId} onChange={(responsavelId) => alterarLista("marcos", dip.marcos.map((x, n) => n === i ? { ...x, responsavelId } : x))} />
        <Campo label="Data prevista" path={`marcos.${i}.data`} type="date" value={m.data} onChange={(data) => alterarLista("marcos", dip.marcos.map((x, n) => n === i ? { ...x, data } : x))} />
        <button className={`${button} justify-self-start`} onClick={() => alterarLista("marcos", dip.marcos.filter((_, n) => n !== i))} type="button">Remover</button>
      </div>)}
      <button className={button} onClick={() => alterarLista("marcos", [...dip.marcos, { id: crypto.randomUUID(), descricao: "", responsavelId: "", data: "" }])} type="button">Adicionar etapa importante</button>
    </Grupo> : null}
    {etapa === 3 ? <Grupo titulo="Quanto se prevê gastar?" invalid={contextoCampos.isInvalid("orcamento")}>
      {dip.orcamento.categorias.map((c, i) => <div key={i} className="grid gap-3 rounded-xl bg-[#faf8f7] p-3 md:grid-cols-2">
        <Campo label="Categoria" path={`orcamento.categorias.${i}.nome`} value={c.nome} onChange={(nome) => setDip({ ...dip, orcamento: { ...dip.orcamento, categorias: dip.orcamento.categorias.map((x, n) => n === i ? { ...x, nome } : x) } })} />
        <Campo label="Valor previsto (Kz)" path={`orcamento.categorias.${i}.valorCentimos`} value={categorias[i] ?? ""} onChange={(v) => setCategorias(categorias.map((x, n) => n === i ? v : x))} />
        <button className={`${button} justify-self-start`} onClick={() => { setDip({ ...dip, orcamento: { ...dip.orcamento, categorias: dip.orcamento.categorias.filter((_, n) => n !== i) } }); setCategorias(categorias.filter((_, n) => n !== i)); }} type="button">Remover</button>
      </div>)}
      <button className={button} onClick={() => { setDip({ ...dip, orcamento: { ...dip.orcamento, categorias: [...dip.orcamento.categorias, { nome: "", valorCentimos: 0 }] } }); setCategorias([...categorias, "0"]); }} type="button">+ Categoria</button>
      <Campo label="Reserva para imprevistos (Kz)" path="orcamento.reservaCentimos" required={false} value={reserva} onChange={setReserva} />
    </Grupo> : null}
    {etapa === 4 ? <Grupo titulo="Riscos e prevenção" invalid={["riscos", "partesInteressadas", "riscosObservacoes", "pressupostos", "restricoes", "criteriosSucesso", "governacaoComunicacao", "gestaoAlteracoes"].some(contextoCampos.isInvalid)}>
      {dip.riscos.map((risco, i) => <div key={risco.id} className="space-y-3 rounded-xl bg-[#faf8f7] p-3">
        <Campo label="Risco" path={`riscos.${i}.descricao`} value={risco.descricao} onChange={(descricao) => alterarLista("riscos", dip.riscos.map((r, n) => n === i ? { ...r, descricao } : r))} />
        <Texto label="Como prevenir ou reduzir este risco?" path={`riscos.${i}.mitigacao`} value={risco.mitigacao} onChange={(mitigacao) => alterarLista("riscos", dip.riscos.map((r, n) => n === i ? { ...r, mitigacao } : r))} />
        <Pessoa label="Responsável pelo risco" path={`riscos.${i}.responsavelId`} pessoas={membros} value={risco.responsavelId} onChange={(responsavelId) => alterarLista("riscos", dip.riscos.map((r, n) => n === i ? { ...r, responsavelId } : r))} />
        <button className={button} onClick={() => alterarLista("riscos", dip.riscos.filter((_, n) => n !== i))} type="button">Remover risco</button>
      </div>)}
      <button className={button} onClick={() => alterarLista("riscos", [...dip.riscos, { id: crypto.randomUUID(), descricao: "", mitigacao: "", responsavelId: "" }])} type="button">+ Risco</button>
      {([
        ["partesInteressadas", "Quem será afectado ou precisa de acompanhar o projecto?"], ["riscosObservacoes", "Há outros riscos? Se não, indique que não existem."], ["pressupostos", "O que estamos a considerar como verdadeiro?"],
        ["restricoes", "Que limites existem?"], ["criteriosSucesso", "Como saberemos que o projecto correu bem?"],
        ["governacaoComunicacao", "Como e quando a equipa vai comunicar?"], ["gestaoAlteracoes", "Como serão avaliadas as mudanças ao plano?"],
      ] as const).map(([key, label]) => <Texto key={key} label={label} path={key} value={dip[key]} onChange={(value) => setDip({ ...dip, [key]: value })} />)}
    </Grupo> : null}
      {etapa === 5 ? <Grupo titulo="Confira as respostas">
        <p className="text-sm leading-6 text-[#756d69]">As respostas ficam guardadas como rascunho. Depois de as rever, poderá consultar o documento e pedir a aprovação da pessoa indicada ou de um administrador.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-[#faf8f7] p-4"><p className="text-[11px] text-[#817773]">Projecto</p><p className="mt-1 font-semibold">{dip.identificacao.nome || "Por preencher"}</p></div>
          <div className="rounded-xl bg-[#faf8f7] p-4"><p className="text-[11px] text-[#817773]">Datas</p><p className="mt-1 font-semibold">{dip.identificacao.inicio || "Por definir"} – {dip.identificacao.fim || "Por definir"}</p></div>
          <div className="rounded-xl bg-[#faf8f7] p-4"><p className="text-[11px] text-[#817773]">Objectivos</p><p className="mt-1 font-semibold">{dip.objectivos.length}</p></div>
          <div className="rounded-xl bg-[#faf8f7] p-4"><p className="text-[11px] text-[#817773]">Entregas e etapas</p><p className="mt-1 font-semibold">{dip.entregaveis.length} entregas · {dip.marcos.length} etapas</p></div>
        </div>
        {etapaValida ? <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">Tudo preenchido. O documento está pronto para revisão e aprovação.</p> : <p className="rounded-xl bg-amber-50 p-4 text-[12px] text-amber-900">Ainda há respostas por completar. Ao continuar, será levado ao primeiro campo em falta.</p>}
      </Grupo> : null}
      </fieldset>
    </div>
    </ProjectWizardDialog>
    {campoAjuda ? <CampoAjudaDialog label={campoAjuda} onClose={() => setCampoAjuda(null)} /> : null}
    </>
  </FieldContext.Provider>;
}
