import {build} from 'esbuild';
import {readFile,mkdir,rm,writeFile,copyFile} from 'node:fs/promises';
import {join,relative,resolve} from 'node:path';
import {readdirSync} from 'node:fs';

const root=resolve(import.meta.dirname,'..');
const publicDir=join(root,'public');
const dist=join(root,'dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(dir,entry.name)):[join(dir,entry.name)]);
await build({stdin:{contents:"export {createClient} from '@supabase/supabase-js'",resolveDir:root},outfile:join(publicDir,'vendor/supabase.js'),bundle:true,format:'esm',minify:true,legalComments:'eof'});
const assets={};
for(const file of walk(publicDir)){
  const path='/'+relative(publicDir,file).replaceAll('\\','/');
  const ext=file.slice(file.lastIndexOf('.')).toLowerCase();
  assets[path]={type:types[ext]||'application/octet-stream',body:(await readFile(file)).toString('base64')};
}
await rm(dist,{recursive:true,force:true});
await mkdir(join(dist,'server'),{recursive:true});
await mkdir(join(dist,'.openai'),{recursive:true});
const bundled=await build({entryPoints:[join(root,'server','worker.js')],bundle:true,format:'esm',platform:'browser',write:false});
const worker=bundled.outputFiles[0].text;
await writeFile(join(dist,'server','index.js'),`const ASSETS=${JSON.stringify(assets)};\n${worker}`);
await copyFile(join(root,'server','prompt.js'),join(dist,'server','prompt.js'));
const hosting=JSON.parse(await readFile(join(root,'.openai','hosting.json'),'utf8'));
delete hosting.static;
await writeFile(join(dist,'.openai','hosting.json'),JSON.stringify(hosting,null,2)+'\n');
console.log(`Built ${Object.keys(assets).length} assets into Cloudflare Worker output.`);
