'use strict';

// 細網格由片段著色器產生；GPU緩衝中的三角面數始終等於來源模型。
class AvatarRenderer {
    static create(vertices,faces) {
        try { return new AvatarRenderer(vertices,faces); }
        catch (_) { return null; }
    }

    constructor(vertices,faces) {
        this.canvas=document.createElement('canvas');
        this.gl=this.canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
        if(!this.gl || !this.gl.getExtension('OES_standard_derivatives'))throw new Error('WebGL derivatives unavailable');
        this.data=[];
        const parts=['head','torso','arms','legs'];
        for(const [a,b,c,part] of faces){
            const points=[vertices[a],vertices[b],vertices[c]];
            const longest=Math.max(...points.map((p,i)=>Math.hypot(...p.map((v,j)=>v-points[(i+1)%3][j]))));
            const divisions=Math.min(12,Math.max(1,Math.ceil(longest/.18)));
            points.forEach((p,i)=>this.data.push(...p,...[0,1,2].map(j=>i===j?1:0),parts.indexOf(part),divisions));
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
            attribute vec3 barycentric;
            attribute float part;
            attribute float divisions;
            uniform vec4 layout;
            uniform vec3 viewport;
            varying vec3 bary;
            varying float region;
            varying float grid;
            varying float height;
            void main(){
                float s=sin(viewport.z),c=cos(viewport.z);
                float x=position.x*c+position.z*s;
                float depth=9.0-(-position.x*s+position.z*c);
                gl_Position=vec4((layout.x*2.0/viewport.x-1.0)*depth+x*layout.z*18.0/viewport.x,
                    (1.0-layout.y*2.0/viewport.y)*depth+position.y*layout.z*18.0/viewport.y,
                    21.0/19.0*depth-40.0/19.0,depth);
                bary=barycentric;region=part;grid=divisions;height=position.y;
            }
        `);
        const fragment=shader(gl.FRAGMENT_SHADER,`
            #extension GL_OES_standard_derivatives : enable
            precision mediump float;
            varying vec3 bary;
            varying float region;
            varying float grid;
            varying float height;
            uniform vec2 state;
            void main(){
                vec3 coordinate=bary*grid;
                vec3 distance=abs(fract(coordinate+0.5)-0.5);
                vec3 width=max(fwidth(coordinate),vec3(0.0001));
                bool selected=abs(region-state.x)<0.5;
                vec3 edge=smoothstep(vec3(0.0),width*(selected?0.8:0.6),distance);
                float ink=1.0-min(min(edge.x,edge.y),edge.z);
                float scan=1.0-smoothstep(0.0,0.28,abs(height+sin(state.y*0.7)*3.4));
                vec3 line=mix(selected?vec3(1.0,0.59,0.80):vec3(0.96,0.26,0.56),
                    selected?vec3(1.0,0.88,0.95):vec3(1.0,0.67,0.86),scan);
                gl_FragColor=vec4(mix(vec3(0.137,0.043,0.106),line,ink*(selected?0.88:0.67)),1.0);
            }
        `);
        this.program=gl.createProgram();gl.attachShader(this.program,vertex);gl.attachShader(this.program,fragment);gl.linkProgram(this.program);
        gl.deleteShader(vertex);gl.deleteShader(fragment);
        if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(this.program));
        gl.useProgram(this.program);
        this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(this.data),gl.STATIC_DRAW);
        for(const [name,size,offset] of [['position',3,0],['barycentric',3,3],['part',1,6],['divisions',1,7]]){
            const location=gl.getAttribLocation(this.program,name);
            gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,32,offset*4);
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
