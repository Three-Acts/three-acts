async page => {
  const results=[];
  await page.goto('http://localhost:5186/');
  await page.setViewportSize({width:1440,height:1000});
  if(await page.getByRole('textbox',{name:'Email',exact:true}).isVisible()){
    await page.getByRole('textbox',{name:'Email',exact:true}).fill('gallery@example.test');
    await page.getByRole('textbox',{name:'Password',exact:true}).fill('audit-local');
    await page.getByRole('button',{name:'Log in',exact:true}).click();
  }
  await page.getByRole('button',{name:/^Products \d+$/}).click();
  const row=page.getByRole('grid',{name:'Products table'}).getByRole('row').filter({has:page.getByRole('gridcell',{name:'Studio Theme',exact:true})});
  const title=await row.getByRole('gridcell').first().innerText();
  await row.click();
  const cards=page.locator('[draggable="true"]');
  await cards.first().waitFor();
  const before=await cards.allTextContents();
  if(before.length<2)throw new Error('Need gallery fixture with at least two images');
  const firstImage=await cards.first().getByRole('img').getAttribute('src');
  const secondImage=await cards.nth(1).getByRole('img').getAttribute('src');
  await cards.first().focus();
  await page.keyboard.press('ArrowDown');
  if(await cards.first().getByRole('img').getAttribute('src')!==secondImage)throw new Error('Keyboard gallery reorder did not move image');
  results.push('PASS ArrowDown reorders gallery without pointer drag');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=status]')].some(el=>el.textContent==='Saved'));
  await page.getByRole('button',{name:'Back to table',exact:true}).click();
  await page.getByRole('gridcell',{name:title,exact:true}).click();
  await cards.first().waitFor();
  if(await cards.first().getByRole('img').getAttribute('src')!==secondImage||await cards.nth(1).getByRole('img').getAttribute('src')!==firstImage)throw new Error('Gallery order did not persist');
  results.push('PASS gallery order persists through REST save/reopen');
  await page.screenshot({path:'output/playwright/cms-workflow-audit/gallery-rest.png'});
  return results;
}
