# Benchmark de tokens

Pergunta: **cada ferramenta do perfil custa menos do que economiza, sem piorar as respostas?**
Hoje nenhuma foi medida. Este documento define como medir antes de oferecer perfis.

## O que se mede

| Métrica | Origem | Por quê |
|---|---|---|
| Tokens (entrada, saída, cache) e custo US$ | `usage` e `total_cost_usd` da saída JSON de `claude -p` | Custo real da tarefa. O US$ é o equivalente em API, mesmo em assinatura. |
| Turnos | `num_turns` | Menos idas e vindas costuma significar menos leitura de arquivos. |
| Acerto | A resposta cita os itens esperados da tarefa (`expect`) | Economizar tokens e errar não vale. |
| Custo fixo por sessão | `bench.mjs static` (estimativa) e `/context` (valor real) | Instruções, descrições de skills e MCPs pagam-se em toda sessão, mesmo sem usar. |

## Desenho

- **A/B por ferramenta.** Cada configuração muda uma coisa em relação ao `baseline` (sem nada), numa cópia descartável do projeto. A cópia isola o projeto real.
- **Tarefas só de leitura** (localizar, explicar fluxo, listar arquivos), com ferramentas limitadas a `Read, Grep, Glob`. Tarefas que editam código exigem avaliação de correção e ficam para uma segunda fase.
- **MCP isolado.** Toda execução usa `--strict-mcp-config`: só os servidores da própria configuração existem. O `baseline` roda sem nenhum.
- **3 repetições por célula**, em ordem aleatória (evita viés de cache), relatando **mediana**.
- **3 projetos** de portes e stacks diferentes (um pequeno, um médio, um grande).
- **Tarefas por projeto:** de 5 a 8, escritas por você, com respostas conhecidas em `expect`.
- **Teto de gasto:** `--budget` por execução e total mostrado antes de rodar. Sem `--execute`, nada é executado.

## Regra de decisão (definida antes dos dados)

Uma ferramenta entra num perfil só se, em pelo menos 2 dos 3 projetos:
1. o custo mediano fica **no máximo 5% acima** do baseline (ideal: abaixo), e
2. o acerto mediano **não cai** em relação ao baseline, e
3. o custo fixo por sessão, somado ao ganho, ainda dá saldo positivo numa sessão típica.

Se a ferramenta passa em acerto e perde só em custo, ela pode ficar como opcional, com o aviso do custo. Se a decisão mudar depois de ver os dados, registre o motivo em `docs/`.

## Como rodar

1. Custo fixo (somente leitura, não gasta tokens):

```
node scripts/bench.mjs static --project <pasta> --skills <pasta-de-skills>
```

2. Copie `bench/tasks.example.json` e `bench/configs.example.json` e ajuste para o projeto. Em `configs`, o campo `prepare` roda comandos na cópia (por exemplo, gerar o grafo) e `mcpServers` define os MCPs. Preencha os placeholders do `AGENTS.md.tpl` antes de usá-lo como configuração.
3. Planejar (dry-run, mostra o teto de gasto):

```
node scripts/bench.mjs run --project <pasta> --tasks bench/minhas-tarefas.json --configs bench/minhas-configs.json
```

4. Executar e gerar o relatório:

```
node scripts/bench.mjs run --project <pasta> --tasks ... --configs ... --execute
node scripts/bench.mjs report --in bench-results.jsonl
```

## Limitações conhecidas

- O modelo não é determinístico. Com 3 repetições, diferenças pequenas (< 10%) não são confiáveis.
- A configuração global do usuário (`~/.claude`, skills, hooks) também entra nas execuções. Ela é a mesma em todas as configurações, então a comparação vale, mas os valores absolutos não são os de um ambiente limpo.
- O acerto por substring é grosseiro: não avalia qualidade do raciocínio.
- Tarefas de leitura favorecem ferramentas de navegação (Graphify, Serena). O ganho em tarefas de edição precisa de teste à parte.
- O cache de prompt reduz o custo de execuções repetidas; por isso a ordem é aleatória e o custo de escrita no cache é contabilizado.
