/* Green Mart V0.7 BETA — local-only transaction rehearsal; no network or real payments. */
(() => {
'use strict';
const states={request:'Chờ nhân viên báo giá',quoted:'Chờ khách duyệt báo giá',revision:'Chờ báo giá lại',accepted:'Khách đã duyệt giá thử',confirmed:'Nhân viên đã hướng dẫn thanh toán thử',completed:'Đã hoàn tất mô phỏng',cancelled:'Đã hủy mô phỏng'};
const methods={cod:'Thanh toán khi nhận hàng (COD)',pickup:'Thanh toán tại cửa hàng',bank:'Hỏi hướng dẫn chuyển khoản'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o)), now=()=>new Date().toISOString();
const validQuantity=(id,v,min)=>Number.isFinite(v)&&v>=min&&v<=99&&(isKg(id)?Math.abs(v*10-Math.round(v*10))<1e-7:Number.isInteger(v));
const parseQuantity=(id,field)=>{const t=$(field)?.value.trim();if(!t||!/^\d+(?:\.\d)?$/.test(t))return null;const n=Number(t);return validQuantity(id,n,0)?n:null};
const lineTotal=l=>Math.round(l.qty*l.price);
const validInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const parseNum=(id,min,max)=>{const e=$(id),s=e?.value.trim();return s!==''&&/^\d+$/.test(s)&&validInt(Number(s),min,max)?Number(s):null};
const txt=(id,max=300)=>($(id)?.value||'').trim().slice(0,max);
const selected=(v,s)=>v===s?' selected':'';
const closed=o=>o&&['completed','cancelled'].includes(o.state);
let role='customer',order=null,storageIssue='',cancelPending=false,pending=false,storeState=GMState.snapshot(),storeEpoch=storeState.epoch,storeRev=storeState.rev;
let drafts=new Map(), renderedMeta=null, conflictDraft=null, conflictMessage='', copyDossierToken=0, activeCartSignature=''; 
const currentOrderMeta=()=>({epoch:storeEpoch,id:order?.id||null,rev:order?.rev||0,state:order?.state||'draft',role});
const metaKey=m=>JSON.stringify(m);
function captureDraft(){
 if(!renderedMeta)return;
 const values={};
 for(const e of $('order-body').querySelectorAll('input[id],select[id],textarea[id]')){
  if(e.readOnly)continue;
  values[e.id]=e.type==='checkbox'?e.checked:e.value;
 }
 if(Object.keys(values).length)drafts.set(metaKey(renderedMeta),{meta:{...renderedMeta},values});
}
function restoreDraft(){
 const m=currentOrderMeta();renderedMeta=m;
 const saved=drafts.get(metaKey(m));if(!saved)return;
 for(const [id,value] of Object.entries(saved.values)){
  const e=$(id);if(!e||!$('order-body').contains(e)||e.readOnly)continue;
  if(e.type==='checkbox')e.checked=!!value;else if(e.tagName!=='SELECT'||[...e.options].some(x=>x.value===value))e.value=value;
 }
}
function clearDrafts(){drafts.clear();renderedMeta=null;conflictDraft=null;conflictMessage=''}
function rebaseDrafts(oldEpoch,oldOrder,newEpoch,newOrder,clearChatRole=null){
 for(const [key,d] of [...drafts])if(d.meta.epoch===oldEpoch&&d.meta.id===(oldOrder?.id||null)&&d.meta.rev===(oldOrder?.rev||0)&&d.meta.state===(oldOrder?.state||'draft')){
  drafts.delete(key);const meta={...d.meta,epoch:newEpoch,rev:newOrder?.rev||0},values={...d.values};if(clearChatRole===d.meta.role)delete values['order-chat'];drafts.set(metaKey(meta),{meta,values});
 }
}
function notice(text=''){
 const el=$('order-storage-notice');if(!el)return;
 if(conflictMessage&&!conflictDraft?.meta?.role||conflictDraft&&conflictDraft.meta.role!==role){const candidates=[...drafts.values()].filter(d=>d.meta.epoch===storeEpoch&&d.meta.id===(order?.id||null)&&d.meta.state===(order?.state||'draft')&&d.meta.role===role&&d.meta.rev!==(order?.rev||0));conflictDraft=candidates.sort((a,b)=>b.meta.rev-a.meta.rev)[0]||null;}
 el.replaceChildren(document.createTextNode(text||storageIssue||GMState.message||''));
 if(conflictDraft&&conflictDraft.meta.role===role&&conflictDraft.meta.id===(order?.id||null)&&conflictDraft.meta.state===(order?.state||'draft')){
  const b=document.createElement('button');b.type='button';b.id='order-reapply-draft';b.className='btn outline';b.textContent='Xem lại và áp dụng nháp cũ';b.onclick=()=>{
   if(!conflictDraft||!GMState.initialized||GMState.readOnly)return;
   const values={...conflictDraft.values};for(const k of ['oq-check','order-agree','order-settled'])delete values[k];
   const m=currentOrderMeta();for(const [k,d] of [...drafts])if(d.meta.id===m.id&&d.meta.state===m.state&&d.meta.role===m.role&&d.meta.rev!==m.rev)drafts.delete(k);drafts.set(metaKey(m),{meta:m,values});conflictDraft=null;conflictMessage='Đã áp dụng nháp cũ; hãy kiểm tra lại dữ liệu và xác nhận trước khi gửi.';restoreDraft();notice(conflictMessage);
  };el.append(document.createTextNode(' '),b);
 }
}
function validOrder(o){return GMState.validOrder(o)}
function allLogs(o){return [...(o?.log||[]),...(o?.terminal?[o.terminal]:[])]}
function err(s){$('order-error').textContent=s;if(s)window.GMAnalytics?.track('beta_order_validation_error')}
function resetError(){err('');$('order-copy-result').replaceChildren()}
function totals(q){const sub=q.lines.reduce((n,l)=>n+lineTotal(l),0);return {sub,fee:q.fee,total:sub+q.fee}}
function refLine(l){const p=find(l.id);return displayName(l.id)+' ['+l.id+'] · '+l.qty+' × '+unitOf(l.id)+(p.name?' · '+fmt(p)+' tham khảo':' · cần báo giá')}
function quoteText(q){const t=totals(q);return q.lines.map(l=>displayName(l.id)+' ['+l.id+']: '+(l.qty?l.qty+' × '+unitOf(l.id)+' × '+money(l.price)+' = '+money(lineTotal(l)):'không cung cấp')).join('\n')+'\nTiền hàng '+money(t.sub)+'; phí giao '+money(t.fee)+'; tổng '+money(t.total)+(q.note?'\nLý do/ghi chú: '+q.note:'')}
function log(o,who,text){
 const item={role:who,text,at:now()};
 if(o.log.length>=300){
  if(closed(o)&&!o.terminal){o.terminal=item;return}
  throw Error('Nhật ký đã đầy. Không thể ghi thêm trao đổi; vẫn có thể hủy hoặc hoàn tất hồ sơ hợp lệ.');
 }
 o.log.push(item);
}
const mutationIds=['order-submit','order-send-quote','order-accept','order-revise','order-confirm','order-complete','order-send-chat','order-recover','order-retry-migration','order-clear-history','order-clear-data','order-cancel'];
function applyBusy(){
 const disabled=pending||!GMState.initialized||GMState.readOnly;
 for(const id of mutationIds){const e=$(id);if(e){if(['order-clear-data','order-retry-migration'].includes(id)&&GMState.recovery&&typeof navigator.locks?.request==='function')e.disabled=pending;else e.disabled=disabled}}
 $('order-customer').disabled=pending;$('order-staff').disabled=pending;
 $('order-copy').disabled=!order||pending||!GMState.initialized;
 $('order-new').disabled=pending||(closed(order)&&GMState.readOnly);
 const clearHistory=$('order-clear-history');if(clearHistory)clearHistory.disabled=disabled||(!archived().length&&!storeState.quarantine?.archive&&!storeState.quarantine?.legacyArchiveCount&&!GMState.hasLegacyScope('archive'));
 const clearAll=$('order-clear-data');if(clearAll)clearAll.disabled=pending||typeof navigator.locks?.request!=='function'||(!cart.length&&!order&&!archived().length&&!GMState.quarantineCount(storeState)&&!GMState.recovery&&!GMState.hasLegacyScope());
}
let activeOperation=null;
async function commit(next,kind='transition',expectedCart=null){
 if(pending)return false;
 captureDraft();const old=order,oldRole=role,id=old?.id||null,rev=old?.rev||0,epoch=storeEpoch;
 next.rev=rev+1;
 if(!validOrder(next)){err('Dữ liệu yêu cầu không hợp lệ. Không lưu thay đổi.');return false}
 pending=true;activeOperation={kind,oldRole,id,rev,epoch};applyBusy();
 const r=await GMState.commit({type:'orderPut',order:next,expectedId:id,expectedRev:rev,expectedCart,epoch});
 pending=false;activeOperation=null;applyBusy();
 if(!r.ok){err(r.message);return false}
 if(old?.state!==next.state){const events={request:'beta_request_created',quoted:'beta_quote_sent',revision:'beta_quote_revision',accepted:'beta_quote_accepted',confirmed:'beta_payment_guided',completed:'beta_order_completed',cancelled:'beta_order_cancelled'};window.GMAnalytics?.track(events[next.state])}
 return true;
}
function change(expected,who,message,mutate,kind='transition'){
 if(pending)return false;
 if(!order||!expected.includes(order.state)){err('Trạng thái đã thay đổi; thao tác không còn hợp lệ.');return false}
 const n=clone(order);
 try{mutate(n);log(n,who,message)}catch(e){err(e.message);return false}return commit(n,kind);
}
function archived(){return storeState.archive||[]}
function cartDiff(){
 if(!order||closed(order))return [];
 const before=new Map(order.lines.map(l=>[l.id,l.qty])),after=new Map(cart.map(l=>[l.id,l.qty]));
 return [...new Set([...before.keys(),...after.keys()])].filter(id=>(before.get(id)||0)!==(after.get(id)||0)).map(id=>({id,before:before.get(id)||0,after:after.get(id)||0}));
}
function diffLabel(d){return displayName(d.id)+' ['+d.id+']: '+d.before+' → '+d.after+' '+unitOf(d.id)+(d.before===0?' (thêm)':d.after===0?' (bỏ)':'')}
function renderCartDiff(){
 const changes=cartDiff(),canUpdate=order?.state==='request'&&order.quote===null&&order.method===null&&cart.length>0;
 for(const [id,isOrder] of [['basket-order-diff',false],['order-cart-diff',true]]){
  const el=$(id);if(!el)continue;el.hidden=!changes.length||(isOrder&&role!=='customer');el.replaceChildren();if(el.hidden)continue;
  const h=document.createElement('strong');h.textContent='Giỏ hàng khác yêu cầu đang lưu.';el.append(h);
  const note=document.createElement('p');note.textContent=canUpdate?(isOrder?'Kiểm tra thay đổi trước khi cập nhật yêu cầu.':'Yêu cầu cũ chưa tự đổi. Mở hồ sơ để cập nhật từ giỏ.'):(order?.state==='request'?'Giỏ đang trống; chọn thêm sản phẩm hoặc hủy yêu cầu.':'Báo giá/hồ sơ đã chuyển bước. Giỏ không đổi hồ sơ đã lưu. Ở bước duyệt, có thể gửi yêu cầu báo giá lại để trao đổi số lượng với nhân viên; muốn thay danh mục từ giỏ, hãy hủy và tạo yêu cầu mới.');el.append(note);
  const list=document.createElement('ul');for(const d of changes){const li=document.createElement('li');li.textContent=diffLabel(d);list.append(li)}el.append(list);
  if(isOrder&&canUpdate){const b=document.createElement('button');b.type='button';b.id='order-sync-cart';b.className='btn';b.textContent='Cập nhật yêu cầu từ giỏ';b.disabled=pending||GMState.readOnly;b.onclick=syncOrderCart;el.append(b)}
 }
}
async function syncOrderCart(){
 if(pending||role!=='customer'||order?.state!=='request'||!cart.length)return;
 // Capture exactly the snapshot displayed before confirmation; do not rebase silently.
 const changes=cartDiff();if(!changes.length)return;
 const op={type:'orderSyncCart',epoch:storeEpoch,expectedId:order.id,expectedRev:order.rev,expectedCart:JSON.stringify(cart)};
 if(!window.confirm('Cập nhật yêu cầu thử từ giỏ? Không gửi đơn thật.\n\n'+changes.map(diffLabel).join('\n')))return;
 captureDraft();pending=true;activeOperation={kind:'syncCart',id:order.id,rev:order.rev,epoch:storeEpoch};applyBusy();renderCartDiff();
 const r=await GMState.commit(op);pending=false;activeOperation=null;applyBusy();renderCartDiff();
 if(!r.ok){err(r.message);return}
 notice('Đã cập nhật yêu cầu từ giỏ. Nhật ký giữ các thay đổi; chưa có giao dịch thật.');
}
function syncBasket(){const b=$('order-start');if(!b)return;b.disabled=!GMState.initialized||(!cart.length&&!order&&!GMState.recovery&&!GMState.quarantineCount(storeState)&&!archived().length&&!GMState.hasLegacyScope());b.textContent=order?'Xem hồ sơ thử · '+states[order.state]:'Thử quy trình đặt hàng';renderCartDiff();}
function openOrder(){GMState.refresh();closeBasket();role='customer';cancelPending=false;render();if(!$('order-dialog').open){$('order-dialog').showModal();window.GMAnalytics?.track('beta_checkout_open')}}
function linesHTML(lines){return lines.map(l=>'<div class="order-line"><div><b>'+esc(displayName(l.id))+'</b><small>'+esc(l.id+' · '+unitOf(l.id))+'</small></div><div class="order-right"><b>'+l.qty+' ×</b><small>'+esc(find(l.id).name?fmt(find(l.id)):'Cần báo giá')+'</small></div></div>').join('')}
function quoteHTML(q){const t=totals(q);return '<h3>Báo giá thử #'+q.number+'</h3>'+q.lines.map((l,i)=>'<div class="order-line"><div><b>'+esc(displayName(l.id))+'</b><small>'+esc(l.id+' · yêu cầu '+order.lines[i].qty+' × '+unitOf(l.id))+'</small><small>'+esc(l.qty?l.qty+' × '+unitOf(l.id)+' · '+money(l.price)+' / '+unitOf(l.id):'Không cung cấp / hết hàng')+'</small></div><div class="order-right"><b>'+esc(l.qty?money(lineTotal(l)):'0 đ')+'</b>'+(l.qty!==order.lines[i].qty?'<small>Đã đổi SL</small>':'')+'</div></div>').join('')+'<div class="order-total"><div><span>Tiền hàng</span><b>'+esc(money(t.sub))+'</b></div><div><span>Phí giao</span><b>'+esc(money(t.fee))+'</b></div><div><span>Tổng báo giá thử</span><strong id="order-grand-total">'+esc(money(t.total))+'</strong></div><small>Không phải hóa đơn hoặc yêu cầu trả tiền thật.</small></div><p class="order-message">'+esc(q.note||'Không có ghi chú thêm')+'</p><p class="order-muted">Hiệu lực thử đến '+esc(new Date(q.expires).toLocaleString('vi-VN'))+'.</p>'}
function button(id,text,cls='btn'){return '<button type="button" id="'+id+'" class="'+cls+'">'+esc(text)+'</button>'}
function draft(){
 if(!cart.length)return '<p class="order-message">Giỏ đang trống. Quay về danh mục để chọn hàng.</p>';
 return '<h3>1. Kiểm tra hàng cần mua</h3>'+linesHTML(cart)+'<div class="order-total"><small>Giá trên web chỉ tham khảo, chưa có phí giao và hàng chưa báo giá. Yêu cầu sẽ chụp lại chính xác mã, số lượng và đơn vị tại thời điểm tạo.</small></div><div class="order-fields"><label>Nhận hàng thử<select id="order-delivery"><option value="pickup">Nhận tại cửa hàng</option><option value="delivery">Giao tận nơi</option></select></label><label>Khu vực giao (chỉ mô tả giả lập)<input id="order-area" maxlength="120" placeholder="Ví dụ: khu trung tâm Quy Nhơn"></label><label class="wide">Nhắn nhân viên hỏi giá / quy cách / giao hàng<textarea id="order-note" maxlength="300" placeholder="Ví dụ: hỏi trái cây tươi, quy cách 10 quả/bộ, ưu tiên hàng có sẵn"></textarea></label></div><div class="order-cta">'+button('order-submit','Tạo yêu cầu thử (không gửi thật)')+'</div>';
}
function staffQuote(){
 const q=order.quote;
 return '<h3>2. Nhân viên giả lập đối chiếu hàng và báo giá</h3><p class="order-muted">Nhập số lượng có thể cung cấp (0 = không có; kg cho phép 0,1 kg, các gói/mẫu phải nguyên); nhập giá cho mỗi đơn vị. Hàng chưa có giá phải nhập báo giá thử, không tự dùng giá niêm yết. Đổi số lượng hoặc giá ngoài khoảng tham khảo cần giải thích.</p>'+order.lines.map((l,i)=>{const p=find(l.id),old=q?.lines[i];return '<div class="order-line"><div><b>'+esc(displayName(l.id))+'</b><small>'+esc(l.id+' · yêu cầu '+l.qty+' × '+unitOf(l.id))+'</small><small>'+esc(p.name?fmt(p)+' tham khảo':'Hàng chưa có giá')+'</small></div><div class="order-right"><small>Giả lập</small></div><div class="order-row-fields"><label>SL cung cấp<input id="oq-qty-'+i+'" type="number" min="0" max="99" step="'+(isKg(l.id)?0.1:1)+'" inputmode="'+(isKg(l.id)?'decimal':'numeric')+'" value="'+(old?.qty??l.qty)+'"></label><label>Giá / '+esc(unitOf(l.id))+' (đ)<input id="oq-price-'+i+'" type="number" min="0" max="10000000" step="1" inputmode="numeric" value="'+(old?.price??'')+'" placeholder="Nhập giá thử"></label></div></div>'}).join('')+
 '<div class="order-fields"><label>Phí giao thử (đ)<input id="oq-fee" type="number" min="0" max="10000000" step="1" inputmode="numeric" '+(order.delivery==='pickup'?'value="0" readonly':'value="'+(q?.fee??'')+'" placeholder="Nhập 0 nếu miễn phí"')+'></label><label>Nhận hàng<small class="order-muted">'+esc(order.delivery==='pickup'?'Nhận tại shop':order.area)+'</small></label><label class="wide">Lý do thay đổi / quy cách / điều kiện giao<textarea id="oq-note" maxlength="300">'+esc(q?.note||'')+'</textarea></label></div><label class="order-muted"><input type="checkbox" id="oq-check" style="display:inline;width:auto;min-height:auto;margin-right:6px">Tôi đã đối chiếu từng mặt hàng, số lượng và phí giao trong kịch bản thử.</label><div class="order-cta">'+button('order-send-quote','Lập báo giá thử cho khách')+'</div>';
}
function payHTML(o){
 const t=totals(o.quote);let guide=o.method==='bank'?'Chuyển khoản: chưa có thông tin ngân hàng/thụ hưởng được cửa hàng xác minh. Không chuyển tiền. Trong bán thật phải nhận hướng dẫn chính thức, đối chiếu người nhận, số tiền và mã đơn.':o.method==='cod'?'COD: giả lập trả '+money(t.total)+' khi nhận hàng và kiểm tra hàng. Chưa thu tiền; cần xác nhận khả năng COD, phí và địa chỉ với cửa hàng.':'Nhận trực tiếp: giả lập trả '+money(t.total)+' tại cửa hàng sau khi kiểm tra hàng và hóa đơn. Chưa thu tiền.';
 return '<div id="order-payment" class="order-payment-box"><h3>4. Hướng dẫn thanh toán — CHỈ THỬ</h3><b>'+esc(methods[o.method])+'</b><p>'+esc(guide)+'</p><p class="order-muted">Mã tham chiếu: '+esc(o.id)+' · Báo giá #'+o.quote.number+' · '+esc(money(t.total))+'</p><b>Không thanh toán thật trên trang này.</b></div>';
}
function renderArchive(){const list=archived();$('order-archive').hidden=!list.length;$('order-archive-list').innerHTML=list.slice().reverse().map(o=>'<div class="order-log-item"><b>'+esc(o.id+' · '+states[o.state])+'</b>'+esc(o.quote?money(totals(o.quote).total):'Chưa báo giá')+' <button type="button" class="btn outline" data-archive-copy="'+esc(o.id)+'">Sao chép hồ sơ</button></div>').join('')}
function render(){
 resetError();renderArchive();$('order-customer').setAttribute('aria-pressed',String(role==='customer'));$('order-staff').setAttribute('aria-pressed',String(role==='staff'));
 $('order-state').innerHTML=order?'<b>'+esc(states[order.state])+'</b><span>'+esc(order.id)+' • phiên bản hồ sơ '+order.rev+'</span>'+(order.quote?'<span>'+esc(order.state==='revision'?'Báo giá cũ (không còn hiệu lực)':'Báo giá thử #'+order.quote.number)+' · '+esc(money(totals(order.quote).total))+'</span>':'')+'<span>'+esc(order.delivery==='pickup'?'Nhận tại cửa hàng':'Giao thử: '+order.area)+'</span>':'<b>Chưa tạo yêu cầu</b><span>Giỏ hiện tại: '+cart.length+' loại hàng'+(cart.length?' · '+esc(unitSummary(cart)):'')+'</span>';
 $('order-copy').disabled=!order;$('order-cancel').hidden=!order||closed(order);$('order-cancel').textContent=cancelPending?'Xác nhận hủy (chỉ thử)':'Hủy yêu cầu thử';$('order-new').textContent=closed(order)?'Lưu vào lịch sử & về giỏ':'Về giỏ';
 $('order-log').innerHTML=order?allLogs(order).map(l=>'<div class="order-log-item"><b>'+esc(l.role)+' <time>'+esc(new Date(l.at).toLocaleString('vi-VN'))+'</time></b>'+esc(l.text)+'</div>').join(''):'<p class="order-muted">Nhật ký sẽ xuất hiện sau khi tạo yêu cầu thử.</p>';
 let h='';
 if(GMState.recovery&&!order){h='<p class="order-message">'+esc(storageIssue||'Không thể đọc dữ liệu thử.')+'</p>'+button('order-retry-migration','Thử khôi phục dữ liệu cũ','btn outline')}
 else if(!order&&(storeState.quarantine?.order||storeState.quarantine?.legacyOrderCount)){h='<p class="order-message">Có hồ sơ cũ bị lỗi. Giỏ và lịch sử hợp lệ vẫn giữ nguyên.</p>'+button('order-recover','Xóa riêng hồ sơ thử bị lỗi','btn outline')}
 else if(!order){h=role==='staff'?'<p class="order-message">Chưa có yêu cầu. Chuyển vai Khách hàng để bắt đầu.</p>':draft()}
 else{
 const o=order, canQuote=['request','revision'].includes(o.state);
 h='<p class="order-muted">Yêu cầu ban đầu: '+o.lines.length+' loại hàng · '+esc(unitSummary(o.lines))+'. Ảnh và giá nguồn vẫn cần xác nhận ngoài môi trường thử.</p>';
 if(canQuote&&role==='staff')h+=staffQuote();
 else if(canQuote){h+='<h3>Đã tạo yêu cầu thử</h3>'+linesHTML(o.lines)+'<p class="order-message">Đang chờ nhân viên giả lập. Chuyển sang vai Nhân viên để kiểm tra quy cách và lập báo giá.</p>'}
 if(o.quote&&!canQuote)h+=quoteHTML(o.quote);
 if(o.state==='quoted'&&role==='customer'){
 const exp=Date.now()>o.quote.expires;
 h+='<h3>3. Khách duyệt hoặc yêu cầu sửa</h3>'+(exp?'<p class="order-warning">Báo giá thử đã hết hiệu lực. Yêu cầu báo giá lại.</p>':'<div class="order-fields"><label class="wide">Cách thanh toán dự kiến<select id="order-method"><option value="">Chọn phương thức thử</option><option value="'+(o.delivery==='pickup'?'pickup':'cod')+'">'+esc(methods[o.delivery==='pickup'?'pickup':'cod'])+'</option><option value="bank">'+esc(methods.bank)+'</option></select></label></div><label><input type="checkbox" id="order-agree" style="display:inline;width:auto;min-height:auto;margin-right:6px">Tôi đồng ý hàng, số lượng, giá và phí giao trong báo giá thử này.</label><div class="order-cta">'+button('order-accept','Duyệt báo giá thử')+'</div>')+'<label>Yêu cầu sửa báo giá / thay số lượng<textarea id="order-revision-note" maxlength="300" placeholder="Ví dụ: bỏ mặt hàng hết, sửa số lượng, hỏi lại phí giao"></textarea></label><div class="order-cta">'+button('order-revise','Yêu cầu nhân viên báo giá lại','btn outline')+'</div>';
 }
 if(o.state==='quoted'&&role==='staff')h+='<p class="order-message">Báo giá đã được lập. Khách phải xem và duyệt hoặc yêu cầu sửa. Nhân viên không thể tự duyệt thay khách.</p>';
 if(o.state==='accepted')h+='<p class="order-message">Khách đã duyệt báo giá #'+o.quote.number+' và chọn '+esc(methods[o.method])+'. Chờ nhân viên xác nhận hướng dẫn; chưa thanh toán.</p>'+(role==='staff'?'<div class="order-cta">'+button('order-confirm','Xác nhận & hiển thị hướng dẫn thử')+'</div>':'');
 if(['confirmed','completed'].includes(o.state))h+=payHTML(o);
 if(o.state==='confirmed'&&role==='staff')h+='<label><input type="checkbox" id="order-settled" style="display:inline;width:auto;min-height:auto;margin-right:6px">Chỉ trong kịch bản thử: giả lập giao/nhận hàng và đối soát thành công.</label><div class="order-cta">'+button('order-complete','Đánh dấu hoàn tất MÔ PHỎNG')+'</div>';
 if(o.state==='completed')h+='<p class="order-message">Hoàn tất mô phỏng. Không có giao dịch ngân hàng, thu tiền, tồn kho hoặc giao hàng thật. Giỏ vẫn được giữ để thử tiếp; lưu hồ sơ vào lịch sử trước khi tạo yêu cầu khác.</p>';
 if(o.state==='cancelled')h+='<p class="order-message">Yêu cầu thử đã hủy. Không tiếp tục báo giá hoặc thu tiền.</p>';
 if(!closed(o))h+='<p class="order-muted">'+(o.state==='request'?'Giỏ mua có thể thay đổi độc lập. Nếu cần thay mặt hàng hoặc số lượng, khách hãy dùng Cập nhật yêu cầu từ giỏ và xác nhận trước khi nhân viên báo giá.':'Giỏ mua có thể thay đổi độc lập nhưng hồ sơ này không tự đổi. Yêu cầu báo giá lại ở bước duyệt chỉ là trao đổi với nhân viên, không tự cập nhật từ giỏ. Muốn thay danh mục từ giỏ, hủy và tạo yêu cầu thử mới.')+'</p><label class="order-actions-row">Trao đổi thêm với '+(role==='customer'?'nhân viên':'khách')+' (giả lập)<textarea id="order-chat" maxlength="300" placeholder="Nhập nội dung trao đổi trong hồ sơ thử"></textarea></label><div class="order-cta">'+button('order-send-chat','Ghi tin nhắn thử','btn outline')+'</div>';
 }
 $('order-body').innerHTML=h;restoreDraft();notice(conflictMessage||storageIssue);applyBusy();renderCartDiff();
}
function submit(){
 if(order||!cart.length||role!=='customer'){err('Không có giỏ hợp lệ hoặc đã có yêu cầu.');return}
 const delivery=$('order-delivery').value,area=txt('order-area',120),note=txt('order-note');
 if(delivery==='delivery'&&!area){err('Nhập khu vực giao giả lập trước khi tiếp tục.');return}
 const id='TEST-GM-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,7).toUpperCase();
 const n={schema:1,id,rev:1,state:'request',delivery,area:delivery==='pickup'?'':area,note,lines:cart.map(({id,qty})=>({id,qty})),quote:null,method:null,log:[]};
 log(n,'Khách','Yêu cầu thử '+id+'\n'+n.lines.map(refLine).join('\n')+'\n'+(delivery==='pickup'?'Nhận tại cửa hàng':'Khu vực giao thử: '+area)+(note?'\n'+note:''));commit(n,'transition',JSON.stringify(cart));
}
function sendQuote(){
 if(role!=='staff'||!order||!['request','revision'].includes(order.state)){err('Chỉ nhân viên có thể báo giá ở bước này.');return}
 let lines=[],needNote=false;
 for(let i=0;i<order.lines.length;i++){
 const l=order.lines[i],p=find(l.id),qty=parseQuantity(l.id,'oq-qty-'+i),price=qty===0?0:parseNum('oq-price-'+i,1,10000000);
 if(qty===null||price===null){err('Kiểm tra số lượng và giá thử của '+displayName(l.id)+'.');return}
 if(qty!==l.qty||(p.name&&qty>0&&(price<Number(p.price_min_vnd)||price>Number(p.price_max_vnd))))needNote=true;
 lines.push({id:l.id,qty,price});
 }
 if(!lines.some(l=>l.qty>0)){err('Tất cả hàng không cung cấp được. Hãy trao đổi / hủy yêu cầu thử thay vì lập báo giá 0.');return}
 const fee=order.delivery==='pickup'?0:parseNum('oq-fee',0,10000000),note=txt('oq-note');
 if(fee===null){err('Nhập phí giao thử rõ ràng, 0 nếu miễn phí.');return}
 if(needNote&&!note){err('Cần ghi lý do khi đổi số lượng, hết hàng hoặc đổi giá ngoài khoảng tham khảo.');return}
 if(!$('oq-check').checked){err('Xác nhận đã đối chiếu hàng và phí giao trong kịch bản thử.');return}
 const q={number:(order.quote?.number||0)+1,lines,fee,note,expires:Date.now()+30*60000};
 change(['request','revision'],'Nhân viên','Báo giá thử #'+q.number+'\n'+quoteText(q),n=>{n.quote=q;n.state='quoted';n.method=null});
}
function accept(){
 if(role!=='customer'||order?.state!=='quoted'){err('Chỉ khách có thể duyệt báo giá hiện hành.');return}
 if(Date.now()>order.quote.expires){render();err('Báo giá đã hết hạn. Vui lòng yêu cầu báo giá lại.');return}
 const m=$('order-method')?.value;
 if(!Object.hasOwn(methods,m)||!$('order-agree')?.checked){err('Chọn phương thức và xác nhận đồng ý báo giá thử.');return}
 change(['quoted'],'Khách','Đồng ý báo giá thử #'+order.quote.number+' • '+money(totals(order.quote).total)+' • '+methods[m]+'. Không trả tiền thật.',n=>{n.method=m;n.state='accepted'});
}
function revise(){if(role!=='customer'||order?.state!=='quoted')return;const note=txt('order-revision-note');if(!note){err('Nhập lý do yêu cầu báo giá lại.');return}change(['quoted'],'Khách','Yêu cầu sửa báo giá #'+order.quote.number+': '+note,n=>{n.state='revision';n.method=null})}
function confirmOrder(){if(role!=='staff'||order?.state!=='accepted')return;change(['accepted'],'Nhân viên','Xác nhận hướng dẫn '+methods[order.method]+' cho báo giá #'+order.quote.number+'. Chỉ mô phỏng, chưa thu tiền; không cung cấp tài khoản ngân hàng chưa xác minh.',n=>n.state='confirmed')}
function complete(){if(role!=='staff'||order?.state!=='confirmed')return;if(!$('order-settled')?.checked){err('Phải xác nhận mô phỏng giao nhận và đối soát, không đánh dấu đã thanh toán thật.');return}change(['confirmed'],'Nhân viên','HOÀN TẤT MÔ PHỎNG: giao nhận và đối soát thử. Không có giao dịch thật.',n=>n.state='completed')}
function chat(){const message=txt('order-chat');if(!message){err('Nhập nội dung tin nhắn thử.');return}change(['request','quoted','revision','accepted','confirmed'],role==='customer'?'Khách':'Nhân viên',message,()=>{},'chat')}
function cancel(){if(!order||closed(order))return;if(!cancelPending){cancelPending=true;$('order-cancel').textContent='Xác nhận hủy (chỉ thử)';err('Bấm lần nữa để hủy hồ sơ thử; giỏ vẫn còn nguyên.');return}
 change(['request','revision','quoted','accepted','confirmed'],role==='customer'?'Khách':'Nhân viên','Hủy yêu cầu thử. Không thu tiền và không phát sinh đơn thật.',n=>n.state='cancelled')}
async function toCart(){
 if(pending)return;
 if(closed(order)){
  captureDraft();pending=true;activeOperation={kind:'archive',id:order.id,rev:order.rev,epoch:storeEpoch};applyBusy();
  const r=await GMState.commit({type:'archiveOrder',expectedId:order.id,expectedRev:order.rev,epoch:storeEpoch});pending=false;activeOperation=null;applyBusy();
  if(!r.ok){err(r.message);return}
 }else captureDraft();
 $('order-dialog').close();syncBasket();openBasket();
}
async function copyDossier(o,fromArchive=false){
 if(!o)return;
 const expectedId=o.id,expectedRev=o.rev;GMState.refresh();
 const live=fromArchive?archived().find(x=>x.id===expectedId):order;
 if(!live||live.id!==expectedId||live.rev!==expectedRev){err('Hồ sơ đã thay đổi hoặc bị xóa. Không sao chép bản cũ.');return}
 const token=++copyDossierToken,epoch=storeEpoch,rev=storeRev;
 const note=['HỒ SƠ THỬ NGHIỆM – KHÔNG PHẢI ĐƠN THẬT',live.id+' · '+states[live.state],...live.lines.map(refLine),live.quote?'Báo giá #'+live.quote.number+'\n'+quoteText(live.quote):'Chưa có báo giá',live.method?methods[live.method]:'Chưa chọn thanh toán',...allLogs(live).map(l=>l.at+' '+l.role+': '+l.text)].join('\n');
 try{await navigator.clipboard.writeText(note);if(token===copyDossierToken&&epoch===storeEpoch&&rev===storeRev)$('order-copy-result').textContent='Đã sao chép hồ sơ thử.'}
 catch{if(token!==copyDossierToken||epoch!==storeEpoch||rev!==storeRev)return;const ta=document.createElement('textarea');ta.value=note;ta.setAttribute('aria-label','Hồ sơ thử để sao chép');$('order-copy-result').replaceChildren(ta);ta.focus();ta.select()}
}
async function clearData(type){
 if(pending)return;
 GMState.refresh();
 const labels={clearHistory:'Xóa lịch sử mô phỏng và dữ liệu lịch sử cũ của Green Mart? Giỏ và hồ sơ hiện tại được giữ.',clearAll:'Xóa toàn bộ giỏ, hồ sơ, lịch sử và dữ liệu thử cũ của Green Mart trên trình duyệt này? Không xóa lựa chọn thống kê.',clearInvalidOrder:'Xóa riêng hồ sơ thử bị lỗi (kể cả bản V0.5)? Giỏ và lịch sử hợp lệ được giữ.',retryMigration:'Thử khôi phục dữ liệu V0.5 chưa được chuyển sang V0.7? Không nhập lại hồ sơ đã xóa nếu bạn không muốn.'};
 if(!window.confirm(labels[type]))return;
 captureDraft();pending=true;activeOperation={kind:type,id:order?.id||null,rev:order?.rev||0,epoch:storeEpoch};applyBusy();
 const r=await GMState.commit({type,expectedRev:storeRev,epoch:storeEpoch});
 pending=false;activeOperation=null;applyBusy();
 if(!r.ok){err(r.message);return}
 notice(r.message||'Đã cập nhật dữ liệu thử theo phạm vi đã xác nhận.');
}
$('order-start').onclick=openOrder;
$('order-close').onclick=()=>{captureDraft();$('order-dialog').close()};
$('order-dialog').addEventListener('cancel',()=>{captureDraft();cancelPending=false});
$('order-customer').onclick=()=>{captureDraft();role='customer';cancelPending=false;render()};
$('order-staff').onclick=()=>{captureDraft();role='staff';cancelPending=false;render()};
$('order-copy').onclick=()=>copyDossier(order);
$('order-archive-list').addEventListener('click',e=>{const id=e.target.closest('[data-archive-copy]')?.dataset.archiveCopy;if(id)copyDossier(archived().find(o=>o.id===id),true)});
$('order-cancel').onclick=cancel;$('order-new').onclick=toCart;
$('order-clear-history')?.addEventListener('click',()=>clearData('clearHistory'));
$('order-clear-data')?.addEventListener('click',()=>clearData('clearAll'));
$('order-body').addEventListener('click',e=>{
 const id=e.target.closest('button')?.id;if(!id||pending)return;resetError();
 const actions={'order-submit':submit,'order-send-quote':sendQuote,'order-accept':accept,'order-revise':revise,'order-confirm':confirmOrder,'order-complete':complete,'order-send-chat':chat,'order-recover':()=>clearData('clearInvalidOrder'),'order-retry-migration':()=>clearData('retryMigration')};
 actions[id]?.();
});
GMState.subscribe(ev=>{
 const old=order,oldEpoch=storeEpoch,oldRev=storeRev,oldCart=activeCartSignature;
 const newOrder=ev.state.order,orderChanged=(old?.id||null)!==(newOrder?.id||null)||(old?.rev||0)!==(newOrder?.rev||0);
 const epochChanged=oldEpoch!==ev.state.epoch,cartChanged=oldCart!==JSON.stringify(ev.state.cart);
 if($('order-dialog').open)captureDraft();
 storeState=ev.state;storeEpoch=ev.state.epoch;storeRev=ev.state.rev;order=newOrder;storageIssue=ev.message||'';activeCartSignature=JSON.stringify(ev.state.cart);
 if(oldRev!==storeRev||epochChanged||ev.reason==='external-clear'){copyDossierToken++;$('order-copy-result').replaceChildren()}
 const own=ev.reason==='commit'&&activeOperation;
 if(epochChanged||ev.reason==='external-clear'){
  if(own&&activeOperation.kind==='clearHistory'&&!orderChanged)rebaseDrafts(oldEpoch,old,storeEpoch,order);
  else clearDrafts();
  if(ev.reason==='external-clear')conflictMessage='Dữ liệu thử đã bị xóa ở cửa sổ khác. Hồ sơ và nháp cũ không được dùng lại.';
  cancelPending=false;
 }else if(orderChanged){
  if(own&&activeOperation.kind==='chat'&&old?.id===order?.id&&old?.state===order?.state)rebaseDrafts(oldEpoch,old,storeEpoch,order,activeOperation.oldRole);
  else if(own){clearDrafts()}
  else if(old?.id===order?.id&&JSON.stringify(old?.lines)!==JSON.stringify(order?.lines)){clearDrafts();conflictMessage='Mặt hàng trong yêu cầu đã thay đổi ở cửa sổ khác. Nháp báo giá cũ không còn hợp lệ; hãy kiểm tra lại từng mặt hàng.';}
  else{
   const m={epoch:oldEpoch,id:old?.id||null,rev:old?.rev||0,state:old?.state||'draft',role};
   conflictDraft=drafts.get(metaKey(m))||null;
   conflictMessage='Hồ sơ đã thay đổi ở cửa sổ khác. Hãy kiểm tra trạng thái mới; nháp cũ không tự áp dụng.';
  }
  cancelPending=false;
 }
 if(cartChanged&&!order&&ev.reason==='external')conflictMessage='Giỏ vừa thay đổi ở cửa sổ khác. Hãy kiểm tra lại danh sách trước khi tạo yêu cầu.';
 syncBasket();
 if($('order-dialog').open&&(orderChanged||epochChanged||ev.reason==='external-clear'||(!order&&cartChanged)||ev.reason==='init')){render();notice(conflictMessage||storageIssue)}
 else if($('order-dialog').open&&ev.reason!=='legacy'){renderArchive();notice(conflictMessage||storageIssue);applyBusy()}
});
syncBasket();
})();
