const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..');const errs=[];function check(ok,msg){if(!ok)errs.push(msg)}
const files=fs.readdirSync(root,{recursive:true}).filter(x=>fs.statSync(path.join(root,x)).isFile()).map(x=>x.split(path.sep).join('/'));
const fileSet=new Set(files),text=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const f of files.filter(f=>/\.js$/.test(f)&&!f.startsWith('.github/'))){const r=cp.spawnSync(process.execPath,['--check',path.join(root,f)],{encoding:'utf8'});check(r.status===0,'Syntax '+f)}
const html=text('index.html');const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1].split('?')[0]);const css=[...html.matchAll(/<link\b[^>]*\bhref="([^"]+)"/g)].map(m=>m[1].split('?')[0]);for(const src of [...scripts,...css])check(fileSet.has(src),'Missing reference '+src);
check(scripts.indexOf('diagnostics.js')===0,'Early diagnostics bootstrap');check(scripts.indexOf('state-store.js')>=0&&scripts.indexOf('state-store.js')<scripts.indexOf('app.js'),'Store load ordering');
check(scripts.indexOf('beta-config.js')>=0&&scripts.indexOf('beta-config.js')<scripts.indexOf('feedback.js'),'Version load ordering');
const c=vm.createContext({});for(const f of ['data.js','album.js','video-data.js','product-images.js'])vm.runInContext(text(f),c);
const d=vm.runInContext('({products,album,reels,localVideos,productImages,productGroups})',c);
check(d.products.length===72,'72 SKU');check(d.album.length===104,'104 album');check(d.reels.length===50,'50 reels');check(d.localVideos.length===10,'10 local videos');check(new Set(d.products.map(x=>x.id)).size===d.products.length,'Unique SKU');check(new Set(d.localVideos.map(x=>x.id)).size===10,'Unique video IDs');check(d.products.every(x=>Number.isSafeInteger(+x.price_min_vnd)&&Number.isSafeInteger(+x.price_max_vnd)&&+x.price_min_vnd>0&&+x.price_min_vnd<=+x.price_max_vnd),'Price validity');check(d.products.every(x=>['match','related','pending'].includes(d.productImages[x.id]?.status)),'Image status coverage');
let refs=0;function walk(x){if(typeof x==='string'&&/^assets\//.test(x)){refs++;check(fileSet.has(x),'Missing data asset '+x)}else if(x&&typeof x==='object')Object.values(x).forEach(walk)}walk(d);
for(const v of d.localVideos){if(fileSet.has(v.src)){const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,v.src))).digest('hex');check(hash===v.web_sha256,'Video hash '+v.id)}}
for(const v of d.reels)check(fileSet.has('assets/reels/REEL_'+v.id+'.jpg'),'Missing poster '+v.id);
check(/V0\.7\.2/.test(html)&&/V0\.7\.2-BETA/.test(text('beta-config.js'))&&/V0\.7\.2/.test(text('README.md')),'Version V0.7.2');
check(/id="nho-2027"/.test(html)&&/data-detail="GM003"/.test(html)&&fileSet.has('assets/products/GM003.jpg'),'New Year campaign references');
check(!/<form\b[^>]*\baction\s*=/i.test(html),'No real form submission');check(/Content-Security-Policy/.test(html),'Candidate meta CSP (partial only)');
console.log(JSON.stringify({files:files.length,scriptRefs:scripts,assetRefs:refs,sku:d.products.length,localVideos:d.localVideos.length,failures:errs},null,2));if(errs.length)process.exitCode=1;
