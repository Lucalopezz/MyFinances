# Versionamento e releases

A partir da `v2.8.0`, cada pull request integrado à `main` gera automaticamente uma nova versão do MyFinances, com uma tag no formato `vX.Y.Z` e uma release no GitHub apontando para o commit integrado.

## Como escolher a mudança de versão

| Parte da versão | Quando muda | Exemplo partindo de `2.8.0` |
| --- | --- | --- |
| `X` | Mudança incompatível (*breaking change*) | `3.0.0` |
| `Y` | Funcionalidade nova compatível (`feat`) | `2.9.0` |
| `Z` | Correção compatível (`fix`) ou manutenção, como documentação, testes, CI e configuração | `2.8.1` |

Use [Conventional Commits](https://www.conventionalcommits.org/pt-br/v1.0.0/) no título do PR e nos commits. O GitHub Actions usa a maior mudança indicada pelo título ou por qualquer commit do PR.

- Para uma correção, use `fix(web): corrigir o saldo exibido após filtro`.
- Para uma funcionalidade, use `feat(cards): adicionar limite por categoria`.
- Para uma mudança incompatível, use `feat(api)!: alterar o formato de resposta das transações`. Informe na descrição do PR o que muda e como adaptar o cliente. Também é possível marcar a incompatibilidade com um rodapé `BREAKING CHANGE:` na mensagem do commit.

As três partes seguem o [versionamento semântico](https://semver.org/lang/pt-BR/). O incremento de `X` reinicia `Y` e `Z`, e o incremento de `Y` reinicia `Z`.

## Publicação

1. Abra uma issue com o objetivo da alteração e crie uma branch a partir de `origin/main` atualizada.
2. Abra o PR para `main`, descreva a mudança, vincule a issue com `Closes #<numero>` e valide os testes afetados.
3. Depois do merge, o workflow [publicar release](../.github/workflows/publicar-release.yml) cria a tag e publica a release. A versão é calculada após o merge para respeitar a ordem de entrada dos PRs.
4. Confira a versão na lista de [releases do MyFinances](https://github.com/Lucalopezz/MyFinances/releases). Se uma execução falhar, reexecute o workflow na aba **Actions** com a branch `main`. Ele retoma a partir da última versão publicada.

A tag identifica a versão conjunta do frontend (`apps/web`) e da API (`apps/api`). O deploy de produção na Vercel continua disparado pelos pushes na `main`, conforme descrito no [README](../README.md#como-funciona-o-deploy).
