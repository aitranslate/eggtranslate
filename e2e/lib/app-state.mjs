/**
 * Shared E2E storage isolation helpers.
 *
 * The default runner uses a dedicated origin (127.0.0.1:5174). A custom origin is
 * allowed only with an explicit destructive-test opt-in.
 */
const DEFAULT_E2E_PORT = 5174;
const APP_STORAGE_KEYS = [
  'translation-config-v2',
  'transcription-storage',
  'egg-theme',
  'egg-sound',
  'eggtranslate:lastExportFormat',
];
const APP_INDEXED_DB_NAMES = ['eggtranslate', 'localforage', 'keyval-store', 'zustand'];

export function getE2EPort() {
  const port = Number(process.env.E2E_PORT || DEFAULT_E2E_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid E2E_PORT: ${process.env.E2E_PORT}`);
  }
  return port;
}

export function assertIsolatedE2EOrigin(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid E2E base URL: ${baseUrl}`);
  }
  const isDefaultIsolatedOrigin =
    (url.hostname === '127.0.0.1' || url.hostname === 'localhost') &&
    Number(url.port || (url.protocol === 'https:' ? 443 : 80)) === DEFAULT_E2E_PORT;
  const explicitlyAllowed = process.env.E2E_ALLOW_DESTRUCTIVE === '1';

  if (!isDefaultIsolatedOrigin && !explicitlyAllowed) {
    throw new Error(
      `Refusing destructive E2E cleanup on non-isolated origin ${url.origin}. ` +
      'Use the default 127.0.0.1:5174 origin, or set E2E_ALLOW_DESTRUCTIVE=1 intentionally.'
    );
  }
}

export function clearAppStateExpression() {
  return `(()=>{try{${JSON.stringify(APP_STORAGE_KEYS)}.forEach(k=>localStorage.removeItem(k));sessionStorage.clear()}catch(e){}const del=(name)=>new Promise(res=>{try{const req=indexedDB.deleteDatabase(name);req.onsuccess=req.onerror=req.onblocked=()=>res(true)}catch(e){res(true)}});return Promise.all(${JSON.stringify(APP_INDEXED_DB_NAMES)}.map(del)).then(()=>'ok')})()`;
}

export function hasPersistentTranslationConfigExpression() {
  return `localStorage.getItem('translation-config-v2')!==null`;
}

export function restoreLiveCredentialGuardExpression() {
  return `(()=>{try{window.__e2eRestoreStorage?.()}catch{}try{localStorage.removeItem('translation-config-v2')}catch{}return true})()`;
}

export function liveLlmConfigExpression({ base, key, model }) {
  return `(()=>{const store=window.__eggTranslationConfigStore;if(!store)return 'no-store';const storageKey='translation-config-v2';if(!window.__e2eOriginalSetItem)window.__e2eOriginalSetItem=Storage.prototype.setItem;const original=window.__e2eOriginalSetItem;Storage.prototype.setItem=function(k,v){if(k===storageKey)return;return original.call(this,k,v)};window.__e2eRestoreStorage=()=>{Storage.prototype.setItem=original;delete window.__e2eOriginalSetItem;try{localStorage.removeItem(storageKey)}catch{}};const current=store.getState().config||{};const profiles=Array.isArray(current.profiles)?current.profiles.slice():[];const custom={id:'custom',name:'自定义',baseURL:${JSON.stringify(base)},apiKey:${JSON.stringify(key)},model:${JSON.stringify(model)},presetId:'custom',requiresKey:true};const idx=profiles.findIndex(p=>p.id==='custom'||p.presetId==='custom');if(idx>=0)profiles[idx]={...profiles[idx],...custom};else profiles.unshift(custom);for(const id of ['agnes','index-translate','deepseek','qwen','doubao','chatgpt','gemini','openrouter','ollama'])if(!profiles.some(p=>p.id===id))profiles.push({id,name:id,baseURL:'',apiKey:'',model:'',presetId:id,requiresKey:!['agnes','index-translate'].includes(id)});const config={...current,profiles,activeProfileId:'custom',sourceLanguage:current.sourceLanguage||'English',targetLanguage:current.targetLanguage||'简体中文',contextBefore:current.contextBefore??5,contextAfter:current.contextAfter??3,batchSize:current.batchSize??20,threadCount:current.threadCount??4};store.setState({config,isConfigured:true,cachedModelLists:{}});try{localStorage.removeItem(storageKey)}catch{}return JSON.stringify({active:config.activeProfileId,base:custom.baseURL,model:custom.model,keys:(custom.apiKey||'').split('|').filter(Boolean).length})})()`;
}

export async function cleanupBrowseSession(session) {
  if (!session) return;
  try {
    await session.evaluate(restoreLiveCredentialGuardExpression(), { world: 'main' });
  } catch {
    /* page may already be closed or on a non-app origin */
  }
  try {
    await session.evaluate(clearAppStateExpression());
  } catch {
    /* best-effort cleanup */
  }
  await session.close();
}
