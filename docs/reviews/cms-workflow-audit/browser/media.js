async page => {
  const results=[];
  const check=(ok,message)=>{if(!ok)throw new Error(message);results.push(`PASS ${message}`);};
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://localhost:5186/');
  if(await page.getByRole('textbox',{name:'Email',exact:true}).isVisible()){
    await page.getByRole('textbox',{name:'Email',exact:true}).fill('media@example.test');
    await page.getByRole('textbox',{name:'Password',exact:true}).fill('audit-local');
    await page.getByRole('button',{name:'Log in',exact:true}).click();
  }
  await page.getByRole('button',{name:'New Article',exact:true}).click();
  await page.getByRole('textbox',{name:'Title',exact:true}).fill('Media workflow verification');
  await page.getByRole('textbox',{name:'Slug',exact:true}).fill(`media-verification-${Date.now()}`);
  await page.getByRole('textbox',{name:'Excerpt',exact:true}).fill('A saved cover image and meaningful alternative text.');
  await page.getByRole('textbox',{name:'Body',exact:true}).fill('## Brewing journal\n\nOne cover image, persisted through the REST API.');
  await page.getByRole('button',{name:'Queue to publish',exact:true}).click();
  await page.getByRole('alert').filter({hasText:'Cover image is required'}).waitFor();
  check(await page.getByRole('textbox',{name:'Title',exact:true}).inputValue()==='Media workflow verification','failed queue retains all entered content and identifies required cover');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#245e42"/><circle cx="160" cy="90" r="45" fill="#f1c76b"/></svg>';
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({name:'editorial-cover.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});
  await page.getByRole('textbox',{name:'Cover image',exact:true}).waitFor();
  await page.getByRole('textbox',{name:'Cover image',exact:true}).fill('Golden coffee cup on a green background');
  await page.getByRole('combobox',{name:'Author',exact:true}).click();
  await page.getByRole('option').filter({hasText:'Maya Rosenberg'}).click();
  await page.getByRole('textbox',{name:'Published at',exact:true}).fill('2026-11-06T09:00');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=status]')].some(el=>el.textContent==='Saved'));
  await page.getByRole('button',{name:'Back to table',exact:true}).click();
  await page.getByRole('gridcell',{name:'Media workflow verification',exact:true}).click();
  check(await page.getByRole('textbox',{name:'Cover image',exact:true}).inputValue()==='Golden coffee cup on a green background','uploaded image alt text persists through save/reopen');
  const cover=page.getByRole('img',{name:'Golden coffee cup on a green background',exact:true});
  await cover.waitFor();
  check(await cover.evaluate(img=>img.complete&&img.naturalWidth===320&&img.naturalHeight===180),'persisted uploaded image loads with correct dimensions');
  await page.getByRole('button',{name:'Queue to publish',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=status]')].some(el=>el.textContent==='Saved'));
  check(await page.getByText('Queued to publish',{exact:true}).count()>0,'complete article queues with typed image and author');
  await page.screenshot({path:'output/playwright/cms-workflow-audit/media-rest.png'});
  return results;
}
