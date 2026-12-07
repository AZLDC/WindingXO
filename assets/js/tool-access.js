'use strict';
(() => {
    const nav=navigator,blocked=/Android|iPhone|iPad|iPod/i.test(nav.userAgent)||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1);
    window.WindingToolAccess={blocked};
    if(blocked&&document.currentScript?.dataset.page==='system-tool'){
        document.documentElement.style.visibility='hidden';
        location.replace(new URL('../../tools/ruler-layout/mobile.html',document.currentScript.src).href);
    }
})();
