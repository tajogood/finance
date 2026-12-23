import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import * as models from '../app/api/models/route'
import * as workspace from '../app/api/workspace/route'
import * as teams from '../app/api/teams/route'
import * as market from '../app/api/market/route'
import * as connect from '../app/api/connect/route'
import * as dart from '../app/api/dart-status/route'
const routes=new Map(Object.entries({models,workspace,teams,market,connect,'dart-status':dart}))
const socket='finance.sock'
const host="127.0.0.1:18761"
const base='http://'+host
process.umask(0o077)
if(fs.existsSync(socket)&&fs.lstatSync(socket).isSocket())fs.unlinkSync(socket)
http.createServer(async(req,res)=>{
 const reject=(n)=>{res.writeHead(n);res.end('{}')}
 try{
 if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==base||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return reject(403)
 const url=new URL(req.url,base)
 if(url.origin!==base)return reject(403)
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 if(url.pathname.startsWith('/api/')){
  const handler=routes.get(url.pathname.slice(5))?.[req.method]
  if(!handler||!['GET','POST'].includes(req.method))return reject(404)
  if(req.method==='POST'&&req.headers['x-larix']!=='1')return reject(403)
  const parts=[];let size=0
  for await(const chunk of req){size+=chunk.length;if(size>2000000)return reject(413);parts.push(chunk)}
  const r=await handler(new Request(url,{method:req.method,headers:req.headers,body:req.method==='POST'?Buffer.concat(parts):undefined}))
  res.writeHead(r.status,Object.fromEntries(r.headers))
  res.end(Buffer.from(await r.arrayBuffer()));return
 }
 if(req.method!=='GET')return reject(405)
 const file=['/','/signin-with-chatgpt'].includes(url.pathname)?'/index.html':url.pathname
 if(!/^\/[a-zA-Z0-9_./-]+$/.test(file)||file.includes('..')||!fs.statSync('app/web'+file,{throwIfNoEntry:false})?.isFile())return reject(404)
 const type={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[path.extname(file)]||'application/octet-stream'
 res.setHeader('Content-Type',type+'; charset=utf-8')
 fs.createReadStream('app/web'+file).on('error',()=>res.destroy()).pipe(res)
 }catch(e){console.error(e.name,e.code);if(!res.headersSent)reject(500);else res.destroy()}
}).listen(socket)
