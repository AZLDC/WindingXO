import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({window:{}});
vm.runInContext(readFileSync('assets/js/ruler-layout.js','utf8'),context);
const api=context.window.AngelRulerLayout;
assert.equal(typeof api.geometry,'function');
const base=api.normalize();
const geometry=(key,w,h)=>api.geometry(key,base.groups[key],w,h);
const original=Object.fromEntries(Object.keys(base.groups).map(key=>[key,geometry(key,1066,744)]));
const close=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-7,label+': '+a+' / '+b);
close(original.left.x,-53.3,'基準尺寸保持現有A圓心X');
close(original.left.y,372,'基準尺寸保持現有A圓心Y');
close(original.top.x,-26.65,'基準尺寸保持現有B圓心X');
close(original.top.y,-14.88,'基準尺寸保持現有B圓心Y');
for(const [w,h] of [[1600,744],[1066,1200],[533,372],[266,783],[1920,1080]]){
    const scale=Math.min(w/1066,h/744),a=geometry('left',w,h),b=geometry('top',w,h),c=geometry('bottom',w,h);
    for(const [key,result] of [['left',a],['top',b]]){
        close(result.x,original[key].x*scale,key+'固定左上錨點X');
        close(result.y,original[key].y*scale,key+'固定左上錨點Y');
        close(result.radius,original[key].radius*scale,key+'同尺度半徑');
    }
    close(c.x-w,(original.bottom.x-1066)*scale,'C右錨點');
    close(c.y-h,(original.bottom.y-744)*scale,'C下錨點');
    close(c.radius,original.bottom.radius*scale,'C同尺度半徑');
    const distance=Math.hypot(a.x-b.x,a.y-b.y);
    close(distance/a.radius,Math.hypot(original.left.x-original.top.x,original.left.y-original.top.y)/original.left.radius,'A/B重疊關係不隨比例漂移');
    assert.ok(distance<a.radius+b.radius&&distance>Math.abs(a.radius-b.radius),'A/B持續局部重疊');
}
assert.throws(()=>geometry('left',0,744));
console.log('PASS: reference layout unchanged, A/B top-left anchor, C bottom-right anchor, shared scale and preserved overlap across five aspect ratios');
