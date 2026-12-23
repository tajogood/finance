import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}
const files=new Map()
for(const name of fs.readdirSync('web',{recursive:true})){
 const file='web/'+name,stat=fs.lstatSync(file)
 if(stat.isFile()&&mime[path.extname(file)])files.set('/'+name,{file,size:stat.size})
}
files.set('/',files.get('/index.html'))
const server=http.createServer((req,res)=>{
 const stop=n=>{res.writeHead(n);res.end()}
 if(!['GET','HEAD'].includes(req.method))return stop(405)
 const target=files.get(req.url.split('?')[0])
 if(!target)return stop(404)
 const {file,size}=target
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]+'; charset=utf-8','Content-Length':size,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",'Cache-Control':file.startsWith('web/assets/')?'public,max-age=86400':'no-cache'})
 if(req.method==='HEAD')return res.end()
 const stream=fs.createReadStream(file)
 res.on('close',()=>stream.destroy())
 stream.on('error',()=>res.destroy()).pipe(res)
})
server.maxConnections=256
server.listen(80,'0.0.0.0')
