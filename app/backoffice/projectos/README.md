# Gestão de projectos

Aplicar `supabase/migrations/20261210130000_create_projects.sql` antes de activar
o módulo. A migração não é aplicada automaticamente nem deve ser aplicada em
produção sem aprovação. Depois de instalada, abrir **Backoffice → Projectos**.

Administradores e gestores podem criar um projecto ligado a um contacto existente
na área Comercial. A criação e o encerramento são preenchidos em janelas por
etapas, com perguntas directas. As respostas são guardadas automaticamente;
também é possível escolher **Guardar e sair** e continuar mais tarde.

O gestor prepara o documento de início e a equipa; a pessoa indicada para aprovar
ou qualquer administrador pode aprová-lo. A aprovação guarda um PDF que não pode
ser alterado, com número de versão e código de verificação. Alterações posteriores
exigem um motivo, criam uma nova versão e mantêm os documentos anteriores disponíveis.

Após a aprovação, o projecto pode entrar em execução. O avanço é calculado pelas
etapas concluídas; entregas, resultados, riscos e despesas são registados
separadamente, com autor e histórico. O gestor e todos os administradores recebem
avisos sobre etapas atrasadas no sino de notificações.

O encerramento exige respostas completas sobre os resultados e aprovação pela
pessoa indicada ou por um administrador. O PDF final compara o plano com o que
foi realizado e fica no arquivo juntamente com o documento de início. Os documentos
e o histórico não podem ser apagados; o acesso é limitado aos administradores,
gestor, pessoa indicada para aprovar e equipa activa do projecto. A lista de
pessoas disponível para escolher a equipa é reservada a administradores e gestores.

Validação local:

```sh
npm run test:projectos
npm run test:relatorios
```

O teste de lógica e PDF não substitui a validação da migração contra uma base
Supabase local. Antes de disponibilizar o módulo, testar também os papéis e as
políticas RLS num ambiente de desenvolvimento, sem usar dados de produção.
