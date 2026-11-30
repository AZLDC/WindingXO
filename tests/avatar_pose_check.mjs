import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({window:{}});
for(const file of ['assets/models/avatar-mesh.js','assets/models/avatar-pose.js'])
    vm.runInContext(readFileSync(file,'utf8'),context);
const original=context.window.createImportedMesh(),before=JSON.stringify(original);
const posed=context.window.poseAvatar(original.vertices,original.faces);
const reference=JSON.parse(readFileSync('tests/fixtures/avatar-lowpoly-pose.json','utf8'));
assert.equal(posed.length,528,'只允許後腦新增14個縮面頂點');
assert.equal(JSON.stringify(original),before,'原模型不可被修改');
for(const [i,...expected] of reference.vertices){
    if(original.vertices[i][1]>2.55)continue;
    assert(Math.hypot(...expected.map((v,j)=>v-posed[i][j]))<.000002,'原低面控制點須保留核准的夾腋姿勢與手腿輪廓');
}
const mirrored=context.window.poseAvatar(original.vertices.map(([x,y,z])=>[-x,y,z]),original.faces);
posed.forEach(([x,y,z],i)=>{
    assert(posed[i].every(Number.isFinite));
    assert(Math.hypot(x+mirrored[i][0],y-mirrored[i][1],z-mirrored[i][2])<.00000001,'左右姿勢保持鏡射');
});
for(const [a,b,c] of original.faces){
    const p=posed[a],q=posed[b],r=posed[c],u=q.map((v,i)=>v-p[i]),v=r.map((v,i)=>v-p[i]);
    assert(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-10,'面不可塌陷');
}
const hands=posed.filter((_,i)=>Math.abs(original.vertices[i][0])>2.85);
assert(hands.every(([x,y,z])=>Math.abs(x)>.59&&Math.abs(x)<.98&&y<.1&&z<.5),'雙手維持已確認的放鬆下垂位置');
console.log('PASS: low-poly approved underarms/shoulders/hands, intact faces, symmetry and immutable source');
