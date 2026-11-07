async (page) => {
  // Local fault injection: no request can trigger an external deployment.
  await page.route('**/api/deploy',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:{code:'unavailable',message:'Isolated audit: rebuild unavailable'}})}));
  await page.goto('http://localhost:5186/');
  if(await page.getByRole('textbox',{name:'Email',exact:true}).isVisible()) {
    await page.getByRole('textbox',{name:'Email',exact:true}).fill('publishing.audit@example.com');
    await page.getByRole('textbox',{name:'Password',exact:true}).fill('local-audit');
    await page.getByRole('button',{name:'Log in',exact:true}).click();
  }
  const errors=[];
  const capture=message=>{if(message.type()==='error'&&!message.text().includes('503'))errors.push(message.text());};
  page.on('console',capture);
  const publish=page.getByRole('button',{name:'Publish site',exact:true});
  await publish.waitFor();
  const queueBefore=await publish.getAttribute('aria-description');
  const initialCount=Number.parseInt(queueBefore,10);
  if(!Number.isFinite(initialCount)||initialCount<1)throw new Error(`Need at least one queued fixture: ${queueBefore}`);
  await publish.click();
  const confirm=page.getByRole('button',{name:new RegExp(`^Publish ${initialCount} items?$`)});
  await confirm.waitFor();
  const groups=await page.getByRole('dialog').getByRole('region').allTextContents();
  await page.screenshot({path:'output/playwright/cms-workflow-audit/publish-review.png'});
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  if(await publish.getAttribute('aria-description')!==queueBefore)throw new Error('Cancel changed queue');
  await publish.click();
  await confirm.waitFor();
  const [response]=await Promise.all([page.waitForResponse('**/api/deploy'),confirm.click()]);
  await page.getByRole('button',{name:'Retry site rebuild',exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('button[aria-label="Publish site"]')?.getAttribute('aria-description')==='0 queued items');
  await page.screenshot({path:'output/playwright/cms-workflow-audit/publish-failure-retry.png'});
  // Requeue a separate seeded article; do not edit the parent audit's launch/media articles.
  await page.getByRole('row').filter({has:page.getByRole('gridcell',{name:'Getting the most out of Card',exact:true})}).click();
  await page.getByRole('button',{name:'Queue to publish',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('button[aria-label="Publish site"]')?.getAttribute('aria-description')==='1 queued item');
  await page.getByRole('button',{name:'Retry site rebuild',exact:true}).click();
  const scope=await page.getByRole('dialog').innerText();
  if(!scope.includes('Newly queued items and saved drafts will stay as they are'))throw new Error('Retry scope unclear');
  const [retry]=await Promise.all([page.waitForResponse('**/api/deploy'),page.getByRole('button',{name:'Rebuild site',exact:true}).click()]);
  await page.getByRole('button',{name:'Retry site rebuild',exact:true}).waitFor();
  const remaining=await publish.getAttribute('aria-description');
  if(remaining!=='1 queued item')throw new Error(`Retry promoted new queue: ${remaining}`);
  await page.getByRole('button',{name:'Back to table',exact:true}).click();
  page.off('console',capture);
  if(errors.length)throw new Error(errors.join('; '));
  return {result:'PASS',environment:'Built CMS at5186 / isolated REST file API at5185',initialQueuedCount:initialCount,reviewedGroups:groups,firstDeployResponse:response.status(),retryResponse:retry.status(),queuePreserved:remaining,applicationConsoleErrors:errors,limitations:'Deployment endpoint deliberately intercepted503. No external deployment or live-site verification.'};
}
