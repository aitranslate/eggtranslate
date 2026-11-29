/**
 * 移动端冒烟（browse + 窄视口）
 * 供 run.mjs 全流程与 run-mobile.mjs 独立入口共用。
 */
import path from 'node:path';
import { isTrue, parsePageJson } from './browse.mjs';
import { clearAppStateExpression } from './app-state.mjs';

const MOBILE_VW = 390;
const MOBILE_VH = 844;

function parse(value, fallback = {}) {
  return parsePageJson(value, fallback);
}

const js = {
  clearCaches: `(()=>{try{navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister()));caches.keys().then(ks=>ks.forEach(k=>caches.delete(k)));return 'ok'}catch(e){return String(e)}})()`,
  probe: `JSON.stringify({shell:!!document.querySelector('.m-shell'),tabbar:!!document.querySelector('.m-nav'),menu:!!document.querySelector('button[aria-label="菜单"]')||!!document.querySelector('button[aria-label="打开菜单"]'),w:window.innerWidth,title:document.querySelector('.m-top-title')?.textContent||'',tabs:Array.from(document.querySelectorAll('.m-tab')).map(t=>t.textContent.trim()),mm:matchMedia('(max-width: 899.98px)').matches,wb:!!document.querySelector('.workbench'),bodyLen:document.body?.innerText?.length||0,rootKids:document.getElementById('root')?.childElementCount||0})`,
  title: `document.querySelector('.m-nav button.is-active')?.textContent?.trim()||document.querySelector('.m-top-title')?.textContent?.trim()||''`,
  activeTab: `(()=>{const b=document.querySelector('.m-nav button.is-active');return b?(b.getAttribute('aria-current')==='page'||b.className.includes('is-active')):false})()`,
  tabbar: `!!document.querySelector('.m-nav')`,
  inList: `!!document.querySelector('.m-list')`,
  inDetail: `!!document.querySelector('.m-detail')`,
  detailPrimary: `!!document.querySelector('[data-testid="mobile-dock-primary"]')`,
  dock: `!!document.querySelector('[data-testid="mobile-task-dock"]')`,
  phaseChips: `!!document.querySelector('[data-testid="task-phase-chips"]')`,
  settingsOpen: `(()=>{const d=document.querySelector('.wb-drawer');if(!d)return false;const s=getComputedStyle(d);return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>0})()`,
  settingsZ: `(()=>{const d=document.querySelector('.wb-drawer');if(!d)return 0;return Number(getComputedStyle(d).zIndex)||0})()`,
  bodyOverflow: `document.body.style.overflow||''`,
  panelNoDesktopHeader: `(()=>{const h=document.querySelector('.m-shell .wb-panel-header');if(!h)return true;return getComputedStyle(h).display==='none'})()`,
  clickTab: (t) => `(()=>{const s=${JSON.stringify(t)};const b=Array.from(document.querySelectorAll('.m-nav button')).find(x=>(x.textContent||'').includes(s));if(!b)return 'nf';b.click();return 'ok'})()`,
  clickAria: (label) => `(()=>{const b=document.querySelector('button[aria-label=${JSON.stringify(label)}]');if(!b)return 'nf';b.click();return 'ok'})()`,
  closeSettings: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>(x.getAttribute('aria-label')||'')==='关闭设置');if(b){b.click();return 'closed'}return 'none'})()`,
  clickSample: `(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>(x.textContent||'').includes('试用示例')||x.getAttribute('data-testid')==='mobile-sample-import');if(!b)return 'nf';b.click();return 'ok'})()`,
  clickBack: `(()=>{const b=document.querySelector('button[aria-label="返回"]');if(!b)return 'nf';b.click();return 'ok'})()`,
  themeNow: `document.documentElement.classList.contains('dark')?'dark':'light'`,
  themeClick: (label) => `(()=>{const s=${JSON.stringify(label)};const b=Array.from(document.querySelectorAll('.wb-drawer button')).find(x=>(x.textContent||'').trim()===s);if(!b)return 'nf';b.click();return 'ok'})()`,
  settingsProbe: `JSON.stringify({hasTitle:!!document.querySelector('#wb-settings-title')||document.body.innerText.includes('设置'),mobileClass:!!document.querySelector('.wb-drawer.is-mobile-sheet'),fullH:(()=>{const d=document.querySelector('.wb-drawer');if(!d)return false;const r=d.getBoundingClientRect();return r.width>=Math.min(window.innerWidth,${MOBILE_VW})-2&&r.height>=window.innerHeight*0.85})()})`,
};

export async function runMobileSmoke({ baseUrl, report, outDir, shotPrefix = 'm', reopen = true, session }) {
  const shot = (name) => path.join(outDir, `${shotPrefix}-${name}.png`);
  if (!session) throw new Error('runMobileSmoke requires a browse session');

  console.log(`→ mobile smoke (${MOBILE_VW}x${MOBILE_VH})…`);

  if (reopen) {
    await session.emulate({ width: MOBILE_VW, height: MOBILE_VH, deviceScaleFactor: 1, mobile: true });
    await session.navigate(`${baseUrl}/?e2e-m=${Date.now()}`);
    await session.waitForMs(1000);
    await session.evaluate(js.clearCaches);
    await session.evaluate(clearAppStateExpression());
    await session.waitForMs(400);
    await session.emulate({ width: MOBILE_VW, height: MOBILE_VH, deviceScaleFactor: 1, mobile: true });
    await session.navigate(`${baseUrl}/?e2e-m2=${Date.now()}`);
    await session.waitForMs(2800);
  } else {
    await session.emulate({ width: MOBILE_VW, height: MOBILE_VH, deviceScaleFactor: 1, mobile: true });
    await session.evaluate(js.clearCaches);
    await session.evaluate(clearAppStateExpression());
    await session.waitForMs(400);
    await session.navigate(`${baseUrl}/?e2e-m2=${Date.now()}`);
    await session.waitForMs(2200);
  }

  let probe = parse(await session.evaluate(js.probe));
  await session.screenshot(shot('01-landing'));
  if (!isTrue(probe.shell) && isTrue(probe.mm) === false) {
    await session.emulate({ width: MOBILE_VW, height: MOBILE_VH, deviceScaleFactor: 1, mobile: true });
    await session.navigate(`${baseUrl}/?e2e-m3=${Date.now()}`);
    await session.waitForMs(2500);
    probe = parse(await session.evaluate(js.probe));
    await session.screenshot(shot('01-landing-retry'));
  }

  if (isTrue(probe.shell)) report.pass('mobile_shell', `w=${probe.w} mm=${probe.mm}`);
  else report.fail('mobile_shell', JSON.stringify(probe));
  if (isTrue(probe.tabbar)) report.pass('mobile_topnav');
  else report.fail('mobile_topnav', JSON.stringify(probe));
  if (!probe.menu) report.pass('mobile_no_hamburger');
  else report.fail('mobile_no_hamburger', 'hamburger still present');
  if ((probe.title || '').includes('蛋蛋字幕翻译') || (probe.title || '').includes('项目')) {
    report.pass('mobile_list_title', probe.title);
  } else {
    report.fail('mobile_list_title', String(probe.title || JSON.stringify(probe)));
  }
  if (!isTrue(probe.shell)) return;

  const click = (expr) => session.evaluate(expr);
  const ev = (expr) => session.evaluate(expr);

  const navTerms = await click(js.clickTab('术语'));
  await session.waitForMs(500);
  const titleTerms = await ev(js.title);
  const tabTerms = await ev(js.activeTab);
  const tabbarTerms = await ev(js.tabbar);
  const hiddenHeader = await ev(js.panelNoDesktopHeader);
  await session.screenshot(shot('02-terms'));
  if (navTerms === 'ok' && String(titleTerms).includes('术语')) report.pass('mobile_nav_terms');
  else report.fail('mobile_nav_terms', `${navTerms}/${titleTerms}`);
  if (isTrue(tabTerms) || String(titleTerms).includes('术语')) report.pass('mobile_nav_on_terms');
  else report.fail('mobile_nav_on_terms');
  if (isTrue(hiddenHeader) && isTrue(tabbarTerms)) report.pass('mobile_panel_header_hidden');
  else report.fail('mobile_panel_header_hidden', `tabbar=${tabbarTerms} hidden=${hiddenHeader}`);

  const navHistory = await click(js.clickTab('历史'));
  await session.waitForMs(500);
  const titleHistory = await ev(js.title);
  await session.screenshot(shot('03-history'));
  if (navHistory === 'ok' && String(titleHistory).includes('历史')) report.pass('mobile_nav_history');
  else report.fail('mobile_nav_history', `${navHistory}/${titleHistory}`);

  const navBack = await click(js.clickTab('项目'));
  await session.waitForMs(400);
  const inList = await ev(js.inList);
  await session.screenshot(shot('04-list'));
  if (navBack === 'ok' && isTrue(inList)) report.pass('mobile_nav_back_list');
  else report.fail('mobile_nav_back_list', String(inList));

  const openSettings = await click(js.clickAria('设置'));
  await session.waitFor(js.settingsOpen, { timeoutMs: 5000, intervalMs: 100 });
  const settingsOpen = await ev(js.settingsOpen);
  const settingsZ = Number(await ev(js.settingsZ) || 0);
  const bodyOverflow = await ev(js.bodyOverflow);
  const settingsProbe = parse(await ev(js.settingsProbe));
  await session.screenshot(shot('05-settings'));
  if (openSettings === 'ok' && isTrue(settingsOpen)) report.pass('mobile_settings_open');
  else report.fail('mobile_settings_open', String(openSettings));
  if (settingsZ >= 2000) report.pass('mobile_settings_zindex', String(settingsZ));
  else report.fail('mobile_settings_zindex', String(settingsZ));
  if (String(bodyOverflow) === 'hidden') report.pass('mobile_settings_scroll_lock');
  else report.fail('mobile_settings_scroll_lock', String(bodyOverflow));
  if (settingsProbe.hasTitle && settingsProbe.fullH && settingsProbe.mobileClass) {
    report.pass('mobile_settings_sheet', JSON.stringify(settingsProbe));
  } else {
    report.fail('mobile_settings_sheet', JSON.stringify(settingsProbe));
  }

  const closeSettings = await click(js.closeSettings);
  await session.waitFor(`!(${js.settingsOpen})`, { timeoutMs: 5000, intervalMs: 100 });
  const stillOpen = await ev(js.settingsOpen);
  const unlocked = await ev(js.bodyOverflow);
  await session.screenshot(shot('06-settings-closed'));
  if (String(closeSettings).startsWith('closed') && !isTrue(stillOpen)) report.pass('mobile_settings_close');
  else report.fail('mobile_settings_close', `${closeSettings} open=${stillOpen}`);
  if (String(unlocked) !== 'hidden') report.pass('mobile_body_unlock');
  else report.fail('mobile_body_unlock', String(unlocked));

  await click(js.clickAria('设置'));
  await session.waitFor(js.settingsOpen, { timeoutMs: 5000, intervalMs: 100 });
  const beforeTheme = await ev(js.themeNow);
  const themeClick = await click(js.themeClick('深色'));
  await session.waitForMs(350);
  const afterTheme = await ev(js.themeNow);
  await session.screenshot(shot('07-theme'));
  await click(js.themeClick('浅色'));
  await session.waitForMs(250);
  await click(js.closeSettings);
  await session.waitFor(`!(${js.settingsOpen})`, { timeoutMs: 5000, intervalMs: 100 });
  if (themeClick === 'ok' && beforeTheme !== afterTheme && ['dark', 'light'].includes(afterTheme)) {
    report.pass('mobile_theme_toggle', `${beforeTheme} -> ${afterTheme}`);
  } else {
    report.fail('mobile_theme_toggle', `${beforeTheme}/${themeClick}/${afterTheme}`);
  }

  const sample = await click(js.clickSample);
  await session.waitForMs(2500);
  const detail = await ev(js.inDetail);
  const dock = await ev(js.dock);
  const tabbarInDetail = await ev(js.tabbar);
  if (sample === 'ok' && isTrue(detail)) report.pass('mobile_sample_detail');
  else report.fail('mobile_sample_detail', `click=${sample} detail=${detail}`);
  if (!isTrue(dock)) report.pass('mobile_editor_no_dock');
  else report.fail('mobile_editor_no_dock', 'command dock should stay on the list');
  if (!isTrue(tabbarInDetail)) report.pass('mobile_nav_hidden_in_editor');
  else report.fail('mobile_nav_hidden_in_editor', 'nav should hide in editor');

  const back = await click(js.clickBack);
  await session.waitForMs(600);
  const backList = await ev(js.inList);
  const listDock = await ev(js.dock);
  const detailPrimary = await ev(js.detailPrimary);
  const chips = await ev(js.phaseChips);
  await session.screenshot(shot('08-sample-back'));
  if (back === 'ok' && isTrue(backList)) report.pass('mobile_back_to_list');
  else report.fail('mobile_back_to_list', `back=${back} list=${backList}`);
  if (isTrue(listDock) && isTrue(detailPrimary)) report.pass('mobile_list_dock');
  else report.fail('mobile_list_dock', `dock=${listDock} primary=${detailPrimary}`);
  if (isTrue(chips)) report.pass('mobile_list_phase_chips');
  else report.fail('mobile_list_phase_chips', 'list card missing phase chips');

  await session.screenshot(shot('99-final'));
}
