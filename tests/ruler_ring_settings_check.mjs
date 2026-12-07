import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({window:{}});
vm.runInContext(readFileSync('assets/js/ruler-layout.js','utf8'),context);
vm.runInContext(readFileSync('assets/js/angel-visual.js','utf8'),context);
const api=context.window.AngelRulerLayout,layout=api.normalize();
for(const [key,count] of [['left',4],['top',3],['bottom',3]]){
    assert.equal(layout.groups[key].rings.length,count);
    assert.equal(layout.groups[key].rings.at(-1).tickStep,5);
    assert.equal(layout.groups[key].rings[0].tickStep,1);
}
layout.groups.top.rings[1]={outerWidth:3,innerWidth:.7,tickWidth:.4,tickStep:7};
const normalized=api.normalize(JSON.parse(JSON.stringify(layout)));
assert.equal(normalized.groups.top.rings[1].tickStep,7);
assert.equal(normalized.groups.top.rings[1].outerWidth,3);
assert.equal(api.normalize().groups.top.rings[1].outerWidth,1.6);
const prototype=vm.runInContext('AngelVisual.prototype',context);
function render(radius,style){
    const widths=[],labels=[];
    const ctx=new Proxy({},{get:(target,key)=>key in target?target[key]:(...args)=>{
        if(key==='stroke')widths.push(target.lineWidth);
        if(key==='fillText')labels.push(args[0]);
    }});
    prototype.ring.call({ctx,rulerMetrics:prototype.rulerMetrics,rulerMaxFont:0},0,0,radius,0,360,.64,true,90,20,1,1,style);
    return {widths,labels};
}
const style={outerWidth:3,innerWidth:.7,tickWidth:.4,tickStep:5};
const small=render(40,style),large=render(200,style);
assert.equal(small.widths.length,146);
assert.equal(large.widths.length,small.widths.length,'半徑改變不自動調整刻度');
assert.equal(large.widths[0],3);assert.equal(large.widths[1],.7);
assert.deepEqual(small.labels,['0','90','180','270']);
assert.ok(render(200,{...style,tickStep:7}).labels.includes('90'),'不整除的間隔仍保留主要刻度');
assert.equal(render(200,{...style,outerWidth:0,innerWidth:0,tickWidth:0}).widths.length,0);
console.log('PASS: ten ring settings, fixed inner defaults, manual density across radii, independent widths and major labels');
