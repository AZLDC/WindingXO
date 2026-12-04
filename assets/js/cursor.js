'use strict';

// 使用已儲存的PNG幀更新原生CSS游標，不在頁面上加跟隨滑鼠的覆蓋圖層。
(() => {
    const data=window.windingCursorFrames,root=document.documentElement;
    if(!root.classList.contains('crystal-cursor')||!data?.states)return;
    let request=null,paused=false,role='arrow',previous=-1,target=document.body,x=0,y=0;
    const css=(state,index)=>`url("${state.frames[index]}") ${state.hotspot[0]} ${state.hotspot[1]},default`;
    for(const [name,state] of Object.entries(data.states))root.style.setProperty(`--cursor-${name}`,css(state,0));
    function stop(){if(request!==null)cancelAnimationFrame(request);request=null;}
    function paint(){
        request=null;
        if(paused||document.hidden)return;
        const state=data.states[role];
        const index=state.frames.length>1?Math.floor(performance.now()/state.duration*state.frames.length)%state.frames.length:0;
        if(index!==previous){root.style.setProperty(`--cursor-${role}`,css(state,index));root.dataset.cursorFrame=String(index);previous=index;}
        if(state.frames.length>1)request=requestAnimationFrame(paint);
    }
    function select(next=target){
        target=next instanceof Element?next:document.body;
        const kind=getComputedStyle(target).getPropertyValue('--cursor-kind').trim();
        const nextRole=data.states[kind]?kind:'arrow';
        if(nextRole!==role){stop();role=nextRole;previous=-1;}
        root.dataset.cursorRole=role;
        root.dataset.cursorAnimated=String(data.states[role].frames.length>1);
        if(request===null)paint();
    }
    const refresh=()=>select(document.elementFromPoint(x,y)||target);
    document.addEventListener('pointerover',event=>{x=event.clientX;y=event.clientY;select(event.target);},{passive:true});
    document.addEventListener('pointermove',event=>{x=event.clientX;y=event.clientY;if(event.target!==target)select(event.target);},{passive:true});
    new MutationObserver(refresh).observe(root,{subtree:true,attributes:true,attributeFilter:['class','disabled','aria-disabled','aria-busy','data-cursor','data-cursor-state','hidden']});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else refresh();});
    window.addEventListener('pagehide',stop);
    window.addEventListener('pageshow',refresh);
    window.addEventListener('winding:idle',()=>{paused=true;stop();});
    window.addEventListener('winding:resume',()=>{paused=false;refresh();});
    select();
})();
