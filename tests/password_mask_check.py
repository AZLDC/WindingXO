"""無視窗 Edge 驗證密碼選取遮罩及登入；只使用合成測試輸入。"""

from pathlib import Path
import json

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto((ROOT / "login.html").as_uri())
        page.add_style_tag(content=".visual-caret{animation:none!important}")
        field = page.locator("#password")

        def settle():
            page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")

        def selected_image(value):
            field.fill(value)
            field.press("ControlOrMeta+a")
            settle()
            return page.locator(".field").screenshot(animations="disabled")

        # 等長但不同字形的輸入，在全選時也必須呈現相同畫面。
        assert selected_image("iiiiiiii") == selected_image("WWWWWWWW"), "選取密碼會讓實際字形改變畫面"
        assert page.locator("#maskedSelected").count() == 1, "缺少依星號排版的選取反白，原生反白寬度無法對齊"
        expect(page.locator("#maskedSelected")).to_have_text("＊" * 8)
        assert page.locator("#visualCaret").evaluate("el=>getComputedStyle(el).display==='none'"), "選取文字時不應顯示插入線"
        assert field.get_attribute("type") == "password", "必須由原生密碼欄位保護選取內容"
        # Edge 不透過 getComputedStyle 暴露 reveal 原生按鈕，檢查其專用隱藏規則。
        assert page.evaluate("""()=>Array.from(document.styleSheets).filter(sheet=>!sheet.href)
            .flatMap(sheet=>Array.from(sheet.cssRules)).some(rule=>
                rule.selectorText==='.field input::-ms-reveal'&&rule.style.display==='none')""")
        assert page.evaluate("getComputedStyle(document.querySelector('#password'),'::selection').color") == "rgba(0, 0, 0, 0)"

        expect(page.locator("#maskedBefore")).to_have_text("", use_inner_text=False)
        expect(page.locator("#maskedAfter")).to_have_text("")
        field.evaluate("el=>el.setSelectionRange(2,5)")
        field.dispatch_event("select")
        settle()
        assert field.evaluate("el=>[el.selectionStart,el.selectionEnd]") == [2, 5]
        expect(page.locator("#maskedBefore")).to_have_text("＊＊")
        expect(page.locator("#maskedSelected")).to_have_text("＊" * 3)
        expect(page.locator("#maskedAfter")).to_have_text("＊" * 3)
        field.press("x")
        assert field.evaluate("el=>el.value==='WWxWWW'")
        field.press("ArrowLeft")
        assert field.evaluate("el=>el.selectionStart===2&&el.selectionEnd===2")
        expect(page.locator("#maskedBefore")).to_have_text("＊＊")

        # 滑鼠命中位置必須按可見星號計算，而非較窄的原生密碼圓點。
        field.fill("abcdefgh")
        field.press("Home")
        settle()
        bounds = field.bounding_box()
        pitch = page.locator("#maskedAfter").bounding_box()["width"] / 8
        left, y = bounds["x"] + 15, bounds["y"] + bounds["height"] / 2
        page.mouse.click(left + pitch * 3, y)
        assert field.evaluate("el=>el.selectionStart===3&&el.selectionEnd===3"), "點擊第三個星號後未對齊插入位置"
        page.keyboard.down("Shift")
        page.mouse.click(left + pitch * 7, y)
        page.keyboard.up("Shift")
        assert field.evaluate("el=>el.selectionStart===3&&el.selectionEnd===7"), "Shift點擊延伸選取錯誤"
        page.mouse.move(left, y)
        page.mouse.down()
        page.mouse.move(left + pitch * 8, y, steps=8)
        page.mouse.up()
        settle()
        assert field.evaluate("el=>el.selectionStart===0&&el.selectionEnd===8"), "拖曳無法選取全部星號"
        expect(page.locator("#maskedSelected")).to_have_text("＊" * 8)
        assert abs(page.locator("#maskedSelected").bounding_box()["width"] - pitch * 8) < 1
        page.mouse.move(left + pitch * 6, y)
        page.mouse.down()
        page.mouse.move(left + pitch * 2, y, steps=4)
        page.mouse.up()
        assert field.evaluate("el=>el.selectionStart===2&&el.selectionEnd===6&&el.selectionDirection==='backward'"), "反向拖曳範圍錯誤"
        field.press("x")
        assert field.evaluate("el=>el.value==='abxgh'"), "拖曳選取後取代了錯誤文字"
        page.mouse.dblclick(left + pitch, y)
        assert field.evaluate("el=>el.selectionStart===0&&el.selectionEnd===5"), "雙擊未全選密碼"

        # CDP 文字插入走瀏覽器編輯流程，不接觸使用者或系統剪貼簿。
        field.press("ControlOrMeta+a")
        page.context.new_cdp_session(page).send("Input.insertText", {"text": "paste-fixture"})
        assert field.evaluate("el=>el.value==='paste-fixture'")
        expect(page.locator("#maskedBefore")).to_have_text("＊" * 13)
        field.fill("A😀中")
        field.evaluate("el=>el.setSelectionRange(3,3)")
        field.dispatch_event("select")
        expect(page.locator("#maskedBefore")).to_have_text("＊＊")
        expect(page.locator("#maskedAfter")).to_have_text("＊")
        unicode_bounds = field.bounding_box()
        page.mouse.click(unicode_bounds["x"] + 15 + pitch * 2, unicode_bounds["y"] + 24)
        assert field.evaluate("el=>el.selectionStart===3&&el.selectionEnd===3"), "星號命中不應切開Unicode代理字元"
        field.press("ControlOrMeta+a")
        field.press("Backspace")
        assert field.input_value() == ""

        artifacts = ROOT / ".scratch/local/password-selection"
        artifacts.mkdir(parents=True, exist_ok=True)
        audits = []
        for width, height in [(1280, 800), (390, 600)]:
            page.set_viewport_size({"width": width, "height": height})
            field.fill("")
            field.fill("x" * 128)
            settle()
            field.press("End")
            settle()
            assert page.evaluate("""()=>{
                const input=document.querySelector('#password'),mask=document.querySelector('#mask');
                const caret=document.querySelector('#visualCaret').getBoundingClientRect();
                const field=input.getBoundingClientRect();
                return input.selectionStart===128&&mask.scrollLeft>0&&
                    field.left>=0&&field.right<=innerWidth&&field.top>=0&&field.bottom<=innerHeight&&
                    caret.left>=field.left&&caret.right<=field.right;
            }"""), "長密碼游標或輸入框離開可見範圍"
            field.press("Home")
            settle()
            assert page.locator("#mask").evaluate("el=>el.scrollLeft===0")
            # 選取端點往兩側移動時，反白與捲動都跟隨作用中的端點。
            field.press("ControlOrMeta+Shift+End")
            settle()
            assert field.evaluate("el=>el.selectionStart===0&&el.selectionEnd===128")
            assert page.locator("#mask").evaluate("el=>el.scrollLeft>0")
            field.press("End")
            field.press("ControlOrMeta+Shift+Home")
            settle()
            assert field.evaluate("el=>el.selectionStart===0&&el.selectionEnd===128&&el.selectionDirection==='backward'")
            assert page.locator("#mask").evaluate("el=>el.scrollLeft===0")
            # 保持拖曳在欄位右外側，應持續捲動直到選取最後一字。
            field.press("Home")
            bounds = field.bounding_box()
            y = bounds["y"] + bounds["height"] / 2
            page.mouse.move(bounds["x"] + 15, y)
            page.mouse.down()
            page.mouse.move(bounds["x"] + bounds["width"] + 100, y)
            page.wait_for_function("document.querySelector('#password').selectionEnd===128")
            page.mouse.up()
            assert field.evaluate("el=>el.selectionStart===0&&el.selectionEnd===128")
            field.fill("abcdefgh")
            field.press("ControlOrMeta+a")
            settle()
            page.screenshot(path=str(artifacts / f"selection-{width}.png"))
            audit = page.evaluate("""()=>{
                const elements=['.shell','.field','label','.footer','.hint','.power'].map(s=>document.querySelector(s));
                const rects=elements.map(e=>e.getBoundingClientRect());
                const offscreen=rects.filter(r=>r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight).length;
                const selected=document.querySelector('#maskedSelected').getBoundingClientRect();
                const field=document.querySelector('.field').getBoundingClientRect();
                return {viewport:`${innerWidth}x${innerHeight}`,overflow_count:document.documentElement.scrollWidth>innerWidth?1:0,
                    overlap_count:rects.slice(1,5).some((r,i,a)=>a.slice(i+1).some(s=>r.left<s.right&&r.right>s.left&&r.top<s.bottom&&r.bottom>s.top))?1:0,
                    offscreen_count:offscreen,clipped_count:selected.right>field.right||selected.left<field.left?1:0};
            }""")
            assert all(audit[key] == 0 for key in ["overflow_count", "overlap_count", "offscreen_count", "clipped_count"]), audit
            audits.append(audit)
        (artifacts / "ui-audit.json").write_text(json.dumps(audits), encoding="utf-8")

        touch = browser.new_context(viewport={"width":390,"height":600}, is_mobile=True, has_touch=True)
        touch_page = touch.new_page()
        touch_page.goto((ROOT / "login.html").as_uri())
        touch_field = touch_page.locator("#password")
        touch_field.fill("abcdefgh")
        touch_field.press("Home")
        touch_bounds = touch_field.bounding_box()
        touch_page.touchscreen.tap(touch_bounds["x"] + 15 + pitch * 4, touch_bounds["y"] + 24)
        assert touch_field.evaluate("el=>el.selectionStart===4&&el.selectionEnd===4"), "觸控點擊位置未對齊星號"
        touch.close()

        field.fill("")
        expect(page.locator("#enter")).to_be_disabled()
        # 用合成設定測試成功與失敗，不讀取或輸出專案實際密碼。
        page.evaluate("window.WINDING_CONFIG={password:'fixture-accepted'}")
        field.fill("fixture-rejected")
        field.press("Enter")
        expect(page.locator("#status")).to_have_text("ACCESS DENIED")
        field.fill("fixture-accepted")
        field.press("Enter")
        page.wait_for_url("**/desktop.html")
        assert not errors, "頁面產生 JavaScript 錯誤"
        browser.close()
    print("PASS: headless Edge selection masking, fullwidth stars, editing, text insertion, Unicode, long-input layouts, Enter login")


if __name__ == "__main__":
    run()
