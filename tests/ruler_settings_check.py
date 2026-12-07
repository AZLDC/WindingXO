"""App內圓尺設定：瀏覽器及原生API的保存與框架聯動；僅無視窗測試。"""
import json
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'native'))
from main import DesktopAPI


def run():
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        for native in [False, True]:
            browser = pw.chromium.launch(channel='msedge', headless=True)
            context = browser.new_context(user_agent='WindingXO-Native' if native else None)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)+' | '+str(error.stack)))
            api = DesktopAPI(Path(folder) / 'texts', Path(folder) / 'ruler.json')
            if native:
                page.expose_function('hostCall', lambda method, *args: getattr(api, method)(*args))
                page.add_init_script('window.pywebview={api:new Proxy({},{get:(_,method)=>method==="then"?undefined:(...args)=>window.hostCall(method,...args)})};')

            def app():
                page.goto((ROOT / 'index.html').as_uri())
                page.locator('#appFrame').evaluate("el=>el.src='desktop.html'")
                result = page.locator('#appFrame').element_handle().content_frame()
                result.wait_for_function('typeof angelVisual!=="undefined"')
                return result

            owner = app()
            owner.locator('#start').click()
            owner.locator('#openRulerTool').click()
            tool = owner.locator('#rulerSettingsFrame').element_handle().content_frame()
            tool.wait_for_function('typeof appConnected!=="undefined" && appConnected')
            tool.locator('#xNumber').fill('22')
            tool.locator('#group').select_option('top')
            tool.locator('#brightnessNumber').fill('180')
            tool.locator('#speedControls details').first.evaluate('el=>el.open=true')
            for field,value in [('outerWidth',3),('innerWidth',.7),('tickWidth',.4),('tickStep',7)]:
                tool.locator('#ring0'+field+'Number').fill(str(value))
            owner.wait_for_function('angelVisual.rulerLayout.groups.left.x===.22 && angelVisual.rulerLayout.groups.top.brightness===1.8')
            for field, value in [('x', 20), ('y', 10), ('width', 50), ('height', 60), ('start', -20), ('density', 150), ('length', 20), ('speed', 200), ('randomness', 0), ('speedRandomness', 0), ('seed', 123)]:
                tool.locator('#rain' + field + 'Number').fill(str(value))
            tool.locator('#rainGlyphRandomness').uncheck()
            owner.wait_for_function('angelVisual.rulerLayout.rain.seed===123 && angelVisual.rulerLayout.rain.length===20 && !angelVisual.rulerLayout.rain.glyphRandomness')
            preview = tool.locator('#preview').element_handle().content_frame()
            preview.wait_for_function('visual.rain.ready && visual.rain.settings.seed===123')
            pixels = preview.evaluate('''() => {
                const rain=visual.rain,gl=rain.gl;rain.render();
                const w=rain.element.width,h=rain.element.height,data=new Uint8Array(w*h*4);
                gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
                let outside=0,inside=0;
                for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]){
                    const fromTop=h-1-y;
                    if(x<w*.2-1||x>w*.7+1||fromTop<h*.1-1||fromTop>h*.7+1)outside++;else inside++;
                }
                return {outside,inside,vertices:rain.vertexCount};
            }''')
            assert pixels['outside'] == 0 and pixels['inside'] > 0, pixels
            tool.locator('#rainspeedNumber').fill('0')
            preview.wait_for_function('visual.rain.settings.speed===0')
            frozen = preview.evaluate('({time:visual.rain.elapsed,frames:visual.rain.frames})')
            preview.wait_for_function('(frames)=>visual.rain.frames>frames+3', arg=frozen['frames'])
            assert preview.evaluate('visual.rain.elapsed') == frozen['time']
            tool.locator('#rainspeedNumber').fill('200')
            preview.wait_for_function('(time)=>visual.rain.elapsed>time', arg=frozen['time'])
            tool.locator('#raindensityNumber').fill('0')
            preview.wait_for_function('visual.rain.vertexCount===0')
            tool.locator('#raindensityNumber').fill('150')
            preview.wait_for_function('visual.rain.vertexCount>0')
            expect(owner.locator('#rulerSettingsStatus')).to_have_text('已套用並保存在這台裝置。')
            if native:
                assert api.read_ruler_settings()['value']['groups']['top']['brightness'] == 1.8
            else:
                assert owner.evaluate('JSON.parse(localStorage.getItem("windingxo-ruler-settings-v1")).groups.top.brightness') == 1.8
            owner.wait_for_function('angelVisual.rulerLayout.groups.top.rings[0].tickStep===7')
            if native:
                assert api.read_ruler_settings()['value']['groups']['top']['rings'][0]['innerWidth']==.7
            else:
                assert owner.evaluate('JSON.parse(localStorage.getItem("windingxo-ruler-settings-v1")).groups.top.rings[0].tickStep')==7
            owner.locator('#closeRulerSettings').click()
            owner = app()
            owner.wait_for_function('angelVisual.rulerLayout.groups.left.x===.22 && angelVisual.rulerLayout.groups.top.brightness===1.8')
            owner.wait_for_function('angelVisual.rulerLayout.rain.seed===123 && angelVisual.rulerLayout.rain.density===1.5 && angelVisual.rulerLayout.rain.length===20')
            owner.wait_for_function('angelVisual.rulerLayout.groups.top.rings[0].tickStep===7&&angelVisual.rulerLayout.groups.top.rings[0].outerWidth===3')
            owner.locator('#angel').click()
            owner.locator('#openAngelRulerTool').click()
            tool = owner.locator('#rulerSettingsFrame').element_handle().content_frame()
            tool.wait_for_function('typeof appConnected!=="undefined" && appConnected')
            tool.locator('#resetAll').click()
            owner.wait_for_function('angelVisual.rulerLayout.groups.top.brightness===1.2 && angelVisual.rulerLayout.groups.left.scale===.6')
            for width, height in [(1280, 800), (390, 844)]:
                page.set_viewport_size({'width': width, 'height': height})
                assert owner.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                rect = owner.locator('#rulerSettings').bounding_box()
                assert rect['width'] <= width + 1 and rect['height'] <= height + 1
                output = ROOT / '.scratch/local/ruler-settings'
                output.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(output / (('native' if native else 'browser') + '-' + str(width) + '.png')))
            owner.locator('#closeRulerSettings').click()
            assert not errors, errors
            browser.close()
    print('PASS: framed browser/native settings, live App update, persistent reload, Git defaults reset, rain GPU bounds/count/speed/persistence and two viewport dialog layouts; headless only')


if __name__ == '__main__':
    run()
