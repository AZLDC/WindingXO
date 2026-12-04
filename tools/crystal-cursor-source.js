'use strict';
(() => {
// 旋轉水晶游標幾何來源：中空、V字凹尾，點擊尖端固定於3,2。
const A=[3,2],outer=[A,[28,13],[15,14.7],[11,25]],inner=[[6.2,6],[21.8,12.5],[13.2,12.9],[11.5,19.6]];
const corners=outer.length;
const center=[14,13.3],inset=(p,t)=>p.map((v,i)=>v+(center[i]-v)*t);
const loops=[outer.map(p=>[...p,0]),outer.map(p=>[...inset(p,.035),.85]),inner.map(p=>[...p,.85]),inner.map(p=>[...p,0]),outer.map(p=>[...inset(p,.035),-.85]),inner.map(p=>[...p,-.85])];
const points=loops.flat(),faces=[];
for(const [a,b] of [[0,1],[1,2],[2,3],[0,4],[4,5],[5,3]])for(let i=0;i<corners;i++)faces.push([a*corners+i,b*corners+i,b*corners+(i+1)%corners,a*corners+(i+1)%corners]);
const axis=[.696,.718],side=[-.718,.696];
function crystal(angle){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d'),s=Math.sin(angle),c=Math.cos(angle);
    const projected=points.map(([x,y,z])=>{
        const dx=x-A[0],dy=y-A[1],t=dx*axis[0]+dy*axis[1],r=dx*side[0]+dy*side[1];
        const u=r*c+z*s,depth=-r*s+z*c;
        return [A[0]+t*axis[0]+u*side[0],A[1]+t*axis[1]+u*side[1],depth];
    });
    const ordered=faces.map(ids=>{
        const p=ids.map(i=>projected[i]),u=p[1].map((v,i)=>v-p[0][i]),v=p[2].map((n,i)=>n-p[0][i]);
        const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...normal)||1;
        const facing=Math.abs(normal[2]/length),shine=Math.max(0,(-normal[0]+normal[1]*-.5+Math.abs(normal[2]))/length);
        return {p,facing,shine,depth:p.reduce((a,q)=>a+q[2],0)/p.length};
    }).sort((a,b)=>a.depth-b.depth);
    for(const {p,facing,shine,depth} of ordered){
        ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);for(const q of p.slice(1))ctx.lineTo(q[0],q[1]);ctx.closePath();
        const brightness=Math.min(1,.5+shine*.4);
        ctx.fillStyle=`rgba(${Math.round(145+brightness*105)},${Math.round(207+brightness*47)},255,${.36+facing*.46})`;ctx.fill();
        ctx.strokeStyle=depth>=0?'rgba(232,255,255,.85)':'rgba(83,170,197,.5)';ctx.lineWidth=.32;ctx.stroke();
    }
    return canvas;
}
const count=90;
function symbol(role){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d');
    const gradient=ctx.createLinearGradient(3,2,28,30);
    gradient.addColorStop(0,'#f1fcff');gradient.addColorStop(.4,'#a9dfff');gradient.addColorStop(.65,'#76b2d9');gradient.addColorStop(1,'#e6f7ff');
    ctx.strokeStyle=gradient;ctx.fillStyle='#b9e8ff88';ctx.lineWidth=1.7;ctx.lineJoin='round';ctx.lineCap='round';
    const path=(points,fill=false)=>{ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);if(fill)ctx.closePath();if(fill)ctx.fill();ctx.stroke();};
    const doubleArrow=angle=>{ctx.save();ctx.translate(16,16);ctx.rotate(angle);path([[0,-13],[-4,-8],[-1.2,-8],[-1.2,8],[-4,8],[0,13],[4,8],[1.2,8],[1.2,-8],[4,-8]],true);ctx.restore();};
    if(role==='helpsel'){
        ctx.drawImage(crystal(0),0,0);ctx.font='bold 17px Arial';ctx.lineWidth=2.5;ctx.strokeStyle='#0a2548';ctx.strokeText('?',21,30);ctx.fillStyle='#d9f3ff';ctx.fillText('?',21,30);
    }else if(role==='cross'){
        path([[16,2],[16,11]]);path([[16,21],[16,30]]);path([[2,16],[11,16]]);path([[21,16],[30,16]]);
        ctx.strokeRect(13,13,6,6);
    }else if(role==='i'){
        path([[10,4],[14,4],[16,6],[18,4],[22,4]]);path([[16,6],[16,26]]);path([[10,28],[14,28],[16,26],[18,28],[22,28]]);
    }else if(role==='unavail'){
        ctx.beginPath();ctx.arc(16,16,11,0,Math.PI*2);ctx.stroke();path([[8,8],[24,24]]);
    }else if(['ns','ew','nesw','nwse'].includes(role)){
        doubleArrow({ns:0,ew:Math.PI/2,nesw:Math.PI/4,nwse:-Math.PI/4}[role]);
    }else if(role==='move'){
        ctx.lineWidth=1.3;for(const angle of [0,Math.PI/2]){ctx.save();ctx.translate(16,16);ctx.rotate(angle);path([[0,-13],[-4,-8],[0,-10],[4,-8],[0,-13]]);path([[0,-10],[0,10]]);path([[0,13],[-4,8],[0,10],[4,8],[0,13]]);ctx.restore();}
    }else if(role==='up'){
        path([[16,3],[6,15],[13,13],[13,28],[19,28],[19,13],[26,15]],true);
    }else if(role==='link'){
        path([[13,28],[7,19],[7,16],[9,15],[13,19],[13,5],[14,3],[16,3],[17,5],[17,13],[19,11],[21,12],[22,14],[24,13],[26,15],[27,15],[28,17],[27,25],[24,29]],true);
        path([[17,14],[17,20]]);path([[21,15],[21,21]]);path([[25,17],[24,22]]);
    }
    return canvas;
}
window.createCrystalCursorSet=()=>{
    const result={},flat=crystal(0);
    for(const role of ['arrow','helpsel','working','busy','cross','i','unavail','ns','ew','nesw','nwse','move','up','link']){
        const hotspot=['arrow','helpsel','working','busy'].includes(role)?[3,2]:role==='link'?[15,3]:role==='up'?[16,3]:[16,16];
        let frames;
        if(role==='arrow'||role==='working'){
            const total=role==='arrow'?120:count;
            frames=Array.from({length:total},(_,i)=>crystal(i/total*Math.PI*2));
        }
        else if(role==='busy')frames=Array.from({length:count},(_,i)=>{
            // 躺平後只繞固定尖端做平面剛體旋轉；不改形狀、不翻轉方向。
            const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
            const ctx=canvas.getContext('2d');ctx.translate(3,2);ctx.rotate(Math.sin(i/count*Math.PI*2)*7*Math.PI/180);ctx.translate(-3,-2);ctx.drawImage(flat,0,0);return canvas;
        });
        else frames=[role==='arrow'?flat:symbol(role)];
        result[role]={hotspot,duration:role==='arrow'?2000:frames.length>1?1500:0,frames:frames.map(c=>c.toDataURL('image/png'))};
    }
    return result;
};
})();
