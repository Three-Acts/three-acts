const page=await figma.getNodeByIdAsync(state.pages['Components — Core']);await figma.setCurrentPageAsync(page);
const base=await figma.variables.getVariableCollectionByIdAsync(state.collections.Base.id),lc=await figma.variables.getVariableCollectionByIdAsync(state.collections.Layout.id);
for(const num of [6,10]){let v=token(`Base/number/${num}`);if(!v){v=figma.variables.createVariable(`number/${num}`,base,'FLOAT');v.setValueForMode(base.modes[0].modeId,num);v.scopes=['GAP','WIDTH_HEIGHT'];state.variables[`Base/number/${num}`]=v.id;V[v.id]=v;}}
for(const [name,num]of Object.entries({'button/gap':6,'button/small/padding-x':8,'button/medium/padding-x':10,'checkbox/size':16,'switch/thumb':12})){
 let v=token(`Layout/${name}`);if(!v){v=figma.variables.createVariable(name,lc,'FLOAT');state.variables[`Layout/${name}`]=v.id;V[v.id]=v;}v.scopes=['WIDTH_HEIGHT','GAP'];v.setValueForMode(lc.modes[0].modeId,{type:'VARIABLE_ALIAS',id:state.variables[`Base/number/${num}`]});v.setVariableCodeSyntax('WEB',`var(--layout-${name.replaceAll('/','-')})`);
}
let effects=(await figma.getLocalEffectStylesAsync()).find(s=>s.name==='CMS/Control');if(!effects){effects=figma.createEffectStyle();effects.name='CMS/Control';effects.effects=[{type:'INNER_SHADOW',color:{r:1,g:1,b:1,a:.1},offset:{x:0,y:.5},radius:.5,spread:0,visible:true,blendMode:'NORMAL'},{type:'DROP_SHADOW',color:{r:0,g:0,b:0,a:.8},offset:{x:0,y:.5},radius:1,spread:0,visible:true,blendMode:'NORMAL'}];}
for(const c of page.findAllWithCriteria({types:['COMPONENT']})){
 const set=c.parent.name;
 if(set.startsWith('Button/')){
 const tone=c.name.match(/Tone=(\w+)/)[1],mode=c.name.match(/State=(\w+)/)[1];const t=c.children.find(n=>n.type==='TEXT');await t.setTextStyleIdAsync(state.styles.Label);bind(t,'fontWeight','Base/typography/weight/500');bind(c,'itemSpacing','Layout/button/gap');for(const key of ['paddingLeft','paddingRight'])bind(c,key,`Layout/button/${set.endsWith('Small')?'small':'medium'}/padding-x`);
 if(tone==='Normal'&&(mode==='Default'||mode==='Focus'||mode==='Loading'))fill(c,'surface');if(mode==='Disabled'){c.opacity=1;if(tone!=='Ghost')fill(c,'surface');t.fills=[color('subtle')];}else if(tone!=='Ghost')await c.setEffectStyleIdAsync(effects.id);
 }
 if(set==='Checkbox'){const track=c.children[0];track.resize(16,16);bind(track,'width','Layout/checkbox/size');bind(track,'height','Layout/checkbox/size');}
 if(set==='Switch'){const track=c.children[0],thumb=track.children[0];thumb.resize(12,12);bind(thumb,'width','Layout/switch/thumb');bind(thumb,'height','Layout/switch/thumb');track.paddingLeft=3;track.paddingRight=3;bind(track,'width','Layout/switch/width');bind(track,'height','Layout/switch/height');if(c.name.includes('Checked=false'))fill(track,'track');}
}
return {variables:state.variables,effectStyle:effects.id,updated:page.findAllWithCriteria({types:['COMPONENT']}).map(n=>n.id)};
