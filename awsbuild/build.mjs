import { build } from "vite"
import { build as bundle } from "esbuild"
import path from "node:path"
await bundle({entryPoints:["awsbuild/server.js"],bundle:true,platform:"node",format:"esm",target:"node24",outfile:"awsbuild/out/server.mjs",alias:{"cloudflare:workers":path.resolve("awsbuild/db.js")},plugins:[{name:"local-auth",setup(b){b.onResolve({filter:/chatgpt-auth$/},()=>({path:path.resolve("awsbuild/admin.js")}))}}]})
await build({configFile:false,root:"awsbuild",publicDir:"../public",build:{outDir:"out/web",emptyOutDir:true,target:"es2022"},oxc:{jsx:{runtime:"automatic"}}})
