import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({window:{}});
vm.runInContext(readFileSync('assets/js/ruler-layout.js','utf8'),context);
const layout=context.window.AngelRulerLayout;
assert.equal(layout.normalize().groups.left.x,-.05);
const input=layout.normalize();
input.groups.top.x=-.3;input.groups.top.y=-.2;
assert.equal(layout.normalize(JSON.parse(JSON.stringify(input))).groups.top.y,-.2,'框外圓心需保留');
assert.equal(layout.normalize().groups.top.y,-.02,'草稿不可改動預設');
input.groups.left.x=99;input.groups.left.hole=-3;
const clamped=layout.normalize(input);
assert.equal(clamped.groups.left.x,1.3);assert.equal(clamped.groups.left.hole,.02);
assert.throws(()=>layout.normalize({version:2,groups:{}}));
assert.throws(()=>layout.normalize({version:1,groups:[]}));
for(const count of [3,4])for(const radius of [20,100,600]){
    const bands=layout.bands(radius,count,.12);
    assert.equal(bands.length,count);
    for(let i=1;i<count;i++)assert.ok(Math.abs(bands[i].radius-(bands[i-1].radius-bands[i-1].bandWidth-bands[i-1].gap))<1e-8);
    assert.ok(Math.abs(bands.at(-1).radius-bands.at(-1).bandWidth-radius*.12)<1e-8,'最內圈需到達設定的中央留白');
    assert.ok(bands.every(b=>b.bandWidth>0&&b.radius>b.bandWidth));
}
console.log('PASS: normalized ruler layout, offscreen centers, immutable defaults and contiguous wide bands');
