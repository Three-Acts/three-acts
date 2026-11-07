async page => {
  const results=[];
  await page.goto('http://localhost:5186/');
  await page.setViewportSize({width:1440,height:1000});
  if(await page.getByRole('textbox',{name:'Email',exact:true}).isVisible()){
    await page.getByRole('textbox',{name:'Email',exact:true}).fill('publish-check@example.test');
    await page.getByRole('textbox',{name:'Password',exact:true}).fill('audit-local');
    await page.getByRole('button',{name:'Log in',exact:true}).click();
  }
  await page.getByRole('gridcell',{name:'Media workflow verification',exact:true}).click();
  await page.getByRole('button',{name:'More publish options',exact:true}).click();
  await page.getByRole('menuitem',{name:'Unpublish',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'Cancel',exact:true}).click();
  const before=await(await page.request.get('http://localhost:5185/api/content/collections/articles/records')).json();
  const record=before.data.records.find(record=>record.values.title==='Media workflow verification');
  if(!record)throw new Error('Cancel unexpectedly removed published media fixture');
  results.push('PASS canceled unpublish keeps public snapshot');
  await page.getByRole('button',{name:'More publish options',exact:true}).click();
  await page.getByRole('menuitem',{name:'Unpublish',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'Unpublish',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=status]')].some(el=>el.textContent==='Saved'));
  const after=await(await page.request.get('http://localhost:5185/api/content/collections/articles/records')).json();
  if(after.data.records.some(item=>item.id===record.id))throw new Error('Unpublish still exposes public snapshot');
  results.push('PASS confirmed unpublish removes real public API record');
  return {results,unpublishedSlug:record.values.slug};
}
