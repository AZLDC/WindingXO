'use strict';

// 細網格由片段著色器產生；GPU提交面數等於載入的網格，不為顯示線加面。
class AvatarRenderer {
    // 依夾角加權，避免後腦的長三角面支配周圍法線。
    static vertexNormals(vertices,faces) {
        const normals=vertices.map(()=>[0,0,0]);
        for(const [a,b,c] of faces){
            const ids=[a,b,c],p=vertices[a],u=vertices[b].map((v,i)=>v-p[i]),v=vertices[c].map((value,i)=>value-p[i]);
            const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...cross);
            if(length<1e-12)continue;
            for(let k=0;k<3;k++){
                const point=vertices[ids[k]],left=vertices[ids[(k+1)%3]].map((x,i)=>x-point[i]),right=vertices[ids[(k+2)%3]].map((x,i)=>x-point[i]);
                const cosine=left.reduce((sum,x,i)=>sum+x*right[i],0)/(Math.hypot(...left)*Math.hypot(...right));
                const weight=Math.acos(Math.max(-1,Math.min(1,cosine)));
                normals[ids[k]].forEach((_,i)=>normals[ids[k]][i]+=cross[i]/length*weight);
            }
        }
        return normals.map(normal=>{const length=Math.hypot(...normal);return length>1e-12?normal.map(value=>value/length):[0,0,1];});
    }

    static create(vertices,faces) {
        try { return new AvatarRenderer(vertices,faces); }
        catch (_) { return null; }
    }

    constructor(vertices,faces) {
        this.canvas=document.createElement('canvas');
        this.gl=this.canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
        if(!this.gl || !this.gl.getExtension('OES_standard_derivatives'))throw new Error('WebGL derivatives unavailable');
        this.data=[];
        this.normals=AvatarRenderer.vertexNormals(vertices,faces);
        this.stride=11;
        const parts=['head','torso','arms','legs'];
        for(const [a,b,c,part] of faces){
            const points=[vertices[a],vertices[b],vertices[c]];
            const longest=Math.max(...points.map((p,i)=>Math.hypot(...p.map((v,j)=>v-points[(i+1)%3][j]))));
            const divisions=Math.min(12,Math.max(1,Math.ceil(longest/.18)));
            [a,b,c].forEach((index,i)=>this.data.push(...vertices[index],...this.normals[index],...[0,1,2].map(j=>i===j?1:0),parts.indexOf(part),divisions));
        }
        this.triangles=faces.length;
        this.initialize();
        this.canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
        this.canvas.addEventListener('webglcontextrestored',()=>this.initialize());
    }

    initialize() {
        const gl=this.gl;
        if(!gl.getExtension('OES_standard_derivatives'))throw new Error('WebGL derivatives unavailable');
        const shader=(type,source)=>{
            const result=gl.createShader(type);gl.shaderSource(result,source);gl.compileShader(result);
            if(!gl.getShaderParameter(result,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(result));
            return result;
        };
        const vertex=shader(gl.VERTEX_SHADER,`
            attribute vec3 position;
            attribute vec3 normal;
            attribute vec3 barycentric;
            attribute float part;
            attribute float divisions;
            uniform vec4 layout;
            uniform vec3 viewport;
            varying vec3 bary;
            varying float region;
            varying float grid;
            varying float height;
            varying vec3 surfaceNormal;
            varying vec3 modelPosition;
            void main(){
                float s=sin(viewport.z),c=cos(viewport.z);
                float x=position.x*c+position.z*s;
                float depth=9.0-(-position.x*s+position.z*c);
                gl_Position=vec4((layout.x*2.0/viewport.x-1.0)*depth+x*layout.z*18.0/viewport.x,
                    (1.0-layout.y*2.0/viewport.y)*depth+position.y*layout.z*18.0/viewport.y,
                    21.0/19.0*depth-40.0/19.0,depth);
                bary=barycentric;region=part;grid=divisions;height=position.y;
                surfaceNormal=vec3(normal.x*c+normal.z*s,normal.y,-normal.x*s+normal.z*c);
                modelPosition=position;
            }
        `);
        const fragment=shader(gl.FRAGMENT_SHADER,`
            #extension GL_OES_standard_derivatives : enable
            precision mediump float;
            varying vec3 bary;
            varying float region;
            varying float grid;
            varying float height;
            varying vec3 surfaceNormal;
            varying vec3 modelPosition;
            uniform vec2 state;
            void main(){
                vec3 coordinate=bary*grid;
                if(region<0.5){
                    float u=atan(modelPosition.x,modelPosition.z+0.19)*(24.0/6.2831853);
                    float v=(modelPosition.y-2.58)*10.0;
                    coordinate=vec3(u,0.5*u+0.8660254*v,0.5*u-0.8660254*v);
                }
                vec3 distance=abs(fract(coordinate+0.5)-0.5);
                vec3 width=max(fwidth(coordinate),vec3(0.0001));
                bool selected=abs(region-state.x)<0.5;
                vec3 edge=smoothstep(vec3(0.0),width*(selected?0.8:0.6),distance);
                float ink=1.0-min(min(edge.x,edge.y),edge.z);
                float scan=1.0-smoothstep(0.0,0.28,abs(height+sin(state.y*0.7)*3.4));
                vec3 line=mix(selected?vec3(1.0,0.59,0.80):vec3(0.96,0.26,0.56),
                    selected?vec3(1.0,0.88,0.95):vec3(1.0,0.67,0.86),scan);
                vec3 n=normalize(surfaceNormal);
                float diffuse=max(dot(n,normalize(vec3(-0.35,0.6,1.0))),0.0);
                float rim=pow(1.0-abs(n.z),2.0);
                vec3 surface=vec3(0.17,0.035,0.1)*(0.55+0.85*diffuse)+vec3(0.055,0.012,0.035)*rim;
                gl_FragColor=vec4(mix(surface,line*(0.65+0.35*diffuse),ink*(selected?0.88:0.67)),1.0);
            }
        `);
        this.program=gl.createProgram();gl.attachShader(this.program,vertex);gl.attachShader(this.program,fragment);gl.linkProgram(this.program);
        gl.deleteShader(vertex);gl.deleteShader(fragment);
        if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(this.program));
        gl.useProgram(this.program);
        this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(this.data),gl.STATIC_DRAW);
        for(const [name,size,offset] of [['position',3,0],['normal',3,3],['barycentric',3,6],['part',1,9],['divisions',1,10]]){
            const location=gl.getAttribLocation(this.program,name);
            gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,this.stride*4,offset*4);
        }
        this.uniforms=Object.fromEntries(['layout','viewport','state'].map(name=>[name,gl.getUniformLocation(this.program,name)]));
        gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.clearColor(0,0,0,0);
    }

    draw(ctx,width,height,ratio,layout,angle,region,time) {
        const gl=this.gl;
        if(gl.isContextLost())return false;
        const w=Math.round(width*ratio),h=Math.round(height*ratio);
        if(this.canvas.width!==w || this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
        gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.useProgram(this.program);
        gl.uniform4f(this.uniforms.layout,layout.cx,layout.cy,layout.scale,0);
        gl.uniform3f(this.uniforms.viewport,width,height,angle);
        gl.uniform2f(this.uniforms.state,['head','torso','arms','legs'].indexOf(region),time);
        gl.drawArrays(gl.TRIANGLES,0,this.triangles*3);
        ctx.drawImage(this.canvas,0,0,width,height);
        return true;
    }
}
window.AvatarRenderer=AvatarRenderer;
