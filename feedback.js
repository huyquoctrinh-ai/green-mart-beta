/* Beta feedback: voluntary, local creation only. No analytics, network send or personal-data collection. */
(()=>{
'use strict';
const $f=id=>document.getElementById(id), d=$f('feedback-dialog'), cfg=globalThis.GM_BETA_CONFIG||{version:'V0.5-BETA',issueURL:''};
let last='Trang chủ',runtimeErrors=0,report='',reportId='';
window.addEventListener('error',e=>{if(e.error||e.target?.tagName==='SCRIPT'||e.target?.tagName==='IMG'||e.target?.tagName==='VIDEO')runtimeErrors=Math.min(999,runtimeErrors+1)},true);
window.addEventListener('unhandledrejection',()=>runtimeErrors=Math.min(999,runtimeErrors+1));
const stepMap={'q':'Tìm / lọc sản phẩm','sort':'Tìm / lọc sản phẩm','category-select':'Tìm / lọc sản phẩm','photo-filter':'Tìm / lọc sản phẩm','basket':'Giỏ hàng / số lượng','order-start':'Tạo yêu cầu thử','order-submit':'Tạo yêu cầu thử','order-staff':'Trao đổi / báo giá','order-send-chat':'Trao đổi / báo giá','order-send-quote':'Trao đổi / báo giá','order-revise':'Duyệt / sửa báo giá','order-accept':'Duyệt / sửa báo giá','order-confirm':'Hướng dẫn thanh toán thử','order-complete':'Hướng dẫn thanh toán thử','order-cancel':'Hủy / lịch sử','order-new':'Hủy / lịch sử'};
document.addEventListener('click',e=>{const t=e.target.closest('button,a,input,select');if(!t||d.contains(t))return;
 if(stepMap[t.id])last=stepMap[t.id];else if(t.matches('[data-add],[data-qty],[data-inc],[data-dec],[data-remove]'))last='Giỏ hàng / số lượng';else if(t.matches('[data-photo],[data-video]'))last='Ảnh / video';else if(t.matches('[data-cat],[data-filter],[data-reset-filters]'))last='Tìm / lọc sản phẩm'},true);
function status(msg,ok=false){const n=$f('fb-status');n.textContent=msg;n.classList.toggle('ok',ok)}
function invalidate(){report='';reportId='';$f('fb-output').hidden=true;$f('fb-preview').value='';status('')}
function open(){if(d.open)return;const prior=$f('fb-step');if(!prior.value&&[...prior.options].some(o=>o.value===last))prior.value=last;d.showModal()}
document.querySelectorAll('[data-feedback-open]').forEach(b=>b.addEventListener('click',open));$f('feedback-close').onclick=()=>d.close();
d.addEventListener('input',e=>{if(e.target.id!=='fb-preview')invalidate()});
d.addEventListener('change',e=>{if(e.target.id!=='fb-preview')invalidate()});
const val=id=>$f(id).value.trim();
function coarseDevice(){
 const ua=navigator.userAgent||'',br=/Edg\//.test(ua)?'Edge':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)||/CriOS\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'Khác';
 const os=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS/iPadOS':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':'Khác';
 return br+' / '+os+' / '+innerWidth+'×'+innerHeight+' px; lỗi kỹ thuật ghi nhận: '+runtimeErrors+'; bước cuối: '+last;
}
$f('fb-generate').onclick=()=>{
 const step=val('fb-step'),steps=val('fb-steps'),actual=val('fb-actual'),expected=val('fb-expected'),severity=val('fb-severity');
 if(!step||steps.length<5||actual.length<5||expected.length<5){status('Chọn bước và mô tả đầy đủ cách tái hiện, kết quả thực tế và mong muốn (mỗi mô tả tối thiểu 5 ký tự).');return}
 if(!$f('fb-consent').checked){status('Hãy kiểm tra và xác nhận không có dữ liệu riêng tư.');return}
 reportId='GM-BETA-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
 report=['BÁO LỖI THỬ NGHIỆM GREEN MART — KHÔNG PHẢI ĐƠN HÀNG',reportId,'Phiên bản: '+cfg.version,'Thời điểm: '+new Date().toISOString(),'Bước: '+step,'Mức ảnh hưởng: '+severity,'','Các bước tái hiện:',steps,'','Kết quả thực tế:',actual,'','Kết quả mong muốn:',expected,...($f('fb-device').checked?['','Thiết bị (tự nguyện): '+coarseDevice()]:[])].join('\n');
 $f('fb-preview').value=report;$f('fb-output').hidden=false;window.GMAnalytics?.track('beta_feedback_created');status('Đã tạo báo cáo '+reportId+'. Chưa gửi đi nơi nào.',true);
};
$f('fb-copy').onclick=async()=>{if(!report)return;try{await navigator.clipboard.writeText(report);status('Đã sao chép báo cáo. Chưa gửi đi.',true)}catch{$f('fb-preview').focus();$f('fb-preview').select();status('Trình duyệt không cho sao chép tự động. Hãy chọn sao chép nội dung đã bôi đen hoặc tải file.',true)}};
$f('fb-download').onclick=()=>{if(!report)return;const u=URL.createObjectURL(new Blob(['\ufeff'+report],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download=reportId+'.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);status('Đã yêu cầu tải báo cáo. Chưa gửi đi.',true)};
const issue=$f('fb-issue');if(/^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/issues\/new(?:\?template=bug_report\.yml)?$/.test(cfg.issueURL||'')){issue.href=cfg.issueURL;issue.hidden=false}
})();
