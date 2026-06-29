import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { execFileSync, spawnSync } from 'node:child_process';

const command = process.argv[2] || 'status';
const args = process.argv.slice(3);

function argValue(name, fallback = '') {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

function hasFlag(name) {
  return args.includes(name);
}

function expandHome(p) {
  if (!p) return p;
  return p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p;
}

function exists(p) {
  return !!p && fs.existsSync(p);
}

const codexHome = expandHome(argValue('--codex-home', process.env.CODEX_HOME || path.join(os.homedir(), '.codex')));
const stagingRoot = expandHome(argValue('--staging-root', path.join(os.homedir(), 'Documents', 'Codex-Chat-Sync')));
const stateDir = path.join(stagingRoot, 'state');
const statePath = expandHome(argValue('--state', path.join(stateDir, 'chat_sync_state.json')));
const batchesRoot = path.join(stagingRoot, 'batches');

function commandExists(name) {
  const checker = process.platform === 'win32' ? 'where' : 'command';
  const checkerArgs = process.platform === 'win32' ? [name] : ['-v', name];
  const result = spawnSync(checker, checkerArgs, { stdio: 'ignore', shell: process.platform !== 'win32' });
  return result.status === 0;
}

function nodeMajorVersion() {
  const match = process.versions.node.match(/^(\d+)/);
  return match ? Number(match[1]) : 0;
}

function detectedOs() {
  const base = {
    platform: process.platform,
    arch: process.arch,
    release: os.release(),
    homedir: os.homedir(),
    is_wsl: Boolean(process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP),
  };
  if (process.platform === 'darwin') base.label = 'macOS';
  else if (process.platform === 'win32') base.label = 'Windows';
  else if (base.is_wsl) base.label = 'WSL/Linux';
  else base.label = 'Linux';
  return base;
}

function codexDataStatus() {
  const sessionsDir = path.join(codexHome, 'sessions');
  const archivedDir = path.join(codexHome, 'archived_sessions');
  const sqliteCandidates = [
    path.join(codexHome, 'sqlite', 'state_5.sqlite'),
    path.join(codexHome, 'state_5.sqlite'),
  ];
  const sqliteState = sqliteCandidates.find(exists) || '';
  return {
    codexHome,
    codex_home_exists: exists(codexHome),
    sessions_dir: sessionsDir,
    sessions_dir_exists: exists(sessionsDir),
    archived_sessions_dir: archivedDir,
    archived_sessions_dir_exists: exists(archivedDir),
    sqlite_state_path: sqliteState || sqliteCandidates[0],
    sqlite_state_exists: Boolean(sqliteState),
    can_pull_codex: exists(sessionsDir) || exists(archivedDir),
  };
}

function stagingStatus() {
  const parent = path.dirname(stagingRoot);
  return {
    stagingRoot,
    staging_root_exists: exists(stagingRoot),
    staging_parent: parent,
    staging_parent_exists: exists(parent),
    statePath,
    state_exists: exists(statePath),
  };
}

function safeName(input, fallback = 'untitled') {
  const raw = String(input || fallback)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (raw || fallback).slice(0, 90);
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function localStamp(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date).replace(' ', '_').replace(/:/g, '-');
}

function dateParts(iso) {
  const d = iso ? new Date(iso) : new Date(0);
  if (Number.isNaN(d.getTime())) return { ym: 'unknown-month', ymd: 'unknown-date' };
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return { ym: `${y}-${m}`, ymd: `${y}-${m}-${day}` };
}

function walk(dir, matcher, result = []) {
  if (!exists(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, matcher, result);
    else if (matcher(full)) result.push(full);
  }
  return result;
}

function parseTextContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((item) => item?.text || item?.input_text || item?.output_text || '')
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

async function parseRollout(file) {
  const parsed = {
    id: '',
    file,
    createdAt: '',
    cwd: '',
    title: '',
    messages: [],
  };
  const rl = readline.createInterface({
    input: fs.createReadStream(file, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    if (!line) continue;
    let item;
    try {
      item = JSON.parse(line);
    } catch {
      continue;
    }
    if (item.type === 'session_meta') {
      const p = item.payload || {};
      parsed.id = p.id || parsed.id;
      parsed.createdAt = p.timestamp || parsed.createdAt;
      parsed.cwd = p.cwd || parsed.cwd;
    }
    if (item.type === 'response_item') {
      const p = item.payload || {};
      if (p.type === 'message' && ['user', 'assistant'].includes(p.role)) {
        const text = parseTextContent(p.content);
        if (!text) continue;
        parsed.messages.push({ role: p.role, text, timestamp: item.timestamp || '' });
        if (!parsed.title && p.role === 'user') parsed.title = text.split(/\n/)[0];
      }
    }
  }
  if (!parsed.id) {
    const match = file.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    parsed.id = match ? match[1] : path.basename(file, '.jsonl');
  }
  return parsed;
}

function loadThreadMeta() {
  const db = path.join(codexHome, 'sqlite', 'state_5.sqlite');
  if (!exists(db)) return new Map();
  try {
    const sql = `
      select id,title,cwd,datetime(created_at,'unixepoch') as created_at,
             datetime(updated_at,'unixepoch') as updated_at,archived,tokens_used
      from threads;
    `;
    const raw = execFileSync('sqlite3', ['-json', db, sql], { encoding: 'utf8' });
    return new Map(JSON.parse(raw || '[]').map((row) => [row.id, row]));
  } catch {
    return new Map();
  }
}

function fileSignature(file) {
  if (!exists(file)) return null;
  const stat = fs.statSync(file);
  return { size: stat.size, mtimeMs: Math.round(stat.mtimeMs) };
}

function sameSignature(a, b) {
  return !!a && !!b && Number(a.size) === Number(b.size) && Number(a.mtimeMs) === Number(b.mtimeMs);
}

function loadState() {
  if (!exists(statePath)) {
    return {
      version: 2,
      staging_root: stagingRoot,
      pulled_threads: {},
      batches: {},
      created_at: new Date().toISOString(),
    };
  }
  return JSON.parse(fs.readFileSync(statePath, 'utf8'));
}

function saveState(state) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  state.version = 2;
  state.staging_root = stagingRoot;
  state.updated_at = new Date().toISOString();
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

async function collectThreads() {
  const files = [
    ...walk(path.join(codexHome, 'sessions'), (f) => f.endsWith('.jsonl') && path.basename(f).startsWith('rollout-')),
    ...walk(path.join(codexHome, 'archived_sessions'), (f) => f.endsWith('.jsonl') && path.basename(f).startsWith('rollout-')),
  ];
  const byId = new Map();
  for (const file of [...new Set(files)].sort()) {
    const parsed = await parseRollout(file);
    const existing = byId.get(parsed.id);
    if (!existing || parsed.messages.length >= existing.messages.length) byId.set(parsed.id, parsed);
  }
  return byId;
}

function markdownForThread(thread, meta) {
  const title = meta?.title || thread.title || thread.id;
  const lines = [];
  lines.push(`# ${title}`);
  lines.push('');
  lines.push(`- 会话 ID：${thread.id}`);
  lines.push(`- 创建时间：${meta?.created_at || thread.createdAt || ''}`);
  lines.push(`- 更新时间：${meta?.updated_at || ''}`);
  lines.push(`- 项目目录：${meta?.cwd || thread.cwd || ''}`);
  lines.push(`- 是否归档：${meta ? (Number(meta.archived) ? '是' : '否') : '未知'}`);
  lines.push(`- 原始文件：${thread.file}`);
  lines.push('');
  lines.push('## 对话正文');
  lines.push('');
  for (const msg of thread.messages) {
    lines.push(`### ${msg.role === 'user' ? '用户' : 'AI'}`);
    if (msg.timestamp) lines.push(`时间：${msg.timestamp}`);
    lines.push('');
    lines.push(msg.text.trim());
    lines.push('');
  }
  return lines.join('\n').replace(/\n{4,}/g, '\n\n\n');
}

function writeThreadMarkdown(thread, meta, root) {
  const created = meta?.created_at || thread.createdAt || '';
  const { ym, ymd } = dateParts(created);
  const title = meta?.title || thread.title || thread.id;
  const mdName = `${ymd}_${thread.id}_${safeName(title)}.md`;
  const mdPath = path.join(root, ym, mdName);
  fs.mkdirSync(path.dirname(mdPath), { recursive: true });
  fs.writeFileSync(mdPath, markdownForThread(thread, meta), 'utf8');
  return mdPath;
}

function recordForThread(thread, meta, mdPath) {
  return {
    title: meta?.title || thread.title || thread.id,
    created_at: meta?.created_at || thread.createdAt || '',
    updated_at: meta?.updated_at || '',
    message_count: thread.messages.length,
    raw_path: thread.file,
    staging_markdown_path: mdPath,
    raw_signature: fileSignature(thread.file),
  };
}

function csvCell(value) {
  return `"${String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/"/g, '""')}"`;
}

function writeManifest(file, rows) {
  const header = ['id', 'reason', 'title', 'created_at', 'updated_at', 'message_count', 'staging_markdown_path', 'raw_path'];
  const lines = [header.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push([
      row.id,
      row.reason,
      row.record.title,
      row.record.created_at,
      row.record.updated_at,
      row.record.message_count,
      row.record.staging_markdown_path,
      row.record.raw_path,
    ].map(csvCell).join(','));
  }
  fs.writeFileSync(file, `${lines.join('\n')}\n`, 'utf8');
}

function findBatch(batchIdOrPath) {
  if (batchIdOrPath && exists(batchIdOrPath)) return batchIdOrPath;
  const state = loadState();
  if (batchIdOrPath && state.batches?.[batchIdOrPath]) return state.batches[batchIdOrPath].path;
  const pulled = Object.values(state.batches || {})
    .filter((b) => b.status === 'pulled')
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return pulled[0]?.path || '';
}

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) copyRecursive(path.join(src, name), path.join(dest, name));
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function moveRecursive(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(src, dest);
}

function defaultKarpathyTarget(vault) {
  return path.join(vault, '00 Notes', '00 Inbox 收件箱', 'AI聊天记录');
}

function detectVault(vault) {
  const checks = ['00 Notes', '01 Journals', '03 Projects', '04 Reviews', '05 Skills'];
  const found = checks.filter((name) => exists(path.join(vault, name)));
  return {
    vault,
    exists: exists(vault),
    looks_like_karpathy_wiki: found.length >= 3,
    found_folders: found,
    suggested_target: defaultKarpathyTarget(vault),
  };
}

async function status() {
  const state = loadState();
  const threads = await collectThreads();
  let newOrUpdated = 0;
  for (const [id, thread] of threads) {
    const old = state.pulled_threads?.[id];
    if (!old || thread.messages.length !== Number(old.message_count || 0) || !sameSignature(fileSignature(thread.file), old.raw_signature)) {
      newOrUpdated += 1;
    }
  }
  const batches = Object.values(state.batches || {});
  console.log(JSON.stringify({
    codexHome,
    stagingRoot,
    statePath,
    current_codex_threads: threads.size,
    already_pulled_threads: Object.keys(state.pulled_threads || {}).length,
    new_or_updated_threads_to_pull: newOrUpdated,
    pulled_batches_not_imported: batches.filter((b) => b.status === 'pulled').length,
    imported_batches: batches.filter((b) => b.status === 'imported').length,
  }, null, 2));
}

function environmentCheck() {
  const osInfo = detectedOs();
  const nodeInfo = {
    available: true,
    version: process.versions.node,
    major: nodeMajorVersion(),
    minimum_recommended_major: 18,
    ok: nodeMajorVersion() >= 18,
    note: 'This script is already running under Node. If this is false on another machine, install Node LTS before using pull-codex.',
  };
  const sqliteInfo = {
    available: commandExists('sqlite3'),
    required: false,
    impact_if_missing: 'Codex conversations can still be parsed from JSONL, but titles, archived status, and update timestamps may be less complete.',
    user_confirmation_needed_to_install: true,
  };
  const codex = codexDataStatus();
  const staging = stagingStatus();
  const blockers = [];
  const warnings = [];

  if (!nodeInfo.ok) blockers.push('Node is too old. Install or select Node 18+ before running pull-codex.');
  if (!codex.can_pull_codex) blockers.push('No Codex sessions or archived_sessions directory was found. Confirm Codex has been used on this computer or pass --codex-home.');
  if (!staging.staging_parent_exists) blockers.push('The parent directory for the staging folder does not exist. Confirm or create a different --staging-root.');
  if (!sqliteInfo.available) warnings.push('sqlite3 is missing. This is allowed, but metadata will be less complete.');
  if (!staging.state_exists) warnings.push('No staging sync state exists yet. First pull on this computer will treat all detected Codex sessions as new.');

  console.log(JSON.stringify({
    os: osInfo,
    dependencies: {
      node: nodeInfo,
      sqlite3: sqliteInfo,
    },
    codex_data: codex,
    staging,
    cross_machine_note: 'For Mac + Windows use, keep staging separate per computer, and only import into a user-confirmed vault path. If the same vault syncs across computers, use the vault import record to avoid duplicate imports.',
    can_run_pull_codex: blockers.length === 0,
    blockers,
    warnings,
    next_step: blockers.length === 0
      ? 'You can run pull-codex after confirming the staging folder.'
      : 'Resolve blockers first. Do not install dependencies or create folders without user confirmation.',
  }, null, 2));
}

async function pullCodex() {
  const state = loadState();
  state.pulled_threads = state.pulled_threads || {};
  state.batches = state.batches || {};
  const meta = loadThreadMeta();
  const threads = await collectThreads();
  const changed = [];

  const batchId = `codex_${localStamp()}`;
  const batchRoot = path.join(batchesRoot, batchId);
  const mdRoot = path.join(batchRoot, 'codex_markdown');

  for (const [id, thread] of threads) {
    const previous = state.pulled_threads[id];
    const rawSignature = fileSignature(thread.file);
    let reason = '';
    if (!previous) reason = 'new_thread';
    else if (thread.messages.length !== Number(previous.message_count || 0)) reason = 'message_count_changed';
    else if (!sameSignature(rawSignature, previous.raw_signature)) reason = 'raw_file_changed';
    if (!reason) continue;

    const mdPath = writeThreadMarkdown(thread, meta.get(id), mdRoot);
    const record = recordForThread(thread, meta.get(id), mdPath);
    changed.push({ id, reason, record });
    state.pulled_threads[id] = record;
  }

  if (changed.length === 0) {
    console.log(JSON.stringify({
      stagingRoot,
      changed_threads: 0,
      batch_created: false,
      message: 'No new or updated Codex conversations were found.',
    }, null, 2));
    return;
  }

  fs.mkdirSync(batchRoot, { recursive: true });
  writeManifest(path.join(batchRoot, 'batch_manifest.csv'), changed);
  fs.writeFileSync(path.join(batchRoot, 'batch_status.json'), `${JSON.stringify({
    batch_id: batchId,
    type: 'codex',
    status: 'pulled',
    created_at: new Date().toISOString(),
    changed_threads: changed.length,
    staging_markdown_dir: mdRoot,
  }, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(batchRoot, 'README_本批怎么用.md'), [
    '# Codex 对话拉取批次',
    '',
    `本批新增或更新会话数：${changed.length}`,
    '',
    '这个批次只在中立暂存区，不在第二大脑里。',
    '',
    '确认要进入知识库时，先让 Codex 用本 skill 的 `suggest-target` 检查目标知识库路径，再执行 `import-batch`。',
    '',
  ].join('\n'), 'utf8');

  state.batches[batchId] = {
    id: batchId,
    type: 'codex',
    status: 'pulled',
    path: batchRoot,
    markdown_dir: mdRoot,
    created_at: new Date().toISOString(),
    changed_threads: changed.length,
  };
  saveState(state);

  console.log(JSON.stringify({
    batchId,
    batchRoot,
    markdownDir: mdRoot,
    changed_threads: changed.length,
    imported_to_vault: false,
    statePath,
  }, null, 2));
}

function suggestTarget() {
  const vault = expandHome(argValue('--vault', ''));
  if (!vault) {
    console.log(JSON.stringify({
      needs_user_input: true,
      question: '请提供知识库项目路径，例如 ~/Documents/第二大脑、~/Documents/Third-Brain 或其他 vault 路径。',
    }, null, 2));
    return;
  }
  console.log(JSON.stringify(detectVault(vault), null, 2));
}

function importBatch() {
  const state = loadState();
  const batchRef = argValue('--batch', '');
  const batchRoot = findBatch(batchRef);
  const vault = expandHome(argValue('--vault', ''));
  const explicitTarget = expandHome(argValue('--target', ''));
  const useDefaultTarget = hasFlag('--use-default-target');
  const mode = argValue('--mode', 'copy');
  const force = hasFlag('--force');

  if (!batchRoot || !exists(batchRoot)) throw new Error('没有找到可导入的批次。先运行 pull-codex。');
  if (!vault) throw new Error('导入知识库前必须提供 --vault，并且这应来自用户确认。');
  if (!['copy', 'move'].includes(mode)) throw new Error('--mode 只能是 copy 或 move。默认应使用 copy。');

  const batchId = path.basename(batchRoot);
  const batch = state.batches?.[batchId];
  if (batch?.status === 'imported' && !force) {
    throw new Error(`批次已经导入过：${batchId}。如确实要重复导入，使用 --force。`);
  }

  const targetRoot = explicitTarget || (useDefaultTarget ? defaultKarpathyTarget(vault) : '');
  if (!targetRoot) {
    const detected = detectVault(vault);
    console.log(JSON.stringify({
      needs_user_confirmation: true,
      message: '已检测目标知识库，但未获得明确导入目录。请确认 --target，或确认使用 --use-default-target。',
      detected,
    }, null, 2));
    return;
  }

  const dest = path.join(targetRoot, 'Codex', 'batches', batchId);
  if (exists(dest) && !force) throw new Error(`目标目录已存在，避免重复导入：${dest}`);

  if (mode === 'move') moveRecursive(batchRoot, dest);
  else copyRecursive(batchRoot, dest);

  state.batches = state.batches || {};
  state.batches[batchId] = {
    ...(state.batches[batchId] || {}),
    id: batchId,
    type: 'codex',
    status: 'imported',
    path: batchRoot,
    imported_destination: dest,
    imported_at: new Date().toISOString(),
    import_mode: mode,
    vault,
    target_root: targetRoot,
  };
  saveState(state);

  console.log(JSON.stringify({
    batchId,
    imported_destination: dest,
    mode,
    statePath,
  }, null, 2));
}

const commands = new Set(['environment-check', 'status', 'pull-codex', 'suggest-target', 'import-batch']);
if (!commands.has(command)) {
  console.error('Usage: codex_second_brain_sync.mjs environment-check|status|pull-codex|suggest-target|import-batch [options]');
  process.exit(2);
}

if (command === 'environment-check') environmentCheck();
if (command === 'status') await status();
if (command === 'pull-codex') await pullCodex();
if (command === 'suggest-target') suggestTarget();
if (command === 'import-batch') importBatch();
