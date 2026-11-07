async (page) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const publish=page.getByRole('button',{name:'Publish site',exact:true});
  await publish.focus();
  await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByRole('button',{name:/^(Publish \d+ items?|Rebuild site)$/}).waitFor();
  const geometry=await dialog.evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,viewportWidth:innerWidth,viewportHeight:innerHeight}));
  if(geometry.left<0||geometry.right>geometry.viewportWidth||geometry.top<0||geometry.bottom>geometry.viewportHeight)throw new Error(JSON.stringify(geometry));
  await page.screenshot({path:'output/playwright/cms-workflow-audit/publish-review-narrow.png'});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Publish site');
  const focused=await publish.evaluate(el=>el===document.activeElement);
  await page.setViewportSize({width:1280,height:720});
  await page.emulateMedia({reducedMotion:'no-preference'});
  return {result:'PASS',viewport:'390×844',reducedMotion:'reduce',geometry,keyboardOpenAndEscape:true,triggerFocusRestored:focused};
}
