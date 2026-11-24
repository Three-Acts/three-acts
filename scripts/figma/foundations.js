const manifest = MANIFEST;
// Adapted from the library skill's createVariableCollection helper.
function collection(name, modes) {
  let c = collections.find(c=>c.name===name);
  if(!c){c=figma.variables.createVariableCollection(name);c.renameMode(c.modes[0].modeId,modes[0]);for(const mode of modes.slice(1))c.addMode(mode);}
  return c;
}
const collections=await figma.variables.getLocalVariableCollectionsAsync();
const base=collection('Base',['Value']),theme=collection('Theme',['Dark','Light']),layout=collection('Layout',['Value']),spacing=collection('Spacing',['Value']);
const existing=await figma.variables.getLocalVariablesAsync();const variables={};
const rgb=h=>({r:parseInt(h.slice(1,3),16)/255,g:parseInt(h.slice(3,5),16)/255,b:parseInt(h.slice(5,7),16)/255,a:1});
function variable(c,name,type,values,scopes,description=''){
 const v=existing.find(v=>v.variableCollectionId===c.id&&v.name===name)||figma.variables.createVariable(name,c,type);
 v.scopes=scopes;v.description=description;v.setVariableCodeSyntax('WEB',`var(--${c.name.toLowerCase()}-${name.replaceAll('/','-')})`);
 for(const [mode,value]of Object.entries(values))v.setValueForMode(c.modes.find(m=>m.name===mode).modeId,value);
 variables[`${c.name}/${name}`]=v.id;return v;
}
const alias=id=>({type:'VARIABLE_ALIAS',id});
for(const [name,hex]of Object.entries(manifest.baseColors))variable(base,name,'COLOR',{Value:rgb(hex)},['FRAME_FILL','SHAPE_FILL','TEXT_FILL','STROKE_COLOR']);
for(const n of manifest.numbers)variable(base,`number/${n}`,'FLOAT',{Value:n},['WIDTH_HEIGHT','GAP','CORNER_RADIUS','STROKE_FLOAT'],n<4?'Optical/border exception; spacing generally uses the 4px scale.':'4px base scale; larger sizes step by 8/16.');
for(const [name,val]of Object.entries({sans:'Inter',mono:'JetBrains Mono',display:'Fraunces'}))variable(base,`typography/family/${name}`,'STRING',{Value:val},['FONT_FAMILY']);
for(const n of [10,11.5,13,14,15,18,26])variable(base,`typography/size/${String(n).replace(".", "_")}`,'FLOAT',{Value:n},['FONT_SIZE']);
for(const n of [14,16,18,20,22,24,30])variable(base,`typography/line-height/${n}`,'FLOAT',{Value:n},['LINE_HEIGHT']);
for(const n of [400,500,600,700])variable(base,`typography/weight/${n}`,'FLOAT',{Value:n},['FONT_WEIGHT']);
for(const k of Object.keys(manifest.dark)){
 const v=variable(theme,`color/${k}`,'COLOR',{Dark:alias(variables[`Base/${manifest.dark[k]}`]),Light:alias(variables[`Base/${manifest.light[k]}`])},['FRAME_FILL','SHAPE_FILL','TEXT_FILL','STROKE_COLOR'],`--color-cms-${k}. Dark matches theme.css; Light is the Figma theme proposal.`);
 v.setVariableCodeSyntax('WEB',`var(--color-cms-${k})`);
}
for(const [k,n]of Object.entries(manifest.layout))variable(layout,k,'FLOAT',{Value:alias(variables[`Base/number/${n}`])},k.startsWith('radius')?['CORNER_RADIUS']:k.startsWith('border')?['STROKE_FLOAT']:['WIDTH_HEIGHT','GAP'],`Code-backed CMS dimension. Widths of controls and rows fill their parent; these heights do not impose a fixed width.`);
for(const[k,n]of Object.entries(manifest.spacing))variable(spacing,k,'FLOAT',{Value:alias(variables[`Base/number/${n}`])},['GAP','WIDTH_HEIGHT'],'Generic spacing alias. Use Layout for role-specific sizing.');
const pages={};for(const name of ['Start here','Foundations','Components — Core','Components — Fields','Components — Layout','Components — Overlays','Screens']){
 let p=figma.root.children.find(p=>p.name===name);if(!p){if(name==='Start here'&&figma.root.children[0].name==='Page 1'&&figma.root.children[0].children.length===0){p=figma.root.children[0];p.name=name;}else{p=figma.createPage();p.name=name;}}pages[name]=p.id;
}
for(const font of [{family:'Inter',style:'Regular'},{family:'Inter',style:'Medium'},{family:'Inter',style:'Semi Bold'},{family:'Inter',style:'Bold'},{family:'JetBrains Mono',style:'Regular'},{family:'Fraunces',style:'SemiBold'}])await figma.loadFontAsync(font);
const styles={};for(const [name,size,line,style,family]of [['UI',11.5,16,'Regular','Inter'],['Field',11.5,18,'Regular','Inter'],['Label',11.5,16,'Medium','Inter'],['Heading',13,20,'Semi Bold','Inter'],['Title',15,20,'Semi Bold','Inter'],['Micro',10,14,'Regular','Inter'],['Mono',11.5,18,'Regular','JetBrains Mono'],['Display',26,30,'SemiBold','Fraunces']]){
 let s=(await figma.getLocalTextStylesAsync()).find(s=>s.name===`CMS/${name}`)||figma.createTextStyle();s.name=`CMS/${name}`;s.fontName={family,style};s.fontSize=size;s.lineHeight={unit:'PIXELS',value:line};styles[name]=s.id;
}
return {collections:{Base:{id:base.id,modes:base.modes},Theme:{id:theme.id,modes:theme.modes},Layout:{id:layout.id,modes:layout.modes},Spacing:{id:spacing.id,modes:spacing.modes}},variables,pages,styles,counts:{variables:Object.keys(variables).length,styles:Object.keys(styles).length}};
