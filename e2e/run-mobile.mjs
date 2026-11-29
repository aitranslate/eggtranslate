#!/usr/bin/env node
/**
 * 仅跑移动端冒烟（独立入口，browse 驱动）
 *
 *   pnpm test:e2e:mobile
 *   node e2e/run-mobile.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBrowseSession,
  formatErrors,
  removeOutputFiles,
  resolveBrowseBin,
} from './lib/browse.mjs';
import { ensureServer, stopServer } from './lib/server.mjs';
import { createReporter } from './lib/report.mjs';
import { runMobileSmoke } from './lib/mobile-smoke.mjs';
import { cleanupBrowseSession } from './lib/app-state.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'output');

async function main() {
  if (!resolveBrowseBin()) {
    console.error('browse executable not found; set BROWSE_BIN or install browse');
    process.exit(1);
  }
  removeOutputFiles(OUT);
  const report = createReporter(OUT);
  console.log('\n📱 EggTranslate mobile-only browse E2E\n');

  let session;
  let child = null;
  try {
    const srv = await ensureServer();
    child = srv.child;
    console.log(`  server: ${srv.baseUrl} (${srv.started ? 'started' : 'reused'})\n`);
    session = await createBrowseSession({ name: 'eggtranslate-mobile-only', origin: srv.baseUrl });
    await session.openTab('about:blank');
    await session.consoleStart();
    await session.navigate(`${srv.baseUrl}/?e2e-m=${Date.now()}`);
    await session.emulate({ width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await session.waitForMs(2800);
    await runMobileSmoke({
      baseUrl: srv.baseUrl,
      report,
      outDir: OUT,
      shotPrefix: 'm',
      reopen: false,
      session,
    });
    const errs = await session.consoleErrors();
    const text = formatErrors(errs);
    if (/TypeError|ReferenceError|Uncaught/i.test(text)) report.fail('console_errors', text.slice(0, 200));
    else report.pass('console_errors', 'clean');
  } catch (e) {
    console.error(e);
    report.fail('runner', e instanceof Error ? e.message : String(e));
  } finally {
    try {
      await cleanupBrowseSession(session);
    } catch {
      /* ignore */
    }
    stopServer(child);
  }

  const { failN, file } = report.write('mobile-report.txt');
  console.log(`\n  report: ${file}`);
  console.log(`  shots:  ${OUT}/m-*.png\n`);
  process.exit(failN > 0 ? 1 : 0);
}

void main();
