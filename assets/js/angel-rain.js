'use strict';

// 字形只上傳一次；每格僅送時間，由片段Shader在固定格點產生資料雨。
window.AngelRain=class AngelRain {
    constructor(stage){
        this.settings=window.AngelRulerLayout.normalizeRain();this.geometryDirty=false;
        this.stage=stage;this.running=false;this.ready=false;this.available=false;this.elapsed=0;this.lastTime=null;this.frames=0;
        this.element=document.createElement('canvas');this.element.className='angel-rain';
        this.element.setAttribute('aria-hidden','true');this.element.dataset.running='false';
        this.element.dataset.colour='487CFF';this.element.dataset.status='waiting';this.element.hidden=true;
        stage.prepend(this.element);
        this.gl=this.element.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true});
        if(!this.gl)this.element.dataset.status='webgl-unavailable';
        this.element.addEventListener('webglcontextlost',event=>{
            event.preventDefault();this.available=false;this.lastTime=null;this.element.hidden=true;this.element.dataset.status='context-lost';
        });
        this.element.addEventListener('webglcontextrestored',()=>{
            if(!this.atlas)return;
            try{this.initialize();this.resize(true);}catch(_){this.fail('shader-failed');}
        });
        this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(stage);
    }
    configure(input){
        if(input===this.configSource)return;
        this.configSource=input;
        const next=window.AngelRulerLayout.normalizeRain(input),previous=this.settings;
        if(Object.keys(next).every(key=>next[key]===previous[key]))return;
        this.settings=next;
        if(['width','height','density'].some(key=>next[key]!==previous[key]))this.geometryDirty=true;
        if(this.ready&&this.available){
            const running=this.running;this.running=true;
            try{this.resize();this.render();}finally{this.running=running;}
        }
    }
    fail(status){this.available=false;this.element.hidden=true;this.element.dataset.status=status;}
    start(){
        if(!this.gl)return;
        this.running=true;this.lastTime=null;this.element.dataset.running='true';
        if(this.ready){this.resize();return;}
        if(!this.loading){
            const data=window.windingRainFont;
            if(!data?.characters||!data?.url){this.fail('unavailable');return;}
            this.characters=data.characters;
            this.loading=new FontFace('Angel Rain Mono',`url("${data.url}")`).load().then(font=>{
                document.fonts.add(font);this.buildAtlas();
                try{this.initialize();return true;}catch(_){this.fail('shader-failed');return false;}
            }).catch(()=>{this.fail('font-failed');return false;});
        }
        this.loading.then(ready=>{if(ready)this.resize();});
    }
    stop(){this.running=false;this.lastTime=null;this.element.dataset.running='false';}
    buildAtlas(){
        const tile=32,columns=16;
        this.atlas=document.createElement('canvas');this.atlas.width=tile*columns;this.atlas.height=tile*Math.ceil(this.characters.length/columns);
        const ctx=this.atlas.getContext('2d');ctx.fillStyle='#fff';ctx.font=`${tile}px "Angel Rain Mono"`;ctx.textBaseline='top';
        [...this.characters].forEach((char,i)=>ctx.fillText(char,(i%columns)*tile,Math.floor(i/columns)*tile));
    }
    initialize(){
        const gl=this.gl,shaders=[];
        const compile=(type,source)=>{
            const shader=gl.createShader(type);if(!shader)throw new Error('Cannot allocate rain shader');
            shaders.push(shader);gl.shaderSource(shader,source);gl.compileShader(shader);
            if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
            return shader;
        };
        const precision=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT).precision>0?'highp':'mediump';
        const program=gl.createProgram();if(!program)throw new Error('Cannot allocate rain program');
        try{
            gl.attachShader(program,compile(gl.VERTEX_SHADER,`
                attribute vec2 gridCell;
                attribute vec2 corner;
                attribute float plane;
                uniform vec2 size;
                uniform float time;
                uniform float glyphCount;
                uniform vec2 atlasGrid;
                uniform vec4 rainArea;
                uniform vec4 rainStyle;
                uniform vec3 rainStart;
                varying mediump vec2 atlasUV;
                varying lowp vec4 colour;
                float hash(vec2 p){return fract(sin(dot(p+vec2(rainStart.z,rainStart.z*0.37),vec2(127.1,311.7)))*43758.5453);}
                void main(){
                    float cell=mix(14.0,21.0,plane);
                    float seed=mix(23.0,71.0,plane);
                    float opacity=mix(0.20,0.78,plane);
                    float column=gridCell.x;
                    float speed=mix(21.5,mix(14.0,29.0,hash(vec2(column,seed))),rainStyle.w);
                    float length=floor(mix(rainStyle.y,mix(rainStyle.y*0.5,rainStyle.y*1.6,hash(vec2(column,seed+3.0))),rainStyle.z));
                    float gap=floor(mix(17.0,mix(9.0,25.0,hash(vec2(column,seed+7.0))),rainStyle.z));
                    float period=length+gap;
                    float head=floor(time*speed+mix(0.0,hash(vec2(column,seed+1.0))*period,rainStyle.z)+rainStart.x*rainArea.w/(cell*1.20));
                    float behind=mod(head-gridCell.y,period);
                    if(behind>=length||hash(vec2(column,seed+19.0))<0.15*rainStyle.z){
                        atlasUV=vec2(0.0);colour=vec4(0.0);gl_Position=vec4(2.0,2.0,0.0,1.0);return;
                    }
                    // 字格座標固定；換字與頭尾計算在頂點階段完成，不逐像素重算。
                    float rate=mix(3.0,8.0,hash(gridCell+seed));
                    float tick=rainStart.y*floor(time*rate+hash(gridCell+seed+4.0)*5.0);
                    float index=floor(hash(gridCell+vec2(seed+tick*0.73,seed*9.0))*glyphCount);
                    vec2 tile=vec2(mod(index,atlasGrid.x),floor(index/atlasGrid.x));
                    atlasUV=(tile+(vec2(1.0)+corner*30.0)/32.0)/atlasGrid;
                    float lead=1.0-step(0.5,behind);
                    float alpha=pow(1.0-behind/length,1.7)*opacity;
                    vec3 tint=mix(vec3(72.0,124.0,255.0)/255.0,vec3(175.0,200.0,255.0)/255.0,lead);
                    colour=vec4(tint*alpha,alpha);
                    vec2 pixel=vec2(gridCell.x*cell/max(0.05,rainStyle.x),gridCell.y*cell*1.20)+(vec2(0.08,0.15)+corner*vec2(0.84,0.70))*vec2(cell,cell*1.20)-mix(vec2(9.0,7.0),vec2(0.0),plane)+rainArea.xy;
                    vec2 clip=pixel/size*2.0-1.0;
                    gl_Position=vec4(clip.x,-clip.y,0.0,1.0);
                }
            `));
            gl.attachShader(program,compile(gl.FRAGMENT_SHADER,`
                precision ${precision} float;
                uniform sampler2D glyphs;
                varying mediump vec2 atlasUV;
                varying lowp vec4 colour;
                void main(){gl_FragColor=texture2D(glyphs,atlasUV).a*colour;}
            `));
            gl.linkProgram(program);
            if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
        }catch(error){gl.deleteProgram(program);throw error;}
        finally{for(const shader of shaders)gl.deleteShader(shader);}
        this.program=program;gl.useProgram(program);
        this.buffer=gl.createBuffer();this.texture=gl.createTexture();
        if(!this.buffer||!this.texture){gl.deleteBuffer(this.buffer);gl.deleteTexture(this.texture);gl.deleteProgram(program);throw new Error('Cannot allocate rain atlas');}
        gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
        for(const [name,count,offset] of [['gridCell',2,0],['corner',2,8],['plane',1,16]]){
            const location=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,count,gl.FLOAT,false,20,offset);
        }
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.atlas);
        gl.uniform1i(gl.getUniformLocation(program,'glyphs'),0);
        gl.uniform1f(gl.getUniformLocation(program,'glyphCount'),this.characters.length);
        gl.uniform2f(gl.getUniformLocation(program,'atlasGrid'),16,Math.ceil(this.characters.length/16));
        this.areaUniform=gl.getUniformLocation(program,'rainArea');this.styleUniform=gl.getUniformLocation(program,'rainStyle');this.startUniform=gl.getUniformLocation(program,'rainStart');
        this.timeUniform=gl.getUniformLocation(program,'time');this.sizeUniform=gl.getUniformLocation(program,'size');
        this.ready=true;this.available=true;this.lastTime=null;this.width=0;this.height=0;this.element.dataset.renderer='webgl';
    }
    resize(force=false){
        if(!this.running||!this.ready||!this.available)return;
        const width=this.stage.clientWidth,height=this.stage.clientHeight;
        if(!width||!height||(!force&&!this.geometryDirty&&width===this.width&&height===this.height))return;
        this.width=width;this.height=height;this.geometryDirty=false;
        const ratio=Math.min(1,1920/width,1080/height);
        this.element.width=Math.round(width*ratio);this.element.height=Math.round(height*ratio);
        this.gl.viewport(0,0,this.element.width,this.element.height);
        this.gl.uniform2f(this.sizeUniform,width,height);
        const vertices=[],corners=[[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]];
        for(const [plane,cell] of [[0,14],[1,21]]){
            const columns=this.settings.density>0?Math.ceil((width*this.settings.width+9)*this.settings.density/cell):0,rows=Math.ceil((height*this.settings.height+7)/(cell*1.20));
            for(let row=0;row<rows;row++)for(let column=0;column<columns;column++)for(const [x,y] of corners)vertices.push(column,row,x,y,plane);
        }
        this.vertexCount=vertices.length/5;
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER,this.buffer);this.gl.bufferData(this.gl.ARRAY_BUFFER,new Float32Array(vertices),this.gl.STATIC_DRAW);
        this.element.dataset.status='ready';this.element.hidden=false;
    }
    draw(time){
        if(!this.running||!this.ready||!this.available)return;
        if(this.lastTime!==null)this.elapsed+=Math.max(0,time-this.lastTime)*this.settings.speed;
        else this.nextFrame=time;
        this.lastTime=time;
        if(time+0.0005<this.nextFrame)return;
        const interval=1/60;
        this.nextFrame+=Math.max(1,Math.floor((time-this.nextFrame)/interval)+1)*interval;
        this.render();
        this.element.dataset.frames=String(++this.frames);
    }
    render(){
        if(!this.ready||!this.available||!this.width||!this.height)return;
        const gl=this.gl,s=this.settings,w=this.width,h=this.height;
        gl.uniform1f(this.timeUniform,this.elapsed);
        gl.uniform4f(this.areaUniform,s.x*w,s.y*h,s.width*w,s.height*h);
        gl.uniform4f(this.styleUniform,s.density,s.length,s.randomness,s.speedRandomness);
        gl.uniform3f(this.startUniform,s.start,s.glyphRandomness?1:0,s.seed);
        gl.disable(gl.SCISSOR_TEST);gl.clear(gl.COLOR_BUFFER_BIT);
        const ratioX=this.element.width/w,ratioY=this.element.height/h;
        const left=Math.max(0,Math.min(w,s.x*w)),right=Math.max(0,Math.min(w,(s.x+s.width)*w));
        const top=Math.max(0,Math.min(h,s.y*h)),bottom=Math.max(0,Math.min(h,(s.y+s.height)*h));
        if(right<=left||bottom<=top||s.density===0)return;
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(Math.round(left*ratioX),Math.round((h-bottom)*ratioY),Math.round((right-left)*ratioX),Math.round((bottom-top)*ratioY));
        gl.drawArrays(gl.TRIANGLES,0,this.vertexCount);gl.disable(gl.SCISSOR_TEST);
    }
};
