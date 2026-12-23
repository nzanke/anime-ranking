// アニメ配信デイリーランキング
let D = null;                 // data.json
let chart = null;
const ORDER = ['prime', 'netflix', 'unext', 'tver', 'hulu', 'abema', 'dmm', 'danime', 'nico'];
const COLORS = ['#1f77b4', '#d62728', '#2ca02c', '#9467bd', '#ff7f0e', '#17becf', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22'];
const MAXPT = 20;             // 総合点：1位=20点、20位=1点（21位以下は0点）
const WEIGHT = { prime: 2, netflix: 2, unext: 2, tver: 2 };   // 視聴者数が段違いのサービスは2倍
const st = { date: null, svcs: null, picks: [], metric: 'total', span: '30' };
try { Object.assign(st, JSON.parse(localStorage.getItem('ar-state') || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem('ar-state', JSON.stringify({ svcs: st.svcs, picks: st.picks, metric: st.metric, span: st.span })); } catch (e) {} };
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const name = k => D.works[k] || k;
const sname = k => (D.short || {})[k] || name(k);   // 略称があれば略称
const svcs = () => ORDER.filter(s => D.services[s]);
const md = d => { const [, m, dd] = d.split('-'); return `${+m}/${+dd}`; };

fetch('data.json?' + Date.now()).then(r => r.json()).then(d => {
  D = d;
  if (!st.svcs) st.svcs = svcs();
  st.picks = (st.picks || []).filter(k => D.works[k]);
  st.date = D.dates[D.dates.length - 1];
  about();
  const info = $('#info'); $('#infoBtn').onclick = e => { e.stopPropagation(); info.classList.toggle('open'); $('#infoBtn').setAttribute('aria-expanded', info.classList.contains('open')); };
  document.addEventListener('click', e => { if (!info.contains(e.target)) info.classList.remove('open'); });
  window.addEventListener('hashchange', route); route();
}).catch(() => { $('#main').innerHTML = '<p class="empty">データがまだありません。</p>'; });

function route() {
  const [v, arg] = (location.hash || '#grid').slice(1).split('=');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  if (chart) { chart.destroy(); chart = null; }
  if (v === 'w' && arg && D.works[decodeURIComponent(arg)]) { work(decodeURIComponent(arg)); window.scrollTo(0, 0); return; }
  if (v === 'week') { st.mode = 'week'; if (!st.week) st.week = mondayOf(D.dates[D.dates.length - 1]); return grid(); }
  if (v !== 'trend') st.mode = 'day';
  ({ grid, trend }[v] || grid)();   // 旧「サービス別」「総合順位」は一覧に統合
}

// ある日・あるサービスでの順位（なければ null）
function rankOf(date, svc, k) { const l = (D.lists[date] || {})[svc]; if (!l) return null; const i = k == null ? -1 : l.indexOf(k); return i < 0 ? null : i + 1; }
function prevDate(date) { const i = D.dates.indexOf(date); return i > 0 ? D.dates[i - 1] : null; }

function dateBar(onchange, extra = '') {
  const opts = D.dates.slice().reverse().map(d => `<option ${d === st.date ? 'selected' : ''} value="${d}">${d}</option>`).join('');
  setTimeout(() => {
    $('#dsel').onchange = e => { st.date = e.target.value; onchange(); };
    $('#dprev').onclick = () => { const p = prevDate(st.date); if (p) { st.date = p; onchange(); } };
    $('#dnext').onclick = () => { const i = D.dates.indexOf(st.date); if (i < D.dates.length - 1) { st.date = D.dates[i + 1]; onchange(); } };
  });
  const [y, m, d] = st.date.split('-'); const w = '日月火水木金土'[new Date(st.date + 'T00:00:00+09:00').getDay()];
  // 日付の見出しそのものを、日付を選ぶボタンにする（見た目は見出し、押すと一覧が開く）
  return `<div class="dbar"><label class="dday dpick"><span>${y}</span>${+m}月${+d}日<small>（${w}）</small><em>▾</em><select id="dsel" aria-label="日付を選ぶ">${opts}</select></label><div class="dctl"><button id="dprev" aria-label="前日">‹</button><button id="dnext" aria-label="翌日">›</button>${extra}</div></div>`;
}
function delta(date, svc, k, r) {
  const p = prevDate(date); if (!p || !(D.lists[p] || {})[svc]) return '<span class="d"></span>';
  const pr = rankOf(p, svc, k);
  if (pr == null) return '<span class="d new">NEW</span>';
  if (pr === r) return '<span class="d">→</span>';
  return pr > r ? `<span class="d up">↑${pr - r}</span>` : `<span class="d down">↓${r - pr}</span>`;
}
function bindTitles() { document.querySelectorAll('[data-k]').forEach(e => e.onclick = () => { location.hash = '#w=' + encodeURIComponent(e.dataset.k); }); }

// ── サービス別 ──
function today() {
  const day = D.lists[st.date] || {};
  const chips = svcs().map(s => `<span class="chip ${st.svcs.includes(s) ? 'on' : ''}" data-s="${s}">${D.services[s]}</span>`).join('');
  const cards = st.svcs.filter(s => svcs().includes(s)).map(s => {
    const l = day[s];
    const body = l ? l.map((k, i) => k == null ? '' : `<li><span class="n">${i + 1}</span><span class="t" data-k="${esc(k)}">${esc(name(k))}</span>${delta(st.date, s, k, i + 1)}</li>`).join('')
      : '<li><span class="t muted">この日のデータはありません</span></li>';
    return `<div class="card"><h3>${D.services[s]}<small>${l ? l.filter(Boolean).length + '作品' : ''}</small></h3><ol class="rk">${body}</ol></div>`;
  }).join('');
  $('#main').innerHTML = dateBar(today) + `<div class="chips">${chips}</div><div class="grid">${cards}</div>
    <p class="muted">作品名を押すと、その作品の順位の推移を見られます。矢印は前日との比較です。</p>`;
  document.querySelectorAll('.chip').forEach(c => c.onclick = () => {
    const s = c.dataset.s; st.svcs = st.svcs.includes(s) ? st.svcs.filter(x => x !== s) : svcs().filter(x => x === s || st.svcs.includes(x));
    save(); today();
  });
  bindTitles();
}

// ── 一覧（作品×サービスの表） ──
const DOMAIN = { danime: 'animestore.docomo.ne.jp', unext: 'video.unext.jp', netflix: 'www.netflix.com', prime: 'www.primevideo.com',
  dmm: 'tv.dmm.com', abema: 'abema.tv', hulu: 'www.hulu.jp', tver: 'tver.jp', nico: 'www.nicovideo.jp' };
const logo = s => `<img class="logo" alt="${D.services[s]}" src="https://www.google.com/s2/favicons?sz=64&domain_url=https://${DOMAIN[s]}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${SHORT[s][0]}',style:'--c:${SHORT[s][1]}'}))">`;
const SHORT = { danime: ['dアニメ', '#e4573d'], unext: ['U-NEXT', '#222'], netflix: ['Netflix', '#e50914'], prime: ['Prime', '#1a98ff'],
  dmm: ['DMM', '#3d6fd9'], abema: ['ABEMA', '#3a3a3a'], hulu: ['Hulu', '#0f9d58'], tver: ['TVer', '#1a6cd8'], nico: ['ニコニコ', '#555'] };
function grid() {
  if (st.mode === 'week') return weekly();
  const day = D.lists[st.date] || {};
  const cols = svcs().filter(s => day[s]);
  let rows = totalOf(st.date);
  if (st.sort && cols.includes(st.sort)) rows = rows.filter(([k]) => rankOf(st.date, st.sort, k)).sort((a, b) => rankOf(st.date, st.sort, a[0]) - rankOf(st.date, st.sort, b[0]));
  const head = cols.map(s => `<th class="sv-h ${st.sort === s ? 'on' : ''}" data-sort="${s}" title="${D.services[s]}で並べる">${logo(s)}</th>`).join('');
  const maxP = rows.length ? Math.max(...rows.map(r => r[1])) : 1;
  const pdate = prevDate(st.date), pT = pdate && D.lists[pdate] ? totalOf(pdate) : null;
  const chg = (k, i) => { if (st.sort || !pT) return ''; const j = pT.findIndex(x => x[0] === k); if (j < 0) return '<small class="ch new">NEW</small>';
    const d = j - i; return d > 0 ? `<small class="ch up">↑${d}</small>` : d < 0 ? `<small class="ch down">↓${-d}</small>` : ''; };
  const medal = i => st.sort || i > 2 ? `${st.sort ? '' : i + 1}` : `<b class="md md${i + 1}">${i + 1}</b>`;
  const body = rows.map(([k, p], i) => `<tr${i >= 10 ? ' class="one"' : ''}><td class="g-n">${medal(i)}</td><td class="g-t" data-k="${esc(k)}" title="${esc(name(k))}">${i < 10 && (D.covers || {})[k] ? (D.covers[k] ? `<div class="bnw"><img class="cv wide" loading="lazy" alt="" src="${D.covers[k]}"><span>${esc(sname(k))}</span></div>` : `<span>${esc(sname(k))}</span>`) : `<span>${esc(sname(k))}</span>`}</td>` +
    cols.map(s => { const r = rankOf(st.date, s, k); return `<td class="g-r">${r ? `<i class="${r <= 3 ? 'r' + r : ''}">${r}</i>` : ''}</td>`; }).join('') + `<td class="g-p"><span>${Math.round(p)}</span></td></tr>`).join('');
  // きょうの動き（表だけでは読み取りにくいこと）
  const pd = prevDate(st.date), prevT = pd && D.lists[pd] ? totalOf(pd) : null;
  const prevRank = k => { if (!prevT) return null; const i = prevT.findIndex(x => x[0] === k); return i < 0 ? null : i + 1; };
  const tr = totalOf(st.date);
  const seenBefore = new Set(); D.dates.filter(d => d < st.date).forEach(d => Object.values(D.lists[d]).forEach(l => l.forEach(k => k && seenBefore.add(k))));
  const rise = prevT ? tr.map(([k], i) => [k, prevRank(k) == null ? null : prevRank(k) - (i + 1)]).filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3) : [];
  const fresh = D.dates[0] < st.date ? tr.filter(([k]) => !seenBefore.has(k)).slice(0, 3) : [];
  const pill = (k, sub) => `<span class="mv-i" data-k="${esc(k)}" title="${esc(name(k))}">${esc(sname(k))}<em>${sub}</em></span>`;
  const blocks = [
    fresh.length && `<div class="mv"><b class="mv-h new">初登場</b>${fresh.map(([k]) => pill(k, '総合' + (tr.findIndex(x => x[0] === k) + 1) + '位')).join('')}</div>`,
  ].filter(Boolean);
  const kpi = blocks.length ? `<div class="moves">${blocks.join('')}</div>` : '';
  $('#main').innerHTML = dateBar(grid, modeBar()) + kpi + `<div class="gwrap"><table class="g"><thead><tr><th class="g-n"><span class="zen">順位</span><span class="han">#</span></th><th class="g-t">${md(st.date)}付　作品</th>${head}<th class="g-p sv-h ${st.sort ? '' : 'on'}" data-sort="">PT</th></tr></thead><tbody>${body || ''}</tbody></table></div>
    <p class="note">数字は各サービスでの順位（1〜3位は色付き）。合計Ptは各サービスで1位＝${MAXPT}点〜${MAXPT}位＝1点の合計です（${MAXPT + 1}位以下は0点）（Prime Video・Netflix・U-NEXT・TVer は視聴者数が多いため2倍）。Netflix と Prime Video はアニメ以外も含むランキングなので、アニメだけを元の順位のまま載せています。列の見出しを押すとそのサービスの順位で並べ替え、作品名を押すと推移を見られます。</p>`;
  document.querySelectorAll('[data-sort]').forEach(h => h.onclick = () => { st.sort = h.dataset.sort || null; grid(); });
  bindTitles();
}

// ── デイリー／週間の切り替え ──
function modeBar() {   // デイリー／週間の切り替えと「表示方法」ボタン
  setTimeout(() => {
    const vb = $('#vbtn'), vp = $('#vpanel');
    vb.onclick = e => { e.stopPropagation(); vp.hidden = !vp.hidden; vb.setAttribute('aria-expanded', !vp.hidden); };
    vp.onclick = e => e.stopPropagation();
    $('#ibtn').onclick = () => { view.img = !view.img; saveView(); };
    $('#wbtn').onclick = () => { view.wrap = !view.wrap; saveView(); };
  });
  const opt = (id, on, t) => `<button id="${id}" class="vopt${on ? ' act' : ''}" aria-pressed="${on}">${t}</button>`;
  return `<div class="vwrap"><button id="vbtn" class="pbtn${!view.img || view.wrap ? ' act' : ''}" aria-haspopup="true" aria-expanded="false">表示方法</button>
    <div id="vpanel" class="vpanel" hidden>${opt('ibtn', view.img, '画像表示')}${opt('wbtn', view.wrap, 'タイトル全表示')}</div></div>`;
}
// 表示方法（画像・タイトルの折り返し）。ブラウザーに覚えさせる
const view = { img: !matchMedia('(max-width:520px)').matches, wrap: false };   // スマホは画像オフが初期値
try { const v = JSON.parse(localStorage.getItem('ar-view') || '{}'); if ('img' in v) view.img = v.img; if ('wrap' in v) view.wrap = v.wrap; } catch (e) {}
function applyView() { document.body.classList.toggle('noimg', !view.img); document.body.classList.toggle('wrapt', view.wrap); }
function saveView() {
  try { localStorage.setItem('ar-view', JSON.stringify(view)); } catch (e) {}
  applyView();
  for (const [id, on] of [['ibtn', view.img], ['wbtn', view.wrap]]) { const b = $('#' + id); if (b) { b.classList.toggle('act', on); b.setAttribute('aria-pressed', on); } }
  const vb = $('#vbtn'); if (vb) vb.classList.toggle('act', !view.img || view.wrap);
}
applyView();
document.addEventListener('click', () => { const vp = $('#vpanel'); if (vp) vp.hidden = true; });
const ymd = dt => dt.toISOString().slice(0, 10);
const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return ymd(t); };
const mondayOf = d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return addDays(d, -((w + 6) % 7)); };

// ── 週間ランキング（横軸は曜日） ──
function weekly() {
  if (!st.week) st.week = mondayOf(D.dates[D.dates.length - 1]);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(st.week, i));
  const have = days.filter(d => D.lists[d]);
  const sv = st.wsvc && st.wsvc !== 'total' && D.services[st.wsvc] ? st.wsvc : 'total';
  // 各日の順位と、週の点数
  const rankOn = {}, score = {};
  for (const d of have) {
    if (sv === 'total') {
      totalOf(d).forEach(([k, p], i) => { (rankOn[k] = rankOn[k] || {})[d] = i + 1; score[k] = (score[k] || 0) + p; });
    } else {
      ((D.lists[d] || {})[sv] || []).forEach((k, i) => { if (!k) return; (rankOn[k] = rankOn[k] || {})[d] = i + 1; if (i < MAXPT) score[k] = (score[k] || 0) + (MAXPT - i); });
    }
  }
  const rows = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const maxP = rows.length ? rows[0][1] : 1;
  const first = D.dates[0] ? mondayOf(D.dates[0]) : st.week, last = mondayOf(D.dates[D.dates.length - 1]);
  const [, m1, d1] = days[0].split('-'), [, m2, d2] = days[6].split('-');
  const chips = [['total', '総合']].concat(svcs().map(s => [s, D.services[s]])).map(([v, t]) =>
    `<button class="wchip ${sv === v ? 'on' : ''}" data-ws="${v}" title="${t}">${v === 'total' ? '総合' : logo(v)}</button>`).join('');
  const head = days.map((d, i) => `<th class="dh ${D.lists[d] ? '' : 'nodata'}">${'月火水木金土日'[i]}<small>${+d.split('-')[1]}/${+d.split('-')[2]}</small></th>`).join('');
  const medal = i => i > 2 ? `${i + 1}` : `<b class="md md${i + 1}">${i + 1}</b>`;
  const body = rows.map(([k, p], i) => `<tr${i >= 10 ? ' class="one"' : ''}><td class="g-n">${medal(i)}</td><td class="g-t" data-k="${esc(k)}" title="${esc(name(k))}">${i < 10 && (D.covers || {})[k] ? `<div class="bnw"><img class="cv wide" loading="lazy" alt="" src="${D.covers[k]}"><span>${esc(sname(k))}</span></div>` : `<span>${esc(sname(k))}</span>`}</td>` +
    days.map(d => { const r = (rankOn[k] || {})[d]; return `<td class="g-r">${r ? `<i class="${r <= 3 ? 'r' + r : ''}">${r}</i>` : ''}</td>`; }).join('') +
    `<td class="g-p"><span>${Math.round(p)}</span></td></tr>`).join('');
  const weeks = []; for (let w = last; w >= first; w = addDays(w, -7)) weeks.push(w);
  const wopts = weeks.map(w => { const e = addDays(w, 6); return `<option value="${w}" ${w === st.week ? 'selected' : ''}>${+w.split('-')[1]}/${+w.split('-')[2]}〜${+e.split('-')[1]}/${+e.split('-')[2]}</option>`; }).join('');
  $('#main').innerHTML = `<div class="dbar wkbar"><label class="dday dpick"><span>週間</span>${+m1}月${+d1}日〜${+m2}月${+d2}日<em>▾</em><select id="wsel" aria-label="週を選ぶ">${wopts}</select></label>
    <div class="dctl"><button id="wprev" aria-label="前の週" ${st.week <= first ? 'disabled' : ''}>‹</button><button id="wnext" aria-label="次の週" ${st.week >= last ? 'disabled' : ''}>›</button>${modeBar()}</div></div>
    <div class="wchips">${chips}</div>
    <div class="gwrap"><table class="g wk"><thead><tr><th class="g-n"><span class="zen">順位</span><span class="han">#</span></th><th class="g-t">${sv === 'total' ? '総合' : D.services[sv]}　作品</th>${head}<th class="g-p">PT</th></tr></thead><tbody>${body || ''}</tbody></table></div>
    <p class="note">${sv === 'total' ? '各日の総合順位を並べています。週間Ptは各日の合計Ptを足したものです。Netflix と Prime Video はアニメ以外も含むランキングなので、アニメだけを元の順位のまま数えています。' : `${D.services[sv]}での各日の順位を並べています。週間Ptは、各日の順位を1位＝${MAXPT}点〜${MAXPT}位＝1点にして足したものです。`}データのない日は、その日の欄が空いています（${have.length}日分）。作品名を押すと個別ページを見られます。</p>`;
  document.querySelectorAll('[data-ws]').forEach(b => b.onclick = () => { st.wsvc = b.dataset.ws; weekly(); });
  $('#wsel').onchange = e => { st.week = e.target.value; weekly(); };
  $('#wprev').onclick = () => { st.week = addDays(st.week, -7); weekly(); };
  $('#wnext').onclick = () => { st.week = addDays(st.week, 7); weekly(); };
  bindTitles();
}

// ── 作品の個別ページ（直近7日の各サービスの順位） ──
function work(k) {
  const days = D.dates.slice(-7).reverse();
  const cols = svcs().filter(s => days.some(d => (D.lists[d] || {})[s]));
  const head = cols.map(s => `<th class="sv-h" title="${D.services[s]}">${logo(s)}</th>`).join('');
  const body = days.map(d => {
    const t = totalOf(d), i = t.findIndex(x => x[0] === k);
    const [y, m, dd] = d.split('-'); const w = '日月火水木金土'[new Date(d + 'T00:00:00+09:00').getDay()];
    return `<tr><td class="w-d">${+m}/${+dd}<small>（${w}）</small></td>` + cols.map(s => { const r = rankOf(d, s, k);
      return `<td class="g-r">${r ? `<i class="${r <= 3 ? 'r' + r : ''}">${r}</i>` : ((D.lists[d] || {})[s] ? '<span class="w-out">–</span>' : '')}</td>`; }).join('') +
      `<td class="w-t">${i < 0 ? '<span class="w-out">圏外</span>' : i < 3 ? `<b class="md md${i + 1}">${i + 1}</b>` : i + 1}</td><td class="g-p">${i < 0 ? '' : Math.round(t[i][1])}</td></tr>`;
  }).join('');
  const img = (D.covers || {})[k];
  const short = (D.short || {})[k];
  $('#main').innerHTML = `<a class="w-back" href="#grid">‹ 一覧に戻る</a>
    <div class="w-hero">${img ? `<img src="${img}" alt="">` : ''}<div class="w-name"><h2>${esc(name(k))}</h2>${short ? `<span>略称：${esc(short)}</span>` : ''}</div></div>
    <div class="gwrap"><table class="g w-tbl"><thead><tr><th class="w-d">日付</th>${head}<th class="w-t">総合</th><th class="g-p">PT</th></tr></thead><tbody>${body}</tbody></table></div>
    <p class="note">直近7日の各サービスでの順位です。「–」はその日のランキングに入っていないこと、空欄はその日のデータがないことを表します。</p>
    <button class="w-trend" id="wtrend">推移グラフで見る ›</button>`;
  $('#wtrend').onclick = () => { addPick(k); location.hash = '#trend'; };
}

// ── 総合順位 ──
function totalOf(date) {
  const day = D.lists[date] || {}, pts = {};
  for (const s in day) day[s].forEach((k, i) => { if (k != null && i < MAXPT) pts[k] = (pts[k] || 0) + (MAXPT - i) * (WEIGHT[s] || 1); });
  return Object.entries(pts).sort((a, b) => b[1] - a[1]);
}
function total() {
  const day = D.lists[st.date] || {};
  const rows = totalOf(st.date).slice(0, 50).map(([k, p], i) => {
    const where = svcs().filter(s => day[s]).map(s => { const r = rankOf(st.date, s, k); return r ? `${D.services[s]} ${r}位` : null; }).filter(Boolean).join('・');
    return `<li><span class="n">${i + 1}</span><span class="t" data-k="${esc(k)}">${esc(name(k))}<span class="sv">${where}</span></span><span class="pt">${Math.round(p)}点</span></li>`;
  }).join('');
  const n = Object.keys(day).length;
  $('#main').innerHTML = dateBar(total) + `<p class="muted">この日にデータのあるサービス：${n}／${svcs().length}。各サービスで1位＝${MAXPT}点、${MAXPT}位＝1点（Prime Video・Netflix・U-NEXT は2倍）として合計しています（Netflixは10位まで、ABEMAは12位までしか出ないため、そのぶん点が入りにくくなります）。</p>
    <div class="card"><ol class="rk">${rows || '<li class="muted">データがありません</li>'}</ol></div>`;
  bindTitles();
}
function totalRank(date, k) { const t = totalOf(date); const i = t.findIndex(x => x[0] === k); return i < 0 ? null : i + 1; }

// ── 推移・比較 ──
function addPick(k) { if (!st.picks.includes(k)) st.picks.push(k); if (st.picks.length > 10) st.picks.shift(); save(); }
function trend() {
  const mopts = [['total', '総合順位'], ['all', '全サービス（1作品ずつ）'], ...svcs().map(s => [s, D.services[s]])]
    .map(([v, t]) => `<option value="${v}" ${st.metric === v ? 'selected' : ''}>${t}</option>`).join('');
  const sopts = [['7', '7日'], ['30', '30日'], ['90', '90日'], ['all', '全期間']].map(([v, t]) => `<option value="${v}" ${st.span === v ? 'selected' : ''}>${t}</option>`).join('');
  $('#main').innerHTML = `<div class="bar"><div class="search"><input id="q" placeholder="作品名で探して追加（複数可）" autocomplete="off"><div class="sugg" id="sugg"></div></div>
    <select id="metric">${mopts}</select><select id="span">${sopts}</select></div>
    <div class="sel" id="sel"></div><div class="chart"><canvas id="cv"></canvas></div><div class="latest" id="latest"></div>`;
  const q = $('#q'), sg = $('#sugg');
  q.oninput = () => {
    const v = q.value.trim().toLowerCase(); if (!v) { sg.style.display = 'none'; return; }
    const hits = Object.keys(D.works).filter(k => name(k).toLowerCase().includes(v) || sname(k).toLowerCase().includes(v) || k.includes(v)).slice(0, 30);
    sg.innerHTML = hits.map(k => `<div data-k="${esc(k)}">${esc(name(k))}</div>`).join('') || '<div class="muted">見つかりません</div>';
    sg.style.display = 'block';
    sg.querySelectorAll('[data-k]').forEach(e => e.onclick = () => { addPick(e.dataset.k); q.value = ''; sg.style.display = 'none'; draw(); });
  };
  $('#metric').onchange = e => { st.metric = e.target.value; save(); draw(); };
  $('#span').onchange = e => { st.span = e.target.value; save(); draw(); };
  if (!st.picks.length) totalOf(D.dates[D.dates.length - 1]).slice(0, 3).forEach(([k]) => addPick(k));
  draw();
}
let chartLoading = null;
function needChart() {   // グラフ部品（約70KB）は推移・比較を開いたときだけ読む
  if (window.Chart) return Promise.resolve();
  return chartLoading || (chartLoading = new Promise((ok, ng) => { const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js'; sc.onload = ok; sc.onerror = ng; document.head.appendChild(sc); }));
}
async function draw() {
  await needChart();
  if (!document.getElementById('cv')) return;   // 読み込み中に別のタブへ移ったとき
  const allMode = st.metric === 'all';
  if (allMode && st.picks.length > 1) st.picks = st.picks.slice(-1);
  $('#sel').innerHTML = st.picks.map((k, i) => `<span><b style="background:${allMode ? 'var(--muted)' : COLORS[i % 10]}"></b>${esc(name(k))}<i data-x="${esc(k)}">×</i></span>`).join('')
    || '<span class="muted" style="border:0">作品を追加してください</span>';
  document.querySelectorAll('[data-x]').forEach(e => e.onclick = () => { st.picks = st.picks.filter(k => k !== e.dataset.x); save(); draw(); });
  const dates = st.span === 'all' ? D.dates : D.dates.slice(-(+st.span));
  let sets;
  if (allMode) {
    const k = st.picks[0];
    sets = k ? [{ label: '総合', data: dates.map(d => totalRank(d, k)) }, ...svcs().map(s => ({ label: D.services[s], data: dates.map(d => rankOf(d, s, k)) }))] : [];
    sets = sets.filter(s => s.data.some(v => v != null));
  } else {
    sets = st.picks.map(k => ({ label: name(k), data: dates.map(d => st.metric === 'total' ? totalRank(d, k) : rankOf(d, st.metric, k)) }));
  }
  sets.forEach((s, i) => Object.assign(s, { borderColor: COLORS[i % 10], backgroundColor: COLORS[i % 10], spanGaps: false, tension: 0, pointRadius: dates.length > 60 ? 0 : 3, borderWidth: 2 }));
  const fg = getComputedStyle(document.body).color;
  if (chart) chart.destroy();
  chart = new Chart($('#cv'), {
    type: 'line', data: { labels: dates.map(md), datasets: sets },
    options: {
      maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      scales: { y: { reverse: true, min: 1, suggestedMax: 30, ticks: { stepSize: 5, color: fg, callback: v => v + '位' }, grid: { color: 'rgba(128,128,128,.15)' } },
                x: { ticks: { color: fg, maxRotation: 0, autoSkipPadding: 10 }, grid: { display: false } } },
      plugins: { legend: { labels: { color: fg, boxWidth: 12, font: { family: 'BIZ UDPGothic' } }, position: 'bottom' },
                 tooltip: { callbacks: { label: c => `${c.dataset.label}：${c.parsed.y}位` } } }
    }
  });
  // 最新日の各サービスでの順位（作品ごとに一覧）
  const last = D.dates[D.dates.length - 1];
  $('#latest').innerHTML = `<p class="muted">${last} の順位（ランキング外のサービスは省略）</p>` + st.picks.map(k => {
    const t = totalRank(last, k);
    const items = svcs().map(s => { const r = rankOf(last, s, k); return r ? `<li>${D.services[s]} ${r}位</li>` : ''; }).join('');
    return `<h3>${esc(name(k))}${t ? `（総合 ${t}位）` : ''}</h3><ul>${items || '<li class="muted">ランキング外</li>'}</ul>`;
  }).join('');
}

// ── このサイトについて ──
function about() {   // 右上の「このサイトについて」の小窓の中身
  const src = { danime: 'https://animestore.docomo.ne.jp/animestore/CR/CR00000014?ranking_type=views&period=daily', unext: 'https://video.unext.jp/browse/feature/CFETANM0002',
    netflix: 'https://www.netflix.com/browse', prime: 'https://www.amazon.co.jp/gp/video/tv', dmm: 'https://tv.dmm.com/vod/ranking/?category=15', abema: 'https://abema.tv/video/genre/ranking',
    hulu: 'https://www.hulu.jp/Ranking/89492?period=daily', tver: 'https://tver.jp/rankings/episode/anime', nico: 'https://anime.nicovideo.jp/ranking/view-daily.html' };
  $('#infoPop').innerHTML = `<h2>取得元</h2><ul>${svcs().map(s => `<li><a href="${src[s]}" target="_blank" rel="noopener">${D.services[s]}</a></li>`).join('')}</ul>
  <h2>決まりごと</h2><ul class="muted">
  <li>毎日21時台の順位を、その日の記録にしています（遅れて0時を過ぎた取得は使いません）。</li>
  <li>合計Ptは各サービスで1位＝20点〜20位＝1点（21位以下は対象外）の合計です。Prime Video・Netflix・U-NEXT・TVer は視聴者数が多いため2倍にしています。</li>
  <li>同じ作品の別シーズン・別表記（「第3期」「Season 2」「【規制解除版】」など）は1つの作品にまとめ、そのサービスで一番上の順位を残しています。</li>
  <li>Netflix と Prime Video はアニメ以外も含むランキングなので、ほかのアニメ配信ランキングに出た作品だけを残し、元の順位のまま載せています。</li>
  <li>TVer は話数ごとのランキングなので、作品ごとに最初に出た順位を使っています。</li>
  <li>記録：${D.dates[0]} 〜 ${D.dates[D.dates.length - 1]}（${D.dates.length}日分・${Object.keys(D.works).length}作品）</li></ul>`;
}
