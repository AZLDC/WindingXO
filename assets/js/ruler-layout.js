'use strict';

(() => {
    const rainDefaults=Object.freeze({x:0,y:0,width:1,height:1,start:0,density:1,length:10,speed:1,randomness:1,speedRandomness:1,glyphRandomness:true,seed:0});
    const ringDefaults=count=>Object.freeze(Array.from({length:count},(_,i)=>Object.freeze({outerWidth:1.6,innerWidth:1.6,tickWidth:1.26,tickStep:i===count-1?5:1})));
    const defaults=Object.freeze({version:1,rain:rainDefaults,groups:Object.freeze({
        left:Object.freeze({x:-.05,y:.5,scale:.6,hole:.12,brightness:2,speeds:Object.freeze([5,3,4,1]),rings:ringDefaults(4)}),
        top:Object.freeze({x:-.025,y:-.02,scale:1.15,hole:.12,brightness:1.2,speeds:Object.freeze([4,2,3]),rings:ringDefaults(3)}),
        bottom:Object.freeze({x:1,y:1.06,scale:1.2,hole:.16,brightness:2,speeds:Object.freeze([5,2,3]),rings:ringDefaults(3)})
    })});
    const clamp=(value,min,max,fallback)=>Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;
    function normalizeRain(input){
        if(input!==undefined&&(!input||typeof input!=='object'||Array.isArray(input)))throw Error('無效的瀑布設定');
        const value=input||{},result={};
        for(const [key,min,max] of [['x',-.3,1.3],['y',-.3,1.3],['width',0,1.6],['height',0,1.6],['start',-.3,1.3],['density',0,2],['length',1,60],['speed',0,4],['randomness',0,1],['speedRandomness',0,1],['seed',0,999999]])result[key]=clamp(value[key],min,max,rainDefaults[key]);
        result.length=Math.round(result.length);result.seed=Math.round(result.seed);
        result.glyphRandomness=typeof value.glyphRandomness==='boolean'?value.glyphRandomness:rainDefaults.glyphRandomness;
        return result;
    }
    function normalize(input){
        if(input!==undefined&&(!input||typeof input!=='object'||Array.isArray(input)||input.version!==1||!input.groups||typeof input.groups!=='object'||Array.isArray(input.groups)))throw Error('不支援的圓尺設定格式');
        const groups={};
        for(const [key,base] of Object.entries(defaults.groups)){
            const value=input?.groups[key]||{};
            groups[key]={x:clamp(value.x,-.3,1.3,base.x),y:clamp(value.y,-.3,1.3,base.y),
                scale:clamp(value.scale,.2,3,base.scale),hole:clamp(value.hole,.02,.75,base.hole),
                brightness:clamp(value.brightness,0,base.brightness*2,base.brightness),
                speeds:base.speeds.map((speed,i)=>clamp(value.speeds?.[i],0,60,speed)),
                rings:base.rings.map((style,i)=>{
                    const ring=value.rings?.[i]||{};
                    return {outerWidth:clamp(ring.outerWidth,0,6,style.outerWidth),innerWidth:clamp(ring.innerWidth,0,6,style.innerWidth),
                        tickWidth:clamp(ring.tickWidth,0,6,style.tickWidth),tickStep:Math.round(clamp(ring.tickStep,1,90,style.tickStep))};
                })};
        }
        return {version:1,groups,rain:normalizeRain(input?.rain)};
    }
    const reference=Object.freeze({width:1066,height:744});
    function geometry(key,group,width,height){
        if(!Object.hasOwn(defaults.groups,key)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('無效的圓尺定位尺寸');
        const scale=Math.min(width/reference.width,height/reference.height),basisWidth=reference.width*scale,basisHeight=reference.height*scale;
        const corner=key==='bottom';
        const large=Math.min(reference.height*.78,reference.width*.72),small=Math.min(reference.height*.5,reference.width*.46);
        const radius=(key==='left'?large*.99:key==='top'?small*.94:small*.98)*group.scale*scale;
        return {x:corner?width+(group.x-1)*basisWidth:group.x*basisWidth,
            y:corner?height+(group.y-1)*basisHeight:group.y*basisHeight,radius,basisWidth,basisHeight,scale};
    }
    function bands(radius,count,hole=.12){
        if(!Number.isFinite(radius)||radius<=0||!Number.isInteger(count)||count<1||count>8)throw Error('無效的圓尺尺寸');
        hole=clamp(hole,.02,.75,.12);
        const gap=Math.min(2,radius*(1-hole)/(count*3));
        const bandWidth=(radius*(1-hole)-gap*(count-1))/count;
        return Array.from({length:count},(_,i)=>({radius:radius-i*(bandWidth+gap),bandWidth,gap}));
    }
    window.AngelRulerLayout=Object.freeze({defaults,normalize,normalizeRain,reference,geometry,bands});
})();
