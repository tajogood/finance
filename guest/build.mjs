import {build} from 'vite'
import fs from 'node:fs'
const stocks=JSON.parse(fs.readFileSync('app/krx.json'))
const dir=new Map()
for(const y of [2025,2024,2023])for(const b of ['CFS','OFS']){
 for(const [code,[stock]] of Object.entries(JSON.parse(fs.readFileSync('public/'+y+b+'.json')))){
 if(!dir.has(code)&&stocks[stock])dir.set(code,{code,stock,name:stocks[stock][0],industry:stocks[stock][2]||'기타'})
 }}
await build({configFile:false,root:'guest',publicDir:'../public',build:{outDir:'web',target:'es2022'},oxc:{jsx:{runtime:'automatic'}}})
fs.writeFileSync('guest/web/companies.json',JSON.stringify([...dir.values()]))
console.log(dir.size)
