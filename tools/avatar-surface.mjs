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
    // 只切後腦跨越中段的長邊；相鄰兩面一起切開，避免接縫破洞。
    const cuts=new Map(),middle=3.08;
    for(const [a,b,c,part] of faces){
        if(part!=='head')continue;
        for(const [i,j] of [[a,b],[b,c],[c,a]]){
            const p=points[i],q=points[j];
            if(p[2]>=-.28||q[2]>=-.28||Math.max(Math.abs(p[0]),Math.abs(q[0]))>.31||(p[1]-middle)*(q[1]-middle)>=0)continue;
            const key=[Math.min(i,j),Math.max(i,j)].join(',');
            if(cuts.has(key))continue;
            const t=(middle-p[1])/(q[1]-p[1]),x=p[0]+(q[0]-p[0])*t;
            const rx=.41*Math.sqrt(1-((middle-3.02)/.66)**2),rz=.43*Math.sqrt(1-((middle-3.02)/.57)**2);
            const z=-.19-rz*Math.sqrt(Math.max(0,1-(x/rx)**2));
            cuts.set(key,{a:i,b:j,index:points.length});points.push([x,middle,z]);
        }
    }
    const originalFaces=faces.length;
    for(const {a,b,index} of cuts.values())faces=faces.flatMap(face=>{
        for(let k=0;k<3;k++){
            const i=face[k],j=face[(k+1)%3],other=face[(k+2)%3];
            if((i===a&&j===b)||(i===b&&j===a))return [[i,index,other,...face.slice(3)],[index,j,other,...face.slice(3)]];
        }
        return [face];
    });
    return {vertices:points,faces,adjustments:{subdivisionPasses:0,roundedBackVertices:rounded,addedRearVertices:cuts.size,addedRearTriangles:faces.length-originalFaces,originalBodyMaxDisplacement:0,originalFaceMaxDisplacement:0}};
}
