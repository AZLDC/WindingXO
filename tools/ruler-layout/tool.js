'use strict';
const $=id=>document.getElementById(id),storeKey='windingxo-ruler-layout-tool-v1';
let layout=window.AngelRulerLayout.normalize(),paused=false,appConnected=false;
try{const draft=localStorage.getItem(storeKey);if(draft)layout=window.AngelRulerLayout.normalize(JSON.parse(draft));}catch{/* 無可用草稿時使用預設。 */}
const selected=()=>$('group').value;
const rainFields=[
    ['x','範圍 X（%）',-30,130,100],['y','範圍 Y（%）',-30,130,100],
    ['width','範圍寬度（%）',0,160,100],['height','範圍高度（%）',0,160,100],
    ['start','亮頭初始高度（範圍高度 %）',-30,130,100],['density','字串數量（原本 %）',0,200,100],
    ['length','每串字母數（基準）',1,60,1],['speed','下降速度（原速 %，0 為停止）',0,400,100],
    ['randomness','位置／起點／長度隨機（%）',0,100,100],['speedRandomness','各串速度隨機（%）',0,100,100],
    ['seed','隨機種子（相同數值可重現）',0,999999,1]
];
for(const [key,title,min,max,factor] of rainFields){
    const field=document.createElement('div');field.className='field';
    const label=document.createElement('label');label.htmlFor='rain'+key;label.textContent=title;field.append(label);
    for(const type of ['range','number']){
        const input=document.createElement('input');input.type=type;input.id='rain'+key+(type==='number'?'Number':'');
        input.min=min;input.max=max;input.step=1;input.setAttribute('aria-label',title+(type==='number'?'數值':''));
        input.oninput=()=>{if(Number.isFinite(input.valueAsNumber)){layout.rain[key]=input.valueAsNumber/factor;sync();}};
        field.append(input);
    }
    $('rainFields').append(field);
}
$('rainGlyphRandomness').onchange=()=>{layout.rain.glyphRandomness=$('rainGlyphRandomness').checked;sync();};
$('randomRain').onclick=()=>{layout.rain.seed=crypto.getRandomValues(new Uint32Array(1))[0]%1000000;sync();};
$('resetRain').onclick=()=>{layout.rain=window.AngelRulerLayout.normalizeRain();sync();};
function send(){
    if(appConnected)parent.postMessage({type:'ruler-app:update',layout},'*');
    $('preview').contentWindow.postMessage({type:'ruler-tool:update',layout,selected:selected(),paused,humanPaused:$('pauseHuman').checked,rainPaused:$('pauseRain').checked,handles:$('handles').checked},'*');
}
function sync(save=true){
    layout=window.AngelRulerLayout.normalize(layout);
    for(const suffix of ['','Number'])$('brightness'+suffix).max=window.AngelRulerLayout.defaults.groups[selected()].brightness*200;
    for(const key of ['x','y','scale','hole','brightness']){
        const value=+(layout.groups[selected()][key]*100).toFixed(2);
        $(key).value=value;$(key+'Number').value=value;
    }
    $('groupTitle').textContent=$('group').selectedOptions[0].textContent;
    const group=layout.groups[selected()];
    if($('speedControls').dataset.group!==selected()){
        $('speedControls').replaceChildren();
        group.speeds.forEach((_,i)=>{
            const field=document.createElement('div');field.className='field';
            const label=document.createElement('label');label.htmlFor='speed'+i;label.textContent=`第 ${i+1} 圈${i===0?'（最外圈）':i===group.speeds.length-1?'（最內圈）':''}`;
            field.append(label);
            for(const type of ['range','number']){
                const input=document.createElement('input');input.type=type;input.id='speed'+i+(type==='number'?'Number':'');
                input.min=0;input.max=60;input.step=.01;input.setAttribute('aria-label',`第 ${i+1} 圈速度${type==='number'?'數值':''}`);
                input.oninput=()=>{if(Number.isFinite(input.valueAsNumber)){layout.groups[selected()].speeds[i]=input.valueAsNumber;sync();}};
                field.append(input);
            }
            $('speedControls').append(field);
            const details=document.createElement('details'),summary=document.createElement('summary');
            summary.textContent=`第 ${i+1} 圈刻度與線寬`;details.append(summary);
            for(const [key,title,max,step] of [['outerWidth','外緣線寬（px）',6,.1],['innerWidth','內緣線寬（px）',6,.1],['tickWidth','細刻線粗細（px）',6,.01],['tickStep','細刻度間隔（°）',90,1]]){
                const row=document.createElement('div');row.className='field';
                const label=document.createElement('label');label.htmlFor=`ring${i}${key}`;label.textContent=title;row.append(label);
                for(const type of ['range','number']){
                    const input=document.createElement('input');input.type=type;input.id=`ring${i}${key}${type==='number'?'Number':''}`;
                    input.min=key==='tickStep'?1:0;input.max=max;input.step=step;input.setAttribute('aria-label',`第 ${i+1} 圈${title}${type==='number'?'數值':''}`);
                    input.oninput=()=>{if(Number.isFinite(input.valueAsNumber)){layout.groups[selected()].rings[i][key]=input.valueAsNumber;sync();}};
                    row.append(input);
                }
                details.append(row);
            }
            $('speedControls').append(details);
        });
        $('speedControls').dataset.group=selected();
    }
    group.speeds.forEach((speed,i)=>{
        for(const suffix of ['','Number'])$('speed'+i+suffix).value=+speed.toFixed(2);
        for(const [key,value] of Object.entries(group.rings[i]))for(const suffix of ['','Number'])$(`ring${i}${key}${suffix}`).value=value;
    });
    for(const [key,,,,factor] of rainFields)for(const suffix of ['','Number'])$('rain'+key+suffix).value=+(layout.rain[key]*factor).toFixed(2);
    $('rainGlyphRandomness').checked=layout.rain.glyphRandomness;
    $('json').value=JSON.stringify(layout,null,2);
    if(save)try{localStorage.setItem(storeKey,JSON.stringify(layout));}catch{/* 匯出及預覽不依賴草稿儲存。 */}
    send();
}
for(const key of ['x','y','scale','hole','brightness'])for(const suffix of ['','Number'])$(key+suffix).addEventListener('input',event=>{
    const value=event.target.valueAsNumber;if(!Number.isFinite(value))return;
    layout.groups[selected()][key]=value/100;sync();
});
$('group').onchange=()=>sync(false);
$('handles').onchange=send;
$('pauseHuman').onchange=send;
$('pauseRain').onchange=send;
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'播放全部動畫':'暫停全部動畫';send();};
$('resetGroup').onclick=()=>{layout.groups[selected()]=window.AngelRulerLayout.normalize().groups[selected()];sync();};
$('resetAll').onclick=()=>{layout=window.AngelRulerLayout.normalize();sync();};
function fit(){
    const [width,height]=$('viewport').value.split(',').map(Number),board=$('workbench');
    const available=Math.max(200,board.clientWidth-72),scale=Math.min(1,available/width,Math.max(300,innerHeight-125)/height);
    $('preview').style.width=width+'px';$('preview').style.height=height+'px';$('preview').style.transform=`scale(${scale})`;
    $('frameBox').style.width=width*scale+'px';$('frameBox').style.height=height*scale+'px';
}
$('viewport').onchange=fit;new ResizeObserver(fit).observe($('workbench'));
$('export').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(layout,null,2)+'\n'],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='angel-system-settings.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);$('status').textContent=appConnected?'設定已套用至App，並已匯出備份。':'已匯出設定；專案預設不變。';
};
$('import').onchange=async event=>{
    const file=event.target.files[0];if(!file)return;
    try{if(file.size>65536)throw Error('設定檔太大');layout=window.AngelRulerLayout.normalize(JSON.parse(await file.text()));sync();$('status').textContent='已載入設定。';}
    catch(error){$('status').textContent='無法載入：'+error.message;}
    finally{event.target.value='';}
};
window.addEventListener('message',event=>{
    if(event.source===parent&&parent!==window&&event.data?.type==='ruler-app:init'){
        try{layout=window.AngelRulerLayout.normalize(event.data.layout);}catch{return;}
        appConnected=true;sync(false);$('status').textContent='調整會立即套用至App並保存在這台裝置。';return;
    }
    if(event.source!==$('preview').contentWindow)return;
    if(event.data?.type==='ruler-tool:ready')send();
    if(event.data?.type==='ruler-tool:edit'){
        layout=window.AngelRulerLayout.normalize(event.data.layout);$('group').value=event.data.selected;sync();
    }
    if(event.data?.type==='ruler-tool:metrics'){
        const m=event.data;
        $('metrics').textContent=`圓心 ${m.x.toFixed(1)}, ${m.y.toFixed(1)} px\n外半徑 ${m.radius.toFixed(1)} px · 每圈帶寬 ${m.bandWidth.toFixed(1)} px`;
    }
});
sync(false);fit();

if(parent!==window)parent.postMessage({type:'ruler-app:ready'},'*');
let lastActivity=0;
for(const type of ['pointerdown','pointermove','keydown','wheel'])window.addEventListener(type,()=>{
    if(!appConnected||performance.now()-lastActivity<1000)return;
    lastActivity=performance.now();parent.postMessage({type:'ruler-app:activity'},'*');
},{passive:true});
