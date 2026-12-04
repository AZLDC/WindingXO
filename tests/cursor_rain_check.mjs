// 無視窗Edge、臨時profile；不操作使用者瀏覽器或系統鍵鼠。
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const profile=await mkdtemp(join(tmpdir(),'winding-cursor-rain-'));
const output=resolve('.scratch/local/cursor-rain');await mkdir(output,{recursive:true});
const child=spawn(process.env.WINDING_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],
    {windowsHide:true,stdio:'ignore'});
let socket,id=0;
const pending=new Map(),errors=[];
async function until(check,label,timeout=12000){
    const end=Date.now()+timeout;
    do{try{if(await check())return;}catch(_){}await delay(50);}while(Date.now()<end);
    throw new Error(`Timed out: ${label}`);
}
function send(method,params={}){
    return new Promise((resolve,reject)=>{
        const key=++id,timer=setTimeout(()=>{pending.delete(key);reject(new Error(method));},15000);
        pending.set(key,{resolve,reject,timer});socket.send(JSON.stringify({id:key,method,params}));
    });
}
async function evaluate(expression){
    const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
}
async function screenshot(name){
    const result=await send('Page.captureScreenshot',{format:'png'});
    await writeFile(join(output,`${name}.png`),Buffer.from(result.data,'base64'));
}
async function open(){
    await send('Page.navigate',{url:pathToFileURL(resolve('desktop.html')).href});
    await until(()=>evaluate('document.readyState==="complete"&&typeof angelVisual!=="undefined"'),'desktop');
    await evaluate('document.getElementById("angel").click()');
    await until(()=>evaluate('openingAnimation===null&&angelVisual.frames>1'),'Angel');
}
try{
    let port;
    await until(async()=>{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);return port;},'Edge');
    const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    socket.onmessage=event=>{
        const message=JSON.parse(event.data);
        if(message.id){const task=pending.get(message.id);if(!task)return;clearTimeout(task.timer);pending.delete(message.id);
            if(message.error)task.reject(new Error(message.error.message));else task.resolve(message.result);
        }else if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text);
    };
    await send('Runtime.enable');await send('Page.enable');await send('Performance.enable');
    await send('Emulation.setFocusEmulationEnabled',{enabled:true});
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
    await open();
    await until(()=>evaluate('angelVisual.rain.element.dataset.status==="ready"'),'rain font and shader');
    assert.equal(await evaluate('angelVisual.rain.element.dataset.colour'),'487CFF');
    assert.equal(await evaluate(`document.fonts.check('16px "Angel Rain Mono"')`),true);
    assert.equal(await evaluate('getComputedStyle(angelVisual.rain.element).pointerEvents'),'none');
    const moving=await evaluate('angelVisual.rain.elapsed');
    await delay(180);assert.notEqual(await evaluate('angelVisual.rain.elapsed'),moving);
    await evaluate(`(()=>{const b=document.createElement('button');b.id='cursorProbe';b.style.cssText='position:fixed;left:8px;top:8px;width:40px;height:40px;z-index:99999';document.body.append(b);})()`);
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:20,y:20});
    const roles=['arrow','helpsel','working','busy','cross','i','unavail','ns','ew','nesw','nwse','move','up','link'];
    for(const role of roles){
        await evaluate(`document.getElementById('cursorProbe').dataset.cursor=${JSON.stringify(role)}`);
        await until(()=>evaluate(`document.documentElement.dataset.cursorRole===${JSON.stringify(role)}`),role);
        const first=await evaluate('document.documentElement.dataset.cursorFrame');await delay(100);
        const after=await evaluate('document.documentElement.dataset.cursorFrame');
        if(['arrow','working','busy'].includes(role))assert.notEqual(after,first,role);else assert.equal(after,first,role);
    }
    const semantics=await evaluate(`(()=>{
        const role=selector=>getComputedStyle(document.querySelector(selector)).getPropertyValue('--cursor-kind').trim();
        return [role('#text'),role('.resize-handle[data-edge=e]'),role('.resize-handle[data-edge=n]'),role('.resize-handle[data-edge=ne]'),role('.resize-handle[data-edge=nw]'),role('#editor .titlebar'),role('#editor .titlebar button')];
    })()`);
    assert.deepEqual(semantics,['i','ew','ns','nesw','nwse','move','arrow']);
    await evaluate(`document.getElementById('cursorProbe').remove();window.dispatchEvent(new Event('winding:idle'))`);
    await delay(40);const paused=await evaluate('angelVisual.rain.elapsed');await delay(180);
    assert.equal(await evaluate('angelVisual.rain.elapsed'),paused);
    await evaluate(`window.dispatchEvent(new Event('winding:resume'))`);
    await until(()=>evaluate('angelVisual.rain.elapsed>'+JSON.stringify(paused)),'rain resumed');
    await evaluate(`api('save_file','CursorRain.txt','preview',false)`);
    await evaluate(`window.compileProbe=action(()=>compile('CursorRain.txt'));void 0`);
    await until(()=>evaluate('!document.getElementById("compileScreen").hidden'),'compile');
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:40,y:100});
    await until(()=>evaluate('document.documentElement.dataset.cursorRole==="busy"'),'compile busy');
    assert.equal(await evaluate('angelVisual.rain.element.dataset.running'),'false');
    await evaluate('document.getElementById("cancelCompile").click()');
    await until(()=>evaluate('document.getElementById("compileScreen").hidden&&!busy'),'compile cancel');
    assert.equal(await evaluate('angelVisual.rain.element.dataset.running'),'true');
    await evaluate(`window.hiddenCompileProbe=action(()=>compile('CursorRain.txt'));void 0`);
    await until(()=>evaluate('!document.getElementById("compileScreen").hidden'),'hidden compile');
    await evaluate(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));document.getElementById('cancelCompile').click()`);
    await until(()=>evaluate('document.getElementById("compileScreen").hidden&&!busy'),'hidden cancel');
    assert.equal(await evaluate('angelVisual.running'),false,'背景中完成Compile不能重啟動畫');
    assert.equal(await evaluate('angelVisual.rain.element.dataset.running'),'false');
    await evaluate(`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))`);
    await until(()=>evaluate('angelVisual.running'),'return foreground');
    await evaluate(`const idleProbe=document.createElement('div');idleProbe.id='idleScreen';document.body.append(idleProbe);window.dispatchEvent(new Event('winding:idle'));angelVisual.start()`);
    assert.equal(await evaluate('angelVisual.running'),false,'閒置遮罩存在時不能重啟動畫');
    await evaluate(`document.getElementById('idleScreen').remove();window.dispatchEvent(new Event('winding:resume'))`);
    for(const [width,height] of [[1280,800],[390,844]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
        await until(()=>evaluate('angelVisual.rain.width===document.getElementById("visualStage").clientWidth'),'resized rain');
        assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false);
        await screenshot(`${width}-angel-rain`);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:650,deviceScaleFactor:1,mobile:false});
    await evaluate(`(()=>{
        const panel=document.createElement('div');panel.id='cursorGallery';panel.style.cssText='position:fixed;inset:0;background:#07111f;color:#bce5ff;padding:24px;z-index:99999;font:14px Arial;overflow:auto';
        const title=document.createElement('h2');title.textContent='Crystal cursors — static / working 1.5s / busy rigid ±7°';panel.append(title);
        for(const group of [Object.entries(windingCursorFrames.states).map(([name,state])=>[name,state.frames[0]]),[0,15,30,45,60,75].map(i=>['working '+i,windingCursorFrames.states.working.frames[i]]),[0,15,30,45,60,75].map(i=>['busy '+i,windingCursorFrames.states.busy.frames[i]])]){
            const row=document.createElement('div');row.style.cssText='display:flex;gap:8px;margin-bottom:16px';
            for(const [name,src] of group){const cell=document.createElement('div');cell.style.cssText='width:78px;height:110px;border:1px solid #234661;display:grid;place-items:center';const img=new Image();img.src=src;img.width=img.height=64;cell.append(img,document.createTextNode(name));row.append(cell)}panel.append(row);
        }document.body.append(panel);
    })()`);
    await delay(100);await screenshot('cursor-gallery');await evaluate('document.getElementById("cursorGallery").remove()');
    const injection=await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.FontFace=class{load(){return Promise.reject(new Error('font failure probe'))}}`});
    await open();await until(()=>evaluate('angelVisual.rain.element.dataset.status==="font-failed"'),'font failure');
    assert.equal(await evaluate('angelVisual.running&&angelVisual.rain.element.hidden'),true);
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:injection.identifier});
    assert.deepEqual(errors,[]);
    console.log('PASS: 14 cursor roles, 3 animated / 11 static, semantic cursors, compile/cancel, rain movement/pause/resume, two viewports, font failure fallback');
}finally{
    if(socket?.readyState===WebSocket.OPEN){try{await send('Browser.close');}catch(_){}socket.close();}
    await until(()=>child.exitCode!==null,'Edge exit',5000).catch(()=>child.kill());
    assert.equal(dirname(resolve(profile)),resolve(tmpdir()),'只清理已確認的臨時profile');
    await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});
    for(const task of pending.values())clearTimeout(task.timer);
}
