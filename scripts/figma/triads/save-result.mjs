// Persist native MCP proof via stdin, avoiding command-line limits/base64 output.
import fs from 'node:fs';
import path from 'node:path';
const destination=process.argv[2];
if(!destination)throw new Error('Pass an absolute response JSON path');
let input='';
if(process.stdin.isTTY)process.stdin.setRawMode(true); // no terminal echo/canonical limits
process.stdin.setEncoding('utf8');
process.stdin.on('data',chunk=>{
 input+=chunk;
 const end=input.indexOf('\n');
 if(end<0)return;
 const payload=JSON.parse(input.slice(0,end));
 fs.mkdirSync(path.dirname(destination),{recursive:true});
 fs.writeFileSync(destination,JSON.stringify(payload,null,2)+'\n',{mode:0o600});
 const result=payload.result??payload;
 const images=[];let index=0;
 const imagePath=(data,mime)=>{
  const ext=mime==='image/jpeg'?'jpg':mime==='image/webp'?'webp':'png';
  const image=destination.replace(/\.json$/,'')+'-'+index+++'.'+ext;
  fs.writeFileSync(image,Buffer.from(data,'base64'),{mode:0o600});images.push(image);return image;
 };
 const preview=[];
 for(const block of result.content??[]){
  if(block.type==='image')imagePath(block.data,block.mimeType);
  else if(block.type==='text'){
   const text=block.text.replace(/(?:iVBORw0KGgo|\/9j\/|UklGR)[A-Za-z0-9+/=]{100,}/g,data=>'[native image: '+imagePath(data,data.startsWith('/9j/')?'image/jpeg':data.startsWith('UklGR')?'image/webp':'image/png')+']');
   preview.push(text.length>14000?text.slice(0,14000)+' [preview truncated; full response retained]':text);
  }
 }
 process.stdout.write(JSON.stringify({responseFile:destination,isError:result.isError??false,images,preview})+'\n',()=>process.exit(0));
});
process.stdin.on('end',()=>{if(!input){console.error('Open stdin required: invoke exec_command with tty:true');process.exitCode=1;}});
