# Relatórios diários

Aplicar as migrações Supabase pela ordem habitual antes de activar o módulo. Não aplicar
em produção sem aprovação. Iniciar a aplicação com `npm run dev` e abrir
`/backoffice/relatorios/novo`; a secção também está na sidebar do Backoffice.
Para a Direcção, a página inicial apresenta o dashboard; para os restantes
utilizadores abre o formulário. As abas no topo permitem alternar entre o
formulário, o histórico e as vistas reservadas à Direcção.

O preenchimento abre num modal guiado. Cada etapa deve estar completa antes
de avançar; é possível voltar atrás ou guardar e sair para retomar o rascunho.
As etapas de pendentes abertos e bloqueios podem ser respondidas negativamente.
O autor pode editar o relatório submetido no próprio dia. As alterações só
substituem a versão submetida ao serem confirmadas; antes disso não são guardadas
automaticamente. Se outro relatório já utilizar o Top 3, este fica bloqueado.
Ao corrigir um compromisso de «Feito» para não concluído, os seus antepassados
são reabertos, mesmo que tenham sido encerrados manualmente, excepto se outro
relatório submetido ainda os der como concluídos.

O dashboard filtra os registos por dia, semana (segunda a domingo) ou mês
da data seleccionada em Luanda. Os semáforos e as avaliações contam relatórios
submetidos; os rascunhos são contabilizados separadamente. A equipa activa é
a actual, não uma escala histórica. Os pendentes ainda abertos reflectem o
estado actual dos itens registados no período, não uma fotografia histórica.
Os pendentes abertos declarados nos relatórios são apresentados separadamente.

Cada relatório pode ser pré-visualizado e descarregado em PDF. A geração usa
a biblioteca de PDF existente e respeita a RLS. Os símbolos dos blocos são
traduzidos para texto; caracteres não suportados pela fonte padrão são
indicados pelo código Unicode no PDF, sem alterar o relatório guardado.

Administradores correspondem à Direcção; gestores e colaboradores têm acesso aos
seus próprios relatórios. Em **Equipa e acessos**, a Direcção pode definir a função
e o estado activo para os relatórios. Desactivar não remove o acesso ao Backoffice
nem o histórico. Contas com relatórios não podem ser apagadas.

O dia é calculado em Africa/Luanda. Um rascunho pertence ao dia em que foi criado;
rascunhos de dias anteriores são consultáveis mas não editáveis. Alterações são
guardadas automaticamente e conflitos entre janelas são comunicados. Para preservar
o texto editado, gerar novamente o resumo pede confirmação.

Para validar as regras e o isolamento, numa base local descartável com as migrações:

```sh
npm run test:relatorios
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/relatorios_rls.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/relatorios_rascunho.sql
```

Os testes SQL usam transacções revertidas no fim. Para testar a edição, execute
também `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/relatorios_edicao.sql`.
O MVP não inclui metas, consolidados, alertas, chat ou vista por colaborador.
