# tk-agent-ready

Deixe um projeto, novo ou em andamento, pronto para trabalhar com agentes de IA
(Claude Code, Codex), de forma segura e reversível.

> Estado: **v0.1, só diagnóstico.** O comando `check` funciona e é somente leitura.
> `setup`, `update`, `repair` e `remove` ainda não estão implementados.

## Uso

Requer Node 18+ e nenhuma dependência.

```
node scripts/check.mjs <pasta-do-projeto>          # relatório legível
node scripts/check.mjs <pasta-do-projeto> --json   # saída para a skill interpretar
```

O que o `check` verifica: stack e gerenciador de pacotes, monorepo, tamanho do
repositório, git, `AGENTS.md`/`CLAUDE.md` (existência, tamanho, fonte única),
Graphify e RTK, e riscos com `.env`. Resultado: uma pontuação `x/y` e os próximos passos.

## Princípios

- Não reinstalar o que já existe; não sobrescrever configuração do usuário.
- Não alterar código-fonte. Nunca ler o conteúdo de `.env`.
- Toda mudança é mostrada como plano (arquivos e diffs) e só aplicada com confirmação.
- Tudo o que for escrito fica em blocos delimitados (`tk-agent-ready:start/end`) ou em
  arquivos próprios, registrado em manifesto, para o `remove` desfazer.
- Usar o instalador nativo de cada ferramenta em vez de recriá-lo.
- Processamento local; nada é enviado a serviços externos sem autorização.

## Perfis (planejados)

| | Básico | Avançado | Completo |
|---|---|---|---|
| Graphify, RTK, `AGENTS.md` enxuto | sim | sim | sim |
| Serena, Context7, OpenSpec | — | sim | sim |
| Beads, Semgrep, Knip | — | — | sim |

Os perfis avançado e completo só serão oferecidos depois de medir o consumo de
tokens por tarefa, com e sem cada ferramenta. Hoje nenhuma foi medida
(veja `references/tools.md`).

## Estrutura

```
SKILL.md        interface para o agente
scripts/        lógica determinística (check.mjs, bench.mjs)
bench/          exemplos de tarefas e configurações do benchmark
docs/           método do benchmark
profiles/       perfis de instalação
templates/      modelos de AGENTS.md e CLAUDE.md
references/     papel, sobreposição e estado de cada ferramenta
```

## Roadmap

1. `check` (feito).
2. Benchmark de tokens em 3 projetos reais, antes de ampliar perfis
   (método e script prontos, execuções reais pendentes: veja `docs/benchmark.md`).
3. `setup` do perfil básico: plano com diff, confirmação, manifesto.
4. `update` incremental e `remove` baseado no manifesto.

## Licença

[MIT](LICENSE).
