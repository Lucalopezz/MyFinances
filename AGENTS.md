# AGENTS.md

Orientações gerais de trabalho no monorepositório `MyFinances`. Para regras específicas de cada aplicação, consulte também:

- [apps/web/AGENTS.md](apps/web/AGENTS.md) — frontend Next.js, convenções de React, autenticação, TDD e comentários.
- [apps/api/AGENTS.md](apps/api/AGENTS.md) — backend NestJS/Prisma, convenções de domínio, TDD e comentários.

## Fluxo de mudanças e versionamento

A `main` é a base das versões de produção e dispara tanto o deploy unificado na Vercel quanto a publicação automática de releases no GitHub. Toda mudança no repositório — código, configuração ou documentação — deve entrar na `main` por pull request. Evite push direto na `main`, pois o workflow de releases associa cada nova versão ao PR integrado.

1. Use uma issue existente ou abra uma no GitHub com o objetivo e o que precisa ser verificado.
2. Crie uma branch nova a partir de `origin/main` atualizada, incluindo o número da issue no nome (por exemplo, `fix/42-corrigir-despesa-fixa` ou `feat/43-resumo-diario`).
3. Faça commits granulares usando [Conventional Commits](https://www.conventionalcommits.org/pt-br/v1.0.0/), mantendo cada bloco coeso junto de seus testes e documentação.
4. Abra o pull request para `main` vinculando a issue com `Closes #<numero>` quando concluir o trabalho, descrevendo o que mudou e quais validações foram executadas.
5. Use Conventional Commits no título do PR e nos commits. Cada merge na `main` dispara o workflow `.github/workflows/publicar-release.yml` e gera automaticamente uma tag e release `vX.Y.Z`:
   - `X` (major): mudança incompatível (`!` no cabeçalho ou rodapé `BREAKING CHANGE:`).
   - `Y` (minor): funcionalidade nova compatível (`feat`).
   - `Z` (patch): correção (`fix`) ou manutenção (`chore`, `docs`, `ci`, `refactor`, `test`).
6. Consulte o [guia de versionamento](docs/versionamento.md) para detalhes. Depois do merge, confira a execução em **Actions** e a release publicada em [Releases](https://github.com/Lucalopezz/MyFinances/releases).
