// 無視窗Edge、臨時profile；不操作使用者瀏覽器或系統鍵鼠。
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const profile=await mkdtemp(join(tmpdir(),'winding-avatar-'));
const output=resolve('.scratch/local/avatar-lowpoly');await mkdir(output,{recursive:true});
const child=spawn(process.env.WINDING_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],
    {windowsHide:true,stdio:'ignore'});
let socket,id=0;
const pending=new Map(),errors=[],audit=[],performance=[];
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
async function measure(name,object='angelVisual'){
    const metrics=async()=>Object.fromEntries((await send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
    await delay(300);const before=await metrics();
    const frames=await evaluate(`${object}.frames`),start=Date.now();await delay(2400);const after=await metrics();
    performance.push({name,wallMs:Date.now()-start,frames:(await evaluate(`${object}.frames`))-frames,
        taskMs:(after.TaskDuration-before.TaskDuration)*1000,scriptMs:(after.ScriptDuration-before.ScriptDuration)*1000});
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
    for(const [width,height] of [[1280,800],[390,844]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await open();
        const mesh=await evaluate('({vertices:angelVisual.vertices.length,faces:angelVisual.faces.length,renderer:angelVisual.canvas.dataset.renderer,triangles:angelVisual.avatarRenderer?.triangles})');
        assert.equal(mesh.vertices,528);assert.equal(mesh.faces,1050);assert.equal(mesh.renderer,'webgl');assert.equal(mesh.triangles,mesh.faces);
        if(width===1280)await measure('low-poly-shader');
        assert.equal(await evaluate('angelVisual.avatarRenderer.normals.length'),528);
        assert.equal(await evaluate('angelVisual.avatarRenderer.gl.getAttribLocation(angelVisual.avatarRenderer.program,"normal")>=0'),true,'實際Shader必須讀取法線attribute');

        await evaluate('angelVisual.stop()');
        for(const [name,phase] of [['front',0],['side',.25],['back',.5],['other-side',.75],['rear-quarter',.625]]){
            await evaluate(`angelVisual.draw(${phase}*angelVisual.rotationPeriod)`);
            const visible=await evaluate(`(()=>{const a=angelVisual.avatarRenderer,c=a.canvas.getContext('webgl'),p=new Uint8Array(a.canvas.width*a.canvas.height*4);c.readPixels(0,0,a.canvas.width,a.canvas.height,c.RGBA,c.UNSIGNED_BYTE,p);let count=0;for(let i=3;i<p.length;i+=4)if(p[i])count++;return count;})()`);
            assert(visible>300,'各方向必須實際畫出人形');await screenshot(`${width}-${name}`);
            if(width===1280){
                const png=await evaluate(`(()=>{
                    const c=document.createElement('canvas');c.width=c.height=480;const ctx=c.getContext('2d');ctx.fillStyle='#03101b';ctx.fillRect(0,0,480,480);
                    const angle=${phase}*Math.PI*2,points=angelVisual.vertices.filter(p=>p[1]>2.58).map(([x,y,z])=>{const depth=-x*Math.sin(angle)+z*Math.cos(angle),factor=9/(9-depth);return [(x*Math.cos(angle)+z*Math.sin(angle))*factor,-y*factor];});
                    const min=[0,1].map(i=>Math.min(...points.map(p=>p[i]))),max=[0,1].map(i=>Math.max(...points.map(p=>p[i]))),scale=Math.min(420/(max[0]-min[0]),420/(max[1]-min[1]));
                    angelVisual.avatarRenderer.draw(ctx,480,480,1,{cx:240-(min[0]+max[0])*scale/2,cy:240-(min[1]+max[1])*scale/2,scale},angle,'head',0);
                    return c.toDataURL('image/png').split(',')[1];
                })()`);
                await writeFile(join(output,`head-${name}.png`),Buffer.from(png,'base64'));
            }

        }
        const colors=[];
        for(const region of ['head','torso','arms','legs']){
            await evaluate(`document.querySelector('[data-region="${region}"]').click();angelVisual.draw(0)`);
            assert.equal(await evaluate('angelVisual.region'),region);
            colors.push(await evaluate(`(()=>{const a=angelVisual.avatarRenderer,g=a.gl,p=new Uint8Array(a.canvas.width*a.canvas.height*4);g.readPixels(0,0,a.canvas.width,a.canvas.height,g.RGBA,g.UNSIGNED_BYTE,p);return p.reduce((sum,value,i)=>sum+value*(i%4+1),0);})()`));
        }
        assert.equal(new Set(colors).size,4,'切換部位必須改變Shader實際像素');
        const normalLighting=await evaluate(`(()=>{
            const a=angelVisual.avatarRenderer,g=a.gl;
            const c=document.createElement('canvas');c.width=c.height=480;const ctx=c.getContext('2d');
            const digest=()=>{a.draw(ctx,480,480,1,{cx:240,cy:240+3.08*500,scale:500},0,'head',0);const p=new Uint8Array(480*480*4);g.readPixels(0,0,480,480,g.RGBA,g.UNSIGNED_BYTE,p);return p.reduce((sum,value,i)=>sum+value*(i%4+1),0);};
            const smooth=digest(),flat=new Float32Array(a.data);
            for(let i=0;i<flat.length;i+=a.stride){flat[i+3]=0;flat[i+4]=0;flat[i+5]=1;}
            g.bindBuffer(g.ARRAY_BUFFER,a.buffer);g.bufferSubData(g.ARRAY_BUFFER,0,flat);const uniform=digest();
            g.bufferSubData(g.ARRAY_BUFFER,0,new Float32Array(a.data));angelVisual.draw(0);
            return smooth!==uniform;
        })()`);
        assert(normalLighting,'法線必須實際影響頭部GPU光照像素，不能只上傳不用');

        const layout=await evaluate(`(()=>{
            const selectors=['.visual-heading','.angel-details','#regionControls','#fileSidebar'];
            const items=selectors.map(s=>({s,r:document.querySelector(s).getBoundingClientRect()}));
            const l=angelVisual.humanLayout(),canvas=angelVisual.canvas.getBoundingClientRect(),points=[];
            for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(const [x,y,z] of angelVisual.vertices){
                const px=x*Math.cos(angle)+z*Math.sin(angle),depth=-x*Math.sin(angle)+z*Math.cos(angle),factor=9/(9-depth);
                points.push([canvas.left+l.cx+px*l.scale*factor,canvas.top+l.cy-y*l.scale*factor]);
            }
            const model={left:Math.min(...points.map(p=>p[0])),right:Math.max(...points.map(p=>p[0])),top:Math.min(...points.map(p=>p[1])),bottom:Math.max(...points.map(p=>p[1]))};
            const offscreen=items.filter(({r})=>r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5).map(x=>x.s);
            const overlap=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1;
            const overlaps=items.filter(({r})=>overlap(r,model)).map(x=>x.s);
            for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++)if(overlap(items[i].r,items[j].r))overlaps.push(items[i].s+'/'+items[j].s);
            return {offscreen,overlaps,clipped:model.left<canvas.left||model.right>canvas.right||model.top<canvas.top||model.bottom>canvas.bottom,overflow:document.documentElement.scrollWidth>innerWidth,model};
        })()`);
        assert.deepEqual(layout.offscreen,[]);assert.deepEqual(layout.overlaps,[]);assert.equal(layout.clipped,false);assert.equal(layout.overflow,false);
        audit.push({viewport:{width,height},overflow_count:Number(layout.overflow),offscreen_count:layout.offscreen.length,overlap_count:layout.overlaps.length,clipped_count:Number(layout.clipped),...layout});
        await evaluate('api("save_file","shader-check.txt","preserved",true).then(()=>api("read_file","shader-check.txt"))').then(value=>assert.equal(value,'preserved'));
        if(width===1280 && process.argv.includes('--compare')){
            await evaluate('window.newFactory=createImportedMesh;window.newPose=poseAvatar;');
            for(const file of ['assets/models/avatar-mesh.js','assets/models/avatar-pose.js','assets/js/angel-visual.js'])
                await evaluate(`(()=>{${await readFile(resolve('.scratch/local/avatar-lowpoly-before',file),'utf8')}})()`);
            await evaluate('window.baseline=new window.AngelVisual(document.getElementById("angelCanvas"));baseline.start()');
            await measure('previous-high-poly','baseline');await evaluate('baseline.stop();baseline.draw(0)');await screenshot('1280-previous-front');
            await evaluate('window.createImportedMesh=newFactory;window.poseAvatar=newPose;');
        }
        if(width===390){
            await evaluate('window.loss=angelVisual.avatarRenderer.gl.getExtension("WEBGL_lose_context");loss.loseContext()');
            await until(()=>evaluate('angelVisual.avatarRenderer.gl.isContextLost()'),'context lost');
            await evaluate('angelVisual.draw(0)');await screenshot('390-context-lost-fallback');
            await evaluate('loss.restoreContext()');
            await until(()=>evaluate('!angelVisual.avatarRenderer.gl.isContextLost()&&angelVisual.avatarRenderer.gl.isProgram(angelVisual.avatarRenderer.program)'),'context restored');
            await evaluate('angelVisual.draw(0)');
        }
    }
    const injection=await send('Page.addScriptToEvaluateOnNewDocument',{source:`const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'?null:original.call(this,type,...args);};`});
    await open();assert.equal(await evaluate('angelVisual.canvas.dataset.renderer'),'canvas2d');
    await evaluate('angelVisual.stop();angelVisual.draw(0)');await screenshot('390-fallback');
    assert.equal(await evaluate('angelVisual.faces.length'),1050);
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:injection.identifier});
    assert.deepEqual(errors,[]);
    await writeFile(join(output,'audit.json'),JSON.stringify({audit,performance},null,2));
    console.log(JSON.stringify({status:'PASS',checks:'triangle budget, WebGL pixels in five views including rear quarter, four regions, low-poly fallback, save/read and two layouts',performance},null,2));
}finally{
    if(socket?.readyState===WebSocket.OPEN){try{await send('Browser.close');}catch(_){}socket.close();}
    await until(()=>child.exitCode!==null,'Edge exit',5000).catch(()=>child.kill());
    assert.equal(dirname(resolve(profile)),resolve(tmpdir()),'只清理已確認的臨時profile');
    await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});
    for(const task of pending.values())clearTimeout(task.timer);
}
