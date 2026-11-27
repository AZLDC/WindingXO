// 保留來源比例的局部曲面修整；只供離線轉檔，瀏覽器不載入。
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

export function refineSurface(input){
    const vertices=[],lookup=new Map();
    const remap=input.vertices.map(p=>{
        const key=p.map(v=>v.toFixed(5)).join(',');
        if(!lookup.has(key)){lookup.set(key,vertices.length);vertices.push([...p]);}
        return lookup.get(key);
    });
    const points=vertices.map(p=>[...p]),faces=input.faces.map(([a,b,c,...tags])=>[remap[a],remap[b],remap[c],...tags]);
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
    return {vertices:points,faces,adjustments:{subdivisionPasses:0,roundedBackVertices:rounded,originalBodyMaxDisplacement:0,originalFaceMaxDisplacement:0}};
}
