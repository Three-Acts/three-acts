import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const cms=process.env.CMS_URL??'http://localhost:5212', api=process.env.API_URL??'http://localhost:5209';
const out=process.env.INTERFACE_OUT??'output/playwright/cms-audit-r3/interface/candidate-1/issues';
await mkdir(out,{recursive:true}); const b=await chromium.launch({channel:'chrome',headless:true}); let id,headers;const log=[];
try {
 const width=Number(process.env.VIEWPORT_WIDTH||390), height=Number(process.env.VIEWPORT_HEIGHT||844); const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:width<=500,hasTouch:width<=500}); const p=await ctx.newPage();
 await p.goto(cms); const email=p.getByRole('textbox',{name:'Email',exact:true});if(await email.isVisible()){await email.fill('ux-issues@example.test');await p.getByRole('textbox',{name:'Password',exact:true}).fill('qa');await p.getByRole('button',{name:'Log in',exact:true}).click();}
 await p.getByRole('grid').first().waitFor(); headers={Authorization:`Bearer ${await p.evaluate(()=>JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}`};
 const createdWait=p.waitForResponse(r=>r.url().includes('/api/cms/collections/articles/records')&&r.request().method()==='POST');
 await p.getByRole('button',{name:'New Article',exact:true}).click();
 const created=await createdWait; const json=await created.json(); id=json.data?.id;
 const title=p.getByRole('textbox',{name:'Title',exact:true});await title.waitFor();await title.fill(`UX interface issue cycle ${Date.now()}`); await p.getByRole('status',{name:'Saved'}).waitFor({timeout:10000}).catch(()=>p.waitForTimeout(1800));
 await p.getByRole('button',{name:'Queue to publish',exact:true}).click();
 await p.waitForTimeout(900); console.log('POST-QUEUE', JSON.stringify({alerts:await p.locator('[role=alert],[role=status]').allInnerTexts(),buttons:await p.getByRole('button').allInnerTexts(),text:(await p.locator('body').innerText()).slice(-1200)}));
 const alert=p.getByRole('alert').first(); await alert.waitFor({timeout:5000});
 await p.waitForTimeout(300);const headerMetrics=await p.getByRole('button',{name:/Next issue/}).evaluate(el=>({text:el.textContent,aria:el.getAttribute('aria-label'),box:el.getBoundingClientRect().toJSON(),clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,computed:{font:getComputedStyle(el).fontSize,whiteSpace:getComputedStyle(el).whiteSpace,overflow:getComputedStyle(el).overflow,textOverflow:getComputedStyle(el).textOverflow},parent:el.parentElement?.getBoundingClientRect().toJSON(),siblings:[...el.parentElement.children].map(x=>({text:x.innerText?.trim().slice(0,40),box:x.getBoundingClientRect().toJSON(),tag:x.tagName,aria:x.getAttribute('aria-label')}))}));log.push(`Header metrics: ${JSON.stringify(headerMetrics)}`);await p.screenshot({path:`${out}/compact-refused-queue.png`,fullPage:true});
 const first=await p.getByRole('button',{name:/Next issue/}).innerText();log.push(`Initial issue button: ${first}`);log.push(`Alert: ${(await alert.innerText()).replace(/\s+/g,' ')}`);
 const fieldLabel=async()=>p.evaluate(()=>{const e=document.activeElement;return {tag:e?.tagName,role:e?.getAttribute('role'),label:e?.getAttribute('aria-label')||e?.getAttribute('placeholder')||'',text:e?.innerText?.trim().slice(0,50),field:e?.closest('[data-field-key]')?.getAttribute('data-field-key')||e?.getAttribute('data-field-key'),scrollY:scrollY,activeRect:e?.getBoundingClientRect().toJSON()};});
 const seen=[]; const total=Number((first.match(/\/(\d+)/)||[])[1]||0);
 for(let i=0;i<total;i++) {const next=p.getByRole('button',{name:/Next issue/});const label=await next.innerText();await next.click();await p.waitForTimeout(100);const state=await fieldLabel();seen.push({button:label,focus:state});if(i===0||i===total-1)await p.screenshot({path:`${out}/compact-issue-${i+1}.png`,fullPage:true});}
 log.push(`Focused fields cycle (${seen.length}): ${JSON.stringify(seen)}`);
 await writeFile(`${out}/cycle.json`,JSON.stringify({log,seen},null,2)+'\n'); console.log(JSON.stringify(log,null,2)); await ctx.close();
} finally { if(id&&headers)await fetch(`${api}/api/cms/collections/articles/records/${id}`,{method:'DELETE',headers}).catch(()=>{}); await b.close(); }
