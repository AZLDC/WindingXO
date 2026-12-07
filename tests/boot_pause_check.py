"""開機停頓應凍結當前進度，不跳到隨機位置。"""
from datetime import datetime,timedelta,timezone
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]

def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True)
        page=browser.new_page(viewport={'width':1280,'height':800})
        page.clock.install()
        page.goto((ROOT/'Loading.html').as_uri())
        page.wait_for_function('typeof progressPhase!=="undefined" && document.readyState==="complete"')
        page.clock.pause_at(datetime.now(timezone.utc)+timedelta(seconds=10))
        before=page.evaluate('''() => {
            progressPhase=.32;progress();
            return {phase:progressPhase,x:document.getElementById('cells').getBoundingClientRect().x};
        }''')
        page.evaluate('window.dispatchEvent(new Event("winding:boot-finishing"))')
        after=page.evaluate('({phase:progressPhase,x:document.getElementById("cells").getBoundingClientRect().x})')
        assert after==before, {'before':before,'after':after}
        page.clock.run_for(900)
        assert page.evaluate('progressPhase')==before['phase']
        page.clock.run_for(200)
        phase=page.evaluate('progressPhase')
        assert before['phase']<phase<before['phase']+.1, phase
        page.clock.run_for(1000)
        page.wait_for_url('**/login.html')
        browser.close()
    print('PASS: current-frame boot freeze, no teleport/reversal, 1s pause and smooth resume, existing login timing')

if __name__=='__main__':
    run()
