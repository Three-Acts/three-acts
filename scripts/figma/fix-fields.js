const page=await figma.getNodeByIdAsync(state.pages['Components — Fields']);await figma.setCurrentPageAsync(page);
const base=await figma.variables.getVariableCollectionByIdAsync(state.collections.Base.id),lc=await figma.variables.getVariableCollectionByIdAsync(state.collections.Layout.id);
let num=figma.variables.createVariable('number/88',base,'FLOAT');num.scopes=['WIDTH_HEIGHT'];num.setValueForMode(base.modes[0].modeId,88);state.variables['Base/number/88']=num.id;V[num.id]=num;
let size=figma.variables.createVariable('textarea/min-height',lc,'FLOAT');size.scopes=['WIDTH_HEIGHT'];size.setValueForMode(lc.modes[0].modeId,{type:'VARIABLE_ALIAS',id:num.id});state.variables['Layout/textarea/min-height']=size.id;V[size.id]=size;
const ta=await source('Textarea');bind(ta.children[0],'minHeight','Layout/textarea/min-height');
const card=await source('ObjectCard');const header=card.children[0];stroke(header,'line');header.strokeTopWeight=0;header.strokeLeftWeight=0;header.strokeRightWeight=0;header.strokeBottomWeight=1;
const children=card.children.slice(1);for(const node of children)node.remove();
for(const [label,val,name]of [['Result label *','Faster content updates','Input/Default'],['Change (%) *','32','NumberInput'],['Context','Median time to update a campaign page after handover.','Textarea'],['Verified','','Switch/On']]){
 const group=auto('Field / '+label,'VERTICAL',card);fillWidth(group);bind(group,'itemSpacing','Layout/button/gap');group.paddingBottom=label==='Verified'?0:16;await text(label,group,'Label','muted');await use(name,group,val||null,name!=='Switch/On');
}
const image=await source('ImageCard'),preview=image.children[0];preview.resize(185.6,116);preview.lockAspectRatio();preview.layoutSizingHorizontal='HUG';preview.layoutSizingVertical='FILL';
return {variables:state.variables,updated:[ta.id,card.id,image.id],imagePreview:{width:preview.width,height:preview.height,h:preview.layoutSizingHorizontal,v:preview.layoutSizingVertical,aspect:preview.targetAspectRatio}};
