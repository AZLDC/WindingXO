// 幾何檢查不開瀏覽器，也不修改使用者提供的GLB。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {refineSurface} from '../tools/avatar-surface.mjs';
const context=vm.createContext({window:{}});
vm.runInContext(await readFile('assets/models/avatar-mesh.js','utf8'),context);
const mesh=context.window.createImportedMesh();
assert.equal(mesh.provenance.sourceTriangles,1022);
assert.equal(mesh.faces.length,1050,'後腦14片四邊側面只增加28個三角面');
assert.equal(mesh.vertices.length,528,'後腦每個邊界點各增加一個對應頂點');
assert.equal(mesh.adjustments.addedRearTriangles,28);
assert.equal(mesh.adjustments.addedRearVertices,14);
assert.equal(mesh.adjustments.subdivisionPasses,0,'禁止全身細分');
assert.equal(mesh.adjustments.originalBodyMaxDisplacement,0,'後腦修整不得改動身體');
assert.equal(mesh.adjustments.originalFaceMaxDisplacement,0,'前臉控制點不可改動');
assert(mesh.adjustments.roundedBackVertices>0,'後腦仍需局部補圓');
assert.equal(Math.max(...mesh.vertices.map(p=>p[1])),3.55,'頭頂高度不變');
for(const face of mesh.faces)assert(face.slice(0,3).every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertices.length));
const reference=JSON.parse(await readFile('tests/fixtures/avatar-lowpoly-pose.json','utf8'));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
assert.equal(hash(mesh.vertices.slice(0,514)),reference.originalControlHash,'原514個控制點保持不變');
assert.equal(hash(mesh.vertices.map((p,i)=>[i,...p]).filter(p=>p[2]<=2.55)),reference.bodySourceHash,'身體控制點不得改動');
assert.equal(hash(mesh.faces.filter(f=>f[3]!=='head')),reference.bodyFacesHash,'身體面數與連接不得改動');
const support=mesh.vertices.slice(514);
const {rearBoundary,rearPlaneNormal:n,rearPlaneCenter:center,rearCapCenter:cap}=mesh.adjustments;
assert.equal(rearBoundary.length,14);
assert.equal(new Set(rearBoundary).size,14,'每個邊界點只能對應一個新頂點');
assert(support.every(p=>p[1]>2.58&&p[2]<-.28),'新增點只能位於後腦');
assert(cap[1]>center[1]&&cap[2]<center[2],'縮面中心必須在後上方');
support.forEach((p,i)=>{
    assert(Math.abs(p.reduce((sum,v,j)=>sum+(v-cap[j])*n[j],0))<.000002,'小平面的頂點必須共面');
    const base=mesh.vertices[rearBoundary[i]],relative=base.map((v,j)=>v-center[j]);
    const distance=relative.reduce((sum,v,j)=>sum+v*n[j],0);
    assert(Math.hypot(...p.map((v,j)=>v-cap[j]-.6*(relative[j]-distance*n[j])))<.000002,'每個原邊界點必須對應縮小平面的一個頂點');
});
const capFaces=mesh.faces.filter(f=>f.slice(0,3).every(i=>i>=514));
assert.equal(capFaces.length,12,'保留完整較小平面，不收成單一尖點');
const baseNormal=[0,0,0];
for(const face of capFaces){
    const [p,q,r]=face.slice(0,3).map(i=>mesh.vertices[rearBoundary[i-514]]),u=q.map((v,i)=>v-p[i]),v=r.map((x,i)=>x-p[i]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    cross.forEach((x,i)=>baseNormal[i]+=x);
}
assert(baseNormal.reduce((sum,x,i)=>sum+x*n[i],0)/Math.hypot(...baseNormal)>.999999999,'平行方向必須來自原後腦，不能任意另設平面');
for(const [a,b,c] of capFaces){
    const p=mesh.vertices[a],u=mesh.vertices[b].map((v,i)=>v-p[i]),v=mesh.vertices[c].map((x,i)=>x-p[i]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...cross);
    assert(cross.reduce((sum,x,i)=>sum+x*n[i],0)/length>.999999,'縮面方向必須平行且朝外');
}
const edges=new Map();
for(const [a,b,c] of mesh.faces)for(const [i,j] of [[a,b],[b,c],[c,a]]){
    const key=[Math.min(i,j),Math.max(i,j)].join(',');edges.set(key,(edges.get(key)||0)+1);
}
assert([...edges.values()].every(n=>n===1||n===2),'共用邊不得重疊或出現分叉');
assert.equal([...edges.values()].filter(n=>n===1).length,6,'後腦補面不得新增破洞');
const sample={vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,0]],faces:[[3,1,2,'torso','skin']]};
const original=JSON.stringify(sample),refined=refineSurface(sample);
assert.equal(JSON.stringify(sample),original,'轉檔不修改輸入');
assert.equal(refined.faces.length,1,'單面輸入不可被細分');
assert.equal(refined.vertices.length,3,'僅合併重複位置');
assert.deepEqual(refined.vertices,sample.vertices.slice(0,3));
console.log('PASS: parallel inset rear cap, paired boundary vertices, triangle budget, intact seams and protected body/front');
