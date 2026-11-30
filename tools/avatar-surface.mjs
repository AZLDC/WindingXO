// 保留來源比例的局部曲面修整；只供離線轉檔，瀏覽器不載入。
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

export function refineSurface(input){
    const vertices=[],lookup=new Map();
    const remap=input.vertices.map(p=>{
        const key=p.map(v=>v.toFixed(5)).join(',');
        if(!lookup.has(key)){lookup.set(key,vertices.length);vertices.push([...p]);}
        return lookup.get(key);
    });
    const points=vertices.map(p=>[...p]);
    let faces=input.faces.map(([a,b,c,...tags])=>[remap[a],remap[b],remap[c],...tags]);
    let rounded=0;
    for(const p of points){
        const [x,y,z]=p;
        if(y<=2.58||z>=-.28)continue;
        // 後腦原有的平板補成左右對稱橢圓弧；向外補圓，不挖掉原頭型。
        const rx=.41*Math.sqrt(Math.max(.18,1-((y-3.02)/.66)**2));
        const rz=.43*Math.sqrt(Math.max(0,1-((y-3.02)/.57)**2));
        const target=-.19-rz*Math.sqrt(Math.max(0,1-(x/rx)**2));
        const blend=smooth((-z-.28)/.16)*smooth((y-2.58)/.1)*smooth((3.56-y)/.06);
        const depth=Math.min(z,z+(target-z)*blend);
        if(depth<z-1e-8){p[2]=depth;rounded++;}
    }
    const normalOf=face=>{
        const [p,q,r]=face.slice(0,3).map(i=>points[i]),u=q.map((v,i)=>v-p[i]),v=r.map((x,i)=>x-p[i]);
        return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    };
    const patch=faces.filter(face=>{
        if(face[3]!=='head'||!face.slice(0,3).every(i=>points[i][1]>2.58&&points[i][2]<-.28))return false;
        const n=normalOf(face);return n[2]/Math.hypot(...n)<-.8;
    });
    let capInfo={};
    if(patch.length){
        const edges=new Map(),normal=[0,0,0],center=[0,0,0];let area=0;
        for(const face of patch){
            const n=normalOf(face),weight=Math.hypot(...n);area+=weight;
            for(let i=0;i<3;i++){normal[i]+=n[i];center[i]+=face.slice(0,3).reduce((sum,j)=>sum+points[j][i],0)/3*weight;}
            for(const [a,b] of [[face[0],face[1]],[face[1],face[2]],[face[2],face[0]]]){
                const key=[Math.min(a,b),Math.max(a,b)].join(',');
                if(edges.has(key))edges.get(key).count++;
                else edges.set(key,{a,b,count:1});
            }
        }
        const length=Math.hypot(...normal),n=normal.map(v=>v/length),origin=center.map(v=>v/area);
        const boundary=[...edges.values()].filter(edge=>edge.count===1),scale=.60,lift=.02,depth=.18;
        const cap=origin.map((v,i)=>v+n[i]*depth+(i===1?lift:0)),mapping=new Map();
        // 原後腦略非共面；縮面投影到同一參考平面，保留一一對應的邊界而不收成尖點。
        for(const {a} of boundary){
            const relative=points[a].map((v,i)=>v-origin[i]),distance=relative.reduce((sum,v,i)=>sum+v*n[i],0);
            mapping.set(a,points.length);points.push(cap.map((v,i)=>v+scale*(relative[i]-distance*n[i])));
        }
        const selected=new Set(patch);
        faces=faces.map(face=>{
            if(!selected.has(face))return face;
            if(face.slice(0,3).some(i=>!mapping.has(i)))throw new Error('Rear panel has unsupported interior vertices');
            return [...face.slice(0,3).map(i=>mapping.get(i)),...face.slice(3)];
        });
        for(const {a,b} of boundary){
            const c=mapping.get(b),d=mapping.get(a),tags=patch[0].slice(3);
            faces.push([a,b,c,...tags],[a,c,d,...tags]);
        }
        capInfo={rearBoundary:boundary.map(edge=>edge.a),rearPlaneNormal:n,rearPlaneCenter:origin,rearCapCenter:cap,rearScale:scale,rearLift:lift,rearDepth:depth};
    }
    return {vertices:points,faces,adjustments:{subdivisionPasses:0,roundedBackVertices:rounded,addedRearVertices:points.length-vertices.length,addedRearTriangles:faces.length-input.faces.length,originalBodyMaxDisplacement:0,originalFaceMaxDisplacement:0,...capInfo}};
}
