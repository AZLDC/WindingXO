'use strict';

(() => {
    const key='windingxo-ruler-settings-v1',panel=document.getElementById('rulerSettings'),frame=document.getElementById('rulerSettingsFrame');
    const status=document.getElementById('rulerSettingsStatus');
    const native=window.windingNative||Boolean(window.pywebview?.api);
    let loaded=false,previousFocus,pending=Promise.resolve(),loadPromise,revision=0;
    function syncTool(){if(loaded)frame.contentWindow.postMessage({type:'ruler-app:init',layout:angelVisual.rulerLayout},'*');}
    function apply(value){angelVisual.rulerLayout=window.AngelRulerLayout.normalize(value);if(angelVisual.width)angelVisual.draw(performance.now()/1000);}
    async function load(){
        try{
            const saved=native ? await window.getWindingAPI().read_ruler_settings() : {ok:true,value:JSON.parse(localStorage.getItem(key)||'null')};
            if(!saved.ok)throw Error(saved.error);
            if(saved.value)apply(saved.value);
        }catch{status.textContent='無法讀取本機設定，先使用專案預設。';}
    }
    loadPromise=load();
    function open(event){
        event?.preventDefault();
        if(window.WindingToolAccess?.blocked){window.alert('手機版暫不開放天使系統調整工具，請使用電腦操作。');return;}
        previousFocus=document.activeElement;
        document.getElementById('startMenu').hidden=true;document.getElementById('start').setAttribute('aria-expanded','false');
        panel.showModal();
        if(!frame.getAttribute('src'))frame.src='tools/ruler-layout/index.html';
        else loadPromise.then(syncTool);
    }
    function close(){panel.close();frame.removeAttribute('src');loaded=false;previousFocus?.focus();}
    document.getElementById('openRulerTool').addEventListener('click',open);
    document.getElementById('openAngelRulerTool').addEventListener('click',open);
    document.getElementById('closeRulerSettings').onclick=close;
    panel.addEventListener('cancel',event=>{event.preventDefault();close();});
    window.addEventListener('message',event=>{
        if(event.source!==frame.contentWindow||!panel.open)return;
        if(event.data?.type==='ruler-app:ready'){loaded=true;loadPromise.then(syncTool);return;}
        if(event.data?.type==='ruler-app:activity'){window.dispatchEvent(new Event('winding:settings-input'));return;}
        if(event.data?.type!=='ruler-app:update')return;
        let value;
        try{value=window.AngelRulerLayout.normalize(event.data.layout);}catch{return;}
        const current=++revision;
        apply(value);status.textContent='套用中…';
        pending=pending.catch(()=>{}).then(async()=>{
            try{
                if(native){const result=await window.getWindingAPI().save_ruler_settings(value);if(!result.ok)throw Error(result.error);}
                else localStorage.setItem(key,JSON.stringify(value));
                if(current===revision)status.textContent='已套用並保存在這台裝置。';
            }catch{if(current===revision)status.textContent='已套用；保存失敗，請匯出設定備份。';}
        });
        window.dispatchEvent(new Event('winding:settings-input'));
    });
    window.addEventListener('storage',event=>{
        if(native||event.key!==key)return;
        try{apply(event.newValue?JSON.parse(event.newValue):undefined);syncTool();}catch{/* 保留最後一份有效設定。 */}
    });
    window.addEventListener('winding:idle',()=>{if(panel.open)close();});
})();
