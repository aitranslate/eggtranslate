#!/usr/bin/env node
/**
 * EggTranslate browse E2E
 *
 *   pnpm test:e2e
 *   pnpm test:e2e:live   # needs E2E_LLM_* in e2e/.env.e2e
 *
 * 与当前 UI 对齐：
 * - 桌面 1440：落地导入壳 / 主题 / 术语 / 导入 / Esc / 编辑器 / 设置 / 无 Key 守卫
 * - 移动 390：底栏导航 / 设置全屏 sheet / 主题 / 示例列表明细
 * - 默认不自动打开设置
 * - Esc 可取消任务选中（无弹层时）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBrowseSession,
  isTrue,
  parsePageJson,
  formatErrors,
  removeOutputFiles,
  resolveBrowseBin,
} from './lib/browse.mjs';
import { ensureServer, stopServer, getBaseUrl } from './lib/server.mjs';
import { createReporter } from './lib/report.mjs';
import { runMobileSmoke } from './lib/mobile-smoke.mjs';
import { clearAppStateExpression, cleanupBrowseSession, liveLlmConfigExpression, hasPersistentTranslationConfigExpression } from './lib/app-state.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const FIXTURES = path.join(__dirname, 'fixtures');
const OUT = path.join(__dirname, 'output');
const SAMPLE_SRT = path.join(FIXTURES, 'sample-en.srt');
const LIVE = process.argv.includes('--live') || process.env.E2E_LIVE === '1';
const APP_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const IMPORT_INPUT = 'input[type=file]';

function loadDotEnv() {
  for (const file of [
    path.join(__dirname, '.env.e2e'),
    path.join(ROOT, '.env.e2e'),
    path.join(ROOT, '.env.local'),
  ]) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[m[1]] = val;
    }
  }
}

function shot(name) {
  return path.join(OUT, name);
}

const js = {
  version: `document.querySelector('.wb-brand-ver')?.textContent||''`,
  theme: `document.documentElement.classList.contains('dark')?'dark':'light'`,
  bodyLen: `document.body.innerText.length`,
  clickText: (t) =>
    `(()=>{const s=${JSON.stringify(t)};const b=Array.from(document.querySelectorAll('button,.wb-nav-btn')).find(x=>(x.textContent||'').includes(s)||(x.getAttribute('aria-label')||'').includes(s));if(!b)return 'nf';b.click();return 'ok'})()`,
  closeSettings: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>(x.getAttribute('aria-label')||'')==='关闭设置');if(b){b.click();return 'closed'}return 'none'})()`,
  toggleTheme: `(()=>{const b=document.querySelector('button[aria-label="切换主题"]');const t1=document.querySelector('[data-theme]')?.getAttribute('data-theme');if(!b)return 'nf:'+t1;b.click();return t1})()`,
  addTerm: `(()=>{const o=document.querySelector('input[aria-label=\"原文\"]');const t=document.querySelector('input[aria-label=\"译文\"]');if(!o||!t)return 'no-inputs';const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));};set(o,'One Piece');set(t,'OP-ZH');const b=Array.from(document.querySelectorAll('button')).find(x=>(x.textContent||'').trim()==='添加');if(!b)return 'no-add';b.click();return 'ok'})()`,
  taskCount: `document.querySelector('.wb-tasks-count')?.textContent||'0'`,
  selectSample: `(()=>{const row=Array.from(document.querySelectorAll('.wb-proj[role=button], .wb-proj')).find(x=>(x.textContent||'').includes('sample-en'));if(!row)return 'nf:'+!!document.querySelector('.wb-tasks');row.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));row.click();return 'ok'})()`,
  hasSearch: `!!document.querySelector('.se-search-input')`,
  search: `(()=>{const i=document.querySelector('.se-search-input');if(!i)return 'no';Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'problem');i.dispatchEvent(new Event('input',{bubbles:true}));return 'ok'})()`,
  clearSearch: `(()=>{const i=document.querySelector('.se-search-input');if(!i)return;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'');i.dispatchEvent(new Event('input',{bubbles:true}));})()`,
  openSettings: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>(x.getAttribute('aria-label')||'').includes('设置')||(x.textContent||'').includes('设置'));if(!b)return 'nf';b.click();return 'ok'})()`,
  settingsProbe: `JSON.stringify({deepseek:document.body.innerText.includes('DeepSeek'),agnes:document.body.innerText.includes('Agnes'),assembly:document.body.innerText.includes('AssemblyAI'),hot:document.body.innerText.includes('热词')})`,
  clickTranslate: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>{const t=(x.textContent||'').trim();return t==='翻译'||t==='重试'||t.startsWith('翻译')});if(!b)return 'nf';b.click();return 'ok'})()`,
  hasConfigToast: `document.body.innerText.includes('请先配置翻译 API')`,
  landing: `JSON.stringify((()=>{const inputs=Array.from(document.querySelectorAll('input[type=file]'));const byId=document.querySelector('#wb-file-import');return {importCta:document.body.innerText.includes('导入文件'),emptySidebar:document.body.innerText.includes('暂无项目'),importInput:!!(byId||inputs.length),importInputId:byId?.id||inputs[0]?.id||'',fileInputCount:inputs.length,sidebarPlus:!!document.querySelector('button.wb-tasks-import,button[aria-label="导入文件"]'),settingsClosed:!document.querySelector('.wb-drawer')};})())`,
  clearCaches: `(()=>{try{navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister()));caches.keys().then(ks=>ks.forEach(k=>caches.delete(k)));return 'ok'}catch(e){return String(e)}})()`,
  importOk: `document.body.innerText.includes('sample-en')||document.body.innerText.includes('Everybody')`,
  pickCustomProvider: `(()=>{const d=document.querySelector('.wb-drawer');if(!d)return 'no-drawer';const custom=Array.from(d.querySelectorAll('button')).find(x=>(x.textContent||'').includes('自定义'));if(!custom)return 'no-custom';custom.click();return 'ok'})()`,
  expandEndpoint: `(()=>{const d=document.querySelector('.wb-drawer');if(!d)return 'no-drawer';const ep=Array.from(d.querySelectorAll('button')).find(b=>(b.textContent||'').includes('接口地址'));if(!ep)return 'no-ep';if(ep.getAttribute('aria-expanded')!=='true')ep.click();return ep.getAttribute('aria-expanded')||'clicked'})()`,
  configureLlm: (base, key, model) => `(()=>{const set=(el,v)=>{const proto=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');proto.set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};const d=document.querySelector('.wb-drawer');if(!d)return 'no-drawer';const keyInput=d.querySelector('input[placeholder*="API Key"],input[type=password]');if(!keyInput)return 'no-key';set(keyInput,${JSON.stringify(key)});const ep=Array.from(d.querySelectorAll('button')).find(b=>(b.textContent||'').includes('接口地址'));if(ep&&ep.getAttribute('aria-expanded')!=='true')ep.click();const inputs=Array.from(d.querySelectorAll('input'));const baseEl=inputs.find(i=>(i.placeholder||'').includes('api.example')||(i.placeholder||'').includes('https://'));const modelEl=inputs.find(i=>(i.placeholder||'').includes('模型')||(i.placeholder||'').includes('手填')||(i.placeholder||'').includes('搜索'));if(!baseEl)return 'no-base-input';if(!modelEl)return 'no-model-input';set(baseEl,${JSON.stringify(base)});set(modelEl,${JSON.stringify(model)});return JSON.stringify({keyLen:keyInput.value.length,base:baseEl.value,model:modelEl.value,ep:ep?ep.getAttribute('aria-expanded'):null});})()`,
  clickSave: `(()=>{const b=Array.from(document.querySelectorAll('.wb-drawer button')).find(x=>(x.textContent||'').includes('保存'));if(!b)return 'nf';b.click();return 'ok'})()`,
  clickTest: `(()=>{const b=Array.from(document.querySelectorAll('.wb-drawer button')).find(x=>(x.textContent||'').includes('测试连接'));if(!b)return 'nf';if(b.disabled)return 'disabled';b.click();return 'ok'})()`,
  progress: `document.body.innerText.match(/(\\d+)\\/(\\d+)\\s*已译/)?.[0]||''`,
  hasChinese: `/[\\u4e00-\\u9fff]/.test(document.body.innerText)`,
};

async function main() {
  loadDotEnv();
  console.log('\n🥚 EggTranslate browse E2E\n');

  if (!resolveBrowseBin()) {
    console.error('browse executable not found; set BROWSE_BIN or install browse');
    process.exit(1);
  }

  removeOutputFiles(OUT);
  const report = createReporter(OUT);
  let server = { child: null, started: false, baseUrl: getBaseUrl() };
  let session;

  try {
    console.log('→ ensuring dev server…');
    server = await ensureServer();
    console.log(`  ${server.started ? 'started' : 'reused'} ${server.baseUrl}`);
    session = await createBrowseSession({ name: 'eggtranslate-e2e', origin: server.baseUrl });
    await session.openTab('about:blank');
    await session.emulate({ width: 1440, height: 900 });
    await session.consoleStart();
    await session.navigate(server.baseUrl);

    await session.evaluate(js.clearCaches);
    await session.evaluate(clearAppStateExpression());
    await session.waitForMs(300);
    await session.navigate(`${server.baseUrl}/?e2e=${Date.now()}`);
    await session.waitForMs(2500);
    await session.screenshot(shot('01-initial.png'));

    const version = await session.evaluate(js.version);
    if (String(version).trim() === `v${APP_VERSION}`) report.pass('version_badge', String(version));
    else report.fail('version_badge', `expected v${APP_VERSION}, got ${version}`);

    const landing = parsePageJson(await session.evaluate(js.landing));
    if (landing.settingsClosed && landing.importCta && landing.importInput && landing.emptySidebar && landing.sidebarPlus) {
      report.pass('landing_import_shell', `plus=${landing.sidebarPlus} empty=${landing.emptySidebar} id=${landing.importInputId || 'n/a'}`);
    } else {
      report.fail('landing_import_shell', JSON.stringify(landing));
    }
    await session.screenshot(shot('02-landing.png'));

    const t1 = await session.evaluate(js.theme);
    await session.evaluate(js.toggleTheme);
    await session.waitForMs(400);
    const t2 = await session.evaluate(js.theme);
    if (t1 && t2 && t1 !== t2) report.pass('theme_toggle', `${t1} -> ${t2}`);
    else report.fail('theme_toggle', `${t1} -> ${t2}`);
    await session.screenshot(shot('03-theme.png'));
    await session.evaluate(js.toggleTheme);
    await session.waitForMs(300);

    await session.evaluate(js.clickText('术语'));
    await session.waitForMs(1800);
    await session.screenshot(shot('04-terms.png'));
    const termsLen = Number(await session.evaluate(js.bodyLen) || 0);
    if (termsLen > 30) report.pass('nav_terms', `chars=${termsLen}`);
    else report.fail('nav_terms', `chars=${termsLen}`);
    const addRes = await session.evaluate(js.addTerm);
    await session.waitForMs(900);
    const hasTerm = await session.evaluate(`document.body.innerText.includes('One Piece')`);
    if (isTrue(hasTerm)) report.pass('add_term', String(addRes));
    else report.fail('add_term', `add=${addRes} has=${hasTerm}`);
    await session.screenshot(shot('04b-terms-added.png'));

    await session.evaluate(js.clickText('历史'));
    await session.waitForMs(500);
    await session.screenshot(shot('05-history.png'));
    const histLen = Number(await session.evaluate(js.bodyLen) || 0);
    if (histLen > 20) report.pass('nav_history', `chars=${histLen}`);
    else report.fail('nav_history', `chars=${histLen}`);

    await session.evaluate(js.clickText('工作区'));
    await session.waitForMs(400);
    await session.upload(IMPORT_INPUT, SAMPLE_SRT);
    await session.waitForMs(2500);
    await session.screenshot(shot('07-srt-imported.png'));
    const taskCount = await session.evaluate(js.taskCount);
    const importOk = await session.evaluate(js.importOk);
    if (isTrue(importOk) || Number(taskCount) > 0) report.pass('import_srt', `tasks=${taskCount}`);
    else report.fail('import_srt', `tasks=${taskCount} ok=${importOk}`);

    await session.evaluate(js.selectSample);
    await session.waitForMs(800);
    await session.evaluate(js.selectSample);
    await session.waitForMs(800);
    await session.screenshot(shot('07b-editor.png'));
    const hasSearch = await session.evaluate(js.hasSearch);
    if (isTrue(hasSearch)) report.pass('open_editor', 'editor content present');
    else report.fail('open_editor', String(hasSearch));
    const searchHit = await session.evaluate(js.search);
    await session.waitForMs(800);
    await session.screenshot(shot('08-search.png'));
    const searchState = await session.evaluate(`JSON.stringify({value:document.querySelector('.se-search-input')?.value||'',matched:document.querySelector('[data-testid=\"editor-match-count\"]')?.textContent||'',rows:Array.from(document.querySelectorAll('.se-row')).length})`);
    const searchInfo = parsePageJson(searchState);
    const matchedN = Number(String(searchInfo.matched || '').match(/\d+/)?.[0] || 0);
    if (searchHit === 'ok' && (matchedN > 0 || Number(searchInfo.rows) > 0)) {
      report.pass('editor_search', JSON.stringify(searchInfo));
    } else {
      report.fail('editor_search', `set=${searchHit} state=${JSON.stringify(searchInfo)}`);
    }
    await session.evaluate(js.clearSearch);
    await session.evaluate(`document.querySelector('.se-filter-select')?.focus()`);
    await session.press('ArrowDown');
    await session.waitForMs(300);
    const filterResult = await session.evaluate(`(()=>{const o=Array.from(document.querySelectorAll('[role=option]')).find(x=>(x.textContent||'').trim()==='未翻译');if(!o)return 'no-option';o.click();return 'untranslated'})()`);
    await session.waitForMs(400);
    const filterState = parsePageJson(await session.evaluate(`JSON.stringify({label:document.querySelector('.se-filter-select')?.textContent?.trim()||'',rows:Array.from(document.querySelectorAll('.se-row')).length})`));
    await session.screenshot(shot('09-filter.png'));
    await session.evaluate(`document.querySelector('.se-filter-select')?.focus()`);
    await session.press('ArrowDown');
    await session.waitForMs(300);
    const allResult = await session.evaluate(`(()=>{const o=Array.from(document.querySelectorAll('[role=option]')).find(x=>(x.textContent||'').trim()==='全部');if(!o)return 'no-option';o.click();return 'all'})()`);
    await session.waitForMs(300);
    const allState = parsePageJson(await session.evaluate(`JSON.stringify({label:document.querySelector('.se-filter-select')?.textContent?.trim()||'',rows:Array.from(document.querySelectorAll('.se-row')).length})`));
    if (filterResult === 'untranslated' && filterState.label === '未翻译' && Number(filterState.rows) > 0 && allResult === 'all' && allState.label === '全部') {
      report.pass('editor_filter', JSON.stringify({ filterState, allState }));
    } else {
      report.fail('editor_filter', JSON.stringify({ filterResult, filterState, allResult, allState }));
    }

    await session.waitFor(`document.querySelector('.se-filter-select')?.getAttribute('aria-expanded') === 'false'`, { timeoutMs: 5000, intervalMs: 100 });
    await session.evaluate(`document.activeElement?.blur()`);
    await session.press('Escape');
    await session.waitForMs(600);
    const deselected = await session.evaluate(`window.__eggFilesStore?.getState?.().selectedFileId === null`, { world: 'main' });
    if (isTrue(deselected)) report.pass('esc_deselect_task');
    else report.fail('esc_deselect_task', String(deselected));
    await session.screenshot(shot('09b-deselected.png'));

    await session.evaluate(js.selectSample);
    await session.waitForMs(800);
    await session.evaluate(js.openSettings);
    await session.waitForMs(1800);
    await session.screenshot(shot('06-settings.png'));
    const probe = parsePageJson(await session.evaluate(js.settingsProbe));
    if (probe.deepseek || probe.agnes) report.pass('settings_providers');
    else report.fail('settings_providers', JSON.stringify(probe));
    if (probe.assembly) report.pass('settings_transcription');
    else report.fail('settings_transcription', JSON.stringify(probe));
    if (probe.hot) report.pass('settings_hotwords');
    else report.fail('settings_hotwords', JSON.stringify(probe));
    await session.evaluate(js.pickCustomProvider);
    await session.waitForMs(300);
    await session.evaluate(js.clickSave);
    await session.waitForMs(800);

    await session.evaluate(js.selectSample);
    await session.waitForMs(500);
    await session.evaluate(js.clickTranslate);
    await session.waitForMs(1200);
    await session.screenshot(shot('10-translate-guard.png'));
    const guarded = await session.evaluate(js.hasConfigToast);
    const guardState = await session.evaluate(`window.__eggTranslationConfigStore?.getState?.().isConfigured === false`, { world: 'main' });
    const settingsOpened = await session.evaluate(`!!document.querySelector('.wb-drawer')`);
    if (isTrue(guardState) && isTrue(settingsOpened)) report.pass('translate_requires_api', `toast=${guarded}`);
    else report.fail('translate_requires_api', `guard=${guarded} configured=${guardState} settings=${settingsOpened}`);

    const errs = await session.consoleErrors();
    const errText = formatErrors(errs);
    if (/TypeError|ReferenceError|Uncaught/i.test(errText)) report.fail('console_errors', errText.slice(0, 200));
    else report.pass('console_errors', 'clean');
    await session.screenshot(shot('99-final.png'));

    if (!LIVE) {
      await session.close();
      session = await createBrowseSession({ name: 'eggtranslate-mobile', origin: server.baseUrl });
      await session.openTab('about:blank');
      await session.consoleStart();
      await session.navigate(`${server.baseUrl}/?e2e-m=${Date.now()}`);
      await session.emulate({ width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await session.waitForMs(2800);
    }
    await runMobileSmoke({
      baseUrl: server.baseUrl,
      report,
      outDir: OUT,
      shotPrefix: 'm',
      reopen: LIVE,
      session,
    });
    const mobileErrs = await session.consoleErrors();
    const mobileErrText = formatErrors(mobileErrs);
    if (/TypeError|ReferenceError|Uncaught/i.test(mobileErrText)) report.fail('mobile_console_errors', mobileErrText.slice(0, 200));
    else report.pass('mobile_console_errors', 'clean');

    const llmBase = process.env.E2E_LLM_BASE_URL || '';
    const llmKey = process.env.E2E_LLM_API_KEY || '';
    const llmModel = process.env.E2E_LLM_MODEL || 'mistral-small-latest';
    if (LIVE && llmBase && llmKey) {
      console.log('→ live LLM…');
      await session.emulate({ width: 1440, height: 900 });
      await session.navigate(`${server.baseUrl}/?e2e-live=${Date.now()}`);
      await session.waitForMs(2500);
      const injected = parsePageJson(await session.evaluate(liveLlmConfigExpression({ base: llmBase, key: llmKey, model: llmModel }), { world: 'main', secure: true }));
      if (injected.active === 'custom' && injected.base && injected.model) report.pass('llm_injected', JSON.stringify(injected));
      else report.fail('llm_injected', JSON.stringify(injected));
      const drawerProbe = await session.evaluate(js.openSettings);
      await session.waitForMs(2000);
      const picker = await session.evaluate(js.pickCustomProvider);
      await session.waitForMs(600);
      const endpoint = await session.evaluate(js.expandEndpoint);
      await session.waitForMs(700);
      const cfg = parsePageJson(await session.evaluate(js.configureLlm(llmBase, llmKey, llmModel), { secure: true }));
      await session.waitForMs(500);
      await session.screenshot(shot('11-llm-configured.png'));
      const test = await session.evaluate(js.clickTest);
      await session.waitForMs(3500);
      const testOk = await session.evaluate(`document.body.innerText.includes('连接成功')||document.body.innerText.includes('API 配置正常')||document.body.innerText.includes('配置正常')`);
      await session.screenshot(shot('12-llm-test.png'));
      const save = await session.evaluate(js.clickSave);
      await session.waitForMs(1000);
      if (save === 'ok') report.pass('llm_save');
      else report.fail('llm_save', String(save));
      await session.evaluate(js.closeSettings);
      await session.waitForMs(400);
      const persistentConfig = await session.evaluate(hasPersistentTranslationConfigExpression(), { world: 'main' });
      if (!isTrue(persistentConfig)) report.pass('llm_credentials_not_persisted');
      else report.fail('llm_credentials_not_persisted', 'translation-config-v2 remained in localStorage');
      if (drawerProbe === 'ok' && picker === 'ok' && endpoint && test === 'ok' && cfg.base && cfg.model) report.pass('llm_form_fill');
      else report.fail('llm_form_fill', `drawer=${drawerProbe} picker=${picker} endpoint=${endpoint} test=${test} cfg=${JSON.stringify(cfg)}`);
      if (test === 'ok' && isTrue(testOk)) report.pass('llm_test_connection');
      else report.fail('llm_test_connection', `toast=${testOk} click=${test}`);

      await session.evaluate(js.clickText('工作区'));
      await session.waitForMs(400);
      await session.evaluate(js.selectSample);
      await session.waitForMs(800);
      await session.evaluate(js.clickTranslate);
      await session.waitForMs(3000);
      await session.screenshot(shot('13-translate-start.png'));
      let done = false;
      let lastProg = '';
      for (let n = 0; n < 40; n++) {
        await session.waitForMs(5000);
        lastProg = String(await session.evaluate(js.progress) || '');
        const zh = await session.evaluate(js.hasChinese);
        const m = lastProg.match(/(\d+)\/(\d+)/);
        if (m && Number(m[1]) > 0 && Number(m[1]) >= Number(m[2])) { done = true; break; }
        if (isTrue(zh) && /100%/.test(lastProg)) { done = true; break; }
      }
      await session.screenshot(shot('14-translate-done.png'));
      if (done) report.pass('llm_translate', lastProg);
      else if (lastProg) report.fail('llm_translate', `stuck at ${lastProg}`);
      else report.fail('llm_translate', 'no progress');
    } else if (LIVE) {
      report.skip('llm_translate', 'set E2E_LLM_BASE_URL + E2E_LLM_API_KEY');
    } else {
      report.skip('llm_translate', 'use pnpm test:e2e:live');
    }
  } catch (err) {
    console.error('\nE2E error:', err);
    report.fail('runner', err instanceof Error ? err.message : String(err));
    try {
      if (session) await session.screenshot(shot('99-error.png'));
    } catch {
      /* ignore */
    }
  } finally {
    try {
      await cleanupBrowseSession(session);
    } catch {
      /* ignore */
    }
    if (server.started) stopServer(server.child);
  }

  const summary = report.write('report.txt');
  console.log('\n==== SUMMARY ====');
  console.log(`PASS: ${summary.passN}  FAIL: ${summary.failN}  SKIP: ${summary.skipN}`);
  console.log(`Report: ${summary.file}`);
  process.exit(summary.failN > 0 ? 1 : 0);
}

void main();
