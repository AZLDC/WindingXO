"""以既有四芒星識別的SVG重建安裝圖示，僅使用無視窗Edge。"""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]

def run():
    svg=(ROOT/'assets/icons/winding-app.svg').read_text(encoding='utf-8')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True)
        page=browser.new_page()
        for size in [180,192,512]:
            page.set_viewport_size({'width':size,'height':size})
            page.set_content('<style>html,body{margin:0}svg{display:block;width:100vw;height:100vh}</style>'+svg)
            page.screenshot(path=str(ROOT/f'assets/icons/winding-app-{size}.png'))
        browser.close()
    print('Built 180/192/512px install icons from winding-app.svg')

if __name__=='__main__':
    run()
