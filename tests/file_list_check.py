"""無視窗驗證檔案列直接開啟、草稿確認與子選單。"""
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'native'))
from main import DesktopAPI


def run():
    output = ROOT / '.scratch/local/file-list'
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True)
        for native in (False, True):
            context = browser.new_context(viewport={'width': 1280, 'height': 800})
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            if native:
                host = DesktopAPI(Path(folder))
                page.expose_function('hostCall', lambda method, *args: getattr(host, method)(*args))
                page.add_init_script('window.pywebview={api:new Proxy({},{get:(_,method)=>(...args)=>window.hostCall(method,...args)})};')
            page.goto((ROOT / 'desktop.html').as_uri())
            for name, content in [('first.txt', 'first'), ('second.txt', 'second')]:
                page.evaluate('([name,content])=>api("save_file",name,content)', [name, content])
            page.locator('#angel').evaluate('el=>el.click()')
            page.wait_for_function('openingAnimation===null')

            def row(name):
                return page.locator(f'.file-row[data-name="{name}.txt"]')

            def click_file(name):
                row(name).evaluate('el=>el.click()')

            def ready():
                page.wait_for_function('!busy && document.getElementById("modal").hidden')

            assert page.locator('.file-row[title]').count() == 0, '檔案列不應帶瀏覽器提示文字'
            assert page.locator('#fileActions [data-action=open]').count() == 0
            row('first').hover()
            expect(page.locator('#editor')).to_be_hidden()
            assert page.locator('#fileActions button:visible').all_text_contents() == ['Compile', 'Active']
            click_file('first')
            ready()
            expect(page.locator('#editor')).to_be_visible()
            expect(page.locator('#text')).to_have_value('first')
            expect(page.locator('#fileActions')).to_be_hidden()
            page.locator('#text').fill('draft')
            page.evaluate('pendingInvalidation')
            click_file('first')
            ready()
            expect(page.locator('#text')).to_have_value('draft')
            click_file('second')
            expect(page.locator('#dialogMessage')).to_contain_text('尚未儲存')
            page.locator('#dialogButtons button:last-child').evaluate('el=>el.click()')
            ready()
            assert page.evaluate('currentName') == 'first.txt'
            expect(page.locator('#text')).to_have_value('draft')
            click_file('second')
            page.locator('#dialogButtons button:nth-child(2)').evaluate('el=>el.click()')
            ready()
            expect(page.locator('#text')).to_have_value('second')
            page.locator('#text').fill('saved second')
            click_file('first')
            page.locator('#dialogButtons button:first-child').evaluate('el=>el.click()')
            ready()
            expect(page.locator('#text')).to_have_value('first')
            assert page.evaluate('api("read_file","second.txt")') == 'saved second'
            page.locator('#editor [data-command=close]').evaluate('el=>el.click()')
            row('second').focus()
            page.keyboard.press('Enter')
            ready()
            expect(page.locator('#text')).to_have_value('saved second')
            row('first').focus()
            page.keyboard.press('Space')
            ready()
            expect(page.locator('#text')).to_have_value('first')
            row('first').focus()
            expect(row('first')).to_be_focused()
            page.keyboard.press('ArrowRight')
            expect(page.locator('#fileActions button:visible:not(:disabled)').first).to_be_focused()
            page.keyboard.press('Escape')
            expect(page.locator('#fileActions')).to_be_hidden()
            for width, height in [(1280, 800), (390, 600)]:
                page.set_viewport_size({'width': width, 'height': height})
                page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
                row('first').dispatch_event('contextmenu', {'clientX': 80, 'clientY': 150})
                actual=page.locator('#fileActions button:visible').all_text_contents()
                assert actual == ['Delete', 'Compile', 'Active', 'Rename'], (native, width, actual)
                for selector in ['#fileList', '#fileActions']:
                    assert page.locator(selector).evaluate('el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5;}')
                page.screenshot(path=str(output / f'{"native" if native else "browser"}-{width}.png'))
            assert not errors, errors
            context.close()
        browser.close()
    print('PASS: no title tooltip, direct/keyboard open, same-file draft, cancel/discard/save switch, hover/context menus and two layouts; browser + Python bridge, headless only')


if __name__ == '__main__':
    run()
