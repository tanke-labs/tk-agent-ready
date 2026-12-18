# Ferramentas do ecossistema

Estado: nada aqui está instalado pelo tk-agent-ready ainda. "Medido" significa
que o ganho de tokens foi comparado com e sem a ferramenta em projetos reais.
Hoje **nenhuma** foi medida.

| Ferramenta | Papel | Sobreposição | Perfil | Medido |
|---|---|---|---|---|
| Graphify | Grafo do código para consulta antes de varrer arquivos | Serena | básico | não |
| RTK | Condensa a saída de comandos | — | básico | não |
| Serena | Navegação semântica de código (MCP) | Graphify | avançado | não |
| Context7 | Documentação atualizada de bibliotecas (MCP) | — | avançado | não |
| OpenSpec | Especificação antes do código | Beads | avançado | não |
| Beads | Memória e acompanhamento de tarefas | OpenSpec | completo | não |
| Semgrep | Análise estática de segurança | — | completo | não |
| Knip | Código e dependências sem uso (JS/TS) | — | completo | não |

## Regras de uso

- Usar o instalador nativo de cada ferramenta; não recriar o que ela já faz.
- Não instalar duas ferramentas com o mesmo papel sem decisão explícita.
- Cada MCP adiciona definições de ferramentas a toda sessão: medir o custo.
- Semgrep e Knip melhoram o código, não o contexto do agente.

## Skills do perfil básico

`agents-md` e `ask-questions-if-underspecified` vêm de coleção comunitária
(`source: community`), sem licença verificada. Não são copiadas para este
repositório; o setup deve copiá-las da máquina do usuário.
