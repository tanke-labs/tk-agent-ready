<!-- tk-agent-ready:start -->
# Instruções para agentes

## Gerenciador de pacotes
Use **{{PACKAGE_MANAGER}}**: `{{INSTALL_CMD}}`, `{{DEV_CMD}}`

## Comandos por arquivo
| Tarefa | Comando |
|--------|---------|
| Tipos | `{{TYPECHECK_FILE_CMD}}` |
| Lint | `{{LINT_FILE_CMD}}` |
| Teste | `{{TEST_FILE_CMD}}` |

## Contexto do código
- Consulte o grafo em `graphify-out/` antes de varrer arquivos.
- Arquitetura e decisões: `docs/architecture.md`.

## Limites
- Não ler nem editar `.env`.
- Não alterar migrations já aplicadas nem lockfiles sem pedido explícito.
<!-- tk-agent-ready:end -->

<!-- Conteúdo fora dos marcadores é seu e nunca é alterado pelo tk-agent-ready. -->
