const page=await figma.getNodeByIdAsync(state.pages.Screens);await figma.setCurrentPageAsync(page);const updated=[];
for(const f of page.children){const side=f.findOne(n=>n.type==='INSTANCE'&&n.name==='CollectionSidebar');if(side)for(const item of side.children.filter(n=>n.type==='INSTANCE')){for(const t of item.children.filter(n=>n.type==='TEXT')){const current=t.characters;t.fontName={family:'Inter',style:'Regular'};t.characters=current;updated.push(t.id);}}
for(const row of f.findAll(n=>n.type==='INSTANCE'&&n.name==='Default'&&n.parent?.name==='Main region')){const status=row.findOne(n=>n.type==='INSTANCE'&&['Draft','Queued'].includes(n.name));if(status){status.swapComponent(await source('Status/'+status.name+'/Live'));updated.push(status.id);}}
}
return{created,updated};
