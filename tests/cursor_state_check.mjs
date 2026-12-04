import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context={window:{}};vm.createContext(context);
vm.runInContext(readFileSync(new URL('../assets/cursors/crystal-frames.js',import.meta.url),'utf8'),context);
const data=context.window.windingCursorFrames;
const roles=['arrow','helpsel','working','busy','cross','i','unavail','ns','ew','nesw','nwse','move','up','link'];
assert.deepEqual(Object.keys(data.states).sort(),roles.sort());
for(const role of roles){
 const state=data.states[role];
 assert.equal(state.frames.length,role==='arrow'?120:['working','busy'].includes(role)?90:1,role);
 assert.equal(state.duration,role==='arrow'?2000:['working','busy'].includes(role)?1500:0,role);
 assert(state.frames.every(frame=>frame.startsWith('data:image/png;base64,')),role);
 assert(state.hotspot.every(p=>p>=0&&p<32),role);
 if(state.frames.length>1)assert(new Set(state.frames).size>20,role);
}
const staticRoles=roles.filter(role=>!['arrow','working','busy'].includes(role));
assert.equal(new Set(staticRoles.map(role=>data.states[role].frames[0])).size,11,'靜態用途必須有可辨識圖形');
console.log('PASS: 14 states; arrow 120 frames/2s; working and busy 90 frames/1.5s; others static');
