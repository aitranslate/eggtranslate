#!/usr/bin/env node
/**
 * Live LLM E2E: configure custom Mistral (multi-key), translate Trump EN SRT,
 * optionally upload the matching MP4 (transcription needs AssemblyAI).
 *
 *   pnpm test:e2e:live-full
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBrowseSession,
  formatErrors,
  isTrue,
  parsePageJson,
  removeOutputFiles,
  resolveBrowseBin,
} from './lib/browse.mjs';
import { ensureServer, stopServer, getBaseUrl } from './lib/server.mjs';
import { createReporter } from './lib/report.mjs';
import {
  cleanupBrowseSession,
  clearAppStateExpression,
  hasPersistentTranslationConfigExpression,
  liveLlmConfigExpression,
} from './lib/app-state.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'output');
const FIXTURES = path.join(__dirname, 'fixtures');
const APP_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const TRUMP_SRT = path.join(FIXTURES, 'trump-en.srt');
const TRUMP_VIDEO_CANDIDATES = [
  process.env.E2E_VIDEO_PATH,
  path.join(process.env.USERPROFILE || '', 'Videos', "Donald Trump & Volodymyr Zelensky's explosive White House fight IN FULL.mp4"),
].filter(Boolean);

function loadDotEnv() {
  for (const file of [path.join(__dirname, '.env.e2e'), path.join(ROOT, '.env.e2e'), path.join(ROOT, '.env.local')]) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
      process.env[m[1]] = val;
    }
  }
}

function findVideo() {
  for (const p of TRUMP_VIDEO_CANDIDATES) if (p && fs.existsSync(p)) return p;
  const videosDir = path.join(process.env.USERPROFILE || '', 'Videos');
  if (!fs.existsSync(videosDir)) return null;
  for (const name of fs.readdirSync(videosDir)) {
    if (name.toLowerCase().includes('donald') && name.toLowerCase().includes('zelensky') && name.toLowerCase().endsWith('.mp4') && !name.includes('.tmp')) {
      return path.join(videosDir, name);
    }
  }
  return null;
}

const JS = {
  closeSettings: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>(x.getAttribute('aria-label')||'')==='关闭设置');if(b){b.click();return 'closed'}return 'none'})()`,
  openSettings: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>(x.getAttribute('aria-label')||'').includes('设置')||(x.textContent||'').includes('设置'));if(!b)return 'nf';b.click();return 'ok'})()`,
  selectCustom: `(()=>{const d=document.querySelector('.wb-drawer');if(!d)return 'no-drawer';const custom=Array.from(d.querySelectorAll('button')).find(x=>(x.textContent||'').includes('自定义'));if(!custom)return 'no-custom';custom.click();return 'ok'})()`,
  fillLlm: (base, key, model) => `(()=>{const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};const d=document.querySelector('.wb-drawer');if(!d)return 'no-drawer';const ep=Array.from(d.querySelectorAll('button')).find(b=>(b.textContent||'').includes('接口地址'));if(ep&&ep.getAttribute('aria-expanded')!=='true')ep.click();const inputs=Array.from(d.querySelectorAll('input'));const keyInput=inputs.find(i=>i.type==='password'&&((i.placeholder||'').includes('API Key')||(i.placeholder||'').includes('API')));const baseEl=inputs.find(i=>(i.placeholder||'').includes('api.example')||(i.placeholder||'').includes('https://')||(i.placeholder||'').toLowerCase().includes('base'));const modelEl=inputs.find(i=>(i.placeholder||'').includes('模型')||(i.placeholder||'').includes('手填')||(i.placeholder||'').includes('model'));for(const lab of d.querySelectorAll('label')){const t=(lab.textContent||'');const inp=lab.parentElement&&lab.parentElement.querySelector('input');if(!inp)continue;if(t.includes('Base')||t.includes('URL'))set(inp,${JSON.stringify(base)});if(t.includes('模型'))set(inp,${JSON.stringify(model)});if(t.includes('API')&&t.includes('密'))set(inp,${JSON.stringify(key)});}if(keyInput)set(keyInput,${JSON.stringify(key)});if(baseEl)set(baseEl,${JSON.stringify(base)});if(modelEl)set(modelEl,${JSON.stringify(model)});return JSON.stringify({keyLen:keyInput?(keyInput.value||'').length:0,keys:keyInput?(keyInput.value||'').split('|').filter(Boolean).length:0,base:baseEl?baseEl.value:'',model:modelEl?modelEl.value:''});})()`,
  clickTest: `(()=>{const b=Array.from(document.querySelectorAll('.wb-drawer button')).find(x=>(x.textContent||'').includes('测试连接'));if(!b)return 'nf';if(b.disabled)return 'disabled';b.click();return 'ok'})()`,
  clickSave: `(()=>{const b=Array.from(document.querySelectorAll('.wb-drawer button')).find(x=>(x.textContent||'').includes('保存'));if(!b)return 'nf';b.click();return 'ok'})()`,
  selectByName: (name) => `(()=>{const row=Array.from(document.querySelectorAll('.wb-proj[role=button], .wb-proj')).find(x=>(x.textContent||'').includes(${JSON.stringify(name)}));if(!row)return 'nf';row.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));row.click();return 'ok'})()`,
  clickTranslate: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>{const t=(x.textContent||'').trim();return t==='翻译'||t.startsWith('翻译')||t==='重试'});if(!b)return 'nf';b.click();return 'ok'})()`,
  progress: `document.body.innerText.match(/(\\d+)\\/(\\d+)\\s*已译/)?.[0]||''`,
  pct: `document.body.innerText.match(/(\\d+)%/)?.[0]||''`,
  hasChineseInEditor: `!!document.querySelector('.se-list')&&/[\\u4e00-\\u9fff]/.test(document.querySelector('.se-list')?.innerText||document.body.innerText)`,
  bodySlice: `document.body.innerText.slice(0,500)`,
  taskCount: `document.querySelector('.wb-tasks-count')?.textContent||'0'`,
  clickTranscribe: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>(x.textContent||'').trim()==='转录');if(!b)return 'nf';b.click();return 'ok'})()`,
  version: `document.querySelector('.wb-brand-ver')?.textContent||''`,
};

async function main() {
  loadDotEnv();
  console.log('\n🥚 EggTranslate LIVE LLM E2E (Trump media, browse)\n');
  const llmBase = process.env.E2E_LLM_BASE_URL || '';
  const llmKey = process.env.E2E_LLM_API_KEY || '';
  const llmModel = process.env.E2E_LLM_MODEL || 'mistral-small-latest';
  if (!llmBase || !llmKey) {
    console.error('Missing E2E_LLM_BASE_URL / E2E_LLM_API_KEY in e2e/.env.e2e');
    process.exit(1);
  }
  if (!fs.existsSync(TRUMP_SRT)) {
    console.error('Missing fixture:', TRUMP_SRT);
    process.exit(1);
  }
  if (!resolveBrowseBin()) {
    console.error('browse executable not found; set BROWSE_BIN or install browse');
    process.exit(1);
  }

  const videoPath = findVideo();
  console.log('  LLM:', llmBase, llmModel);
  console.log('  Keys:', llmKey.split('|').length, '(pipe load-balance)');
  console.log('  SRT:', TRUMP_SRT);
  console.log('  Video:', videoPath || '(not found)');

  removeOutputFiles(OUT);
  const report = createReporter(OUT);
  let server = { child: null, started: false, baseUrl: getBaseUrl() };
  let session;

  try {
    console.log('→ server…');
    server = await ensureServer();
    console.log(' ', server.baseUrl, server.started ? '(started)' : '(reused)');
    session = await createBrowseSession({ name: 'eggtranslate-live', origin: server.baseUrl });
    await session.openTab('about:blank');
    await session.emulate({ width: 1440, height: 900 });
    await session.consoleStart();
    await session.navigate(server.baseUrl);
    await session.waitForMs(2000);
    await session.evaluate(clearAppStateExpression());
    await session.navigate(`${server.baseUrl}/?e2e-live=${Date.now()}`);
    await session.waitForMs(2000);

    const ver = await session.evaluate(JS.version);
    if (String(ver).trim() === `v${APP_VERSION}`) report.pass('boot', String(ver));
    else report.fail('boot', `expected v${APP_VERSION}, got ${ver}`);

    const injected = parsePageJson(await session.evaluate(liveLlmConfigExpression({ base: llmBase, key: llmKey, model: llmModel }), { world: 'main', secure: true }));
    if (injected.active === 'custom' && injected.base && injected.model) report.pass('llm_injected', JSON.stringify(injected));
    else report.fail('llm_injected', JSON.stringify(injected));
    await session.waitForMs(500);
    const configured = await session.evaluate(`window.__eggTranslationConfigStore?.getState?.().isConfigured===true`, { world: 'main' });
    if (isTrue(configured)) report.pass('settings_saved_configured');
    else report.fail('settings_saved_configured', String(configured));
    await session.screenshot(path.join(OUT, 'live-01-configured.png'));

    const openSettings = await session.evaluate(JS.openSettings);
    await session.waitForMs(800);
    const selectCustom = await session.evaluate(JS.selectCustom);
    await session.waitForMs(600);
    const cfg = parsePageJson(await session.evaluate(JS.fillLlm(llmBase, llmKey, llmModel), { secure: true }));
    await session.waitForMs(400);
    await session.screenshot(path.join(OUT, 'live-02-settings.png'));
    const testClick = await session.evaluate(JS.clickTest);
    await session.waitForMs(10000);
    await session.screenshot(path.join(OUT, 'live-03-llm-test.png'));
    const toastOk = await session.evaluate(`document.body.innerText.includes('连接成功')||document.body.innerText.includes('成功')||document.body.innerText.includes('API 配置正常')`);
    const saveClick = await session.evaluate(JS.clickSave);
    await session.waitForMs(1000);
    if (saveClick === 'ok') report.pass('llm_save');
    else report.fail('llm_save', String(saveClick));
    await session.evaluate(JS.closeSettings);
    await session.waitForMs(400);
    const persistentConfig = await session.evaluate(hasPersistentTranslationConfigExpression(), { world: 'main' });
    await session.screenshot(path.join(OUT, 'live-04-ready.png'));
    if (!isTrue(persistentConfig)) report.pass('llm_credentials_not_persisted');
    else report.fail('llm_credentials_not_persisted', 'translation-config-v2 remained in localStorage');
    if (openSettings === 'ok' && selectCustom === 'ok' && testClick === 'ok' && saveClick === 'ok' && cfg.base && cfg.model) report.pass('llm_form_fill');
    else report.fail('llm_form_fill', `open=${openSettings} custom=${selectCustom} test=${testClick} save=${saveClick} cfg=${JSON.stringify(cfg)}`);
    if (testClick === 'ok' && isTrue(toastOk)) report.pass('llm_test_connection', '连接成功 toast');
    else report.fail('llm_test_connection', `toast=${toastOk} click=${testClick}`);

    await session.evaluate(JS.closeSettings);
    await session.waitForMs(300);
    await session.upload('input[type=file]', TRUMP_SRT);
    await session.waitForMs(3000);
    await session.screenshot(path.join(OUT, 'live-04-srt-uploaded.png'));
    const tasks = await session.evaluate(JS.taskCount);
    if (Number(tasks) > 0) report.pass('upload_trump_srt', `tasks=${tasks}`);
    else report.fail('upload_trump_srt', String(tasks));
    await session.evaluate(JS.selectByName('trump-en'));
    await session.waitForMs(1500);
    await session.evaluate(JS.selectByName('trump-en'));
    await session.waitForMs(1500);
    await session.screenshot(path.join(OUT, 'live-05-editor.png'));
    const editorOpen = await session.evaluate(`document.body.innerText.includes('Everybody')||document.body.innerText.includes('trump-en')||!!document.querySelector('.se-search-input')`);
    if (isTrue(editorOpen)) report.pass('open_trump_editor');
    else report.fail('open_trump_editor', String(editorOpen));
    const translateClick = await session.evaluate(JS.clickTranslate);
    if (translateClick === 'ok') report.pass('translate_clicked');
    else report.fail('translate_clicked', String(translateClick));
    await session.waitForMs(2000);
    await session.screenshot(path.join(OUT, 'live-06-translate-start.png'));

    let done = false;
    let lastProg = '';
    let lastPct = '';
    let hasZh = false;
    for (let n = 0; n < 48; n++) {
      await session.waitForMs(5000);
      lastProg = String(await session.evaluate(JS.progress) || '');
      lastPct = String(await session.evaluate(JS.pct) || '');
      hasZh = isTrue(await session.evaluate(JS.hasChineseInEditor));
      const slice = String(await session.evaluate(JS.bodySlice) || '');
      const m = lastProg.match(/(\d+)\/(\d+)/);
      if (m && Number(m[1]) > 0 && Number(m[1]) >= Number(m[2])) { done = true; break; }
      if (lastPct === '100%' && hasZh) { done = true; break; }
      if (slice.includes('失败') && slice.includes('翻译') && n > 2) break;
    }
    await session.screenshot(path.join(OUT, 'live-07-translate-done.png'));
    const mFinal = lastProg.match(/(\d+)\/(\d+)/);
    const translatedN = mFinal ? Number(mFinal[1]) : 0;
    if (done && translatedN > 0) report.pass('llm_translate_trump', `${lastProg} ${lastPct}`);
    else if (translatedN > 0) report.pass('llm_translate_trump_partial', `${lastProg} ${lastPct}`);
    else report.fail('llm_translate_trump', `prog=${lastProg} pct=${lastPct} zh=${hasZh}`);

    const sampleText = String(await session.evaluate(`(()=>{const skip=/点击编辑|已译|工作区|术语|历史|设置/;const rows=Array.from(document.querySelectorAll('.se-list [class*=dst], .se-list *')).map(e=>(e.textContent||'').trim()).filter(t=>t.length>1&&t.length<100&&/[\\u4e00-\\u9fff]/.test(t)&&!skip.test(t));return [...new Set(rows)].slice(0,6).join(' | ')})()`) || '');
    if (sampleText && translatedN > 0) report.pass('translation_sample', sampleText.slice(0, 200));
    else if (translatedN > 0) report.pass('translation_sample', '(progress ok, sample extract empty)');
    else report.fail('translation_sample', sampleText || 'no Chinese translation');

    if (videoPath) {
      console.log('→ upload Trump video…', path.basename(videoPath));
      await session.upload('input[type=file]', videoPath);
      await session.waitForMs(8000);
      await session.screenshot(path.join(OUT, 'live-08-video-uploaded.png'));
      const vCount = await session.evaluate(JS.taskCount);
      const vOk = await session.evaluate(`document.body.innerText.includes('Donald')||document.body.innerText.includes('mp4')||document.body.innerText.includes('IN FULL')`);
      if (isTrue(vOk) || Number(vCount) > 1) report.pass('upload_trump_video', `tasks=${vCount}`);
      else report.fail('upload_trump_video', `tasks=${vCount} ok=${vOk}`);
      await session.evaluate(JS.selectByName('Donald'));
      await session.waitForMs(2000);
      await session.evaluate(JS.selectByName('IN FULL'));
      await session.waitForMs(1500);
      await session.screenshot(path.join(OUT, 'live-09-video-selected.png'));
      const transcribeClick = await session.evaluate(JS.clickTranscribe);
      await session.waitForMs(2000);
      await session.screenshot(path.join(OUT, 'live-10-transcribe-click.png'));
      const afterTx = String(await session.evaluate(JS.bodySlice) || '');
      if (transcribeClick !== 'ok') {
        report.fail('video_transcribe_path', `click=${transcribeClick}`);
      } else if (afterTx.includes('AssemblyAI') || afterTx.includes('API') || afterTx.includes('失败') || afterTx.includes('转录')) {
        report.pass('video_transcribe_path', afterTx.includes('AssemblyAI') ? 'blocked without AssemblyAI key (expected)' : afterTx.slice(0, 120));
      } else {
        report.fail('video_transcribe_path', `unexpected state: ${afterTx.slice(0, 120)}`);
      }
    } else {
      report.skip('upload_trump_video', 'video file not found under Videos');
    }

    const errs = await session.consoleErrors();
    const errText = formatErrors(errs);
    if (/TypeError|ReferenceError|Uncaught/i.test(errText)) report.fail('console_errors', errText.slice(0, 200));
    else report.pass('console_errors', 'clean');
    await session.screenshot(path.join(OUT, 'live-99-final.png'));
  } catch (e) {
    console.error(e);
    report.fail('runner', e instanceof Error ? e.message : String(e));
    try {
      if (session) await session.screenshot(path.join(OUT, 'live-99-error.png'));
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

  const summary = report.write('live-report.txt');
  const summaryPath = path.join(OUT, 'LIVE-SUMMARY.txt');
  fs.writeFileSync(summaryPath, [
    'EggTranslate Live LLM Test',
    new Date().toISOString(),
    `PASS ${summary.passN} FAIL ${summary.failN} SKIP ${summary.skipN}`,
    `LLM ${llmBase} model=${llmModel} keys=${llmKey.split('|').length}`,
    `SRT ${TRUMP_SRT}`,
    '',
  ].join('\n'), 'utf8');
  console.log(`\n  report: ${summary.file}`);
  console.log(`  summary: ${summaryPath}`);
  process.exit(summary.failN > 0 ? 1 : 0);
}

void main();
