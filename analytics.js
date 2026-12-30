/* Green Mart Beta: opt-in, minimal analytics. No order content or customer inputs. */
(() => {
'use strict';
const ID='G-WKD9VY4F1Z';
const KEY='greenmart-beta:analytics-consent:v1';
const base='https://huyquoctrinh-ai.github.io/green-mart-beta/';
const live=location.origin==='https://huyquoctrinh-ai.github.io' && location.pathname.startsWith('/green-mart-beta/');
const valid=/^G-[A-Z0-9]+$/.test(ID);
const enabled=live&&valid;
const el=id=>document.getElementById(id);
let choice='',loaded=false,viewed=false;
try{choice=localStorage.getItem(KEY)||''}catch{}
const names=new Set(['view_item','add_to_cart','remove_from_cart','beta_cart_open','beta_checkout_open','beta_request_created','beta_quote_sent','beta_quote_accepted','beta_quote_revision','beta_payment_guided','beta_order_completed','beta_order_cancelled','beta_order_validation_error','beta_video_start','beta_video_complete','beta_video_error','beta_feedback_open','beta_feedback_created','beta_catalog_filter']);
const staticProduct=id=>{try{const p=find(String(id));return p?{item_id:String(id),item_name:displayName(String(id))}:null}catch{return null}};
function gtag(){window.dataLayer=window.dataLayer||[];window.dataLayer.push(arguments)}
function load(){
 if(!enabled||choice!=='yes')return;
 try{
 window['ga-disable-'+ID]=false;
 if(!loaded){
 loaded=true;
 window.gtag=gtag;
 gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 gtag('js',new Date());
 let ref='';try{ref=document.referrer?new URL(document.referrer).origin:''}catch{}
 gtag('set',{page_location:base,page_referrer:ref,page_title:'Green Mart Beta'});
 gtag('config',ID,{send_page_view:true,page_location:base,page_referrer:ref,page_title:'Green Mart Beta',allow_google_signals:false,allow_ad_personalization_signals:false,cookie_path:'/green-mart-beta/',cookie_expires:7776000});
 const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+ID;s.referrerPolicy='no-referrer';document.head.append(s);
 }else gtag('consent','update',{analytics_storage:'granted'});
 if(!viewed){viewed=true;gtag('event','beta_visit',{page_location:base,page_title:'Green Mart Beta',beta_mode:'demo'})}
 }catch{}
}
function track(name,id){
 if(!enabled||choice!=='yes'||!loaded||!names.has(name))return;
 try{
 let p={beta_mode:'demo',page_location:base,page_title:'Green Mart Beta'};
 if(['view_item','add_to_cart','remove_from_cart'].includes(name)){let item=staticProduct(id);if(!item)return;p.items=[item]}
 if(name.startsWith('beta_video_')){if(!/^\d{5,25}$/.test(String(id)))return;p.video_id=String(id)}
 gtag('event',name,p);
 }catch{}
}
function choose(v){
 choice=v;try{localStorage.setItem(KEY,v)}catch{}
 if(v==='yes')load();else if(loaded){window['ga-disable-'+ID]=true;try{gtag('consent','update',{analytics_storage:'denied'});const suffix=ID.slice(2);for(const key of ['_ga','_ga_'+suffix])document.cookie=key+'=; Max-Age=0; path=/green-mart-beta/; SameSite=Lax; Secure'}catch{}}
 update();
}
function update(){
 if(!enabled)return;
 el('gm-consent').hidden=!!choice;
 el('gm-privacy').hidden=false;
 el('gm-privacy').textContent=choice==='yes'?'Thống kê: đã đồng ý · Thay đổi':'Thống kê: '+(choice==='no'?'đã từ chối':'chưa chọn')+' · Thay đổi';
}
window.GMAnalytics=Object.freeze({track});
if(!enabled)return;
el('gm-accept').addEventListener('click',()=>choose('yes'));
el('gm-decline').addEventListener('click',()=>choose('no'));
el('gm-privacy').addEventListener('click',()=>{el('gm-consent').hidden=false;el('gm-consent').scrollIntoView({block:'center'});el('gm-accept').focus({preventScroll:true})});
window.addEventListener('storage',e=>{if(e.key===KEY && ['yes','no'].includes(e.newValue)){choice=e.newValue;if(choice==='yes')load();else if(loaded){window['ga-disable-'+ID]=true;try{gtag('consent','update',{analytics_storage:'denied'})}catch{}}update()}});
document.querySelectorAll('[data-feedback-open]').forEach(b=>b.addEventListener('click',()=>track('beta_feedback_open')));
for(const id of ['category-select','sort','photo-filter'])el(id)?.addEventListener('change',()=>track('beta_catalog_filter'));
el('q')?.addEventListener('change',()=>track('beta_catalog_filter'));
document.addEventListener('click',e=>{if(e.target.closest('[data-cat],[data-filter],[data-reset-filters]'))track('beta_catalog_filter')});
let lastVideo='';
const v=el('local-player');
const vid=()=>document.querySelector('[data-video].is-active')?.dataset.video||'';
v?.addEventListener('playing',()=>{const id=vid();if(lastVideo!==id){track('beta_video_start',id);lastVideo=id}});
v?.addEventListener('ended',()=>{track('beta_video_complete',vid());lastVideo=''});
v?.addEventListener('error',()=>{if(v.src)track('beta_video_error',vid())});
update();load();
})();