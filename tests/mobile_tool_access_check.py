from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'

def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True)
        page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,user_agent=UA)
        page.goto((ROOT/'tools/ruler-layout/index.html').as_uri())
        page.wait_for_load_state()
        assert page.locator('.mobile-tool-block').count()==1
        assert page.locator('iframe').count()==0
        page.goto((ROOT/'desktop.html').as_uri())
        page.wait_for_function('typeof angelVisual!=="undefined" && typeof WindingToolAccess!=="undefined"')
        page.locator('#angel').click()
        expect(page.locator('#angelPlayer')).to_be_visible()
        page.once('dialog',lambda dialog:dialog.dismiss())
        with page.expect_event('dialog'):
            page.locator('#openAngelRulerTool').click()
        assert not page.locator('#rulerSettings').evaluate('el=>el.open')
        assert page.locator('#rulerSettingsFrame').get_attribute('src') is None
        browser.close()
    print('PASS: mobile direct tool blocked, no preview loaded, App remains usable and settings entry blocked')

if __name__=='__main__':run()
