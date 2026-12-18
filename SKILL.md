---
name: tk-agent-ready
description: Diagnostica se um projeto está pronto para trabalhar com agentes de IA (Claude Code, Codex). Detecta stack, instruções do agente (AGENTS.md/CLAUDE.md), ferramentas de contexto (Graphify, RTK) e riscos com segredos, sem alterar nada. Use quando o usuário pedir "/tk check", "este projeto está pronto para agentes?", "preparar o projeto para IA" ou um diagnóstico do ambiente de IA de um projeto.
---

# tk-agent-ready

Deixa um projeto, novo ou em andamento, pronto para agentes de IA, de forma segura e reversível.

## Estado atual (v0.1)

Só o comando **check** está implementado. Ele é somente leitura.
`setup`, `update`, `repair` e `remove` ainda **não existem**: se o usuário pedir, diga isso e não improvise a instalação.

## Como executar o check

Rode o script (Node 18+, sem dependências) na pasta do projeto:

```
node <pasta-desta-skill>/scripts/check.mjs <pasta-do-projeto> --json
```

Sem `--json`, ele imprime um relatório legível em português. Use `--json` para interpretar.

## Como apresentar o resultado

- Resuma em até 10 linhas: stack, tamanho do repositório, pontuação (`score.passed/total`), o que falta e os próximos passos.
- Não cole o JSON inteiro.
- Diga o que o check **não** cobre: configuração global de MCP do usuário não é lida, e a regra de permissões é uma heurística.

## Regras

- Não escrever, instalar nem alterar nada durante o check.
- Nunca ler o conteúdo de `.env`; só verificar se existe e se está ignorado pelo git.
- Não enviar código, caminhos ou credenciais a serviços externos.
- Qualquer mudança futura deve ser apresentada como plano (arquivos e diffs) e só aplicada com confirmação.

## Arquivos

- `profiles/`: perfis planejados (básico, avançado, completo).
- `templates/`: modelos de `AGENTS.md` e `CLAUDE.md`.
- `references/tools.md`: papel, sobreposição e estado de cada ferramenta.
