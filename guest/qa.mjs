import fs from 'node:fs'
import assert from 'node:assert/strict'
const entries={}
let fail=false
globalThis.window=new EventTarget()
globalThis.fetch=async (p,opts={})=>{
 if(p!='/api/storage') return new Response(fs.readFileSync('web'+p))
 if(!opts.body) return Response.json({entries, history:[],operator:false})
 if(fail) return new Response(null,{status:503})
 const {kind,base,data}=JSON.parse(opts.body)
 assert.equal(base,entries[kind]?.rev||0)
 entries[kind]={rev:base+1,at:Date.now(),data}
 return Response.json({rev:base+1,at:entries[kind].at})
}
const {fetch:f,boot}=await import('./guest-test.mjs')
await boot()
const api=async(k,b)=>(await f('/api/'+k,{body:JSON.stringify(b)})).json()
const dir=await api('market',{action:'market'})
if(dir.rows.length){
const company=dir.rows.find(x=>x.stock==='005930')
const a=await api('connect',{kind:'accounts',year:2025,basis:'CFS',code:company.code})
assert(a.rows.some(x=>x[0]==='매출액'))
}
await api('models',{data:{name:'QA'}})
assert.equal((await api('models'))[0].data.name,'QA')
await api('workspace',{state:{tab:3},base:0})
assert.equal((await api('workspace'))[0].state.tab,3)
await boot()
assert.equal((await api('workspace'))[0].state.tab,3)
fail=true
await assert.rejects(api('workspace',{state:{tab:4},base:1}))
assert.equal((await api('workspace'))[0].state.tab,3)
console.log('Guest data and storage checks passed')
