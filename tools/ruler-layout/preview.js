'use strict';
const visual=new window.AngelVisual(document.getElementById('angelCanvas'));
let selected='left',paused=false,showHandles=true,frozen=0;
let humanPaused=false,rainPaused=false,humanTime=0,lastDrawTime=null;
const drawVisual=visual.draw.bind(visual);
// 人偶使用獨立時間，暫停及恢復時不追趕經過的時間；圓尺維持原時間。
visual.draw=time=>{
    if(lastDrawTime!==null&&!humanPaused)humanTime+=Math.max(0,time-lastDrawTime);
    lastDrawTime=time;drawVisual(time,humanTime);
};
function position(){
    const stage=document.getElementById('visualStage').getBoundingClientRect();
    if(!stage.width||!stage.height)return;
    document.querySelectorAll('.center-handle').forEach(handle=>{
        const group=visual.rulerLayout.groups[handle.dataset.group],point=window.AngelRulerLayout.geometry(handle.dataset.group,group,stage.width,stage.height);
        handle.hidden=!showHandles;handle.classList.toggle('active',handle.dataset.group===selected);
        handle.style.left=Math.max(17,Math.min(innerWidth-17,stage.left+point.x))+'px';
        handle.style.top=Math.max(17,Math.min(innerHeight-17,stage.top+point.y))+'px';
    });
    const group=visual.rulerLayout.groups[selected],point=window.AngelRulerLayout.geometry(selected,group,stage.width,stage.height);
    const radius=point.radius;
    const band=window.AngelRulerLayout.bands(radius,selected==='left'?4:3,group.hole)[0];
    parent.postMessage({type:'ruler-tool:metrics',x:point.x,y:point.y,radius,bandWidth:band.bandWidth},'*');
}
function redraw(){visual.resize();visual.draw(paused?frozen:performance.now()/1000);position();}
window.addEventListener('message',event=>{
    if(event.source!==parent||event.data?.type!=='ruler-tool:update')return;
    try{visual.rulerLayout=window.AngelRulerLayout.normalize(event.data.layout);}catch{return;}
    selected=['left','top','bottom'].includes(event.data.selected)?event.data.selected:'left';showHandles=Boolean(event.data.handles);
    if(event.data.paused&&!paused){frozen=performance.now()/1000;visual.stop();}
    if(paused&&!event.data.paused)lastDrawTime=null;
    humanPaused=Boolean(event.data.humanPaused);rainPaused=Boolean(event.data.rainPaused);
    paused=Boolean(event.data.paused);if(!paused)visual.start();
    if(paused||rainPaused)visual.rain.stop();else if(!visual.rain.running)visual.rain.start();
    redraw();
});
for(const handle of document.querySelectorAll('.center-handle')){
    let drag;
    handle.onpointerdown=event=>{
        if(event.button!==0)return;
        event.preventDefault();selected=handle.dataset.group;
        drag={id:event.pointerId,x:event.clientX,y:event.clientY,group:{...visual.rulerLayout.groups[selected]}};
        handle.setPointerCapture(event.pointerId);position();
    };
    handle.onpointermove=event=>{
        if(!drag||event.pointerId!==drag.id)return;
        const stage=document.getElementById('visualStage').getBoundingClientRect();
        const point=window.AngelRulerLayout.geometry(selected,drag.group,stage.width,stage.height);
        visual.rulerLayout.groups[selected].x=drag.group.x+(event.clientX-drag.x)/point.basisWidth;
        visual.rulerLayout.groups[selected].y=drag.group.y+(event.clientY-drag.y)/point.basisHeight;
        visual.rulerLayout=window.AngelRulerLayout.normalize(visual.rulerLayout);redraw();
        parent.postMessage({type:'ruler-tool:edit',layout:visual.rulerLayout,selected},'*');
    };
    for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,()=>{drag=null;});
}
new ResizeObserver(redraw).observe(document.getElementById('visualStage'));
visual.start();position();parent.postMessage({type:'ruler-tool:ready'},'*');
