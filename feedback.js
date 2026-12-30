/* Beta feedback: voluntary, local creation only. No automatic report or personal-data transmission. */
(()=>{
'use strict';
const $f=id=>document.getElementById(id),d=$f('feedback-dialog'),cfg=globalThis.GM_BETA_CONFIG||{version:'V0.7-BETA',issueURL:''};
if(!d)return;
const payloadIds=new Set(['fb-step','fb-severity','fb-steps','fb-actual','fb-expected','fb-device']);
const textIds=['fb-steps','fb-actual','fb-expected'];
const stepMap={'q':'Tìm / lọc sản phẩm','sort':'Tìm / lọc sản phẩm','category-select':'Tìm / lọc sản phẩm','photo-filter':'Tìm / lọc sản phẩm','basket':'Giỏ hàng / số lượng','photo-basket':'Giỏ hàng / số lượng','photo-add':'Giỏ hàng / số lượng','toast-basket':'Giỏ hàng / số lượng','order-clear-history':'Hủy / lịch sử','order-clear-data':'Hủy / lịch sử','order-recover':'Hủy / lịch sử','order-start':'Tạo yêu cầu thử','order-submit':'Tạo yêu cầu thử','order-staff':'Trao đổi / báo giá','order-send-chat':'Trao đổi / báo giá','order-send-quote':'Trao đổi / báo giá','order-revise':'Duyệt / sửa báo giá','order-accept':'Duyệt / sửa báo giá','order-confirm':'Hướng dẫn thanh toán thử','order-complete':'Hướng dẫn thanh toán thử','order-cancel':'Hủy / lịch sử','order-new':'Hủy / lịch sử','video-start':'Ảnh / video','local-player':'Ảnh / video'};
const orderSteps=new Set(['Tạo yêu cầu thử','Trao đổi / báo giá','Duyệt / sửa báo giá','Hướng dẫn thanh toán thử','Hủy / lịch sử']);
let last='Trang chủ',report='',reportId='',reportKey='',revision=0,newPending=false;
const val=id=>$f(id).value.trim();
const payloadKey=()=>JSON.stringify([...payloadIds].map(id=>id==='fb-device'?$f(id).checked:$f(id).value));
let lastKey=payloadKey();
const hasDraft=()=>textIds.some(id=>val(id))||!!report;
function status(msg,ok=false){const n=$f('fb-status');n.textContent=msg;n.classList.toggle('ok',ok)}
function selectStep(s){const prior=$f('fb-step');return [...prior.options].some(o=>o.value===s)?s:''}
function resetNew(){
 newPending=false;
 const b=$f('fb-new');if(b)b.textContent='Tạo báo cáo mới';
}
function invalidate(msg='',resetConsent=true){
 revision++;report='';reportId='';reportKey='';$f('fb-output').hidden=true;$f('fb-preview').value='';
 if(resetConsent)$f('fb-consent').checked=false;
 resetNew();status(msg);
}
function updateDraftHint(){
 const hint=$f('fb-draft-hint'),use=$f('fb-use-latest'),fresh=$f('fb-new'),draft=hasDraft(),step=val('fb-step'),next=selectStep(last);
 if(hint){hint.hidden=!draft;hint.textContent=draft?
 ('Bạn có báo cáo nháp'+(step?' về '+step:' chưa chọn bước')+'. Bước vừa thao tác: '+last+'. Nội dung nháp được giữ nguyên.') : '';}
 if(use)use.hidden=!draft||!next||next===step;
 if(fresh)fresh.hidden=!draft;
}
function changed({quiet=false}={}){
 const current=payloadKey();
 if(current===lastKey)return false;
 const previouslyConfirmed=$f('fb-consent').checked||!!report;
 lastKey=current;
 invalidate(!quiet&&previouslyConfirmed?'Nội dung đã đổi; vui lòng kiểm tra và xác nhận lại trước khi tạo báo cáo.':'');
 updateDraftHint();
 return true;
}
function stepFrom(t){
 if(!t||d.contains(t))return;
 if(stepMap[t.id])last=stepMap[t.id];
 else if(t.id?.startsWith('oq-')||t.id==='order-chat')last='Trao đổi / báo giá';
 else if(t.id==='order-method'||t.id==='order-agree'||t.id==='order-revision-note')last='Duyệt / sửa báo giá';
 else if(['order-area','order-note','order-delivery'].includes(t.id))last='Tạo yêu cầu thử';
 else if(t.matches('[data-add],[data-qty],[data-inc],[data-dec],[data-remove]'))last='Giỏ hàng / số lượng';
 else if(t.matches('[data-photo],[data-detail],[data-video]'))last='Ảnh / video';
 else if(t.matches('[data-cat],[data-filter],[data-reset-filters]'))last='Tìm / lọc sản phẩm';
}
document.addEventListener('click',e=>stepFrom(e.target?.closest?.('button,a,input,select,textarea,video')),true);
document.addEventListener('input',e=>stepFrom(e.target),true);
document.addEventListener('change',e=>stepFrom(e.target),true);
function open(e){
 if(d.open)return;
 const opener=e?.currentTarget;
 if(opener?.closest?.('#drawer'))last='Giỏ hàng / số lượng';
 else if(opener?.closest?.('#order-dialog')&&!orderSteps.has(last))last='Tạo yêu cầu thử';
 resetNew();
 if(!hasDraft()){
 const prior=$f('fb-step');prior.value=selectStep(last);changed({quiet:true});
 }
 updateDraftHint();d.showModal();
}
document.querySelectorAll('[data-feedback-open]').forEach(b=>b.addEventListener('click',open));
$f('feedback-close').onclick=()=>d.close();
d.addEventListener('close',resetNew);
$f('fb-use-latest')?.addEventListener('click',()=>{
 const next=selectStep(last);if(!next)return;
 $f('fb-step').value=next;changed();updateDraftHint();$f('fb-step').focus();
});
$f('fb-new')?.addEventListener('click',()=>{
 if(!newPending){newPending=true;$f('fb-new').textContent='Xác nhận bỏ nháp';status('Bấm xác nhận lần nữa để bỏ nội dung nháp hiện tại và tạo báo cáo mới.');return;}
 for(const id of textIds)$f(id).value='';
 $f('fb-step').value=selectStep(last);
 $f('fb-severity').selectedIndex=0;
 $f('fb-device').checked=false;
 lastKey=payloadKey();invalidate('Đã tạo biểu mẫu mới. Chưa gửi đi.');updateDraftHint();$f('fb-steps').focus();
});
function onEdit(e){
 if(payloadIds.has(e.target.id))changed();
 else if(e.target.id==='fb-consent'&&!$f('fb-consent').checked){
 invalidate('Đã bỏ xác nhận riêng tư. Hãy kiểm tra và xác nhận lại trước khi tạo báo cáo.',false);
 updateDraftHint();
 }
}
d.addEventListener('input',onEdit);d.addEventListener('change',onEdit);
function coarseDevice(){
 const ua=navigator.userAgent||'',br=/(?:EdgiOS|EdgA|Edg|Edge)\//i.test(ua)?'Edge':/(?:FxiOS|Firefox)\//i.test(ua)?'Firefox':/(?:CriOS|Chrome)\//i.test(ua)?'Chrome':/Safari\//i.test(ua)?'Safari':'Không xác định';
 const ios=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const os=ios?'iOS/iPadOS':/Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS X/i.test(ua)?'macOS':'Không xác định';
 const s=window.GMDiagnostics?.summary?.();
 const diag=s?('lỗi kỹ thuật ghi nhận: '+s.total+' (tải mã: '+(s.script+s.style)+', chạy mã: '+(s.runtime+s.promise)+', hình/clip: '+(s.image+s.media)+', dịch vụ tùy chọn: '+s.optional+')'):'lỗi kỹ thuật ghi nhận: không rõ (bộ chẩn đoán chưa sẵn sàng)';
 return br+' / '+os+' / '+innerWidth+'×'+innerHeight+' px; '+diag+'; bước cuối: '+last;
}
function freshReport(){
 if(!report||!$f('fb-consent').checked||reportKey!==payloadKey()){
 if(report){lastKey=payloadKey();invalidate('Nội dung đã đổi hoặc chưa xác nhận lại. Hãy tạo lại báo cáo.');updateDraftHint()}
 return false;
 }
 return true;
}
$f('fb-generate').onclick=()=>{
 // Re-check programmatic payload changes too; only an actual current confirmation can authorize a new preview.
 const current=payloadKey();
 if(current!==lastKey){
 const hadApproval=$f('fb-consent').checked||!!report;
 lastKey=current;invalidate(hadApproval?'Nội dung đã đổi; vui lòng kiểm tra và xác nhận lại trước khi tạo báo cáo.':'');
 if(hadApproval){updateDraftHint();return}
 }
 const step=val('fb-step'),steps=val('fb-steps'),actual=val('fb-actual'),expected=val('fb-expected'),severity=val('fb-severity');
 if(!step||steps.length<5||actual.length<5||expected.length<5){status('Chọn bước và mô tả đầy đủ cách tái hiện, kết quả thực tế và mong muốn (mỗi mô tả tối thiểu 5 ký tự).');return}
 if(!$f('fb-consent').checked){status('Hãy kiểm tra và xác nhận không có dữ liệu riêng tư.');return}
 reportId='GM-BETA-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
 report=['BÁO LỖI THỬ NGHIỆM GREEN MART — KHÔNG PHẢI ĐƠN HÀNG',reportId,'Phiên bản: '+cfg.version,'Thời điểm: '+new Date().toISOString(),'Bước: '+step,'Mức ảnh hưởng: '+severity,'','Các bước tái hiện:',steps,'','Kết quả thực tế:',actual,'','Kết quả mong muốn:',expected,...($f('fb-device').checked?['','Thiết bị (tự nguyện): '+coarseDevice()]:[])].join('\n');
 reportKey=current;revision++;
 $f('fb-preview').value=report;$f('fb-output').hidden=false;window.GMAnalytics?.track('beta_feedback_created');status('Đã tạo báo cáo '+reportId+'. Chưa gửi đi nơi nào.',true);updateDraftHint();
};
$f('fb-copy').onclick=async()=>{
 if(!freshReport())return;
 const version=revision,content=report;
 try{await navigator.clipboard.writeText(content);if(version===revision&&freshReport())status('Đã sao chép báo cáo. Chưa gửi đi.',true)}
 catch{if(version!==revision||!freshReport())return;$f('fb-preview').focus();$f('fb-preview').select();status('Trình duyệt không cho sao chép tự động. Hãy chọn sao chép nội dung đã bôi đen hoặc tải file.',true)}
};
$f('fb-download').onclick=()=>{
 if(!freshReport())return;
 const u=URL.createObjectURL(new Blob(['\ufeff'+report],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download=reportId+'.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);status('Đã yêu cầu tải báo cáo. Chưa gửi đi.',true);
};
const issue=$f('fb-issue');
if(/^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/issues\/new(?:\?template=bug_report\.yml)?$/.test(cfg.issueURL||'')){issue.href=cfg.issueURL;issue.hidden=false;}
issue.addEventListener('click',e=>{if(!freshReport())e.preventDefault()});
})();
