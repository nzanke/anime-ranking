// 各サービスのページで実行する読み取り関数（ページの中で動くので、外の変数は使わない）。戻り値は作品名の配列（順位順）。
const SERVICES = {
  netflix: {
    url: 'https://www.netflix.com/browse',
    fn: async (profile) => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const clean = s => (s || '').replace(/[​-‍﻿]/g, '').trim();
      await sleep(4000);
      const pick = [...document.querySelectorAll('a,button,[role=link]')].find(e => clean(e.innerText) === profile);
      if (pick) { pick.click(); await sleep(7000); }
      for (let i = 0; i < 8; i++) { window.scrollBy(0, 1500); await sleep(800); }
      const h = [...document.querySelectorAll('h2')].find(h => /シリーズTOP10/.test(clean(h.innerText)));
      if (!h) return { error: '「今日のシリーズTOP10」が見つからない（ログインやプロフィールを確認）' };
      let s = h; for (let i = 0; i < 6 && s; i++) { if (s.querySelectorAll('a[aria-label]').length >= 5) break; s = s.parentElement; }
      const out = []; s.querySelectorAll('a[aria-label]').forEach(a => { const t = clean(a.getAttribute('aria-label')); if (t && !out.includes(t)) out.push(t); });
      return { items: out.slice(0, 10) };
    }
  },
  abema: {
    url: 'https://abema.tv/video/genre/ranking',
    fn: async () => {
      await new Promise(r => setTimeout(r, 5000));
      const h = [...document.querySelectorAll('body *')].find(e => e.childElementCount === 0 && (e.textContent || '').trim() === 'アニメランキング');
      if (!h) return { error: '「アニメランキング」が見つからない' };
      let s = h; for (let i = 0; i < 8 && s; i++) { if (s.querySelectorAll('a[href*="/video/title/"]').length >= 5) break; s = s.parentElement; }
      return { items: [...s.querySelectorAll('a[href*="/video/title/"]')].map(a => (a.querySelector('img') || {}).alt || a.getAttribute('aria-label') || '').filter(Boolean) };
    }
  },
  dmm: {
    url: 'https://tv.dmm.com/vod/ranking/?category=15',
    fn: async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      await sleep(4000); window.scrollTo(0, 0); await sleep(1000);
      const m = {};
      const grab = () => { const ls = document.body.innerText.split('\n').map(s => s.trim()).filter(Boolean);
        for (let i = 0; i < ls.length - 1; i++) if (/^\d{1,2}$/.test(ls[i]) && !/^\d+$/.test(ls[i + 1]) && !m[ls[i]]) m[ls[i]] = ls[i + 1]; };
      for (let pass = 0; pass < 3 && !m[30]; pass++) {   // 30位まで読めなければスクロールをやり直す
        window.scrollTo(0, 0); await sleep(1500);
        for (let i = 0; i < 25 && !m[30]; i++) { grab(); window.scrollBy(0, 400); await sleep(900); }
        grab();
      }
      const out = []; for (let n = 1; n <= 30 && m[n]; n++) out.push(m[n]);
      return out.length ? { items: out } : { error: '順位が読めない' };
    }
  },
  prime: {
    url: 'https://www.amazon.co.jp/gp/video/tv',
    fn: async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      await sleep(4000);
      const find = () => [...document.querySelectorAll('[data-testid="carousel-title"], h2, h3, span, div')].find(e => e.childElementCount <= 2 && /トップ\s*10|TOP\s*10/i.test(e.textContent) && /日本/.test(e.textContent) && e.textContent.length < 40);
      let h = find(), last = 0, same = 0;
      for (let i = 0; i < 60 && !h && same < 3; i++) {   // 一番下へ→「もっと見る」があれば押す→待つ、を高さが3回続けて変わらなくなるまで
        window.scrollTo(0, document.documentElement.scrollHeight); await sleep(2000);
        const more = [...document.querySelectorAll('button, a')].find(b => /もっと見る|さらに読み込む/.test((b.getAttribute('aria-label') || '') + b.textContent) && b.offsetParent);
        if (more) { more.click(); await sleep(2500); }
        h = find();
        const hh = document.documentElement.scrollHeight; same = hh === last ? same + 1 : 0; last = hh;
      }
      if (!h) {   // 原因を調べるため、見つかった列名と「トップ」を含む短い文字を返す
        const heads = [...document.querySelectorAll('[data-testid="carousel-title"], h2')].map(e => e.textContent.trim()).filter(Boolean);
        const tops = [...document.querySelectorAll('body *')].filter(e => e.childElementCount === 0 && /トップ|TOP|Top/.test(e.textContent) && e.textContent.length < 40).map(e => e.tagName + ':' + e.textContent.trim());
        const imgs = [...document.querySelectorAll('img[alt]')].map(i => i.alt).filter(a => /トップ|TOP|Top/.test(a));
        return { error: `列が見つからない\nURL：${location.href}\nログイン：${/サインイン|ログイン/.test(document.body.innerText.slice(0, 3000)) ? 'していない可能性' : 'している様子'}\n列名(${heads.length})：${heads.join(' / ')}\n「トップ」を含む文字：${[...new Set(tops)].slice(0, 15).join(' / ')}\n画像：${imgs.slice(0, 5).join(' / ')}` };
      }
      h.scrollIntoView(); await sleep(2000);
      let c = h; for (let i = 0; i < 8 && c; i++) { if (c.querySelectorAll('a[aria-label], img[alt]').length >= 5) break; c = c.parentElement; }
      const out = [];
      c.querySelectorAll('[data-testid="card"], li, article').forEach(card => {
        const a = card.querySelector('a[aria-label]'), img = card.querySelector('img[alt]');
        const t = ((a && a.getAttribute('aria-label')) || (img && img.alt) || '').trim();
        if (t && !out.includes(t)) out.push(t);
      });
      if (!out.length) c.querySelectorAll('a[aria-label]').forEach(a => { const t = a.getAttribute('aria-label').trim(); if (t && !out.includes(t)) out.push(t); });
      return out.length ? { items: out.slice(0, 10), head: h.textContent.trim() } : { error: 'トップ10の列は見つかったが作品名が読めない' };
    }
  }
};
