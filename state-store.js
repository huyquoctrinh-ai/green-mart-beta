/* Green Mart beta: one origin-scoped state record; cooperative transaction lock.
   No network. V0.5 keys are migration inputs only. */
(() => {
'use strict';
const KEY='greenmart-beta:state:v07', MARK='greenmart-beta:migrated:v07', LOCK='greenmart-beta:state-lock:v07';
const LEGACY={cart:'greenmart-beta:cart:v05',order:'greenmart-beta:order:v05',archive:'greenmart-beta:archive:v05'};
const clone=v=>JSON.parse(JSON.stringify(v));
const uuid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
let cfg, state, started=false, readyResolve, readonly=true, message='Đang tải dữ liệu thử…', reason='boot', initialized=false;
let recovery=false, legacyChanged=false, subscribers=new Set(), generation=0, persisted=false;
const ready=new Promise(r=>{readyResolve=r});
const empty=()=>({schema:7,epoch:uuid(),rev:0,cart:[],order:null,archive:[],quarantine:{},migratedFrom:null});
const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const qtyValid=(id,v,min=cfg?.kg(id)?0.1:1)=>!!cfg?.known(id)&&Number.isFinite(v)&&v>=min&&v<=99&&(cfg.kg(id)?Math.abs(v*10-Math.round(v*10))<1e-7:Number.isInteger(v));
const steps=['request','quoted','revision','accepted','confirmed','completed','cancelled'], done=o=>!!o&&['completed','cancelled'].includes(o.state);
const validLog=l=>plain(l)&&['Khách','Nhân viên','Hệ thống'].includes(l.role)&&typeof l.text==='string'&&l.text.length<=12000&&typeof l.at==='string'&&Number.isFinite(Date.parse(l.at));
function validOrder(o){
 if(!plain(o)||o.schema!==1||typeof o.id!=='string'||!/^TEST-GM-[A-Z0-9-]+$/.test(o.id)||!steps.includes(o.state)||!int(o.rev,1,10000)||!['pickup','delivery'].includes(o.delivery)||typeof o.area!=='string'||o.area.length>120||typeof o.note!=='string'||o.note.length>300||!Array.isArray(o.lines)||!o.lines.length||o.lines.length>81||!Array.isArray(o.log)||o.log.length>300)return false;
 if(!o.lines.every(l=>plain(l)&&typeof l.id==='string'&&qtyValid(l.id,l.qty))||new Set(o.lines.map(l=>l.id)).size!==o.lines.length||!o.log.every(validLog))return false;
 if(o.terminal!==undefined&&o.terminal!==null&&(!done(o)||!validLog(o.terminal)))return false;
 if(o.quote!==null){
  const q=o.quote;if(!plain(q)||!int(q.number,1,10000)||!int(q.fee,0,10000000)||(o.delivery==='pickup'&&q.fee!==0)||!Array.isArray(q.lines)||q.lines.length!==o.lines.length||!Number.isFinite(q.expires)||typeof q.note!=='string'||q.note.length>300)return false;
  if(!q.lines.every((l,i)=>plain(l)&&l.id===o.lines[i].id&&qtyValid(l.id,l.qty,0)&&int(l.price,0,10000000)&&(l.qty===0?l.price===0:l.price>0))||!q.lines.some(l=>l.qty>0))return false;
 }
 if(['quoted','accepted','confirmed','completed'].includes(o.state)&&!o.quote)return false;
 if(['accepted','confirmed','completed'].includes(o.state)&&(!['cod','pickup','bank'].includes(o.method)||(o.delivery==='pickup'&&o.method==='cod')||(o.delivery==='delivery'&&o.method==='pickup')))return false;
 return true;
}
function parse(raw){try{return {ok:true,value:JSON.parse(raw)}}catch{return {ok:false,value:null}}}
function collectCart(list,bad,epoch,legacy=false){
 if(!Array.isArray(list)){bad.push(list);return []}
 const byId=new Map();
 for(const x of list){
  const id=typeof x==='string'?x:x?.id, qty=typeof x==='string'?1:x?.qty;
  if(typeof id!=='string'||!qtyValid(id,qty)){bad.push(x);continue}
  const prior=byId.get(id);
  if(prior&&!legacy){bad.push(x);continue}
  const total=(prior?.qty||0)+qty, rounded=Math.round(total*10)/10;
  if(!qtyValid(id,rounded)){bad.push(x);continue}
  const rowRev=!legacy&&typeof x.rowRev==='string'&&x.rowRev?x.rowRev:epoch+':'+id+':'+rounded;
  byId.set(id,{id,qty:rounded,rowRev});
 }
 return [...byId.values()];
}
function collectArchive(list,bad){
 if(!Array.isArray(list)){bad.push(list);return []}
 const seen=new Set(), out=[];
 for(const rec of list){try{if(!validOrder(rec)||!done(rec)||seen.has(rec.id)){bad.push(rec);continue}seen.add(rec.id);out.push(clone(rec))}catch{bad.push(rec)}}
 return out;
}
function normalize(v){
 if(!plain(v)||v.schema!==7||typeof v.epoch!=='string'||!v.epoch||!int(v.rev,0,Number.MAX_SAFE_INTEGER)||!Array.isArray(v.cart)||!Array.isArray(v.archive)||!(v.order===null||plain(v.order)))throw Error('Dữ liệu V0.7 bị hỏng.');
 const out=clone(v), q=plain(out.quarantine)?out.quarantine:{};
 let bad=[];
 out.cart=collectCart(out.cart,bad,out.epoch);if(bad.length)q.cart=[...(Array.isArray(q.cart)?q.cart:[]),...bad];
 bad=[];out.archive=collectArchive(out.archive,bad);if(bad.length)q.archive=[...(Array.isArray(q.archive)?q.archive:[]),...bad];
 if(out.order&&!validOrder(out.order)){q.order=out.order;out.order=null}
 out.quarantine=q;return out;
}
function legacySnapshot(){
 const s=empty();let exists=false, bad=[], raw, p;
 raw=localStorage.getItem(LEGACY.cart);
 if(raw!==null){exists=true;p=parse(raw);if(p.ok)s.cart=collectCart(p.value,bad,s.epoch,true);else bad.push('JSON không hợp lệ');if(bad.length)s.quarantine.legacyCartCount=bad.length}
 raw=localStorage.getItem(LEGACY.order);
 if(raw!==null){exists=true;p=parse(raw);if(p.ok&&p.value===null){}else if(p.ok&&validOrder(p.value))s.order=clone(p.value);else s.quarantine.legacyOrderCount=1}
 raw=localStorage.getItem(LEGACY.archive);bad=[];
 if(raw!==null){exists=true;p=parse(raw);if(p.ok)s.archive=collectArchive(p.value,bad);else bad.push('JSON không hợp lệ');if(bad.length)s.quarantine.legacyArchiveCount=bad.length}
 if(exists)s.migratedFrom='v05';
 return {state:s,exists};
}
function snap(){return clone(state||empty())}
function notify(why){
 reason=why;
 const ev={state:snap(),reason:why,readOnly:readonly,message,recovery,initialized,legacyChanged,generation};
 for(const f of subscribers){try{f(ev)}catch(e){console.error('Green Mart state subscriber',e)}}
}
function setStatus(ro,msg,rec=false){readonly=ro;message=msg;recovery=rec}
function canLock(){return typeof navigator.locks?.request==='function'}
function readCanonical(){
 const raw=localStorage.getItem(KEY);
 if(raw===null)return null;
 const parsed=parse(raw);if(!parsed.ok)throw Error('Dữ liệu V0.7 bị hỏng hoặc không thể đọc.');
 return normalize(parsed.value);
}
function hasLegacyScope(scope=null){try{return scope?!!LEGACY[scope]&&localStorage.getItem(LEGACY[scope])!==null:Object.values(LEGACY).some(k=>localStorage.getItem(k)!==null)}catch{return false}}
function quarantineCount(s=state){
 const q=s?.quarantine||{};return Object.values(q).reduce((n,x)=>n+(Array.isArray(x)?x.length:typeof x==='number'?x:1),0);
}
function statusMessage(s=state){
 const q=quarantineCount(s);
 const pending=(Array.isArray(s?.clearedLegacy)?s.clearedLegacy:[]).some(k=>hasLegacyScope(k));
 return (legacyChanged?'Tab V0.5/V0.6 cũ đã thay đổi dữ liệu riêng; hãy đóng hoặc tải lại tab cũ. ':'')+(pending?'Một số dữ liệu cũ vẫn còn trong trình duyệt. Hãy kiểm tra và xóa dữ liệu thử cũ nếu cần. ':'')+(q?'Có '+q+' mục dữ liệu thử cũ/hỏng không được đưa vào hồ sơ hợp lệ. Dữ liệu gốc được bảo toàn; có thể xóa phạm vi đã chọn sau xác nhận.':'');
}
function writeState(next){localStorage.setItem(KEY,JSON.stringify(next));persisted=true;return next}
function init(options){
 if(started)return ready;
 started=true;cfg=options;state=empty();
 (async()=>{
 try{
  const existing=readCanonical();
  if(!canLock()){
   state=existing||legacySnapshot().state;setStatus(true,'Trình duyệt không hỗ trợ khóa lưu an toàn. Chỉ xem dữ liệu; hãy dùng trình duyệt được hỗ trợ.');return;
  }
  await navigator.locks.request(LOCK,{mode:'exclusive'},()=>{
   const fresh=readCanonical();
   if(fresh){state=fresh;persisted=true;setStatus(false,statusMessage());return}
   const old=legacySnapshot(), mark=localStorage.getItem(MARK);
   if(mark!==null&&old.exists){state=empty();setStatus(true,'Dữ liệu V0.7 đã bị xóa hoặc lần chuyển dữ liệu chưa hoàn thành. Không tự nạp lại dữ liệu cũ; hãy kiểm tra/xóa dữ liệu thử hoặc thử khôi phục có xác nhận.',true);return}
   if(old.exists){
    // Marker written first avoids accidental resurrect if the canonical record is later removed.
    state=old.state;
    localStorage.setItem(MARK,'pending');
    writeState(old.state);
    try{localStorage.setItem(MARK,'done')}catch{}
    state=old.state;setStatus(false,statusMessage());return;
   }
   state=empty();writeState(state);setStatus(false,'');
  });
 }catch(e){
  setStatus(true,'Không thể đọc hoặc lưu dữ liệu thử an toàn. Dữ liệu cũ được giữ nguyên; hãy kiểm tra bộ nhớ thiết bị.',true);
 }
 finally{initialized=true;notify('init');readyResolve(snap())}
 })();
 return ready;
}
function subscribe(fn){subscribers.add(fn);if(initialized)fn({state:snap(),reason,generation,readOnly:readonly,message,recovery,initialized,legacyChanged});return()=>subscribers.delete(fn)}
const fail=(code,msg)=>({ok:false,code,message:msg,state:snap()});
const success=()=>({ok:true,state:snap(),code:'OK',message:''});
const conflict=()=>fail('CONFLICT','Dữ liệu thử đã thay đổi ở cửa sổ khác. Vui lòng kiểm tra lại rồi thao tác.');
function commit(op){
 return ready.then(async()=>{
  if(!canLock())return fail('READ_ONLY','Trình duyệt không hỗ trợ khóa lưu an toàn. Chỉ xem dữ liệu.');
  if(readonly&&!['clearAll','retryMigration'].includes(op?.type))return fail('READ_ONLY',message);
  try{return await navigator.locks.request(LOCK,{mode:'exclusive'},()=>{
   let fresh;try{fresh=readCanonical()}catch(e){if(op.type!=='clearAll')throw e;fresh=null}
   if(op.type==='retryMigration'){
    if(!recovery||fresh)return conflict();
    const old=legacySnapshot();if(!old.exists)return fail('NO_DATA','Không còn dữ liệu cũ để khôi phục.');
    if(op.epoch!==state.epoch)return conflict();
    const next=old.state;localStorage.setItem(MARK,'pending');writeState(next);try{localStorage.setItem(MARK,'done')}catch{}
    state=next;legacyChanged=false;setStatus(false,statusMessage());notify('commit');return success();
   }
   if(!fresh){
    if(op.type==='clearAll'&&recovery)fresh=state;
    else if(recovery){return fail('READ_ONLY',message)}
    else if(persisted){state=empty();persisted=false;generation++;setStatus(false,'Dữ liệu thử vừa được xóa.');notify('external-clear');return conflict()}
    else fresh=state;
   }
   if(op.epoch!==fresh.epoch){state=fresh;generation++;setStatus(false,statusMessage());notify('conflict');return conflict()}
   let next=clone(fresh), idx, row, current, target, changed=true;
   switch(op.type){
    case 'cartAdd':
    case 'cartAdjust':
    case 'cartSet':
    case 'cartRemove':
     if(!cfg.known(op.id))return fail('INVALID','Mã hàng không hợp lệ.');
     idx=next.cart.findIndex(x=>x.id===op.id);row=idx>=0?next.cart[idx]:null;current=row?.qty||0;
     if(['cartSet','cartRemove'].includes(op.type)&&(current!==op.expectedQty||(row?.rowRev||null)!==op.expectedRowRev)){state=fresh;notify('conflict');return conflict()}
     if(op.type==='cartRemove'){if(idx<0)return fail('INVALID','Mục đã không còn trong giỏ.');next.cart.splice(idx,1);break}
     if(op.type==='cartAdjust'&&!row)return fail('INVALID','Mục đã không còn trong giỏ.');
     if(['cartAdd','cartAdjust'].includes(op.type)&&(!Number.isFinite(op.delta)||op.delta===0))return fail('INVALID','Số lượng thay đổi không hợp lệ.');
     target=op.type==='cartSet'?op.qty:Math.round(Math.min(99,Math.max(cfg.kg(op.id)?0.1:1,current+op.delta))*10)/10;
     if(!qtyValid(op.id,target))return fail('INVALID','Số lượng phải đúng đơn vị, lớn hơn 0 và không vượt 99.');
     changed=target!==current;
     if(changed){if(idx<0)next.cart.push({id:op.id,qty:target,rowRev:uuid()});else next.cart[idx]={id:op.id,qty:target,rowRev:uuid()}}break;
    case 'orderPut':{
     const old=next.order, actualId=old?.id||null, actualRev=old?.rev||0;
     if(actualId!==op.expectedId||actualRev!==op.expectedRev||(op.expectedCart&&JSON.stringify(next.cart)!==op.expectedCart)){state=fresh;notify('conflict');return conflict()}
     const n=clone(op.order);n.rev=actualRev+1;
     if(!validOrder(n)||old&&old.id!==n.id||!old&&n.state!=='request')return fail('INVALID','Dữ liệu yêu cầu không hợp lệ.');
     if(old){const legal={request:['request','quoted','cancelled'],revision:['revision','quoted','cancelled'],quoted:['quoted','revision','accepted','cancelled'],accepted:['accepted','confirmed','cancelled'],confirmed:['confirmed','completed','cancelled']};if(!legal[old.state]?.includes(n.state)||JSON.stringify(old.lines)!==JSON.stringify(n.lines)||old.delivery!==n.delivery||old.area!==n.area||old.note!==n.note)return fail('INVALID','Chuyển trạng thái hồ sơ không hợp lệ.');}
     // A quoted order must still be valid when actually committed, not only before waiting for lock.
     if(old?.state==='quoted'&&n.state==='accepted'&&Date.now()>old.quote.expires)return fail('EXPIRED','Báo giá đã hết hạn. Vui lòng yêu cầu báo giá lại.');
     next.order=n;break;
    }
    case 'orderSyncCart':{
     const old=next.order;
     if(!old||old.id!==op.expectedId||old.rev!==op.expectedRev||typeof op.expectedCart!=='string'||JSON.stringify(next.cart)!==op.expectedCart){state=fresh;notify('conflict');return conflict()}
     if(old.state!=='request'||old.quote!==null||old.method!==null)return fail('INVALID','Chỉ yêu cầu đang chờ báo giá mới được cập nhật từ giỏ. Hãy yêu cầu báo giá lại hoặc hủy hồ sơ hiện tại.');
     if(!next.cart.length)return fail('INVALID','Giỏ đang trống. Hãy chọn mặt hàng hoặc hủy yêu cầu.');
     if(old.log.length>=300||old.rev>=10000)return fail('INVALID','Nhật ký hoặc phiên bản hồ sơ đã đầy. Hãy hủy yêu cầu hiện tại để tạo yêu cầu mới.');
     const lines=next.cart.map(({id,qty})=>({id,qty}));
     const before=new Map(old.lines.map(l=>[l.id,l.qty])),after=new Map(lines.map(l=>[l.id,l.qty]));
     const changes=[...new Set([...before.keys(),...after.keys()])].filter(id=>(before.get(id)||0)!==(after.get(id)||0)).map(id=>id+': '+(before.get(id)||0)+' → '+(after.get(id)||0));
     if(!changes.length)return fail('INVALID','Giỏ và yêu cầu đã khớp, không cần cập nhật.');
     const n=clone(old);n.lines=lines;n.rev=old.rev+1;n.log.push({role:'Khách',at:new Date().toISOString(),text:'Đã xác nhận cập nhật yêu cầu từ giỏ (mô phỏng). '+changes.join('; ')});
     if(!validOrder(n))return fail('INVALID','Dữ liệu yêu cầu không hợp lệ. Không lưu thay đổi.');
     next.order=n;break;
    }
    case 'archiveOrder':
     if(!next.order||next.order.id!==op.expectedId||next.order.rev!==op.expectedRev||!done(next.order)){state=fresh;notify('conflict');return conflict()}
     if(!next.archive.some(x=>x.id===next.order.id))next.archive.push(next.order);
     next.order=null;break;
    case 'clearHistory':
     if(op.expectedRev!==fresh.rev){state=fresh;notify('conflict');return conflict()}
     next.archive=[];delete next.quarantine.archive;delete next.quarantine.legacyArchiveCount;next.clearedLegacy=[...new Set([...(Array.isArray(next.clearedLegacy)?next.clearedLegacy:[]),'archive'])];
     // A new epoch prevents pending mutations/copies from reviving deleted information.
     next.epoch=uuid();break;
    case 'clearInvalidOrder':
     if(op.expectedRev!==fresh.rev){state=fresh;notify('conflict');return conflict()}
     delete next.quarantine.order;delete next.quarantine.legacyOrderCount;next.clearedLegacy=[...new Set([...(Array.isArray(next.clearedLegacy)?next.clearedLegacy:[]),'order'])];next.epoch=uuid();break;
    case 'clearAll':
     if(op.expectedRev!==fresh.rev&&!recovery){state=fresh;notify('conflict');return conflict()}
     next=empty();next.rev=fresh.rev;next.migratedFrom='reset';next.clearedLegacy=['cart','order','archive'];break;
    default:return fail('INVALID','Thao tác dữ liệu không hợp lệ.');
   }
   if(!changed){state=fresh;if(op.type==='cartAdd'||op.type==='cartAdjust')return fail('INVALID','Số lượng đã ở giới hạn cho phép.');return success()}
   next.rev++;
   // Ensure all writes preserve a valid schema before touching committed data.
   next=normalize(next);
   writeState(next);
   if(op.type==='clearAll'||op.type==='clearHistory'||op.type==='clearInvalidOrder'){
    const keys=op.type==='clearAll'?Object.values(LEGACY):[op.type==='clearHistory'?LEGACY.archive:LEGACY.order];
    let failed=false;for(const k of keys){try{localStorage.removeItem(k)}catch{failed=true}}
    try{localStorage.setItem(MARK,'done')}catch{failed=true}
    if(failed){state=next;generation++;setStatus(false,'Đã xóa dữ liệu đang dùng; chưa thể loại bỏ toàn bộ bản cũ. Hãy kiểm tra dữ liệu thử cũ.');notify('commit');return {ok:true,state:snap(),code:'PARTIAL_CLEAR',message}}
   }
   if(next.epoch!==fresh.epoch)generation++;
   state=next;setStatus(false,statusMessage());notify('commit');return success();
  })}
  catch(e){return fail('STORAGE','Không thể lưu dữ liệu thử trên thiết bị. Không có thay đổi nào được xác nhận.')}
 });
}
function refresh(){
 if(!initialized)return snap();
 try{
  const fresh=readCanonical();
  if(!fresh){
   if(persisted){state=empty();persisted=false;generation++;const mark=localStorage.getItem(MARK),old=legacySnapshot();setStatus(!canLock()||!!(mark&&old.exists),mark&&old.exists?'Dữ liệu V0.7 bị xóa. Không tự khôi phục bản cũ.':'Dữ liệu thử vừa được xóa.',!!(mark&&old.exists));notify('external-clear')}
   return snap();
  }
  if(!persisted||fresh.epoch!==state.epoch||fresh.rev!==state.rev||JSON.stringify(fresh)!==JSON.stringify(state)){
   if(fresh.epoch!==state.epoch)generation++;state=fresh;persisted=true;setStatus(!canLock(),canLock()?statusMessage():'Trình duyệt chỉ cho phép xem dữ liệu.');notify('external');
  }
 }catch{state=empty();persisted=false;generation++;setStatus(true,'Dữ liệu V0.7 bị lỗi. Không thể tiếp tục ghi khi chưa khôi phục.',true);notify('external-clear')}
 return snap();
}
window.addEventListener('storage',e=>{
 if(!initialized)return;
 if(e.key===null){
  state=empty();persisted=false;generation++;legacyChanged=false;setStatus(!canLock(),canLock()?'Dữ liệu thử vừa được xóa ở cửa sổ khác.':'Trình duyệt chỉ cho phép xem dữ liệu.');notify('external-clear');return;
 }
 if(e.key===KEY){
  try{
   const fresh=readCanonical();
   if(!fresh){state=empty();persisted=false;generation++;const mark=localStorage.getItem(MARK), old=legacySnapshot();setStatus(!canLock()||!!(mark&&old.exists),mark&&old.exists?'Dữ liệu V0.7 bị xóa. Không tự khôi phục bản cũ.':'Dữ liệu thử vừa được xóa.',!!(mark&&old.exists));notify('external-clear');return}
   if(fresh.epoch!==state.epoch)generation++;
   state=fresh;persisted=true;setStatus(!canLock(),canLock()?statusMessage():'Trình duyệt chỉ cho phép xem dữ liệu.');notify('external');
  }catch{state=empty();generation++;setStatus(true,'Dữ liệu V0.7 bị lỗi. Không thể tiếp tục ghi khi chưa khôi phục.',true);notify('external-clear')}
  return;
 }
 if(Object.values(LEGACY).includes(e.key)){legacyChanged=true;message=readonly?message+' Tab V0.5/V0.6 cũ đã thay đổi dữ liệu riêng.':statusMessage();notify('legacy')}
});
globalThis.GMState=Object.freeze({KEY,MARK,ready,init,snapshot:snap,subscribe,commit,refresh,hasLegacyScope,validOrder,qtyValid,quarantineCount,get readOnly(){return readonly},get initialized(){return initialized},get recovery(){return recovery},get message(){return message},get generation(){return generation}});
})();
