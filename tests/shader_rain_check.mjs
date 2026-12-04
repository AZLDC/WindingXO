// 無視窗Edge、臨時profile；不操作使用者瀏覽器或系統鍵鼠。
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const profile=await mkdtemp(join(tmpdir(),'winding-cursor-rain-'));
const output=resolve('.scratch/local/shader-rain');await mkdir(output,{recursive:true});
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
    await until(()=>evaluate('angelVisual.rain.element.dataset.status==="ready"'),'rain ready');
    assert.equal(await evaluate('angelVisual.rain.element.tagName'),'CANVAS','瀑布必須使用Shader畫布');
    assert.equal(await evaluate('angelVisual.rain.element.dataset.renderer'),'webgl');
    assert.equal(await evaluate('document.querySelectorAll(".angel-rain-strip").length'),0);
    assert.equal(await evaluate('getComputedStyle(angelVisual.rain.element).transform'),'none','固定字格不能整片平移');
    await evaluate(`angelVisual.stop();angelVisual.rain.start();
        window.rainPixelsAt=value=>{
            const r=angelVisual.rain,g=r.gl;r.elapsed=value;r.lastTime=null;r.draw(value);
            const pixels=new Uint8Array(r.element.width*r.element.height*4);g.readPixels(0,0,r.element.width,r.element.height,g.RGBA,g.UNSIGNED_BYTE,pixels);
            let hash=2166136261,visible=0,blue=0;
            for(let i=0;i<pixels.length;i++){hash=Math.imul(hash^pixels[i],16777619);if(i%4===0&&pixels[i+3]>8){visible++;if(pixels[i+2]>pixels[i+1]&&pixels[i+2]>pixels[i])blue++;}}
            return {hash:hash>>>0,coverage:visible/(pixels.length/4),blue:blue/Math.max(1,visible),error:g.getError()};
        }`);
    const samples=[];for(const time of [0,.033,.2,.7])samples.push(await evaluate(`rainPixelsAt(${time})`));
    assert.equal(new Set(samples.map(s=>s.hash)).size,4,'字元／亮頭必須改變實際像素');
    for(const sample of samples){assert(sample.coverage>.01&&sample.coverage<.4,JSON.stringify(sample));assert(sample.blue>.98);assert.equal(sample.error,0);}
    const budget=await evaluate(`(()=>{const r=angelVisual.rain,g=r.gl,draw=g.drawArrays,upload=g.texImage2D;let calls=0,uploads=0;
        g.drawArrays=function(...args){calls++;return draw.apply(this,args)};g.texImage2D=function(...args){uploads++;return upload.apply(this,args)};
        for(let i=0;i<60;i++)r.draw(1+i/60);
        g.drawArrays=draw;g.texImage2D=upload;return {calls,uploads};})()`);
    assert.deepEqual(budget,{calls:60,uploads:0},'每格一次GPU提交，穩態不重傳字形');
    const capped=await evaluate(`(()=>{const r=angelVisual.rain,g=r.gl,draw=g.drawArrays;let calls=0;r.lastTime=null;
        g.drawArrays=function(...args){calls++;return draw.apply(this,args)};
        for(let i=0;i<144;i++)r.draw(10+i/144);
        g.drawArrays=draw;return calls;})()`);
    assert.equal(capped,60,'144Hz輸入時瀑布仍以每秒60幀提交');

    await evaluate('angelVisual.rain.stop();angelVisual.start()');
    for(const [width,height] of [[1280,800],[390,844]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
        await until(()=>evaluate('angelVisual.rain.width===document.getElementById("visualStage").clientWidth'),'shader resize');
        assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false);
        await screenshot(`${width}-shader-rain`);
    }
    await evaluate('angelVisual.stop();window.rainLoss=angelVisual.rain.gl.getExtension("WEBGL_lose_context");rainLoss.loseContext()');
    await until(()=>evaluate('angelVisual.rain.element.dataset.status==="context-lost"'),'context lost');
    assert.equal(await evaluate('angelVisual.rain.element.hidden'),true);
    await evaluate('rainLoss.restoreContext()');
    await until(()=>evaluate('angelVisual.rain.available&&angelVisual.rain.gl.isProgram(angelVisual.rain.program)'),'context restored while paused');
    assert.equal(await evaluate('angelVisual.rain.running'),false);
    await evaluate('angelVisual.start()');
    await until(()=>evaluate('angelVisual.rain.element.dataset.status==="ready"&&!angelVisual.rain.element.hidden'),'resume after context restore');
    const injection=await send('Page.addScriptToEvaluateOnNewDocument',{source:`const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'?null:original.call(this,type,...args)}`});
    await open();assert.equal(await evaluate('angelVisual.rain.element.dataset.status'),'webgl-unavailable');
    assert.equal(await evaluate('angelVisual.running&&angelVisual.rain.element.hidden&&angelVisual.canvas.dataset.renderer==="canvas2d"'),true);
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:injection.identifier});
    const delayed=await send('Page.addScriptToEvaluateOnNewDocument',{source:`const NativeFontFace=window.FontFace;window.FontFace=class{constructor(...args){this.inner=new NativeFontFace(...args)}load(){return new Promise((resolve,reject)=>{window.finishRainFont=()=>this.inner.load().then(resolve,reject)})}}`});
    await open();
    await until(()=>evaluate('typeof finishRainFont==="function"'),'delayed font');
    await evaluate('window.initialLoss=angelVisual.rain.gl.getExtension("WEBGL_lose_context");initialLoss.loseContext()');
    await until(()=>evaluate('angelVisual.rain.element.dataset.status==="context-lost"'),'initial context loss');
    await evaluate('finishRainFont();void 0');
    await until(()=>evaluate('angelVisual.rain.atlas&&!angelVisual.rain.ready'),'font completed while context lost');
    await evaluate('initialLoss.restoreContext()');
    await until(()=>evaluate('angelVisual.rain.ready&&angelVisual.rain.element.dataset.status==="ready"'),'first initialization recovered');
    assert.equal(await evaluate('angelVisual.running&&angelVisual.rain.available&&!angelVisual.rain.element.hidden'),true);
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:delayed.identifier});
    assert.deepEqual(errors,[]);
    await writeFile(join(output,'shader-audit.json'),JSON.stringify({samples,budget},null,2));
    console.log('PASS: shader pixels, blue palette, stationary grid, single GPU draw, zero steady uploads, two viewports, paused context restoration and WebGL fallback');

}finally{
    if(socket?.readyState===WebSocket.OPEN){try{await send('Browser.close');}catch(_){}socket.close();}
    await until(()=>child.exitCode!==null,'Edge exit',5000).catch(()=>child.kill());
    assert.equal(dirname(resolve(profile)),resolve(tmpdir()),'只清理已確認的臨時profile');
    await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});
    for(const task of pending.values())clearTimeout(task.timer);
}
