// Recreate transient browser binaries for this run; never depend on persisted executables.
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {brotliDecompressSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
const runtime=mkdtempSync(join(tmpdir(),'jarvis-browser-'));
try{
 const bin=new URL('../node_modules/@sparticuz/chromium/bin/',import.meta.url);
 for(const name of ['chromium','swiftshader.tar','fonts.tar']){
  writeFileSync(join(runtime,name),brotliDecompressSync(readFileSync(new URL(name+'.br',bin))),{mode:0o700});
  if(name.endsWith('.tar')){const unpack=spawnSync('tar',['xf',join(runtime,name),'-C',runtime,'--no-same-owner']);if(unpack.status!==0)throw Error('Browser runtime extraction failed: '+unpack.stderr);}
 }
 const result=spawnSync('npx',['playwright','test',...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,JARVIS_CHROMIUM_PATH:join(runtime,'chromium'),FONTCONFIG_PATH:join(runtime,'fonts')}});
 process.exitCode=result.status??1;
}finally{rmSync(runtime,{recursive:true,force:true});}
