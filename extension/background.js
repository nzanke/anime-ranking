importScripts('extractors.js');
const REPO = 'nzanke/anime-ranking';
const ORDER = ['netflix', 'abema', 'prime'];   // DMM TV は GitHub 側で取る
const TIMES = [[21, 10], [21, 40], [22, 10], [22, 40]];
const CHECK = [[21, 45], [22, 45]];
const KICK = [[17, 5], [19, 5], [21, 5]];   // GitHub 側の取得を起動する時刻（最後の21:05の回が残る）

function jstNow() { return new Date(Date.now() + 9 * 3600e3); }   // UTCの値として読むと日本時間
function recordDate() {                                           // 21時台に取る決まり。0時〜6時前は前日分
  const n = jstNow(); if (n.getUTCHours() < 6) n.setUTCDate(n.getUTCDate() - 1);
  return { date: n.toISOString().slice(0, 10), late: jstNow().getUTCHours() < 6 };
}
async function setAlarms() {   // 予約はいったん全部消してから作り直す（古い予約が残ったり、新しい予約を消したりしないように）
  await chrome.alarms.clearAll();
  const make = (prefix, list) => list.forEach(([h, m], i) => {
    const t = new Date(); t.setHours(h, m, 0, 0); if (t <= new Date()) t.setDate(t.getDate() + 1);
    chrome.alarms.create(prefix + i, { when: t.getTime(), periodInMinutes: 1440 });
  });
  make('run', TIMES); make('kick', KICK); make('check', CHECK);
}
chrome.runtime.onInstalled.addListener(setAlarms);
chrome.runtime.onStartup.addListener(setAlarms);
chrome.alarms.onAlarm.addListener(a => { if (a.name.startsWith('run')) run({ onlyMissing: a.name !== 'run0' }); if (a.name.startsWith('check')) check(); if (a.name.startsWith('kick')) kickOnly(); });
async function kickOnly() {
  const { token = '' } = await chrome.storage.local.get('token'); const { date, late } = recordDate();
  if (!token || late) return; const log = []; await kickGitHub(token, date, true, log);
  const { history = [] } = await chrome.storage.local.get('history');
  await chrome.storage.local.set({ history: [`${new Date().toLocaleString('ja-JP')} ${log.join(' ')}`, ...history].slice(0, 30) });
}

// その日の記録が9サービスそろっているかを確かめ、欠けていれば Chrome の通知で知らせる
const ALL = { netflix: 'Netflix', prime: 'Prime Video', abema: 'ABEMA', danime: 'dアニメストア', unext: 'U-NEXT', dmm: 'DMM TV', hulu: 'Hulu', tver: 'TVer', nico: 'ニコニコ' };
async function check() {
  const { token = '' } = await chrome.storage.local.get('token');
  const { date, late } = recordDate(); if (late) return;
  let missing;
  try {
    const r = await gh(token, `data/daily/${date}`);
    const have = r.status === 200 ? r.body.map(f => f.name.replace('.json', '')) : [];
    missing = Object.keys(ALL).filter(s => !have.includes(s));
  } catch (e) { missing = null; }
  if (missing && !missing.length) return;
  chrome.notifications.create('ar-' + Date.now(), { type: 'basic', iconUrl: 'icon.png', priority: 2, requireInteraction: true,
    title: 'アニメ配信ランキング：今日の記録に欠けがあります',
    message: missing ? `${date} の記録がないサービス：${missing.map(s => ALL[s]).join('・')}` : 'GitHub に届かず、記録を確かめられませんでした' });
}
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener((msg, _, reply) => { if (msg.type === 'run') { run({ dry: msg.dry, force: true }).then(reply); return true; }
  if (msg.type === 'kick') { (async () => { const { token = '' } = await chrome.storage.local.get('token'); const log = [];
    await kickGitHub(token, recordDate().date, true, log); const as = await chrome.alarms.getAll();
    log.push('予約：' + as.map(a => a.name + ' ' + new Date(a.scheduledTime).toLocaleString('ja-JP', { hour: '2-digit', minute: '2-digit' })).sort().join(' / '));
    reply({ log }); })(); return true; } });

const sleep = ms => new Promise(r => setTimeout(r, ms));
function waitLoad(tabId) {
  return new Promise(res => {
    const f = (id, info) => { if (id === tabId && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(f); res(); } };
    chrome.tabs.onUpdated.addListener(f); setTimeout(() => { chrome.tabs.onUpdated.removeListener(f); res(); }, 45000);
  });
}
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

async function gh(token, path, opt = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    ...opt, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', ...(opt.headers || {}) } });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

// GitHub 側の取得（dアニメ・U-NEXT・DMM・Hulu・TVer・ニコニコ）を起こす合図。21:10の回は必ず、やり直しの回は今日の分がまだないときだけ送る
async function kickGitHub(token, date, always, log) {
  try {
    if (!always) { const have = await gh(token, `data/daily/${date}/danime.json`); if (have.status === 200) return; }
    const cur = await gh(token, 'trigger/collect.txt');
    const body = { message: `拡張機能から GitHub 側の取得を起動 ${date}`, content: b64(`拡張機能がこのファイルを書き換えると GitHub 側の取得（collect）が動く\n${new Date().toISOString()}\n`) };
    if (cur.status === 200) body.sha = cur.body.sha;
    const r = await gh(token, 'trigger/collect.txt', { method: 'PUT', body: JSON.stringify(body) });
    log.push(r.status < 300 ? '○ GitHub 側の取得を起動' : `× GitHub 側の取得を起動できない（${r.status} ${r.body.message || ''}）`);
  } catch (e) { log.push('× GitHub 側の取得を起動できない：' + e.message); }
}

let running = false;
async function run({ dry = false, force = false, onlyMissing = false } = {}) {
  if (running) return { log: ['実行中のためスキップ'] };
  running = true;
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);   // 長い処理の途中で止まらないように
  const { token = '', profile = '', done = {} } = await chrome.storage.local.get(['token', 'profile', 'done']);
  const { date, late } = recordDate();
  const log = [`${new Date().toLocaleString('ja-JP')} 開始（${date}分${dry ? '・保存しない試し' : ''}）`];
  if (!profile) log.push('Netflix のプロフィール名が未設定です（設定画面で入れて保存してください）');
  let win;
  try {
    if (token && !dry && !late) await kickGitHub(token, date, false, log);
    const todo = ORDER.filter(s => force || !onlyMissing || !(done[date] || []).includes(s));
    if (!todo.length) { log.push('全サービス取得済み'); return { log }; }
    if (!token && !dry) { log.push('GitHubの鍵が未設定'); return { log }; }
    // 裏のウィンドウでは描画が休まり続きが読み込まれないので、動くあいだだけ手前に出す
    win = await chrome.windows.create({ url: 'about:blank', focused: true, state: 'normal', width: 1280, height: 1000 });
    const tabId = win.tabs[0].id;
    for (const s of todo) {
      try {
        await chrome.windows.update(win.id, { focused: true });
        await chrome.tabs.update(tabId, { url: SERVICES[s].url, active: true }); await waitLoad(tabId); await sleep(1500);
        const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func: SERVICES[s].fn, args: [profile] });
        if (!result || result.error || !result.items?.length) { log.push(`× ${s}：${result?.error || '0件'}`); continue; }
        log.push(`○ ${s}：${result.items.length}件　1位 ${result.items[0]}`);
        if (dry) continue;
        const path = `data/daily/${date}/${s}.json`;
        const cur = await gh(token, path);
        if (cur.status === 200 && late) { log.push(`　${s}：0時を過ぎたので24時前の記録を残す`); continue; }
        const rec = { service: s, date, fetched_at: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16) + '+09:00', via: 'extension',
          items: result.items.map((t, i) => ({ rank: i + 1, title: t })) };
        const put = await gh(token, path, { method: 'PUT', body: JSON.stringify({
          message: `拡張機能で取得 ${s} ${date}`, content: b64(JSON.stringify(rec, null, 1)), ...(cur.status === 200 ? { sha: cur.body.sha } : {}) }) });
        if (put.status === 200 || put.status === 201) { (done[date] = done[date] || []).includes(s) || done[date].push(s); }
        else log.push(`　${s}：GitHubへの保存に失敗（${put.status} ${put.body.message || ''}）`);
      } catch (e) { log.push(`× ${s}：${e.message}`); }
    }
  } finally {
    if (win) chrome.windows.remove(win.id).catch(() => {});
    clearInterval(keep); running = false;
    Object.keys(done).filter(d => d < date).forEach(d => delete done[d]);
    const { history = [] } = await chrome.storage.local.get('history');
    await chrome.storage.local.set({ done, history: [log.join('\n'), ...history].slice(0, 20) });
  }
  return { log };
}
