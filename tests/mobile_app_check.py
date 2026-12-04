"""跨框架長按、PWA關機分支及觸控游標；無視窗替身不等於實機瀏覽器列測試。"""
import json
from datetime import datetime,timedelta,timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
MOBILE_UA='Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'


def run():
    manifest=json.loads((ROOT/'manifest.webmanifest').read_text(encoding='utf-8'))
    assert manifest['display']=='fullscreen' and manifest['start_url']=='./index.html'
    assert manifest['scope']=='./' and {item['sizes'] for item in manifest['icons']}=={'192x192','512x512'}
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True)
        page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,user_agent=MOBILE_UA)
        page.add_init_script('''
            Object.defineProperty(navigator,'userActivation',{value:{isActive:true}});
            Element.prototype.requestFullscreen=function(){window.fullscreenAttempts=(window.fullscreenAttempts||0)+1;return Promise.reject(Error('probe blocked'));};
            Object.defineProperty(document,'fullscreenEnabled',{get:()=>true});
        ''')
        page.clock.install()
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto((ROOT/'index.html').as_uri())
        page.locator('#appFrame').evaluate("el=>el.src='login.html'")
        frame=page.locator('#appFrame').element_handle().content_frame()
        frame.wait_for_selector('#password')
        frame.wait_for_function('typeof window.WindingMobile!=="undefined"')
        page.clock.pause_at(datetime.now(timezone.utc)+timedelta(seconds=10))
        assert page.locator('link[rel=manifest]').count()==1

        def checks():
            return page.evaluate('Number(document.documentElement.dataset.barChecks||0)')

        def touch(kind,x,y,identity=17,primary=True):
            frame.dispatch_event('body',kind,{'pointerId':identity,'pointerType':'touch','isPrimary':primary,'button':0,'buttons':1 if kind!='pointerup' else 0,'clientX':x,'clientY':y})

        page.mouse.move(30,30)
        page.mouse.down()
        page.clock.fast_forward(4000)
        page.mouse.up()
        assert checks()==0, '滑鼠長按不觸發網址列操作'
        touch('pointerdown',30,30)
        page.clock.fast_forward(2999)
        assert checks()==0
        page.clock.fast_forward(1)
        page.wait_for_function('document.documentElement.dataset.barChecks==="1"')
        assert page.evaluate('fullscreenAttempts')==1
        page.wait_for_function('document.documentElement.dataset.barResult==="scroll-attempt"')
        page.clock.fast_forward(7000)
        assert checks()==1, '保持不動不可重複觸發'
        touch('pointerup',30,30)
        touch('pointerdown',30,30)
        page.clock.fast_forward(1500)
        touch('pointerup',30,30)
        page.clock.fast_forward(2000)
        assert checks()==1, '提早放開須取消'
        touch('pointerdown',30,30)
        page.clock.fast_forward(2000)
        touch('pointermove',65,30)
        page.clock.fast_forward(2000)
        assert checks()==1, '移動後應重新計時'
        page.clock.fast_forward(1000)
        page.wait_for_function('document.documentElement.dataset.barChecks==="2"')
        touch('pointerup',65,30)
        page.evaluate("window.postMessage({channel:'winding-mobile',action:'hide-bars'},'*')")
        page.clock.fast_forward(100)
        assert checks()==2, '未驗證訊息不得觸發'
        touch('pointerdown',80,90)
        expect(page.locator('.winding-touch-cursor')).to_have_attribute('data-visible','true')
        touch('pointerup',80,90)
        page.clock.fast_forward(2999)
        expect(page.locator('.winding-touch-cursor')).to_have_attribute('data-visible','true')
        page.clock.fast_forward(1)
        expect(page.locator('.winding-touch-cursor')).to_have_attribute('data-visible','false')
        before=page.locator('.winding-touch-cursor').evaluate('el=>getComputedStyle(el).transform')
        touch('pointerdown',200,300)
        expect(page.locator('.winding-touch-cursor')).to_have_attribute('data-visible','true')
        transform=page.locator('.winding-touch-cursor').evaluate('el=>({value:el.style.transform,duration:getComputedStyle(el).transitionDuration})')
        assert transform['duration']=='0.18s' and transform['value']!='none'
        assert before!=transform['value'], '再次觸控從前位置平滑前往新觸點'
        target=page.locator('.winding-touch-cursor').evaluate('el=>{const m=new DOMMatrix(el.style.transform);return [m.m41,m.m42];}')
        hotspot=page.evaluate('windingCursorFrames.states.arrow.hotspot')
        assert target==[200-hotspot[0],300-hotspot[1]]
        page.clock.fast_forward(3000)
        page.wait_for_function('document.documentElement.dataset.barChecks==="3"')
        touch('pointerup',200,300)
        touch('pointerdown',100,110)
        page.clock.fast_forward(1000)
        touch('pointerdown',120,110,18,False)
        page.clock.fast_forward(2500)
        assert checks()==3, '多指必須取消長按'
        touch('pointerup',100,110)

        touch('pointerdown',100,110)
        page.clock.fast_forward(1000)
        page.dispatch_event('body','pointerdown',{'pointerId':18,'pointerType':'touch','isPrimary':False,'button':0,'buttons':1,'clientX':20,'clientY':20})
        page.clock.fast_forward(2500)
        assert checks()==3, '跨iframe的次指也須取消第一指計時'
        touch('pointerup',100,110)
        page.locator('#appFrame').evaluate("el=>el.src='desktop.html'")
        frame=page.locator('#appFrame').element_handle().content_frame()
        frame.wait_for_selector('#start')
        frame.locator('#start').click()
        frame.locator('#openRulerTool').click()
        tool=frame.locator('#rulerSettingsFrame').element_handle().content_frame()
        tool.wait_for_function('typeof appConnected!=="undefined" && appConnected')
        tool.dispatch_event('body','pointerdown',{'pointerId':20,'pointerType':'touch','isPrimary':True,'button':0,'buttons':1,'clientX':40,'clientY':60})
        expect(page.locator('.winding-touch-cursor')).to_have_attribute('data-visible','true')
        page.clock.fast_forward(3000)
        page.wait_for_function('document.documentElement.dataset.barChecks==="4"')
        tool.dispatch_event('body','pointerup',{'pointerId':20,'pointerType':'touch','isPrimary':True,'button':0,'buttons':0,'clientX':40,'clientY':60})
        box=frame.locator('#rulerSettingsFrame').bounding_box()
        point=page.locator('.winding-touch-cursor').evaluate('el=>{const m=new DOMMatrix(el.style.transform);return [m.m41,m.m42];}')
        assert abs(point[0]-(box['x']+40-hotspot[0]))<1
        assert abs(point[1]-(box['y']+60-hotspot[1]))<1, '巢狀工具的游標座標必須換算到外層'
        instructions=[]
        def install_dialog(dialog):
            instructions.append(dialog.message)
            dialog.dismiss()
        page.once('dialog',install_dialog)
        with page.expect_event('dialog'):
            tool.locator('#installApp').click()
        assert instructions and 'iPhone' in instructions[0] and 'Android' in instructions[0]
        frame.locator('#closeRulerSettings').click()
        frame.locator('#angel').click()
        output=ROOT/'.scratch/local/mobile-app'
        for width,height in [(1280,800),(390,844)]:
            page.set_viewport_size({'width':width,'height':height})
            page.evaluate('window.dispatchEvent(new Event("resize"))')
            page.clock.run_for(100)
            geometry=page.evaluate('({frame:document.getElementById("appFrame").getBoundingClientRect().height,inner:innerHeight,visual:visualViewport.height,css:document.documentElement.style.getPropertyValue("--app-visible-height")})')
            assert geometry['frame']==height,geometry
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            output.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(output/f'app-{width}.png'))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert page.locator('#appFrame').bounding_box()['height']==844
        assert not errors,errors
        page.close()

        page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,user_agent=MOBILE_UA)
        page.clock.install()
        page.goto((ROOT/'index.html').as_uri())
        loading=page.locator('#appFrame').element_handle().content_frame()
        loading.wait_for_function('document.readyState==="complete" && typeof WindingMobile!=="undefined"')
        page.clock.pause_at(datetime.now(timezone.utc)+timedelta(seconds=10))
        loading.dispatch_event('body','pointerdown',{'pointerId':1,'pointerType':'touch','isPrimary':True,'button':0,'buttons':1,'clientX':20,'clientY':20})
        page.clock.fast_forward(3000)
        page.wait_for_function('document.documentElement.dataset.barChecks==="1"')
        page.clock.run_for(2000)
        page.clock.run_for(2200)
        loading=page.locator('#appFrame').element_handle().content_frame()
        loading.wait_for_selector('#password')
        assert not page.is_closed(), '三秒網址列檢查不可關閉或中斷原本五秒觸控開機'
        page.close()
        iphone_ua='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'
        for mobile in [True,False]:
            page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,user_agent=iphone_ua if mobile else None)
            page.add_init_script("Object.defineProperty(document,'fullscreenEnabled',{get:()=>false});")
            page.clock.install()
            page.goto((ROOT/'index.html').as_uri())
            page.locator('#appFrame').evaluate("el=>el.src='login.html'")
            content=page.locator('#appFrame').element_handle().content_frame()
            content.wait_for_function('typeof WindingMobile!=="undefined"')
            page.clock.pause_at(datetime.now(timezone.utc)+timedelta(seconds=10))
            content.dispatch_event('body','pointerdown',{'pointerId':1,'pointerType':'touch','isPrimary':True,'button':0,'buttons':1,'clientX':20,'clientY':20})
            page.clock.fast_forward(3000)
            if mobile:
                page.wait_for_function('document.documentElement.dataset.barChecks==="1"')
                page.wait_for_function('document.documentElement.dataset.barResult==="scroll-attempt"')
            else:
                assert page.evaluate('Number(document.documentElement.dataset.barChecks||0)')==0
                assert not page.evaluate('document.documentElement.classList.contains("mobile-browser-shell")'), 'Windows觸控亦不改根頁捲動行為'
            page.close()
        for installed in [False,True]:
            page=browser.new_page(user_agent=MOBILE_UA if installed else None)
            page.add_init_script('''
                window.close=()=>{window.closeAttempts=(window.closeAttempts||0)+1;};
                Object.defineProperty(navigator,'userActivation',{value:{isActive:true}});
                Object.defineProperty(document,'fullscreenEnabled',{get:()=>true});
                Element.prototype.requestFullscreen=function(){window.fullscreenAttempts=(window.fullscreenAttempts||0)+1;return Promise.reject(Error('probe blocked'));};
            '''+('''
                const original=window.matchMedia.bind(window);
                window.matchMedia=query=>query.includes('display-mode')?{matches:query.includes('standalone'),media:query}:original(query);
            ''' if installed else ''))
            page.goto((ROOT/'index.html').as_uri())
            page.wait_for_function('typeof WindingApp!=="undefined"')
            if installed:
                page.locator('#appFrame').evaluate("el=>el.src='login.html'")
                content=page.locator('#appFrame').element_handle().content_frame()
                content.wait_for_function('typeof WindingMobile!=="undefined"')
                for _ in range(2):
                    content.dispatch_event('body','pointerdown',{'pointerId':1,'pointerType':'touch','isPrimary':True,'button':0,'buttons':1,'clientX':20,'clientY':20})
                    content.dispatch_event('body','pointerup',{'pointerId':1,'pointerType':'touch','isPrimary':True,'button':0,'buttons':0,'clientX':20,'clientY':20})
                page.wait_for_function('window.fullscreenAttempts===1')
                page.evaluate('WindingApp.hideBars()')
                assert page.evaluate('document.documentElement.dataset.barResult')=='already-app'
                assert page.evaluate('fullscreenAttempts')==1, '安裝版首次互動只嘗試一次，不攔截之後離開全螢幕'
            if not installed:
                page.evaluate('''() => {
                    const original=window.matchMedia.bind(window);
                    window.matchMedia=query=>query==='(display-mode: fullscreen)'?{matches:true,media:query}:original(query);
                }''')
                assert not page.evaluate('WindingApp.installed()'), '普通瀏覽器進入全螢幕不可誤認為安裝版'
            result=page.evaluate('window.windingBrowserAPI.close_app()')
            assert result['ok']
            page.wait_for_function('document.getElementById("appFrame").src.endsWith("shutdown.html")')
            assert page.evaluate('window.closeAttempts||0')==int(installed)
            page.close()
        browser.close()
    print('PASS: phone-only 3s touch hold/move/reset/release/multitouch, mouse excluded, trusted nested frames, touch cursor position/3s hide, install metadata and installed-close fallback; headless only')


if __name__=='__main__':
    run()
