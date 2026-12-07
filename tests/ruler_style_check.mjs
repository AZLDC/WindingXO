import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({window:{}});
vm.runInContext(readFileSync('assets/js/ruler-layout.js','utf8'),context);
vm.runInContext(readFileSync('assets/js/angel-visual.js','utf8'),context);
const layout=context.window.AngelRulerLayout.normalize();
assert.deepEqual(JSON.parse(JSON.stringify({version:layout.version,groups:Object.fromEntries(Object.entries(layout.groups).map(([key,{rings,...group}])=>[key,group]))})),{version:1,groups:{
    left:{x:-.05,y:.5,scale:.6,hole:.12,brightness:2,speeds:[5,3,4,1]},
    top:{x:-.025,y:-.02,scale:1.15,hole:.12,brightness:1.2,speeds:[4,2,3]},
    bottom:{x:1,y:1.06,scale:1.2,hole:.16,brightness:2,speeds:[5,2,3]}
}},'正式預設必須套用使用者提供的完整設定');
const prototype=vm.runInContext('AngelVisual.prototype',context);
function draw(front,brightness){
    const strokes=[],labels=[],fills=[];
    const ctx=new Proxy({},{get:(target,key)=>key in target?target[key]:()=>{
        if(key==='stroke')strokes.push({colour:target.strokeStyle,width:target.lineWidth});
        if(key==='fillText')labels.push(target.fillStyle);
        if(key==='fill')fills.push(target.fillStyle);
    }});
    prototype.ring.call({ctx,rulerMetrics:prototype.rulerMetrics,rulerMaxFont:0},0,0,200,0,360,front?.64:.28,front,30,60,brightness);
    return {strokes,labels,fills};
}
const a=draw(false,2),b=draw(true,.56),c=draw(false,2);
assert.deepEqual(a.strokes.map(s=>s.width),b.strokes.map(s=>s.width),'三組所有內外框及刻線粗細一致');
assert.deepEqual(a.strokes.map(s=>s.width),c.strokes.map(s=>s.width));
for(const ring of [a,b,c])for(const colour of [...ring.strokes.map(s=>s.colour),...ring.labels])assert.match(colour,/^rgb\(/,'尺線與數字必須使用不透明顏色');
assert.deepEqual(a.fills,[]);assert.deepEqual(c.fills,[]);
assert.deepEqual(b.fills,['rgba(3,20,33,0.3)'],'只有 B 的尺身半透明');
assert.notEqual(draw(true,.3).strokes[0].colour,b.strokes[0].colour,'亮度透過色彩調整');
console.log('PASS: approved defaults, uniform widths, opaque strokes/text, B-only translucent body and colour brightness');
function sample(brightness,reference){
    let colour;
    const ctx=new Proxy({},{get:(target,key)=>key in target?target[key]:()=>{if(key==='stroke')colour=target.strokeStyle;}});
    prototype.ring.call({ctx,rulerMetrics:prototype.rulerMetrics,rulerMaxFont:0},0,0,200,0,360,.64,true,30,60,brightness,reference);
    return {line:colour,label:ctx.fillStyle};
}
const base=sample(1.2,1.2),up=sample(1.8,1.2),down=sample(.6,1.2);
assert.notEqual(base.line,up.line);assert.notEqual(base.label,up.label);
assert.notEqual(base.line,down.line);assert.notEqual(base.label,down.label);
console.log('PASS: B stroke and label brighten and dim around current baseline');
