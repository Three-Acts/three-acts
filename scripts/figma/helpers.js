const state=STATE;
const V=Object.fromEntries((await figma.variables.getLocalVariablesAsync()).map(v=>[v.id,v]));
const token=name=>V[state.variables[name]];
const color=(name)=>figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',token(`Theme/color/${name}`));
for(const font of [{family:'Inter',style:'Regular'},{family:'Inter',style:'Medium'},{family:'Inter',style:'Semi Bold'},{family:'Inter',style:'Bold'},{family:'JetBrains Mono',style:'Regular'},{family:'Fraunces',style:'SemiBold'}])await figma.loadFontAsync(font);
const created=[];
function remember(n){created.push(n.id);return n;}
function bind(n,field,name){n.setBoundVariable(field,token(name));}
function fill(n,role){n.fills=[color(role)];}
function stroke(n,role='line-strong'){n.strokes=[color(role)];bind(n,'strokeWeight','Layout/border/default');}
function pad(n,s='sm'){for(const key of ['paddingTop','paddingBottom','paddingLeft','paddingRight'])bind(n,key,`Spacing/${s}`);}
function auto(name,dir='VERTICAL',parent=null){const n=remember(figma.createFrame());n.name=name;n.layoutMode=dir;n.fills=[];n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='AUTO';bind(n,'itemSpacing','Spacing/sm');if(parent)parent.appendChild(n);return n;}
function fillWidth(n){n.layoutSizingHorizontal='FILL';return n;}
function fixedH(n,name){bind(n,'height',`Layout/${name}`);n.layoutSizingVertical='FIXED';}
async function text(str,parent,style='UI',role='text',expand=false){const n=remember(figma.createText());n.name=str.slice(0,60);await n.setTextStyleIdAsync(state.styles[style]);n.characters=str;n.textAutoResize='WIDTH_AND_HEIGHT';n.fills=[color(role)];parent.appendChild(n);const size=style==='Title'?15:style==='Heading'?13:style==='Micro'?10:style==='Display'?26:11.5;const line=style==='Field'||style==='Mono'?18:style==='Title'||style==='Heading'?20:style==='Micro'?14:style==='Display'?30:16;bind(n,'fontSize',`Base/typography/size/${String(size).replace('.','_')}`);bind(n,'lineHeight',`Base/typography/line-height/${line}`);bind(n,'fontFamily',`Base/typography/family/${style==='Mono'?'mono':style==='Display'?'display':'sans'}`);bind(n,'fontWeight',`Base/typography/weight/${style==='Label'?500:['Title','Heading','Display'].includes(style)?600:400}`);if(expand){n.layoutSizingHorizontal='FILL';n.textAutoResize='HEIGHT';}return n;}
function component(name,parent,dir='HORIZONTAL',path=''){const n=remember(figma.createComponent());n.name=name;n.layoutMode=dir;n.fills=[];n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='AUTO';bind(n,'itemSpacing','Spacing/xs');parent.appendChild(n);n.description=path;return n;}
function instance(c,parent,expand=false){const n=remember(c.createInstance());parent.appendChild(n);if(expand)n.layoutSizingHorizontal='FILL';return n;}
async function labelProperty(c,label,name='Label'){const p=c.addComponentProperty(name,'TEXT',label.characters);label.componentPropertyReferences={characters:p};}
async function section(title,description,page,x=0,y=0){const f=auto(title,'VERTICAL',page);f.resize(480,100);f.counterAxisSizingMode='FIXED';f.x=x;f.y=y;pad(f,'xl');fill(f,'bg');f.setExplicitVariableModeForCollection(state.collections.Theme.id,state.collections.Theme.modes.find(m=>m.name==='Dark').modeId);await text(title,f,'Title');await text(description,f,'UI','muted',true);return f;}
async function icon(name,parent,size=13,role='muted'){
 const svg=ICONS[name];if(!svg)throw Error(`Missing icon ${name}`);
 const n=remember(figma.createNodeFromSvg(svg));n.name=`Icon/${name}`;n.resize(size,size);parent.appendChild(n);
 for(const child of n.findAllWithCriteria({types:['VECTOR']})){if(child.strokes.length){child.strokes=[color(role)];child.strokeWeight=size/12;}if(child.fills.length)child.fills=[color(role)];}return n;
}
function borderRadius(n,size='default'){bind(n,'cornerRadius',`Layout/radius/${size}`);}
function variantSet(name,variants,parent,desc){const set=remember(figma.combineAsVariants(variants,parent));set.name=name;set.layoutMode='VERTICAL';set.primaryAxisSizingMode='AUTO';set.counterAxisSizingMode='FIXED';set.layoutSizingHorizontal='FILL';bind(set,'itemSpacing','Spacing/sm');pad(set,'sm');set.fills=[];set.strokes=[];set.description=desc;return set;}
async function source(name){const id=state.components[name];if(!id)throw Error(`Missing component ${name}`);const node=await figma.getNodeByIdAsync(id);if(!node)throw Error('Missing live node '+name+' '+id);return node;}
function value(n,value){const key=Object.keys(n.componentProperties).find(k=>k.startsWith('Label#'));if(key)n.setProperties({[key]:value});return n;}
async function use(name,parent,label=null,expand=false){const n=instance(await source(name),parent,expand);if(label!==null)value(n,label);return n;}
