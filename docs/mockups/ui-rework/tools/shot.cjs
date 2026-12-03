const { chromium } = require('playwright');
(async()=>{const [,,url,out,w,h,dpr]=process.argv;const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:+w,height:+h},deviceScaleFactor:+(dpr||1)})).newPage();await p.goto(url);await p.waitForTimeout(800);await p.screenshot({path:out,fullPage:true});await b.close();})();
