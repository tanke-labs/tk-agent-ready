#!/usr/bin/env node
// tk-agent-ready · bench
// Mede custo em tokens e acerto de cada configuração (com/sem ferramenta).
//
//   node bench.mjs static --project <pasta> [--skills <pasta-de-skills>]
//   node bench.mjs run    --project <pasta> --tasks t.json --configs c.json [--reps 3] [--budget 0.5] [--out r.jsonl] [--execute]
//   node bench.mjs report --in r.jsonl [--baseline baseline]
//
// `run` só planeja (dry-run). Para gastar tokens de verdade é preciso passar --execute.
import { readFileSync, writeFileSync, appendFileSync, readdirSync, existsSync, mkdirSync, cpSync, rmSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const [mode, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i === -1 ? fallback : rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[i + 1] : true;
};
const fail = (msg) => { console.error(msg); process.exit(2); };
const readJson = (p) => { try { return JSON.parse(readFileSync(resolve(p), 'utf8')); } catch (e) { fail(`Não consegui ler ${p}: ${e.message}`); } };
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const fmt = (n, d = 0) => (n === null || n === undefined ? '-' : Number(n).toFixed(d));
const IGNORED = new Set(['node_modules', '.git', 'build', 'dist', 'out', 'vendor', '.next', '.nuxt', 'target', '.dart_tool', '.gradle', '__pycache__', '.venv', 'venv', 'coverage', 'graphify-out']);

// ---------------------------------------------------------------- static
// Estimativa do custo FIXO que entra em toda sessão (texto de instruções e descrições de skills).
// tokens ≈ caracteres / 4: é estimativa grosseira. O número real está no /context do Claude Code.
function staticMode() {
  const project = resolve(flag('project', process.cwd()));
  const rows = [];
  for (const f of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.mcp.json']) {
    const p = join(project, f);
    if (existsSync(p)) rows.push({ item: f, chars: readFileSync(p, 'utf8').length });
  }
  const skillsDir = flag('skills', null);
  let skillCount = 0;
  if (skillsDir && skillsDir !== true) {
    let chars = 0;
    for (const d of readdirSync(resolve(skillsDir), { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const p = join(resolve(skillsDir), d.name, 'SKILL.md');
      if (!existsSync(p)) continue;
      const fm = readFileSync(p, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
      const desc = fm?.[1].match(/^description:\s*([\s\S]*?)(?=^\w[\w-]*:|\s*$)/m)?.[1] ?? '';
      chars += d.name.length + desc.length;
      skillCount++;
    }
    rows.push({ item: `descrições de ${skillCount} skills (${skillsDir})`, chars });
  }
  console.log('Custo fixo estimado por sessão (tokens ≈ caracteres/4, estimativa):\n');
  let total = 0;
  for (const r of rows) { const t = Math.round(r.chars / 4); total += t; console.log(`  ${String(t).padStart(7)}  ${r.item}`); }
  console.log(`  ${String(total).padStart(7)}  TOTAL\n`);
  console.log('Não inclui definições de ferramentas de MCP nem o prompt do sistema. Para o valor real, use /context.');
}

// ---------------------------------------------------------------- run
const quote = (a) => (process.platform === 'win32' && /[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);

function prepareCopy(project, base, cfg) {
  const dir = join(base, cfg.id);
  cpSync(project, dir, { recursive: true, filter: (src) => !IGNORED.has(src.split(/[\\/]/).pop()) });
  for (const [rel, spec] of Object.entries(cfg.files ?? {})) {
    const dest = join(dir, rel);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, typeof spec === 'string' ? spec : readFileSync(resolve(spec.from), 'utf8'));
  }
  const mcpPath = join(base, `${cfg.id}.mcp.json`);
  writeFileSync(mcpPath, JSON.stringify({ mcpServers: cfg.mcpServers ?? {} }));
  return { dir, mcpPath };
}

function buildArgs(cfg, mcpPath, budget, model) {
  const a = ['-p', '--output-format', 'json', '--no-session-persistence', '--tools', 'Read,Grep,Glob',
    '--allowedTools', 'Read,Grep,Glob', '--strict-mcp-config', '--mcp-config', mcpPath, '--max-budget-usd', String(budget)];
  if (model) a.push('--model', model);
  return [...a, ...(cfg.args ?? [])];
}

function parseRun(stdout) {
  let j; try { j = JSON.parse(stdout); } catch { return { error: 'saída não é JSON', raw: stdout.slice(0, 300) }; }
  const u = j.usage ?? {};
  const inp = u.input_tokens ?? 0, out = u.output_tokens ?? 0;
  const cw = u.cache_creation_input_tokens ?? 0, cr = u.cache_read_input_tokens ?? 0;
  return { inp, out, cacheWrite: cw, cacheRead: cr, total: inp + out + cw + cr, costUsd: j.total_cost_usd ?? null,
    turns: j.num_turns ?? null, ms: j.duration_ms ?? null, isError: Boolean(j.is_error), answer: typeof j.result === 'string' ? j.result : '' };
}

const score = (answer, expect = []) => (expect.length ? expect.filter((e) => answer.toLowerCase().includes(String(e).toLowerCase())).length / expect.length : null);

function runMode() {
  const project = resolve(flag('project', '')); if (!existsSync(project)) fail('--project inválido');
  const tasks = readJson(flag('tasks', '')); const configs = readJson(flag('configs', ''));
  const reps = Number(flag('reps', 3)); const budget = Number(flag('budget', 0.5));
  const out = resolve(flag('out', 'bench-results.jsonl')); const model = flag('model', null);
  const execute = flag('execute', false) === true;
  const total = tasks.length * configs.length * reps;

  console.log(`Projeto: ${project}\nTarefas: ${tasks.length} · Configurações: ${configs.map((c) => c.id).join(', ')} · Repetições: ${reps}`);
  console.log(`Execuções: ${total} · Teto por execução: US$ ${budget} · Teto total: US$ ${(total * budget).toFixed(2)}\n`);
  for (const c of configs) {
    console.log(`[${c.id}] servidores MCP: ${Object.keys(c.mcpServers ?? {}).join(', ') || 'nenhum'} · arquivos: ${Object.keys(c.files ?? {}).join(', ') || 'nenhum'} · preparo: ${(c.prepare ?? []).join(' ; ') || 'nenhum'}`);
  }
  console.log(`\nComando por execução: claude ${buildArgs(configs[0], '<mcp.json>', budget, model).map(quote).join(' ')}  (prompt via stdin)`);
  if (!execute) { console.log('\nDRY-RUN: nada foi executado. Use --execute para gastar tokens.'); return; }

  const base = join(tmpdir(), `tk-bench-${Date.now()}`); mkdirSync(base, { recursive: true });
  const prepared = {};
  for (const c of configs) {
    prepared[c.id] = prepareCopy(project, base, c);
    for (const cmd of c.prepare ?? []) {
      const r = spawnSync(cmd, { cwd: prepared[c.id].dir, shell: true, encoding: 'utf8' });
      if (r.status !== 0) fail(`prepare falhou em [${c.id}]: ${cmd}\n${r.stderr}`);
    }
  }
  try {
    for (let rep = 1; rep <= reps; rep++) {
      for (const t of tasks) {
        for (const c of [...configs].sort(() => Math.random() - 0.5)) { // ordem aleatória evita viés de cache
          const r = spawnSync('claude', buildArgs(c, prepared[c.id].mcpPath, budget, model).map(quote),
            { cwd: prepared[c.id].dir, input: t.prompt, encoding: 'utf8', shell: process.platform === 'win32', timeout: 600000 });
          const res = r.error ? { error: r.error.message } : parseRun(r.stdout);
          const row = { task: t.id, config: c.id, rep, ...res, accuracy: score(res.answer ?? '', t.expect) };
          delete row.answer;
          appendFileSync(out, JSON.stringify(row) + '\n');
          console.log(`rep ${rep} · ${t.id} · ${c.id}: ${row.error ? 'ERRO ' + row.error : `${row.total} tokens, US$ ${fmt(row.costUsd, 4)}, acerto ${fmt(row.accuracy, 2)}`}`);
        }
      }
    }
  } finally { rmSync(base, { recursive: true, force: true }); }
  console.log(`\nResultados em ${out}. Rode: node bench.mjs report --in ${out}`);
}

// ---------------------------------------------------------------- report
function reportMode() {
  const file = resolve(flag('in', '')); if (!existsSync(file)) fail('--in inválido');
  const base = flag('baseline', 'baseline');
  const rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const ok = rows.filter((r) => !r.error && !r.isError);
  console.log(`${rows.length} execuções (${rows.length - ok.length} com erro, ignoradas)\n`);
  const cell = (task, cfg) => {
    const g = ok.filter((r) => r.task === task && r.config === cfg);
    return { n: g.length, cost: median(g.map((r) => r.costUsd).filter((x) => x !== null)), total: median(g.map((r) => r.total)),
      out: median(g.map((r) => r.out)), turns: median(g.map((r) => r.turns).filter((x) => x !== null)),
      acc: median(g.map((r) => r.accuracy).filter((x) => x !== null)) };
  };
  const pct = (a, b) => (a === null || b === null || b === 0 ? '-' : `${a - b >= 0 ? '+' : ''}${(((a - b) / b) * 100).toFixed(0)}%`);
  console.log('| tarefa | config | n | tokens (mediana) | custo US$ | Δ custo | turnos | acerto | Δ acerto |\n|---|---|---|---|---|---|---|---|---|');
  for (const task of [...new Set(ok.map((r) => r.task))]) {
    const b = cell(task, base);
    for (const cfg of [...new Set(ok.filter((r) => r.task === task).map((r) => r.config))]) {
      const c = cell(task, cfg);
      const dAcc = c.acc !== null && b.acc !== null ? (c.acc - b.acc >= 0 ? '+' : '') + (c.acc - b.acc).toFixed(2) : '-';
      console.log(`| ${task} | ${cfg} | ${c.n} | ${fmt(c.total)} | ${fmt(c.cost, 4)} | ${cfg === base ? '-' : pct(c.cost, b.cost)} | ${fmt(c.turns, 1)} | ${fmt(c.acc, 2)} | ${cfg === base ? '-' : dAcc} |`);
    }
  }
  console.log('\nLeitura: com n < 3 por célula, trate como indício, não como resultado. Mediana, não média.');
  console.log('Regra de decisão (definida antes dos dados): veja docs/benchmark.md.');
}

({ static: staticMode, run: runMode, report: reportMode }[mode] ?? (() => fail('Uso: bench.mjs static|run|report (veja o cabeçalho do arquivo)')))();
