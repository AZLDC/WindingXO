'use strict';

(() => {
    const script=document.currentScript,root=document.documentElement;
    const arrowURL=new URL('../cursors/crystal-arrow.png',script.src).href;
    const trustedFrames=()=>['appFrame','rulerSettingsFrame','preview'].map(id=>document.getElementById(id)).filter(Boolean);
    let hold=null,cursor,hideTimer=null,animation=null,lastIndex=-1,cursorRole='arrow',hasPosition=false,visible=false;
    const atTop=window===window.top;
    const mobileDevice=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    function cancel(){if(hold)clearTimeout(hold.timer);hold=null;}
    function downwards(){for(const frame of trustedFrames())frame.contentWindow?.postMessage({channel:'winding-mobile',action:'cancel'},'*');}
    function send(data){if(atTop)handle(data);else parent.postMessage({channel:'winding-mobile',...data},'*');}
    function end(){cancel();send({action:'release'});}
    function hide(){
        clearTimeout(hideTimer);hideTimer=null;visible=false;
        if(cursor){cursor.style.visibility='hidden';cursor.dataset.visible='false';}
        if(animation!==null)cancelAnimationFrame(animation);animation=null;
    }
    function paint(){
        animation=null;if(!visible||document.hidden)return;
        const state=window.windingCursorFrames?.states?.[cursorRole];
        if(state){
            const index=state.frames.length>1?Math.floor(performance.now()/state.duration*state.frames.length)%state.frames.length:0;
            if(index!==lastIndex){cursor.src=state.frames[index];lastIndex=index;}
            if(state.frames.length>1)animation=requestAnimationFrame(paint);
        }
    }
    function show(data){
        if(!data.allowCursor){hide();return;}
        if(!Number.isFinite(data.x)||!Number.isFinite(data.y))return;
        if(!cursor){cursor=document.createElement('img');cursor.className='winding-touch-cursor';cursor.alt='';cursor.setAttribute('aria-hidden','true');cursor.src=arrowURL;cursor.dataset.visible='false';}
        const container=document.querySelector('dialog[open]')||document.body;
        if(cursor.parentElement!==container)container.append(cursor);
        const state=window.windingCursorFrames?.states?.[data.role];
        const nextRole=state?data.role:'arrow';
        if(nextRole!==cursorRole){cursorRole=nextRole;lastIndex=-1;}
        const hotspot=window.windingCursorFrames?.states?.[cursorRole]?.hotspot||[3,2];
        const x=Math.max(0,Math.min(innerWidth,data.x))-hotspot[0],y=Math.max(0,Math.min(innerHeight,data.y))-hotspot[1];
        if(!hasPosition){cursor.style.transition='none';cursor.style.transform=`translate(${x}px,${y}px)`;cursor.getBoundingClientRect();cursor.style.removeProperty('transition');hasPosition=true;}
        cursor.style.visibility='visible';cursor.dataset.visible='true';cursor.style.transform=`translate(${x}px,${y}px)`;
        visible=true;clearTimeout(hideTimer);hideTimer=setTimeout(hide,3000);
        if(animation===null)paint();
    }
    function handle(data){
        if(data.action==='cancel'){cancel();downwards();return;}
        if(data.action==='release'){cancel();downwards();return;}
        if(data.action==='hide-bars'){void window.WindingApp?.hideBars();return;}
        if(data.action==='interact'){window.WindingApp?.launchFullscreen();return;}
        if(data.action==='install'){void window.WindingApp?.install();return;}
        if(data.action==='cursor')show(data);
        if(data.action==='hide-cursor')hide();
    }
    window.addEventListener('message',event=>{
        const data=event.data;if(data?.channel!=='winding-mobile')return;
        if(event.source===parent&&!atTop&&data.action==='cancel'){cancel();downwards();return;}
        const frame=trustedFrames().find(candidate=>candidate.contentWindow===event.source);if(!frame)return;
        if(data.action==='cursor'){
            if(!Number.isFinite(data.x)||!Number.isFinite(data.y))return;
            const box=frame.getBoundingClientRect(),style=getComputedStyle(frame),scaleX=box.width/(frame.offsetWidth||1),scaleY=box.height/(frame.offsetHeight||1);
            send({...data,x:box.left+(parseFloat(style.paddingLeft)+data.x)*scaleX,y:box.top+(parseFloat(style.paddingTop)+data.y)*scaleY});
        }else if(['release','hide-bars','install','hide-cursor','interact'].includes(data.action))send(data);
    });
    function arm(event){
        cancel();
        if(event.isPrimary===false){send({action:'release'});return;}
        if(!mobileDevice||!['touch','pen'].includes(event.pointerType)||event.button>0)return;
        hold={id:event.pointerId,x:event.clientX,y:event.clientY,type:event.pointerType};
        hold.timer=setTimeout(()=>{if(hold){send({action:'hide-bars'});hold.timer=null;}},3000);
    }
    function touch(event){
        if(event.pointerType!=='touch'&&event.pointerType!=='pen'){send({action:'hide-cursor'});return;}
        const target=event.target instanceof Element?event.target:document.body;
        const allowCursor=!location.pathname.endsWith('/Loading.html')&&!location.pathname.endsWith('/shutdown.html')&&!document.getElementById('idleScreen');
        send({action:'cursor',x:event.clientX,y:event.clientY,role:getComputedStyle(target).getPropertyValue('--cursor-kind').trim()||'arrow',allowCursor});
    }
    document.addEventListener('pointerdown',event=>{arm(event);if(event.isPrimary!==false){if(event.button===0&&['touch','pen'].includes(event.pointerType))send({action:'interact'});touch(event);}},{capture:true,passive:true});
    document.addEventListener('pointermove',event=>{
        if(hold?.id===event.pointerId){
            if(event.pointerType==='mouse'&&!(event.buttons&1))end();
            else if(Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>6)arm(event);
        }
        if(event.pointerType==='touch'||event.pointerType==='pen'){if(event.isPrimary!==false)touch(event);}
        else send({action:'hide-cursor'});
    },{capture:true,passive:true});
    document.addEventListener('pointerup',event=>{if(event.isPrimary!==false&&['touch','pen'].includes(event.pointerType))touch(event);end();},{capture:true,passive:true});
    for(const name of ['pointercancel','lostpointercapture'])document.addEventListener(name,end,{capture:true,passive:true});
    window.addEventListener('blur',cancel);
    document.addEventListener('pointerout',event=>{if(event.relatedTarget===null)cancel();},{capture:true,passive:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden){cancel();send({action:'hide-cursor'});}});
    window.addEventListener('pagehide',()=>{cancel();send({action:'hide-cursor'});});
    window.addEventListener('winding:idle',()=>{cancel();send({action:'hide-cursor'});});
    document.getElementById('installApp')?.addEventListener('click',()=>send({action:'install'}));
    window.WindingMobile={cancel};
})();
