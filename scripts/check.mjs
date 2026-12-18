#!/usr/bin/env node
// tk-agent-ready · check
// Diagnóstico SOMENTE LEITURA: nunca escreve, nunca lê o conteúdo de .env.
// Uso: node check.mjs [pasta-do-projeto] [--json]
import { readFileSync, readdirSync, existsSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const VERSION = '0.1.0';
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const root = resolve(args.find((a) => !a.startsWith('--')) ?? process.cwd());

if (!existsSync(root) || !lstatSync(root).isDirectory()) {
  console.error(`Pasta não encontrada: ${root}`);
  process.exit(2);
}

// ---------- helpers ----------
const at = (...p) => join(root, ...p);
const has = (...p) => existsSync(at(...p));
const read = (...p) => {
  try { return readFileSync(at(...p), 'utf8'); } catch { return null; }
};
const readJson = (...p) => {
  const t = read(...p);
  if (t === null) return null;
  try { return JSON.parse(t); } catch { return null; }
};
const countLines = (t) => (t === null ? 0 : t.split(/\r?\n/).filter((l, i, a) => i < a.length - 1 || l !== '').length);
const onPath = (cmd) =>
  spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { stdio: 'ignore' }).status === 0;

const IGNORED = new Set([
  'node_modules', '.git', 'build', 'dist', 'out', 'vendor', '.next', '.nuxt', 'target',
  '.dart_tool', '.gradle', '__pycache__', '.venv', 'venv', 'coverage', '.idea', '.vscode', 'graphify-out',
]);

function countFiles(cap = 20000) {
  let count = 0;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (!IGNORED.has(e.name)) stack.push(join(dir, e.name)); }
      else if (++count >= cap) return { count, capped: true };
    }
  }
  return { count, capped: false };
}

// ---------- detecção ----------
function detectStacks() {
  const stacks = [];
  const pkg = readJson('package.json');
  if (pkg) {
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const known = {
      next: 'Next.js', react: 'React', vue: 'Vue', nuxt: 'Nuxt', '@angular/core': 'Angular',
      svelte: 'Svelte', express: 'Express', '@nestjs/core': 'NestJS', vite: 'Vite',
      expo: 'Expo', 'react-native': 'React Native',
    };
    const frameworks = Object.keys(known).filter((k) => deps[k]).map((k) => known[k]);
    const ts = Boolean(deps.typescript) || has('tsconfig.json');
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn'
      : has('bun.lockb') || has('bun.lock') ? 'bun' : has('package-lock.json') ? 'npm' : null;
    stacks.push({ language: ts ? 'TypeScript' : 'JavaScript', runtime: 'Node', frameworks, packageManager: pm });
  }
  const pubspec = read('pubspec.yaml');
  if (pubspec !== null) {
    stacks.push({ language: 'Dart', frameworks: /^\s*flutter:/m.test(pubspec) ? ['Flutter'] : [], packageManager: 'pub' });
  }
  const composer = readJson('composer.json');
  if (composer) {
    const req = { ...composer.require, ...composer['require-dev'] };
    stacks.push({ language: 'PHP', frameworks: req['laravel/framework'] ? ['Laravel'] : [], packageManager: 'composer' });
  }
  if (has('pyproject.toml') || has('requirements.txt') || has('Pipfile')) {
    const pm = has('uv.lock') ? 'uv' : has('poetry.lock') ? 'poetry' : has('Pipfile') ? 'pipenv' : 'pip';
    stacks.push({ language: 'Python', frameworks: [], packageManager: pm });
  }
  if (has('go.mod')) stacks.push({ language: 'Go', frameworks: [], packageManager: 'go' });
  if (has('Cargo.toml')) stacks.push({ language: 'Rust', frameworks: [], packageManager: 'cargo' });
  if (has('pom.xml') || has('build.gradle') || has('build.gradle.kts')) {
    stacks.push({ language: 'Java/Kotlin', frameworks: [], packageManager: has('pom.xml') ? 'maven' : 'gradle' });
  }
  if (has('Gemfile')) stacks.push({ language: 'Ruby', frameworks: [], packageManager: 'bundler' });
  try {
    if (readdirSync(root).some((f) => /\.(sln|csproj)$/.test(f))) {
      stacks.push({ language: 'C#', frameworks: [], packageManager: 'nuget' });
    }
  } catch { /* ignora */ }
  return stacks;
}

function detectMonorepo() {
  const found = [];
  for (const f of ['pnpm-workspace.yaml', 'nx.json', 'turbo.json', 'lerna.json', 'melos.yaml']) if (has(f)) found.push(f);
  if (readJson('package.json')?.workspaces) found.push('package.json#workspaces');
  if (/^\[workspace\]/m.test(read('Cargo.toml') ?? '')) found.push('Cargo.toml#workspace');
  return found;
}

function detectGit() {
  if (!has('.git')) return { present: false, branch: null };
  const head = read('.git', 'HEAD');
  const m = head?.match(/^ref: refs\/heads\/(.+)\s*$/);
  return { present: true, branch: m ? m[1] : null };
}

function agentFile(name) {
  if (!has(name)) return { exists: false };
  const text = read(name);
  const symlink = lstatSync(at(name)).isSymbolicLink();
  return { exists: true, lines: countLines(text), symlink, importsAgentsMd: symlink || /@AGENTS\.md/.test(text ?? '') };
}

function detectTools() {
  const mcp = (read('.mcp.json') ?? '') + (read('.claude', 'settings.json') ?? '');
  const pkg = readJson('package.json') ?? {};
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  return {
    graphify: { onPath: onPath('graphify'), graphBuilt: has('graphify-out') },
    rtk: { onPath: onPath('rtk') },
    serena: { configuredInProject: /serena/i.test(mcp) },
    context7: { configuredInProject: /context7/i.test(mcp) },
    openspec: { present: has('openspec'), onPath: onPath('openspec') },
    beads: { present: has('.beads') },
    semgrep: { present: has('.semgrep.yml') || has('.semgrep') || has('semgrep.yml') },
    knip: { present: has('knip.json') || has('knip.jsonc') || has('.knip.json') || Boolean(deps.knip) },
  };
}

// ---------- montagem do relatório ----------
const files = countFiles();
const git = detectGit();
const stacks = detectStacks();
const agents = { 'AGENTS.md': agentFile('AGENTS.md'), 'CLAUDE.md': agentFile('CLAUDE.md'), 'GEMINI.md': agentFile('GEMINI.md') };
const config = {
  mcpJson: has('.mcp.json'),
  claudeSettings: has('.claude', 'settings.json'),
  claudeSettingsLocal: has('.claude', 'settings.local.json'),
  cursorRules: has('.cursorrules') || has('.cursor'),
  codexDir: has('.codex'),
};
const tools = detectTools();
const gitignore = read('.gitignore') ?? '';
const envExists = has('.env');
const envIgnored = gitignore.split(/\r?\n/).some((l) => /^\/?\.env(\*|\.\*)?$/.test(l.trim()));
const settingsText = (read('.claude', 'settings.json') ?? '') + (read('.claude', 'settings.local.json') ?? '');
const denyEnv = /"deny"/.test(settingsText) && /\.env/.test(settingsText);

const main = agents['AGENTS.md'].exists ? agents['AGENTS.md'] : agents['CLAUDE.md'];
const checks = [
  { id: 'git', title: 'Projeto versionado com git', ok: git.present, hint: 'Rode `git init` antes de qualquer setup, para ter ponto de retorno.' },
  { id: 'instructions', title: 'Instruções do agente (AGENTS.md ou CLAUDE.md)', ok: main.exists, hint: 'Criar AGENTS.md enxuto (template em templates/AGENTS.md.tpl).' },
  { id: 'instructions-lean', title: 'Instruções com no máximo 100 linhas', ok: main.exists && main.lines <= 100, applies: main.exists,
    detail: main.exists ? `${main.lines} linhas (ideal: até 60)` : null, hint: 'Enxugar: mover detalhes para docs/ e referenciar.' },
  { id: 'instructions-single-source', title: 'CLAUDE.md aponta para AGENTS.md (fonte única)', ok: agents['CLAUDE.md'].exists && agents['CLAUDE.md'].importsAgentsMd,
    applies: agents['AGENTS.md'].exists && agents['CLAUDE.md'].exists, hint: 'Deixar no CLAUDE.md apenas `@AGENTS.md`.' },
  { id: 'env-ignored', title: '.env está no .gitignore', ok: envIgnored, applies: envExists && git.present, hint: 'Adicionar `.env` ao .gitignore.' },
  { id: 'deny-secrets', title: 'Permissões do agente negam leitura de .env (heurística)', ok: denyEnv, applies: envExists, hint: 'Adicionar regra deny para .env em .claude/settings.json.' },
  { id: 'graphify', title: 'Grafo do projeto gerado (Graphify)', ok: tools.graphify.graphBuilt, hint: tools.graphify.onPath ? 'Gerar o grafo inicial.' : 'Instalar o Graphify e gerar o grafo.' },
  { id: 'rtk', title: 'RTK disponível no PATH', ok: tools.rtk.onPath, hint: 'Instalar o RTK.' },
];
const applicable = checks.filter((c) => c.applies !== false);
const passed = applicable.filter((c) => c.ok).length;

const tier = files.capped || files.count > 5000 ? 'grande' : files.count > 500 ? 'médio' : 'pequeno';
const recommendations = applicable.filter((c) => !c.ok).map((c) => c.hint);
if (tier === 'grande') recommendations.push('Repositório grande: estimar custo/tempo antes de indexar e excluir pastas geradas.');

const report = {
  tool: 'tk-agent-ready', version: VERSION, readOnly: true, target: root,
  repo: { files: files.count, capped: files.capped, size: tier },
  git, stacks, monorepo: detectMonorepo(), agents, config, tools,
  security: { envExists, envIgnored, denyEnvInSettings: denyEnv },
  checks: applicable.map(({ id, title, ok, detail }) => ({ id, title, ok, ...(detail ? { detail } : {}) })),
  score: { passed, total: applicable.length },
  recommendations,
  notes: ['Config de MCP global do usuário (~/.claude.json) não é lida; só arquivos do projeto.'],
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const stackTxt = stacks.length
    ? stacks.map((s) => [s.language, ...s.frameworks].join(' + ') + (s.packageManager ? ` (${s.packageManager})` : '')).join(', ')
    : 'não detectada';
  console.log(`tk-agent-ready ${VERSION} · check (somente leitura)\n${root}\n`);
  console.log(`Stack: ${stackTxt}`);
  console.log(`Repositório: ${files.capped ? '+' : ''}${files.count} arquivos (${tier})${report.monorepo.length ? ' · monorepo: ' + report.monorepo.join(', ') : ''}`);
  console.log(`Git: ${git.present ? 'sim' + (git.branch ? ` (${git.branch})` : '') : 'não'}\n`);
  for (const c of applicable) console.log(`${c.ok ? '[ok]' : '[--]'} ${c.title}${c.detail ? ' · ' + c.detail : ''}`);
  console.log(`\nPronto para agentes: ${passed}/${applicable.length}`);
  if (recommendations.length) console.log('\nPróximos passos:\n' + recommendations.map((r) => `  - ${r}`).join('\n'));
}
