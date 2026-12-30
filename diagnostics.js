/* Early, coarse diagnostics for local voluntary feedback. No messages, URLs, stack traces or personal input are retained. */
(() => {
'use strict';
const counts={runtime:0,script:0,style:0,image:0,media:0,promise:0,optional:0};
function snapshot(){const total=Object.values(counts).reduce((a,b)=>a+b,0);return Object.freeze({...counts,total})}
function localURL(value){
 try{return !value||new URL(value,location.href).origin===location.origin}catch{return true}
}
function warn(){
 const n=document.getElementById('gm-diagnostics-warning');
 if(n)n.hidden=!(counts.runtime||counts.script||counts.style||counts.promise);
}
function inc(key){counts[key]=Math.min(999,counts[key]+1);warn()}
window.addEventListener('error',e=>{
 const t=e.target,tag=t?.tagName;
 if(tag==='SCRIPT'){inc(localURL(t.src)?'script':'optional');return}
 if(tag==='LINK'&&String(t.rel||'').includes('stylesheet')){inc(localURL(t.href)?'style':'optional');return}
 if(tag==='IMG'){inc('image');return}
 if(tag==='VIDEO'||tag==='AUDIO'||tag==='SOURCE'){inc('media');return}
 if(t===window||e.error||typeof e.message==='string')inc(localURL(e.filename)?'runtime':'optional');
},true);
window.addEventListener('unhandledrejection',()=>inc('promise'));
document.addEventListener('DOMContentLoaded',warn,{once:true});
window.GMDiagnostics=Object.freeze({summary:snapshot});
})();
