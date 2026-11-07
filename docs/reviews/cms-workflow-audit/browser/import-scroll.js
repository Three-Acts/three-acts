async (page) => {
  await page.getByRole('button',{name:'Import',exact:true}).click();
  await page.getByLabel('Choose CSV file', {exact:true}).setInputFiles({
    name:'modal-overflow-audit.csv', mimeType:'text/csv',
    buffer:Buffer.from('title,slug,excerpt,body,author,category,tags,publishedAt,readingTime,featured,seoTitle,seoDescription\nModal audit,modal-audit,Excerpt,Body,sarah-lindqvist,guides,audit,2026-11-06T12:00:00Z,3,false,Modal audit,Description')
  });
  const preview=page.getByRole('heading',{name:'Preview · first 1 of 1 rows',exact:true});
  await preview.waitFor();
  await preview.scrollIntoViewIfNeeded();
  const geometry=await page.getByRole('dialog').evaluate(el=>{
    const body=el.children[1]; const viewport=body.children[0];const footer=el.children[2];
    return {bodyHeight:body.clientHeight,viewportHeight:viewport.clientHeight,contentHeight:viewport.scrollHeight,scrollTop:viewport.scrollTop,footerTop:footer.getBoundingClientRect().top,viewportBottom:viewport.getBoundingClientRect().bottom};
  });
  if(geometry.contentHeight<=geometry.viewportHeight||geometry.scrollTop<=0||geometry.viewportBottom>geometry.footerTop) throw new Error(JSON.stringify(geometry));
  await page.screenshot({path:'output/playwright/cms-workflow-audit/import-modal-scroll.png'});
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  return {result:'PASS: long import scrolls and footer clickable',geometry};
}
