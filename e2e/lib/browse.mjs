/**
 * browse CLI adapter for E2E scripts.
 *
 * Uses the locally installed `browse` command/extension.
 * Every call is bound to a tab created by this process; close() only closes that tab.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DEFAULT_TIMEOUT = 30000;
let cachedBin;

export function resolveBrowseBin() {
  if (cachedBin !== undefined) return cachedBin;
  const candidates = [];
  if (process.env.BROWSE_BIN) candidates.push(process.env.BROWSE_BIN);
  candidates.push('browse');
  if (process.platform === 'win32') {
    candidates.push(path.join(os.homedir(), '.local', 'bin', 'browse.exe'));
  }
  for (const candidate of candidates) {
    try {
      const probe = spawnSync(candidate, ['version'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        timeout: 8000,
      });
      if (probe.status === 0) {
        cachedBin = candidate;
        return cachedBin;
      }
    } catch {
      /* try next */
    }
  }
  cachedBin = null;
  return null;
}

function redactSecrets(text) {
  let output = String(text || '');
  const key = process.env.E2E_LLM_API_KEY || '';
  for (const secret of key.split('|').map((part) => part.trim()).filter(Boolean)) {
    if (secret.length >= 4) output = output.split(secret).join('***');
  }
  return output;
}

function run(args, { timeout = DEFAULT_TIMEOUT, allowFailure = false, input } = {}) {
  const bin = resolveBrowseBin();
  if (!bin) throw new Error('browse executable not found; set BROWSE_BIN or install browse');
  const result = spawnSync(bin, args, {
    encoding: 'utf8',
    stdio: input !== undefined ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
    input,
    windowsHide: true,
    timeout: timeout + 10000,
    maxBuffer: 32 * 1024 * 1024,
  });
  const stdout = (result.stdout || '').trim();
  const stderr = (result.stderr || '').trim();
  const out = [stdout, stderr].filter(Boolean).join('\n');
  if (process.env.E2E_VERBOSE === '1') {
    process.stderr.write(`  $ browse ${args[0]}${args[1] && !args[1].startsWith('{') ? ` ${args[1]}` : ''}\n`);
    if (out) process.stderr.write(`${redactSecrets(out).slice(0, 600)}\n`);
  }
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) throw new Error(`browse ${args[0]} failed: ${redactSecrets(out)}`);
  return { ok: result.status === 0, status: result.status, stdout, stderr, out };
}

function parseJson(text, fallback) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/[\[{][\s\S]*[\]}]/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        /* ignore */
      }
    }
    return fallback;
  }
}

export async function ensureBrowseReady() {
  const r = run(['status', '--json'], { allowFailure: true });
  const status = parseJson(r.stdout, {});
  if (!status.connected || !status.extension?.connected) {
    throw new Error('browse extension is not connected; check the browser extension');
  }
}

export async function createBrowseSession({ group = 'eggtranslate-e2e', name = 'eggtranslate-e2e', origin } = {}) {
  await ensureBrowseReady();
  let tab = null;
  const tabName = `${name}-${process.pid}-${Date.now().toString(36)}`;
  const allowedOrigins = origin ? [new URL(origin).origin] : ['127.0.0.1', 'localhost'];

  async function openTab(url = 'about:blank') {
    if (tab !== null) await closeTab();
    const r = run(['tabs', 'new', '--json', JSON.stringify({
      id: tabName,
      url,
      group,
      allowedOrigins,
      keepOpen: true,
    })]);
    const info = parseJson(r.stdout, {});
    if (info.tab === undefined) throw new Error(`browse tabs new failed: ${r.out}`);
    tab = info.tab;
    return tab;
  }

  async function closeTab() {
    if (tab === null) return;
    tab = null;
    try {
      run(['console', tabName, 'stop']);
    } catch {
      /* console capture may not have started */
    }
    try {
      run(['tabs', 'close', '--tab', tabName]);
    } catch (error) {
      if (process.env.E2E_VERBOSE === '1') {
        process.stderr.write(`  warning: failed to close browse tab ${tabName}: ${String(error)}\n`);
      }
    }
  }

  async function navigate(url, { waitUntil = 'load', timeout = 30000 } = {}) {
    const r = run(['navigate', '--json', JSON.stringify({
      tab: tabName,
      url,
      waitUntil,
      timeout,
    })], { timeout });
    return parseJson(r.stdout, {});
  }

  async function emulate(viewport) {
    return run(['emulate', '--json', JSON.stringify({ tab: tabName, viewport })]);
  }

  async function evaluate(expression, { timeout = 30000, world, secure = false } = {}) {
    const payload = {
      tab: tabName,
      expression: String(expression),
      timeout,
      ...(world ? { world } : {}),
    };
    if (secure) {
      const script = `return await browse.eval(${JSON.stringify(payload)});`;
      const r = run(['execute', '--file', '-', '--tab', tabName, '--json', '{}'], { timeout, input: script });
      const body = r.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('tab: '))
        .join('\n');
      return parseJson(body, body);
    }
    const r = run(['eval', '--json', JSON.stringify(payload)], { timeout });
    return parseJson(r.stdout, r.stdout);
  }

  async function waitForMs(ms) {
    return run(['wait_for', '--json', JSON.stringify({ tab: tabName, ms })], { timeout: ms + 10000 });
  }

  async function waitFor(expression, { timeoutMs = 10000, intervalMs = 250 } = {}) {
    const start = Date.now();
    let last;
    while (Date.now() - start < timeoutMs) {
      last = await evaluate(expression);
      if (last) return last;
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    throw new Error(`waitFor timed out: ${String(expression).slice(0, 160)} (last=${JSON.stringify(last)})`);
  }

  async function upload(selector, filePath, { timeout = 60000 } = {}) {
    const source = path.resolve(filePath);
    const tmpRoot = path.resolve(os.tmpdir());
    const staged = source.startsWith(tmpRoot + path.sep)
      ? source
      : path.join(tmpRoot, `e2e-upload-${Date.now()}-${path.basename(source)}`);
    const removeStaged = staged !== source;
    if (removeStaged) fs.copyFileSync(source, staged);
    try {
      return run(['upload', '--json', JSON.stringify({
        tab: tabName,
        selector,
        files: [staged],
        timeout,
      })], { timeout });
    } finally {
      if (removeStaged) fs.rmSync(staged, { force: true });
    }
  }

  async function screenshot(filePath, { fullPage = false } = {}) {
    const r = run(['screenshot', '--json', JSON.stringify({
      tab: tabName,
      fullPage,
    })]);
    const lines = r.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const source = lines.find((line) => /\.png$/i.test(line));
    if (!source) throw new Error(`browse screenshot did not return a PNG: ${r.out}`);
    const target = path.resolve(filePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    try {
      fs.copyFileSync(source, target);
    } finally {
      fs.rmSync(source, { force: true });
    }
    return r;
  }

  async function consoleStart() {
    return run(['console', tabName, 'start']);
  }

  async function consoleErrors() {
    const r = run(['console', tabName, 'read', '--json', JSON.stringify({ errorsOnly: true })]);
    const data = parseJson(r.stdout, null);
    if (!data || !Array.isArray(data.entries)) {
      throw new Error(`browse console read returned an invalid payload: ${r.out}`);
    }
    return data.entries;
  }

  async function press(key, selector) {
    return run(['press', '--json', JSON.stringify({
      tab: tabName,
      key,
      ...(selector ? { selector } : {}),
    })]);
  }

  return {
    openTab,
    closeTab,
    navigate,
    emulate,
    evaluate,
    waitForMs,
    waitFor,
    upload,
    screenshot,
    consoleStart,
    consoleErrors,
    press,
    close: closeTab,
  };
}

export function parsePageJson(value, fallback = {}) {
  if (typeof value === 'string') return parseJson(value, fallback);
  if (value && typeof value === 'object') return value;
  return fallback;
}

export function isTrue(value) {
  return value === true || value === 'true';
}

export function formatErrors(entries) {
  if (Array.isArray(entries)) {
    return entries.map((entry) => entry?.text || String(entry)).join('\n');
  }
  return String(entries || '');
}

export function removeOutputFiles(outDir, suffixes = ['.png', '.txt']) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const name of fs.readdirSync(outDir)) {
    if (suffixes.some((suffix) => name.endsWith(suffix)) && name !== '.gitkeep') {
      try {
        fs.unlinkSync(path.join(outDir, name));
      } catch {
        /* ignore */
      }
    }
  }
}
