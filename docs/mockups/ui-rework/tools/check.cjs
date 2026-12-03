// Window-only screenshot (no fullPage) + report: page wider than the window, text under 11 px, clipped text.
//   node check.cjs file://<abs html> <out.png> <w> <h> [dpr] [full]
const { chromium } = require('playwright');
(async()=>{const [,,url,out,w,h,dpr,full]=process.argv;const b=await chromium.launch(require('node:fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});const p=await (await b.newContext({viewport:{width:+w,height:+h},deviceScaleFactor:+(dpr||1)})).newPage();
const errs=[];p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('requestfailed',r=>errs.push('FAIL '+r.url()));
await p.goto(url);await p.waitForTimeout(900);
const info=await p.evaluate(()=>{const d=document.documentElement;const r={sw:d.scrollWidth,cw:d.clientWidth,sh:d.scrollHeight,ch:d.clientHeight};
 // small text check & horizontal overflow of elements
 const small=new Set();const over=[];
 for(const el of document.querySelectorAll('body *')){const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')continue;
  const hasText=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  if(hasText&&parseFloat(cs.fontSize)<11)small.add(el.tagName+'.'+el.className+':'+cs.fontSize+':'+el.textContent.trim().slice(0,20));
  if(hasText&&el.scrollWidth>el.clientWidth+1&&cs.overflow!=='visible'&&cs.textOverflow!=='ellipsis'&&el.clientWidth>0)over.push(el.tagName+'.'+el.className+' '+el.scrollWidth+'>'+el.clientWidth+' '+el.textContent.trim().slice(0,25));
 }
 const s=document.querySelector('.scroll');if(s)r.scroll=[s.scrollHeight,s.clientHeight,s.scrollTop];
 return {r,small:[...small].slice(0,15),over:over.slice(0,15)}});
console.log(JSON.stringify(info));if(errs.length)console.log('ERR',errs.slice(0,5));
await p.screenshot({path:out,fullPage:!!full});await b.close();})();
