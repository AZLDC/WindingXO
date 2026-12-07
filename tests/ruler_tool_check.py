"""獨立圓尺工具的無視窗拖曳、匯出／匯入與版面驗證。"""
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def run():
    output = ROOT / '.scratch/local/ruler-tool'
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True)
        page = browser.new_page(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto((ROOT / 'tools/ruler-layout/index.html').as_uri())
        frame = page.locator('#preview').element_handle().content_frame()
        frame.wait_for_function('typeof visual!=="undefined" && visual.width>0')

        def value(field, number):
            page.locator('#' + field + 'Number').fill(str(number))

        def configuration():
            return json.loads(page.locator('#json').input_value())

        assert page.locator('#pauseHuman').count() == 1
        assert page.locator('#pauseRain').count() == 1
        frame.wait_for_function('visual.rain.ready && visual.rain.frames>2')
        page.locator('#pauseHuman').check()
        page.locator('#pauseRain').check()
        frame.wait_for_function('humanPaused && rainPaused && !visual.rain.running')
        state = frame.evaluate('({humanTime,rainTime:visual.rain.elapsed,frames:visual.frames})')
        frame.wait_for_function('(start)=>visual.frames>start+4', arg=state['frames'])
        assert frame.evaluate('humanTime') == state['humanTime']
        assert frame.evaluate('visual.rain.elapsed') == state['rainTime']
        value('x', 12)
        frame.wait_for_function('visual.rulerLayout.groups.left.x===.12')
        assert frame.evaluate('humanTime') == state['humanTime'], '調整圓尺不可重啟人偶'
        page.locator('#pause').click()
        page.locator('#pause').click()
        frame.wait_for_function('visual.running && !visual.rain.running')
        assert frame.evaluate('humanTime') == state['humanTime'], '整體播放仍保留各自暫停'
        page.locator('#pauseHuman').uncheck()
        frame.wait_for_function('(time)=>humanTime>time', arg=state['humanTime'])
        assert frame.evaluate('visual.rain.elapsed') == state['rainTime']
        page.locator('#pauseRain').uncheck()
        frame.wait_for_function('(time)=>visual.rain.elapsed>time', arg=state['rainTime'])
        page.locator('#resetAll').click()
        page.locator('#pause').click()
        pixels = frame.evaluate('''() => {
            function render(background,front){
                const canvas=document.createElement('canvas');canvas.width=canvas.height=200;
                const ctx=canvas.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,200,200);
                AngelVisual.prototype.ring.call({ctx,rulerMetrics:visual.rulerMetrics,rulerMaxFont:0},100,100,80,0,4,.64,front,90,30,.56);
                return {line:[...ctx.getImageData(176,100,1,1).data],body:[...ctx.getImageData(150,150,1,1).data]};
            }
            return {a:render('rgb(20,100,180)',false),b:render('rgb(20,100,180)',true),red:render('#ff0000',false),green:render('#00ff00',false)};
        }''')
        assert pixels['red']['line'] == pixels['green']['line'], '尺線本體不應透出下層背景顏色'
        assert pixels['a']['body'] == [20, 100, 180, 255], 'A 不新增尺身'
        assert pixels['b']['body'][3] == 255
        assert all(abs(actual - expected) <= 1 for actual, expected in zip(pixels['b']['body'][:3], [15, 76, 136])), 'B 尺身以30%不透明度混合下層'
        for group, count in [('left', 4), ('top', 3), ('bottom', 3)]:
            page.locator('#group').select_option(group)
            expect(page.locator('#speedControls input[id^=speed][type=number]')).to_have_count(count)
            value('x', -30)
            value('y', 130)
            assert configuration()['groups'][group]['x'] == -.3
            assert configuration()['groups'][group]['y'] == 1.3
        page.locator('#resetAll').click()
        page.locator('#group').select_option('left')
        value('brightness', 40)
        value('speed0', 0)
        value('speed1', 12)
        page.locator('#group').select_option('top')
        value('brightness', 150)
        value('speed0', 6)
        page.locator('#group').select_option('bottom')
        value('brightness', 80)
        value('speed2', 9)
        frame.wait_for_function('visual.rulerLayout.groups.bottom.speeds[2]===9')
        calls = frame.evaluate('''() => {
            const calls=[], original=visual.ring;
            visual.ring=function(...args){calls.push(args);return original.apply(this,args);};
            try{visual.draw(2);}finally{visual.ring=original;}
            return calls;
        }''')
        assert len(calls) == 10
        assert calls[0][3] == 0, '零速圓環保持停止'
        assert abs(calls[1][3] + 24 * 3.141592653589793 / 180) < 1e-9
        assert abs(calls[6][3] + 18 * 3.141592653589793 / 180) < 1e-9
        assert abs(calls[7][3] - 12 * 3.141592653589793 / 180) < 1e-9
        assert [calls[i][9] for i in [0, 4, 7]] == [.4, .8, 1.5]
        page.locator('#group').select_option('left')
        value('x', 25)
        frame.wait_for_function('visual.rulerLayout.groups.left.x===.25')
        page.locator('#group').select_option('top')
        value('y', -20)
        frame.wait_for_function('visual.rulerLayout.groups.top.y===-.2')
        value('hole', 5)
        assert configuration()['groups']['top']['hole'] == .05
        page.locator('#group').select_option('left')
        handle = frame.locator('[data-group=left]')
        box = handle.bounding_box()
        page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        page.mouse.down()
        page.mouse.move(box['x'] + box['width'] / 2 + 55, box['y'] + box['height'] / 2 + 15, steps=5)
        page.mouse.up()
        page.wait_for_function('JSON.parse(document.getElementById("json").value).groups.left.x>.25')
        with page.expect_download() as event:
            page.locator('#export').click()
        exported = json.loads(Path(event.value.path()).read_text(encoding='utf-8'))
        assert exported == configuration()
        exported['groups']['bottom']['x'] = 1.2
        page.locator('#import').set_input_files({'name': 'layout.json', 'mimeType': 'application/json', 'buffer': json.dumps(exported).encode()})
        expect(page.locator('#status')).to_have_text('已載入設定。')
        assert configuration() == exported
        page.locator('#import').set_input_files({'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'{bad'})
        expect(page.locator('#status')).to_contain_text('無法載入')
        assert configuration() == exported
        page.reload()
        assert configuration() == exported, '工具草稿重開後保留'
        page.locator('#resetAll').click()
        page.locator('#handles').uncheck()
        frame = page.locator('#preview').element_handle().content_frame()
        expect(frame.locator('.center-handle:visible')).to_have_count(0)
        page.locator('#handles').check()
        expect(frame.locator('.center-handle:visible')).to_have_count(3)
        def anchor_sample():
            return frame.evaluate('''() => {
                const original=visual.ring,rings=[];
                visual.ring=(...args)=>rings.push(args);
                try{visual.draw(2);}finally{visual.ring=original;visual.draw(2);}
                const a=rings[0],c=rings[4],b=rings[7];
                return {distance:Math.hypot(a[0]-b[0],a[1]-b[1])/a[2],radius:b[2]/a[2],right:(c[0]-visual.width)/a[2],bottom:(c[1]-visual.height)/a[2]};
            }''')

        baseline=anchor_sample()
        for viewport in ['800,600','390,600','1280,800']:
            page.locator('#viewport').select_option(viewport)
            width,height=map(int,viewport.split(','))
            frame.wait_for_function('(size)=>innerWidth===size[0]&&innerHeight===size[1]&&visual.width===document.getElementById("visualStage").clientWidth&&visual.height===document.getElementById("visualStage").clientHeight',arg=[width,height])
            current=anchor_sample()
            assert all(abs(current[key]-baseline[key])<1e-7 for key in baseline), '正式繪圖的A/B重疊及C角落偏移必須維持同比例'

        def audit(name):
            result = page.evaluate('''() => {
                const elements=[...document.querySelectorAll('aside input:not([type=file]), aside select, aside button, aside textarea, fieldset, iframe')];
                const rects=elements.map(e=>({e,r:e.getBoundingClientRect()})).filter(({r})=>r.width&&r.height);
                const controls=rects.filter(({e})=>!e.matches('fieldset,iframe'));
                return {
                    viewport:{width:innerWidth,height:innerHeight},
                    overflow_count:document.documentElement.scrollWidth>innerWidth+1?1:0,
                    overlap_count:controls.reduce((n,a,i)=>n+controls.slice(i+1).filter(b=>Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left)>1&&Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)>1).length,0),
                    offscreen_count:rects.filter(({r})=>r.left < -1 || r.right > innerWidth+1).length,
                    clipped_count:controls.filter(({e,r})=>{const p=e.closest('fieldset');if(!p)return false;const b=p.getBoundingClientRect();return r.left<b.left-1||r.right>b.right+1;}).length
                };
            }''')
            assert all(result[key] == 0 for key in ['overflow_count', 'overlap_count', 'offscreen_count', 'clipped_count']), result
            (output / (name + '-audit.json')).write_text(json.dumps(result), encoding='utf-8')

        assert page.locator('aside').evaluate('el=>el.scrollHeight>el.clientHeight'), '左側應獨立捲動'
        preview_top = page.locator('#preview').bounding_box()['y']
        page.locator('#export').scroll_into_view_if_needed()
        assert page.locator('aside').evaluate('el=>el.scrollTop>0')
        assert abs(page.locator('#preview').bounding_box()['y'] - preview_top) < 1, '捲動控制區不可推走預覽'
        assert page.evaluate('document.documentElement.scrollHeight<=innerHeight+1')
        page.locator('aside').evaluate('el=>el.scrollTop=0')
        page.locator('#speedControls details').evaluate_all('items=>items.forEach(el=>el.open=true)')
        audit('desktop')
        page.screenshot(path=str(output / 'desktop.png'), full_page=True)
        page.locator('#ring0outerWidthNumber').scroll_into_view_if_needed()
        page.screenshot(path=str(output / 'ring-controls.png'))
        page.locator('aside').evaluate('el=>el.scrollTop=0')
        page.locator('#viewport').select_option('390,600')
        frame.wait_for_function('innerWidth===390 && innerHeight===600 && visual.width===document.getElementById("visualStage").clientWidth && visual.height===document.getElementById("visualStage").clientHeight')
        frame.evaluate('redraw()')
        assert frame.evaluate('visual.rulerLayout.groups.left.x===-.05')
        assert frame.locator('[data-group=left]').evaluate('el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}'), '圓心控制點必須可命中'
        before=frame.evaluate('AngelRulerLayout.geometry("left",visual.rulerLayout.groups.left,visual.width,visual.height)')
        box=frame.locator('[data-group=left]').bounding_box()
        page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
        page.mouse.down()
        page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2+24,steps=4)
        page.mouse.up()
        frame.wait_for_function('(y)=>visual.rulerLayout.groups.left.y>y',arg=.5)
        after=frame.evaluate('AngelRulerLayout.geometry("left",visual.rulerLayout.groups.left,visual.width,visual.height)')
        assert abs(after['y']-before['y']-24)<1, '手機拖曳須按基準高度換算，實際圓心跟隨24px'
        page.locator('#resetAll').click()
        page.set_viewport_size({'width': 390, 'height': 844})
        page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), '手機控制面板不可水平溢出'
        page.locator('#preview').scroll_into_view_if_needed()
        frame.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
        audit('mobile')
        page.screenshot(path=str(output / 'mobile.png'), full_page=True)
        page.goto((ROOT / 'desktop.html').as_uri())
        page.locator('#start').click()
        link = page.locator('#openRulerTool')
        expect(link).to_be_visible()
        assert link.get_attribute('href') == 'tools/ruler-layout/index.html'
        assert page.locator('#groupControls').count() == 0
        link.click()
        expect(page.locator('#rulerSettings')).to_be_visible()
        tool = page.locator('#rulerSettingsFrame').element_handle().content_frame()
        expect(tool.locator('#groupControls')).to_be_visible()
        tool.wait_for_function('typeof appConnected!=="undefined" && appConnected')
        tool.locator('#xNumber').fill('18')
        page.wait_for_function('angelVisual.rulerLayout.groups.left.x===.18')
        page.wait_for_function('JSON.parse(localStorage.getItem("windingxo-ruler-settings-v1")).groups.left.x===.18')
        page.locator('#closeRulerSettings').click()
        page.reload()
        page.wait_for_function('angelVisual.rulerLayout.groups.left.x===.18')
        page.locator('#angel').click()
        page.locator('#openAngelRulerTool').click()
        tool = page.locator('#rulerSettingsFrame').element_handle().content_frame()
        tool.wait_for_function('typeof appConnected!=="undefined" && appConnected')
        expect(tool.locator('#xNumber')).to_have_value('18')
        tool.locator('#resetAll').click()
        page.wait_for_function('angelVisual.rulerLayout.groups.left.x===-.05')
        for group, baseline in [('left', 200), ('top', 120), ('bottom', 200)]:
            tool.locator('#group').select_option(group)
            expect(tool.locator('#brightnessNumber')).to_have_value(str(baseline))
            assert float(tool.locator('#brightness').get_attribute('max')) == baseline * 2
            tool.locator('#brightnessNumber').fill(str(baseline * 1.5))
            page.wait_for_function('(args)=>angelVisual.rulerLayout.groups[args[0]].brightness===args[1]', arg=[group, baseline * 1.5 / 100])
        tool.locator('#resetAll').click()
        page.locator('#closeRulerSettings').click()
        assert page.evaluate('window.AngelRulerLayout.normalize().groups.left.brightness') == 2
        assert not errors, errors
        browser.close()
    print('PASS: file:// ruler tool, three group centers/brightness, ten independent speeds, actual draw parameters, drag, export/import, invalid input, draft, handles and desktop/mobile layout; headless only')


if __name__ == '__main__':
    run()
