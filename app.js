const $=id=>document.getElementById(id), money=n=>Number(n).toLocaleString('vi-VN')+' đ', fmt=p=>p.price_min_vnd==p.price_max_vnd?money(p.price_min_vnd)+' / '+p.unit:money(p.price_min_vnd)+' – '+money(p.price_max_vnd)+' / '+p.unit;
const special=[
 ['F01','Khay trái cây mix','FB_1664753872334969.jpg','Trái cây cắt sẵn, hỏi thành phần và giá theo ngày.'],
 ['F02','Xoài cắt khay','FB_1664753735668316.jpg','Hình sản phẩm Green Mart đăng ngày 30/12.'],
 ['F03','Bánh ít tôm thịt','FB_1664751762335180.jpg','Món quê, nhắn shop hỏi hàng và giá.'],
 ['F04','Bánh chưng quê','FB_1664750262335330.jpg','Bài bánh chưng mới ra lò ngày 30/12.']];
const gift=['Qua_Tet_937276072','Qua_Tet_937483084','Qua_Tet_938275821','Qua_Tet_981366078','Qua_Tet_982028622'].map((x,i)=>['T'+String(i+1).padStart(2,'0'),'Giỏ quà mẫu '+(i+1),x+'.jpg','Phối quà theo ngân sách; liên hệ báo giá.']);
const cards=[...special,...gift];let cart=[],category='Tất cả',limit=12;const MAX_QTY=99;
const find=id=>products.find(p=>p.id===id)||cards.find(p=>p[0]===id);
const isKg=id=>find(id)?.unit==='kg', qtyMin=id=>isKg(id)?0.1:1, roundQty=q=>Math.round(q*10)/10;
const qtyOf=id=>cart.find(x=>x.id===id)?.qty||0;
const rowRevOf=id=>cart.find(x=>x.id===id)?.rowRev||null;
const displayName=id=>{const p=find(id);return p?.name||p?.[1]||''};
const unitOf=id=>find(id)?.unit||'mẫu';
function unitSummary(lines){return [...new Set(lines.map(l=>unitOf(l.id)))].map(u=>roundQty(lines.filter(l=>unitOf(l.id)===u).reduce((sum,l)=>sum+l.qty,0))+' '+u).join(' · ')}
const sameCart=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let cartQueue=Promise.resolve(),cartEpoch='',cartStamp=0,cartPendingEdit=new Map(),cartError=new Map(),storeMessage='',copyToken=0;
const canCart=()=>GMState.initialized&&!GMState.readOnly;
function updateAddButtons(){document.querySelectorAll('button[data-add]').forEach(b=>{const id=b.dataset.add,q=qtyOf(id);const quote=!find(id)?.name;b.textContent=q?'＋ Thêm nữa ('+q+')':quote?'Hỏi giá & mẫu':'+ Thêm vào danh sách';b.classList.toggle('selected',q>0);b.disabled=!canCart();b.setAttribute('aria-label',(q?'Thêm nữa: ':'Thêm vào danh sách: ')+displayName(id)+(q?' (đã chọn '+q+')':''))})}
function cartStatus(msg){const el=$('cart-storage-status');if(el)el.textContent=msg||storeMessage}
function invalidateCartCopy(msg=''){copyToken++;$('copy-status').textContent=msg}
function renderCart(){ $('count').textContent=cart.length;renderBasket();updateAddButtons() }
function save(){renderCart()} // Render-only compatibility; all persistence goes through GMState.
let toastTimer=0;
function toast(msg){$('toast-text').textContent=msg;$('shop-toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('shop-toast').hidden=true,4200)}
function showCartNotice(msg){cartStatus(msg);if(!$('drawer').open&&!$('photo-dialog')?.open)toast(msg)}
function enqueueCart(op,onSuccess){
 const epoch=op.epoch||GMState.snapshot().epoch;op={...op,epoch};
 const job=cartQueue.then(async()=>{
  if(op.afterEdit){const prior=await op.afterEdit;if(!prior.ok){const r={ok:false,code:'CONFLICT',message:'Sửa số lượng chưa được lưu. Vui lòng kiểm tra lại trước khi thay đổi mục này.'};showCartNotice(r.message);return r}op.expectedQty=prior.state.cart.find(x=>x.id===op.id)?.qty||0;op.expectedRowRev=prior.state.cart.find(x=>x.id===op.id)?.rowRev||null;delete op.afterEdit}
  const r=await GMState.commit(op);
  if(!r.ok){showCartNotice(r.message);return r}
  cartStatus(r.message||'');if(onSuccess)onSuccess(r);return r;
 });
 cartQueue=job.catch(()=>{});return job;
}
async function add(id){
 if(!find(id))return {ok:false,code:'INVALID',message:'Mã hàng không hợp lệ.'};
 return enqueueCart({type:'cartAdd',id,delta:1},r=>{window.GMAnalytics?.track('add_to_cart',id);showCartNotice('Đã thêm '+displayName(id)+' · '+qtyOf(id)+' × '+unitOf(id))}).then(r=>({...r,message:r.ok?'Đã thêm '+displayName(id)+' · '+qtyOf(id)+' × '+unitOf(id):r.message}));
}
function setQtyError(id,msg){if(msg)cartError.set(id,msg);else cartError.delete(id);const row=$('basket-list').querySelector('[data-sku-row="'+id+'"]');if(row){const input=row.querySelector('[data-qty]'),e=row.querySelector('.qty-error');input.setAttribute('aria-invalid',String(!!msg));e.textContent=msg||'';e.hidden=!msg}}
function changeQty(id,value,focusKind,expectedQty=qtyOf(id),epoch=GMState.snapshot().epoch,expectedRowRev=rowRevOf(id)){
 const txt=String(value).trim(),n=Number(txt),msg='Nhập '+(isKg(id)?'0,1–99 kg (tối đa một chữ số thập phân)':'số nguyên 1–99')+'. Dùng Bỏ chọn để xóa.';
 if(!qtyOf(id)||!/^\d+(?:\.\d)?$/.test(txt)||!GMState.qtyValid(id,n)){setQtyError(id,msg);cartStatus(msg);const e=$('basket-list').querySelector('[data-qty="'+id+'"]');if(e){e.value=String(qtyOf(id));e.dataset.base=String(qtyOf(id))}return Promise.resolve({ok:false,code:'INVALID',message:msg})}
 const job=enqueueCart({type:'cartSet',id,qty:n,expectedQty,expectedRowRev,epoch},()=>setQtyError(id,''));
 cartPendingEdit.set(id,job);
 job.then(r=>{if(cartPendingEdit.get(id)===job)cartPendingEdit.delete(id);const e=$('basket-list').querySelector('[data-qty="'+id+'"]');if(e&&!r.ok){e.value=String(qtyOf(id));e.dataset.base=String(qtyOf(id));e.dataset.rowRev=rowRevOf(id)||'';e.dataset.epoch=GMState.snapshot().epoch;setQtyError(id,r.message)}});
 return job;
}
function deltaQty(id,delta){
 const prior=cartPendingEdit.get(id),epoch=GMState.snapshot().epoch;
 return enqueueCart({type:'cartAdjust',id,delta,epoch,afterEdit:prior},()=>setQtyError(id,''));
}
function remove(id){
 const prior=cartPendingEdit.get(id);
 return enqueueCart({type:'cartRemove',id,expectedQty:qtyOf(id),expectedRowRev:rowRevOf(id),afterEdit:prior},()=>{window.GMAnalytics?.track('remove_from_cart',id);showCartNotice('Đã bỏ '+displayName(id));if($('drawer').open){const next=$('basket-list').querySelector('[data-remove]');(next||$('continue-shopping')).focus({preventScroll:true})}});
}

function priceRange(p,q){return [Math.round(Number(p.price_min_vnd)*q),Math.round(Number(p.price_max_vnd)*q)]}
function basketTotals(){let lo=0,hi=0,quote=0,priced=0;for(const item of cart){const p=find(item.id);if(p?.name&&Number.isFinite(Number(p.price_min_vnd))&&Number.isFinite(Number(p.price_max_vnd))){const range=priceRange(p,item.qty);lo+=range[0];hi+=range[1];priced+=item.qty}else quote+=item.qty}return {lo,hi,quote,priced}}
function formatRange(lo,hi){return lo===hi?money(lo):money(lo)+' – '+money(hi)}
function renderBasket(){
 const totals=basketTotals(),list=$('basket-list'),ids=new Set(cart.map(x=>x.id)),existing=new Map([...list.querySelectorAll('[data-sku-row]')].map(el=>[el.dataset.skuRow,el]));
 for(const [id,row] of existing)if(!ids.has(id)){row.remove();cartError.delete(id)}
 list.querySelector('.basket-empty')?.remove();
 for(const {id,qty} of cart){
  const p=find(id);if(!p)continue;
  const hasPrice=!!p.name,price=hasPrice?fmt(p):'Hỏi giá theo mẫu',subtotal=hasPrice?formatRange(...priceRange(p,qty)):'Chưa có giá';
  let row=existing.get(id);
  if(!row){
   row=document.createElement('div');row.className='basket-row-v3';row.dataset.skuRow=id;
   row.innerHTML='<div class="basket-title"><b>'+displayName(id)+'</b><small>'+price+'</small></div><div class="qty-control"><button type="button" data-dec="'+id+'" aria-label="Giảm số lượng '+displayName(id)+'">−</button><input data-qty="'+id+'" type="number" inputmode="'+(isKg(id)?'decimal':'numeric')+'" min="'+qtyMin(id)+'" max="99" step="'+(isKg(id)?0.1:1)+'" aria-label="Số lượng '+displayName(id)+'" aria-describedby="qty-error-'+id+'"><button type="button" data-inc="'+id+'" aria-label="Tăng số lượng '+displayName(id)+'">+</button></div><small class="qty-error" id="qty-error-'+id+'" role="status" hidden></small><div class="basket-line-total"><small>× '+unitOf(id)+'</small><b data-subtotal></b><button data-remove="'+id+'" type="button" aria-label="Bỏ '+displayName(id)+'">Bỏ chọn</button></div>';
   list.append(row);
  }
  const e=row.querySelector('[data-qty]');
  if(document.activeElement!==e||!e.dataset.dirty){e.value=String(qty);e.dataset.base=String(qty);e.dataset.rowRev=rowRevOf(id)||'';e.dataset.epoch=GMState.snapshot().epoch;}
  e.disabled=!canCart();row.querySelector('[data-inc]').disabled=!canCart()||qty>=MAX_QTY;
  row.querySelector('[data-dec]').disabled=!canCart()||qty<=qtyMin(id);
  row.querySelector('[data-remove]').disabled=!canCart();row.querySelector('[data-subtotal]').textContent=subtotal;
  setQtyError(id,cartError.get(id)||'');
 }
 if(!cart.length)list.innerHTML='<div class="basket-empty"><p>Danh sách còn trống.</p><small>Chọn sản phẩm hoặc mẫu giỏ quà để bắt đầu.</small></div>';
 $('basket-total').innerHTML=cart.length?'<div><span>Tổng tiền tạm tính · '+cart.length+' loại hàng</span><strong>'+(totals.priced?formatRange(totals.lo,totals.hi):'Chưa có giá')+'</strong></div><small>'+unitSummary(cart)+' · '+(totals.quote?'Có '+totals.quote+' mẫu chưa có giá, chưa tính vào tổng. ':'')+'Giá tham khảo ngày 25/12/2026 · chưa gồm phí giao, chưa phải số tiền phải trả.</small>':'';
 $('copy').disabled=!cart.length||!GMState.initialized;
}

function openBasket(){GMState.refresh?.();renderBasket();$('shop-toast').hidden=true;if(!$('drawer').open){$('drawer').showModal();window.GMAnalytics?.track('beta_cart_open')}}
function closeBasket(){if($('drawer').open)$('drawer').close()}
function inquiryText(){const t=basketTotals();return 'BẢN THỬ - KHÔNG GỬI CỬA HÀNG\nChào Green Mart! Mình muốn hỏi giá và tình trạng các mặt hàng:\n'+cart.map(({id,qty})=>{const p=find(id);return '- '+displayName(id)+' — '+qty+' × '+unitOf(id)+(p.name?' ('+fmt(p)+' tham khảo)':' (hỏi giá)')}).join('\n')+'\n'+(t.priced?'Tạm tính theo bảng ngày 25/12/2026: '+formatRange(t.lo,t.hi)+'. ':'')+(t.quote?'Có '+t.quote+' mẫu chưa có giá. ':'')+'Nhờ shop xác nhận hàng, giá hiện tại và phí giao giúp mình.'}
function photoCards(items,target){$(target).innerHTML=items.map(([id,name,src,note])=>'<article class="feature"><img src="assets/'+src+'" loading="lazy" alt="'+name+'"><div class="info"><b>'+name+'</b><p>'+note+'</p><button class="btn outline" data-add="'+id+'">'+(qtyOf(id)?'＋ Thêm nữa ('+qtyOf(id)+')':'Hỏi giá & mẫu')+'</button></div></article>').join('')}
photoCards(special,'featured');photoCards(gift,'gifts');
const photoLabels={match:'Đối chiếu tên hàng',related:'Ảnh cùng loại · cần xác nhận',pending:'Chưa có ảnh riêng'};
function productMedia(p){const im=productImages[p.id];if(!im||im.status==='pending'){const group=productGroups[im?.group||'import'];return '<div class="product-media photo-pending"><div class="group-collage">'+group.srcs.map(s=>'<img src="'+s+'" loading="lazy" alt="">').join('')+'</div><div class="pending-note"><b>Chưa có ảnh riêng</b><small>Ảnh nhóm '+group.name+'</small></div></div>'}return '<div class="product-media"><button class="photo-open" type="button" data-photo="'+p.id+'" aria-label="Mở ảnh '+p.name+'"><img src="'+im.src+'" alt="'+(im.status==='match'?'Ảnh đối chiếu ':'Ảnh cùng loại ')+p.name+'" loading="lazy"><span class="photo-expand" aria-hidden="true">↗</span></button><span class="tag '+im.status+' image-badge">'+photoLabels[im.status]+'</span></div>'}
const cats=['Tất cả',...new Set(products.map(p=>p.category))];const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/\s+/g,' ').trim();
const searchMatches=(p,q)=>{const hay=norm([p.id,p.name,p.category,p.unit].join(' '));return norm(q).split(' ').filter(Boolean).every(token=>hay.includes(token))};
function resetFilters(){category='Tất cả';$('q').value='';$('photo-filter').value='all';$('sort').value='default';limit=12;render()}
function renderCategoryButtons(){
 const node=$('filters');
 if(node.children.length!==cats.length || Array.from(node.children).some((b,i)=>b.dataset.cat!==cats[i])){
 const buttons=cats.map(c=>{const b=document.createElement('button');b.type='button';b.dataset.cat=c;b.textContent=c;return b});
 node.replaceChildren(...buttons);
 }
 for(const b of node.children){const active=b.dataset.cat===category;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))}
}
function render(){
 $('category-select').value=category;
 const q=$('q').value,sort=$('sort').value,pf=$('photo-filter').value;
 let m=products.filter(p=>(category==='Tất cả'||p.category===category)&&searchMatches(p,q)&&(pf==='all'||productImages[p.id]?.status===pf));
 if(sort==='az')m.sort((a,b)=>a.name.localeCompare(b.name,'vi'));
 if(sort==='low')m.sort((a,b)=>a.price_min_vnd-b.price_min_vnd);
 if(sort==='high')m.sort((a,b)=>b.price_min_vnd-a.price_min_vnd);
 renderCategoryButtons();
 $('result').textContent=m.length+' mặt hàng'+(m.length>limit?' · hiển thị '+limit:'')+' · '+m.filter(p=>productImages[p.id]?.status!=='pending').length+' có ảnh liên quan';
 $('catalog-grid').innerHTML=m.slice(0,limit).map(p=>'<article class="product product-with-image">'+productMedia(p)+'<div class="product-body"><span class="cat">'+p.category+'</span><h3>'+p.name+'</h3><div class="price">'+fmt(p)+'</div><small class="price-note">Giá nguồn 25/12 · Chỉ thử nghiệm</small><p class="sku-image-note">'+(productImages[p.id]?.status==='pending'?'Chưa có ảnh riêng, cần chủ cửa hàng bổ sung.':productImages[p.id]?.note||'')+'</p><button type="button" class="product-detail-link" data-detail="'+p.id+'" aria-label="Xem chi tiết '+p.name+'">Xem chi tiết</button><button type="button" data-add="'+p.id+'">+ Thêm vào danh sách</button></div></article>').join('')||'<div class="no-results"><b>Không có sản phẩm phù hợp.</b><p>Thử tên khác hoặc bỏ các bộ lọc để xem đủ mặt hàng.</p><button type="button" class="btn outline" data-reset-filters>Đặt lại bộ lọc</button></div>';
 $('more').hidden=m.length<=limit;
 $('reset-filters').hidden=!norm(q)&&category==='Tất cả'&&pf==='all'&&sort==='default';
 updateAddButtons();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-add]');if(b)add(b.dataset.add);const c=e.target.closest('[data-cat]');if(c){category=c.dataset.cat;limit=12;render()}const f=e.target.closest('[data-filter]');if(f){category=f.dataset.filter;$('q').value='';$('photo-filter').value='all';$('sort').value='default';limit=12;render();$('catalog').scrollIntoView({behavior:'smooth'})}const reset=e.target.closest('[data-reset-filters]');if(reset){resetFilters();$('q').focus({preventScroll:true})}const rem=e.target.closest('[data-remove]');if(rem)remove(rem.dataset.remove);const inc=e.target.closest('[data-inc]');if(inc)deltaQty(inc.dataset.inc,1);const dec=e.target.closest('[data-dec]');if(dec)deltaQty(dec.dataset.dec,-1)});
$('basket-list').addEventListener('focusin',e=>{if(e.target.matches('[data-qty]')){e.target.dataset.base=String(qtyOf(e.target.dataset.qty));e.target.dataset.rowRev=rowRevOf(e.target.dataset.qty)||'';e.target.dataset.epoch=GMState.snapshot().epoch;e.target.dataset.dirty=''}});
$('basket-list').addEventListener('input',e=>{if(e.target.matches('[data-qty]')){const input=e.target,id=input.dataset.qty,n=Number(input.value),valid=GMState.qtyValid(id,n),row=input.closest('[data-sku-row]');input.dataset.dirty='1';if(valid&&row){row.querySelector('[data-inc]').disabled=!canCart()||n>=MAX_QTY;row.querySelector('[data-dec]').disabled=!canCart()||n<=qtyMin(id)}}});
$('basket-list').addEventListener('change',e=>{if(e.target.matches('[data-qty]')){const item=e.target,id=item.dataset.qty,base=Number(item.dataset.base),epoch=item.dataset.epoch,rowRev=item.dataset.rowRev||null;item.dataset.dirty='';changeQty(id,item.value,undefined,base,epoch,rowRev)}});

$('category-select').innerHTML=cats.map(c=>'<option value="'+c+'">'+c+'</option>').join('');$('category-select').addEventListener('change',()=>{category=$('category-select').value;limit=12;render()});$('q').addEventListener('input',()=>{limit=12;render()});$('sort').addEventListener('change',()=>{limit=12;render()});$('more').onclick=()=>{limit+=12;render()};$('basket').onclick=openBasket;$('toast-basket').onclick=openBasket;$('toast-close').onclick=()=>$('shop-toast').hidden=true;$('close').onclick=closeBasket;$('continue-shopping').onclick=()=>{closeBasket();$('catalog').scrollIntoView({behavior:'smooth'})};
$('copy').onclick=async()=>{
 GMState.refresh?.();if(!cart.length)return;
 const note=inquiryText(),token=++copyToken,stamp=cartStamp,epoch=GMState.snapshot().epoch;
 try{await navigator.clipboard.writeText(note);if(token===copyToken&&stamp===cartStamp&&epoch===GMState.snapshot().epoch)$('copy-status').textContent='Đã sao chép yêu cầu thử. Không gửi cho cửa hàng.'}
 catch{if(token!==copyToken||stamp!==cartStamp||epoch!==GMState.snapshot().epoch)return;const ta=document.createElement('textarea');ta.value=note;ta.setAttribute('aria-label','Nội dung yêu cầu hỏi giá');ta.className='copy-fallback';$('copy-status').replaceChildren(document.createTextNode('Chọn và sao chép nội dung bên dưới bằng Ctrl+C.'),ta);ta.select()}
};
GMState.subscribe(ev=>{
 const old=cart,changed=!sameCart(cart,ev.state.cart)||cartEpoch!==ev.state.epoch;
 cart=ev.state.cart;cartEpoch=ev.state.epoch;storeMessage=ev.message||'';
 if(changed){cartStamp++;invalidateCartCopy($('copy-status').textContent?'Giỏ đã thay đổi. Hãy sao chép lại nếu cần.':'')}
 if(ev.reason==='external-clear'||ev.reason==='conflict'){cartError.clear();for(const input of $('basket-list').querySelectorAll('[data-qty]'))input.dataset.dirty=''}
 const status=$('state-storage-status');if(status)status.textContent=storeMessage;
 cartStatus(storeMessage);renderCart();
});
renderCart();render();
GMState.init({known:id=>!!find(id),kg:isKg});



let albumCategory='Tất cả',albumLimit=12;const albumCategories=['Tất cả',...new Set(album.map(p=>p.category))];function renderAlbum(){let list=album.filter(p=>albumCategory==='Tất cả'||p.category===albumCategory);$('album-filters').innerHTML=albumCategories.map(c=>'<button data-album-cat="'+c+'" class="'+(albumCategory===c?'active':'')+'">'+c+'</button>').join('');$('album-count').textContent=list.length+' ảnh nguồn';$('album-grid').innerHTML=list.slice(0,albumLimit).map(p=>'<a href="'+p.url+'" target="_blank" rel="noopener"><img src="'+p.src+'" alt="'+p.category+'" loading="lazy"><span>'+p.category+' ↗</span></a>').join('');$('album-more').hidden=list.length<=albumLimit}document.addEventListener('click',e=>{const b=e.target.closest('[data-album-cat]');if(b){albumCategory=b.dataset.albumCat;albumLimit=12;renderAlbum()}});$('album-more').onclick=()=>{albumLimit+=12;renderAlbum()};renderAlbum();

$('photo-filter').addEventListener('change',()=>{limit=12;render()});
// W4: one accessible detail dialog for every catalogue SKU, including pending photos.
let photoOpener=null,photoTransfer=false,photoSession=0,photoAction=0;
function openProductDetail(id,opener){
 const p=products.find(p=>p.id===id);if(!p||$('photo-dialog').open)return;
 const im=productImages[p.id],hasImage=!!(im?.src&&['match','related'].includes(im.status)),image=$('photo-full'),source=$('photo-source');
 photoOpener=opener;photoTransfer=false;photoSession++;photoAction=0;
 $('photo-placeholder').textContent='Chưa có ảnh riêng cho mặt hàng này.';
 $('photo-name').textContent=p.name;
 $('photo-price').textContent=fmt(p)+' • Giá tham khảo ngày 25/12/2026, chỉ thử nghiệm.';
 $('photo-detail').textContent=hasImage?photoLabels[im.status]+' — '+(im.note||''):'Chưa có ảnh riêng, cần chủ cửa hàng bổ sung. Không dùng ảnh nhóm làm ảnh của sản phẩm.';
 image.hidden=!hasImage;
 if(hasImage){image.src=im.src;image.alt=(im.status==='match'?'Ảnh nguồn của ':'Ảnh cùng loại tham khảo của ')+p.name}
 else{image.removeAttribute('src');image.alt=''}
 $('photo-placeholder').hidden=hasImage;
 source.hidden=!(hasImage&&im.url);
 if(source.hidden)source.removeAttribute('href');else source.href=im.url;
 $('photo-care').textContent='';
 $('photo-add').dataset.add=p.id;updateAddButtons();
 $('photo-dialog').showModal();
 $('photo-close').focus({preventScroll:true});
 window.GMAnalytics?.track('view_item',p.id);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-photo],[data-detail]');if(b)openProductDetail(b.dataset.photo||b.dataset.detail,b)});
$('photo-close').onclick=()=>$('photo-dialog').close();
$('photo-full').addEventListener('error',()=>{if(!$('photo-dialog').open||!$('photo-full').getAttribute('src'))return;$('photo-full').hidden=true;$('photo-placeholder').hidden=false;$('photo-placeholder').textContent='Không tải được ảnh. Bạn vẫn có thể xem thông tin mặt hàng.'});
$('photo-dialog').addEventListener('close',()=>{
 if($('photo-dialog').open)return;
 photoSession++;
 $('photo-placeholder').textContent='Chưa có ảnh riêng cho mặt hàng này.';
 $('photo-care').textContent='';
 if(photoTransfer){photoTransfer=false;photoOpener=null;return}
 const opener=photoOpener;photoOpener=null;
 if(opener?.isConnected)opener.focus({preventScroll:true});
 else if($('category-select').getClientRects().length)$('category-select').focus({preventScroll:true});else $('filters').querySelector('.active')?.focus({preventScroll:true});
});
$('photo-add').onclick=async e=>{
 e.stopPropagation();
 const id=e.currentTarget.dataset.add,session=photoSession,action=++photoAction;
 if(!id||!$('photo-dialog').open)return;
 $('photo-care').textContent='Đang lưu danh sách…';
 let result;
 try{result=await add(id)}catch{}
 if(session!==photoSession||action!==photoAction||!$('photo-dialog').open)return;
 $('photo-care').textContent=result?.ok?'Đã thêm '+displayName(id)+' · '+qtyOf(id)+' × '+unitOf(id):result?.message||'Chưa lưu được thay đổi. Vui lòng thử lại.';
};
$('photo-basket').onclick=()=>{photoTransfer=true;$('photo-dialog').close();openBasket();$('close').focus({preventScroll:true})};

// W5: one media element per explicit selection/restart; old DOM events/promise callbacks cannot update a new selection.
const dur=t=>{let n=Math.round(t);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
let currentVideo=localVideos[0].id,player=$('local-player'),playbackSequence=0,playback=null;
function renderLocal(){
 const grid=$('local-videos');
 if(grid.children.length!==localVideos.length){
 grid.innerHTML=localVideos.map(r=>'<button type="button" class="local-video-card" data-video="'+r.id+'" aria-pressed="false"><div class="local-thumb"><img src="'+r.poster+'" alt="" loading="lazy"><span class="vid-play">▶</span><span class="vid-duration">'+dur(r.duration)+'</span></div><div class="local-card-info"><b>'+r.topic+'</b><small></small></div></button>').join('');
 }
 for(const b of grid.children){const selected=b.dataset.video===currentVideo;b.classList.toggle('is-active',selected);b.setAttribute('aria-pressed',String(selected));b.querySelector('.local-card-info small').textContent=selected?'Đang chọn':'Phát tại đây'}
}
function showVideoAction(label,visible){
 const b=$('video-start');b.hidden=!visible;b.textContent=label;b.setAttribute('aria-label',label.includes('Thử lại')?'Thử lại clip đang chọn':'Phát clip đang chọn');
}
function mediaState(s,kind){
 if(playback!==s||player!==s.node)return;
 s.kind=kind;
 const status=$('video-status');
 if(kind==='ready'){status.textContent='Chọn nút phát hoặc bấm clip khác bên dưới.';showVideoAction('▶ Phát clip',true)}
 if(kind==='loading'){status.textContent='Đang tải video…';showVideoAction('▶ Phát clip',false)}
 if(kind==='blocked'){status.textContent='Trình duyệt cần bạn bấm Phát.';showVideoAction('▶ Phát clip',true)}
 if(kind==='playing'){status.textContent='Đang phát trực tiếp từ kho website.';showVideoAction('▶ Phát clip',false)}
 if(kind==='paused'){status.textContent='Đã tạm dừng. Nhấn ▶ để xem tiếp.';showVideoAction('▶ Phát clip',false)}
 if(kind==='ended'){status.textContent='Đã phát hết clip. Chọn clip khác hoặc phát lại.';showVideoAction('▶ Phát lại',true)}
 if(kind==='error'){status.textContent='Không tải được clip này. Thử lại hoặc chọn clip khác.';showVideoAction('↻ Thử lại',true)}
}
function mediaFail(s){
 if(playback!==s||!s.hasSource)return;
 mediaState(s,'error');
 if(!s.errorSent){s.errorSent=true;window.GMAnalytics?.track('beta_video_error',s.id)}
}
function resetPlaybackFlags(s){
 s.started=false;s.counted=false;s.analyticsEpoch=undefined;s.completed=false;s.errorSent=false;s.ended=false;
}
function bindPlayer(s){
 const v=s.node,active=()=>playback===s&&player===v&&s.hasSource;
 v.addEventListener('play',()=>{if(!active())return;if(s.ended){resetPlaybackFlags(s);mediaState(s,'loading')}});
 v.addEventListener('playing',()=>{
 if(!active()||v.error)return;
 if(s.ended)resetPlaybackFlags(s);
 mediaState(s,'playing');
 if(!s.started){s.started=true;s.counted=window.GMAnalytics?.track('beta_video_start',s.id)===true;s.analyticsEpoch=window.GMAnalytics?.epoch?.()}
 });
 v.addEventListener('pause',()=>{if(active()&&!v.ended&&!v.error&&s.kind==='playing')mediaState(s,'paused')});
 v.addEventListener('ended',()=>{
 if(!active())return;
 s.ended=true;mediaState(s,'ended');
 if(s.counted&&!s.completed&&s.analyticsEpoch===window.GMAnalytics?.epoch?.()){s.completed=true;window.GMAnalytics?.track('beta_video_complete',s.id)}
 });
 v.addEventListener('error',()=>{if(active())mediaFail(s)});
}
function openVideo(id,autoplay=true){
 const r=localVideos.find(x=>x.id===id);if(!r)return;
 const old=player,v=old.cloneNode(false);
 v.removeAttribute('src');v.poster=r.poster;v.muted=true;
 // Invalidate old session before interrupting the old media element.
 const s={token:++playbackSequence,id:r.id,node:v,hasSource:autoplay,kind:'ready'};
 resetPlaybackFlags(s);playback=s;currentVideo=id;
 const focusOld=document.activeElement===old;
 try{old.pause();old.removeAttribute('src');old.load()}catch{}
 old.replaceWith(v);player=v;bindPlayer(s);
 $('local-title').textContent=r.topic;
 $('local-meta').textContent=dur(r.duration)+' · Video từ kho web · Không có âm thanh';
 $('local-source').href=r.url;renderLocal();
 if(!autoplay){mediaState(s,'ready');return}
 mediaState(s,'loading');v.src=r.src;
 if(focusOld)v.focus({preventScroll:true});
 $('video-stage').scrollIntoView({behavior:'smooth',block:'center'});
 try{
 v.load();
 Promise.resolve(v.play()).then(()=>{
 if(playback!==s||player!==v||v.error||s.kind==='error'||s.ended)return;
 if(!v.paused&&!v.ended)mediaState(s,'playing');
 }).catch(err=>{
 if(playback!==s||player!==v)return;
 if(v.error||s.kind==='error'){mediaFail(s);return}
 if(err?.name==='NotAllowedError'){mediaState(s,'blocked');return}
 if(err?.name==='AbortError'){if(s.kind!=='paused')mediaState(s,'ready');return}
 mediaFail(s);
 });
 }catch(err){if(err?.name==='NotAllowedError')mediaState(s,'blocked');else mediaFail(s)}
}
$('local-videos').addEventListener('click',e=>{const b=e.target.closest('[data-video]');if(b)openVideo(b.dataset.video)});
const localIds=new Set(localVideos.map(v=>v.id));$('external-videos').innerHTML=reels.filter(r=>!localIds.has(r.id)).map(r=>'<a href="'+r.url+'" target="_blank" rel="noopener"><span class="reel-thumb"><img src="assets/reels/REEL_'+r.id+'.jpg" loading="lazy" alt=""><b>↗</b></span><span>'+r.topic+'<br><small class="reel-out-label">Mở Facebook · Chưa tải file</small></span></a>').join('');
$('video-start').onclick=()=>openVideo(currentVideo,true);
openVideo(localVideos[0].id,false);
document.addEventListener('visibilitychange',()=>{if(document.hidden)player.pause()});

document.querySelectorAll('nav a,.hero-catalog-link').forEach(a=>a.addEventListener('click',()=>{$('shop-toast').hidden=true}));
