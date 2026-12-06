import json, asyncio
from playwright.async_api import async_playwright
URLS = [l.split() for l in open('probe/urls.txt') if l.strip()]
async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(locale='ja-JP', timezone_id='Asia/Tokyo', user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36')
        for name, url in URLS:
            pg = await ctx.new_page()
            try:
                await pg.goto(url, timeout=45000, wait_until='domcontentloaded')
                await pg.wait_for_timeout(8000)
                await pg.mouse.wheel(0, 4000); await pg.wait_for_timeout(2000)
                out[name] = {'url': pg.url, 'title': await pg.title(), 'text': (await pg.inner_text('body'))[:2500]}
            except Exception as e:
                out[name] = {'error': str(e)[:300]}
            await pg.close()
        await b.close()
    import os; os.makedirs('probe/out', exist_ok=True)
    json.dump(out, open('probe/out/render.json','w'), ensure_ascii=False, indent=1)
asyncio.run(main())
