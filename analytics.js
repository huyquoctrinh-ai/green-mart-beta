/* Green Mart Beta: opt-in, minimal analytics. No order content or customer inputs. */
(() => {
'use strict';
const ID='G-WKD9VY4F1Z',KEY='greenmart-beta:analytics-consent:v1';
const TAB_BLOCK=KEY+':tab-denied',base='https://huyquoctrinh-ai.github.io/green-mart-beta/';
const live=location.origin==='https://huyquoctrinh-ai.github.io' && location.pathname.startsWith('/green-mart-beta/');
const enabled=live&&/^G-[A-Z0-9]+$/.test(ID);
const el=id=>document.getElementById(id),normalize=v=>v==='yes'||v==='no'?v:'';
const denied={analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
const granted={...denied,analytics_storage:'granted'};
const names=new Set(['view_item','add_to_cart','remove_from_cart','beta_cart_open','beta_checkout_open','beta_request_created','beta_quote_sent','beta_quote_accepted','beta_quote_revision','beta_payment_guided','beta_order_completed','beta_order_cancelled','beta_order_validation_error','beta_video_start','beta_video_complete','beta_video_error','beta_feedback_open','beta_feedback_created','beta_catalog_filter']);
const rawStored=()=>{try{return normalize(localStorage.getItem(KEY))}catch{return ''}};
let blocked=false;try{blocked=sessionStorage.getItem(TAB_BLOCK)==='1'}catch{}
let choice=blocked?'':rawStored(),generation=0,tagState='idle',configured=false,viewed=false,panelOpen=false,notice='',pending=[],channel=null;
const staticProduct=id=>{try{const p=find(String(id));return p?{item_id:String(id),item_name:displayName(String(id))}:null}catch{return null}};
const validVideo=id=>{try{return localVideos.some(v=>String(v.id)===String(id))}catch{return false}};
function gtag(){window.dataLayer=window.dataLayer||[];window.dataLayer.push(arguments)}
function blockTab(v){
 blocked=v;
 try{if(v)sessionStorage.setItem(TAB_BLOCK,'1');else sessionStorage.removeItem(TAB_BLOCK)}catch{}
}
function clearCookies(){
 // Only this application's cookie paths; do not delete root cookies used by other Pages projects.
 const host=location.hostname||'huyquoctrinh-ai.github.io',suffix=ID.slice(2);
 try{for(const key of ['_ga','_ga_'+suffix])for(const path of ['/green-mart-beta/','/green-mart-beta'])for(const scope of ['', '; Domain='+host]){
 document.cookie=key+'=; Max-Age=0; path='+path+scope+'; SameSite=Lax; Secure';
 }}catch{}
}
function revoke(){
 pending=[];
 window['ga-disable-'+ID]=true;
 if(configured){try{gtag('consent','update',denied)}catch{}}
 clearCookies();
}
function update(){
 if(!enabled)return;
 const panel=el('gm-consent'),privacy=el('gm-privacy'),status=el('gm-consent-status');
 if(panel)panel.hidden=!!choice&&!panelOpen;
 if(status)status.textContent=notice;
 if(privacy){privacy.hidden=false;privacy.textContent=choice==='yes'?
 (tagState==='ready'&&configured?'Thống kê: đã đồng ý · Thay đổi':'Thống kê: đã đồng ý, đang bật hoặc chưa tải · Thay đổi'):
 'Thống kê: '+(choice==='no'?'đã từ chối':'chưa chọn')+' · Thay đổi';}
}
function setChoice(v,msg='',open=false){
 v=normalize(v);
 if(v!==choice){generation++;choice=v}
 notice=msg;panelOpen=open;
 if(v==='yes'){load()}else{revoke()}
 update();
}
function canSend(){
 if(!enabled||choice!=='yes'||blocked)return false;
 if(rawStored()!=='yes'){
 setChoice('','Lựa chọn thống kê đã được đặt lại. Bạn có thể chọn lại hoặc tiếp tục sử dụng web.',true);
 return false;
 }
 return true;
}
function activate(){
 if(!canSend()||tagState!=='ready')return;
 try{
 window['ga-disable-'+ID]=false;
 gtag('consent','update',granted);
 if(!configured){
 configured=true;
 gtag('js',new Date());
 let ref='';try{ref=document.referrer?new URL(document.referrer).origin:''}catch{}
 gtag('set',{page_location:base,page_referrer:ref,page_title:'Green Mart Beta'});
 gtag('config',ID,{send_page_view:true,page_location:base,page_referrer:ref,page_title:'Green Mart Beta',allow_google_signals:false,allow_ad_personalization_signals:false,cookie_domain:location.hostname||'huyquoctrinh-ai.github.io',cookie_path:'/green-mart-beta/',cookie_expires:7776000});
 }
 if(!viewed){viewed=true;gtag('event','beta_visit',{page_location:base,page_title:'Green Mart Beta',beta_mode:'demo'})}
 const queue=pending;pending=[];
 for(const x of queue)if(canSend()&&x.generation===generation)gtag('event',x.name,x.params);
 update();
 }catch{revoke();generation++;notice='Không thể bật thống kê lúc này. Website vẫn sử dụng bình thường.';panelOpen=true;update()}
}
function load(){
 if(!canSend())return;
 if(tagState==='ready'){activate();return}
 if(tagState==='loading')return;
 tagState='loading';
 try{
 // Do not configure the tag or queue analytics commands until its script is ready and consent is still valid.
 window['ga-disable-'+ID]=true;window.gtag=gtag;gtag('consent','default',denied);
 const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+ID;s.referrerPolicy='no-referrer';
 s.onload=()=>{tagState='ready';if(canSend())activate();else revoke();update()};
 s.onerror=()=>{tagState='idle';pending=[];generation++;window['ga-disable-'+ID]=true;s.remove?.();if(choice==='yes'){notice='Không tải được thống kê lúc này. Bạn có thể thử lại hoặc tiếp tục dùng web.';panelOpen=true;}update()};
 document.head.append(s);
 }catch{tagState='idle';pending=[];generation++;revoke();notice='Không thể bật thống kê lúc này. Website vẫn sử dụng bình thường.';panelOpen=true;update()}
}
function track(name,id){
 if(!canSend()||!names.has(name))return false;
 try{
 const params={beta_mode:'demo',page_location:base,page_title:'Green Mart Beta'};
 if(['view_item','add_to_cart','remove_from_cart'].includes(name)){const item=staticProduct(id);if(!item)return false;params.items=[item]}
 if(name.startsWith('beta_video_')){if(!validVideo(id))return false;params.video_id=String(id)}
 if(tagState==='ready'&&configured&&window['ga-disable-'+ID]===false){gtag('event',name,params);return true}
 if(tagState==='loading'&&pending.length<50){pending.push({name,params,generation});return true}
 }catch{}
 return false;
}
function failPersist(){
 // A failed write may leave an older opt-in. Remove it if possible, block this tab and notify current peers.
 try{localStorage.removeItem(KEY)}catch{}
 blockTab(true);generation++;setChoice('','Chưa lưu được lựa chọn. Thống kê ở tab này vẫn tắt. Hãy thử lại khi bộ nhớ trình duyệt hoạt động.',true);
 try{channel?.postMessage('revoke')}catch{}
}
function choose(v){
 if(!normalize(v))return;
 if(v==='no'){blockTab(true);generation++;revoke();}
 try{
 localStorage.setItem(KEY,v);
 if(rawStored()!==v)throw Error('consent not saved');
 blockTab(false);
 setChoice(v);
 }catch{failPersist()}
}
window.GMAnalytics=Object.freeze({track,epoch:()=>generation});
if(!enabled)return;
window['ga-disable-'+ID]=true;
el('gm-accept')?.addEventListener('click',()=>choose('yes'));
el('gm-decline')?.addEventListener('click',()=>choose('no'));
el('gm-privacy')?.addEventListener('click',()=>{panelOpen=true;notice='';update();el('gm-consent')?.scrollIntoView({block:'center'});el('gm-accept')?.focus({preventScroll:true})});
window.addEventListener('storage',e=>{
 if(e.key!==KEY&&e.key!==null)return;
 const next=e.key===null?'':normalize(e.newValue),actual=rawStored();
 if(next==='yes'&&actual==='yes'){blockTab(false);setChoice('yes')}
 else if(next==='no'&&actual==='no'){blockTab(false);setChoice('no')}
 else{generation++;setChoice('','Lựa chọn thống kê đã được đặt lại. Bạn có thể chọn lại hoặc tiếp tục sử dụng web.',true)}
});
try{
 channel=new BroadcastChannel(KEY);
 channel.addEventListener('message',e=>{if(e.data!=='revoke')return;blockTab(true);generation++;setChoice('','Không lưu được lựa chọn ở tab khác. Thống kê ở tab này vẫn tắt; hãy chọn lại nếu muốn.',true)});
}catch{}
window.addEventListener('focus',()=>{if(choice==='yes')canSend()});
window.addEventListener('pageshow',()=>{if(choice==='yes')canSend()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&choice==='yes')canSend()});
document.querySelectorAll('[data-feedback-open]').forEach(b=>b.addEventListener('click',()=>track('beta_feedback_open')));
for(const id of ['category-select','sort','photo-filter'])el(id)?.addEventListener('change',()=>track('beta_catalog_filter'));
el('q')?.addEventListener('change',()=>track('beta_catalog_filter'));
document.addEventListener('click',e=>{if(e.target?.closest?.('[data-cat],[data-filter],[data-reset-filters]'))track('beta_catalog_filter')});
// Product/video lifecycle events are emitted explicitly by their controllers, never by duplicate DOM listeners.
if(choice==='yes')load();else revoke();
update();
})();
