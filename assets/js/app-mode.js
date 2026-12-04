'use strict';

(() => {
    if(window!==window.top)return;
    const root=document.documentElement,frame=document.getElementById('appFrame');
    let prompt,resizeRequest=null,launchFullscreenTried=false;
    const native=()=>Boolean(window.windingNative||navigator.userAgent.includes('WindingXO-Native'));
    const mobileDevice=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    let launchedAsApp=navigator.standalone===true||['standalone','minimal-ui'].some(mode=>matchMedia(`(display-mode: ${mode})`).matches)||(mobileDevice&&!document.fullscreenElement&&matchMedia('(display-mode: fullscreen)').matches);
    function installed(){
        if(navigator.standalone===true||['standalone','minimal-ui'].some(mode=>matchMedia(`(display-mode: ${mode})`).matches))launchedAsApp=true;
        return launchedAsApp;
    }
    function fit(){
        resizeRequest=null;
        root.dataset.appMode=native()?'native':installed()?'installed':'browser';
        root.classList.toggle('mobile-browser-shell',Boolean(frame)&&mobileDevice&&!native()&&!installed()&&!document.fullscreenElement&&matchMedia('(pointer:coarse)').matches);
        if(frame){
            const height=window.visualViewport?.scale===1?window.visualViewport.height:innerHeight;
            root.style.setProperty('--app-visible-height',`${Math.round(height)}px`);
        }
    }
    function scheduleFit(){if(resizeRequest===null)resizeRequest=requestAnimationFrame(fit);}
    async function fullscreen(){
        if(!document.fullscreenEnabled||!root.requestFullscreen||navigator.userActivation?.isActive===false)return false;
        try{await root.requestFullscreen({navigationUI:'hide'});return true;}catch{return false;}
    }
    async function hideBars(){
        root.dataset.barChecks=String(Number(root.dataset.barChecks||0)+1);
        if(!mobileDevice){root.dataset.barResult='not-mobile';return;}
        if(native()||installed()||document.fullscreenElement){root.dataset.barResult='already-app';return;}
        if(await fullscreen()){root.dataset.barResult='fullscreen';return;}
        const max=Math.max(0,document.documentElement.scrollHeight-innerHeight);
        const next=frame?Math.max(1,max):Math.min(max,scrollY+1);
        window.scrollTo({top:next,left:0,behavior:'smooth'});
        root.dataset.barResult='scroll-attempt';scheduleFit();
    }
    async function install(){
        if(native()||installed())return;
        if(prompt){const available=prompt;prompt=null;await available.prompt();return;}
        window.alert('iPhone／iPad：點選瀏覽器「分享」→「加入主畫面」，若有「作為網頁 App」選項則開啟。Android：瀏覽器選單 →「安裝應用程式」或「新增至主畫面」。\n\niPhone 安裝版的文件與設定和 Safari 分開保存，請先保留需要的資料。');
    }
    function closeInstalled(fallback){
        if(native()||!installed())return false;
        try{window.close();}catch{/* 受系統限制時保留關機畫面。 */}
        setTimeout(()=>{if(!window.closed)fallback();},150);
        return true;
    }
    function launchFullscreen(){
        if(mobileDevice&&installed()&&!matchMedia('(display-mode: fullscreen)').matches&&!native()&&!document.fullscreenElement&&!launchFullscreenTried){launchFullscreenTried=true;void fullscreen();}
    }
    window.WindingApp={installed,hideBars,install,closeInstalled,launchFullscreen};
    window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();prompt=event;});
    window.addEventListener('appinstalled',()=>{prompt=null;fit();});
    document.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'||event.pointerType==='pen')launchFullscreen();},{capture:true,passive:true});
    window.addEventListener('resize',scheduleFit);
    window.visualViewport?.addEventListener('resize',scheduleFit);
    document.addEventListener('fullscreenchange',scheduleFit);
    window.addEventListener('pageshow',scheduleFit);
    fit();
})();
