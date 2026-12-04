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
    document.querySelectorAll('.center-handle').forEach(handle=>{
        const group=visual.rulerLayout.groups[handle.dataset.group];
        handle.hidden=!showHandles;handle.classList.toggle('active',handle.dataset.group===selected);
        handle.style.left=Math.max(17,Math.min(innerWidth-17,stage.left+stage.width*group.x))+'px';
        handle.style.top=Math.max(17,Math.min(innerHeight-17,stage.top+stage.height*group.y))+'px';
    });
    const group=visual.rulerLayout.groups[selected],large=Math.min(visual.height*.78,visual.width*.72),small=Math.min(visual.height*.5,visual.width*.46);
    const radius=(selected==='left'?large*.99:selected==='top'?small*.94:small*.98)*group.scale;
    const band=window.AngelRulerLayout.bands(radius,selected==='left'?4:3,group.hole)[0];
    parent.postMessage({type:'ruler-tool:metrics',x:stage.width*group.x,y:stage.height*group.y,radius,bandWidth:band.bandWidth},'*');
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
        visual.rulerLayout.groups[selected].x=drag.group.x+(event.clientX-drag.x)/stage.width;
        visual.rulerLayout.groups[selected].y=drag.group.y+(event.clientY-drag.y)/stage.height;
        visual.rulerLayout=window.AngelRulerLayout.normalize(visual.rulerLayout);redraw();
        parent.postMessage({type:'ruler-tool:edit',layout:visual.rulerLayout,selected},'*');
    };
    for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,()=>{drag=null;});
}
new ResizeObserver(redraw).observe(document.getElementById('visualStage'));
visual.start();position();parent.postMessage({type:'ruler-tool:ready'},'*');
