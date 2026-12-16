// Chrome（ログイン済み・日本の回線）で読むサービス用。各ページを開いてから、そのサービスの関数の中身を実行する。
// 戻り値は作品名の配列（順位順）。
const EXTRACT = {
  // Netflix：https://www.netflix.com/browse（使うプロフィールを選んだあと。名前は引数 profile で渡す）の「今日のシリーズTOP10（日本）」
  netflix: async (profile = '') => {
    const clean = s => (s || '').replace(/[​-‍﻿]/g, '').trim();
    const pick = [...document.querySelectorAll('a,button,[role=link]')].find(e => clean(e.innerText) === profile);
    if (pick) { pick.click(); await new Promise(r => setTimeout(r, 6000)); }
    for (let i = 0; i < 6; i++) { window.scrollBy(0, 1500); await new Promise(r => setTimeout(r, 700)); }
    const h = [...document.querySelectorAll('h2')].find(h => /シリーズTOP10/.test(clean(h.innerText)));
    let s = h; for (let i = 0; i < 6 && s; i++) { if (s.querySelectorAll('a[aria-label]').length >= 5) break; s = s.parentElement; }
    const out = []; s.querySelectorAll('a[aria-label]').forEach(a => { const t = clean(a.getAttribute('aria-label')); if (t && !out.includes(t)) out.push(t); });
    return out.slice(0, 10);
  },
  // ABEMA：https://abema.tv/video/genre/ranking の「アニメランキング」
  abema: async () => {
    await new Promise(r => setTimeout(r, 3000));
    const h = [...document.querySelectorAll('body *')].find(e => e.childElementCount === 0 && (e.textContent || '').trim() === 'アニメランキング');
    let s = h; for (let i = 0; i < 8 && s; i++) { if (s.querySelectorAll('a[href*="/video/title/"]').length >= 5) break; s = s.parentElement; }
    return [...s.querySelectorAll('a[href*="/video/title/"]')].map(a => (a.querySelector('img') || {}).alt || a.getAttribute('aria-label') || '').filter(Boolean);
  },
  // DMM TV：https://tv.dmm.com/vod/ranking/?category=15
  dmm: async () => {
    // 見えている分だけ描くので、少しずつスクロールしながら「番号の次の行」を拾う
    window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 3000));
    const m = {};
    const grab = () => { const ls = document.body.innerText.split('\n').map(s => s.trim()).filter(Boolean);
      for (let i = 0; i < ls.length - 1; i++) if (/^\d{1,2}$/.test(ls[i]) && !/^\d+$/.test(ls[i + 1]) && !m[ls[i]]) m[ls[i]] = ls[i + 1]; };
    for (let i = 0; i < 20; i++) { grab(); window.scrollBy(0, 500); await new Promise(r => setTimeout(r, 600)); }
    const out = []; for (let n = 1; n <= 30 && m[n]; n++) out.push(m[n]);
    return out;
  },
  // U-NEXT（予備。普段は GitHub 側で取得）：https://video.unext.jp/browse/feature/CFETANM0002
  unext: async () => {
    window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 1500));
    const m = new Map();
    for (let i = 0; i < 60; i++) {
      document.querySelectorAll('h3').forEach(h => { const t = h.textContent.trim(); if (t && !m.has(t)) m.set(t, h.getBoundingClientRect().top + scrollY); });
      window.scrollBy(0, 600); await new Promise(r => setTimeout(r, 350));
      if (innerHeight + scrollY >= document.body.scrollHeight - 5) break;
    }
    return [...m].sort((a, b) => a[1] - b[1]).map(x => x[0]).slice(0, 30);
  },
};
