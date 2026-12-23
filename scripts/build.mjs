import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
const run=(cmd,...args)=>execFileSync(cmd,args,{stdio:'inherit'})
if(!fs.existsSync("app/krx.json"))fs.writeFileSync("app/krx.json","{}")
for(const y of [2023,2024,2025])for(const b of ['CFS','OFS']){
 const file='public/'+y+b+'.json'
 if(!fs.existsSync(file))fs.writeFileSync(file,'{}')
}
fs.mkdirSync("awsbuild/out",{recursive:true})
fs.copyFileSync("awsbuild/schema.sql","awsbuild/out/schema.sql")
fs.rmSync("guest/runtime",{recursive:true,force:true})
fs.cpSync("app","guest/runtime",{recursive:true})
fs.cpSync("guest/overrides","guest/runtime",{recursive:true})
run(process.execPath,'awsbuild/build.mjs')
run(process.execPath,'guest/build.mjs')
await build({entryPoints:['guest/runtime/guest.js'],platform:'node',bundle:true,format:'esm',outfile:'guest/guest-test.mjs'})
run('tar','-czf','deploy/larix.tar.gz','-C','awsbuild/out','server.mjs','schema.sql','web')
run('tar','-czf','deploy/public.tar.gz','-C','guest','public.mjs','web')
