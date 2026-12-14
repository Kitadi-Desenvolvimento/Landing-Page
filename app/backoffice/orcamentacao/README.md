# Orçamentação

O preenchimento é feito por etapas. As alterações, incluindo linhas incompletas e
a etapa actual, são guardadas automaticamente sem bloquear a escrita. Os
rascunhos de novos orçamentos aparecem na lista; os de orçamentos existentes são
retomados ao abrir o orçamento. Cada utilizador vê apenas os seus rascunhos.

Ao guardar o orçamento completo, os dados são validados e o rascunho é removido
na mesma transacção. Alterações simultâneas ao mesmo rascunho são detectadas pela
revisão. Se a gravação falhar, o editor apresenta o erro; ao fechar a página
com alterações pendentes, o navegador avisa antes de sair.

É necessário aplicar as migrações de Orçamentação, incluindo
`20261211140000_orcamentacao_rascunhos.sql`. Para testar a persistência numa
base local descartável, depois de aplicar as migrações:

```sh
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/orcamentacao_rascunhos.sql
```
