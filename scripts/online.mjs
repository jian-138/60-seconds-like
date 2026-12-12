import {build} from 'vite'
import {resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
const inline={
  name:'single-html',enforce:'pre',
  transform(code,id){
    if(id.endsWith('/artLibrary.ts'))return code.replace(/buildArtAssetUrl\(("[^")]+".*?\.png")\)/g,(_,args)=>{
      const data=readFileSync(resolve('public/art',...JSON.parse('['+args+']'))).toString('base64')
      return JSON.stringify('data:image/png;base64,'+data)
    })
    if(id.endsWith('/useGameStore.ts'))return code.replace('MIN_LOADING_MS = 800','MIN_LOADING_MS = 120')
  }
}
const result=await build({configFile:false,publicDir:false,envFile:false,plugins:[inline],
  resolve:{alias:{'@/pages/Home':resolve('src/pages/Online.tsx'),'@':resolve('src')}},
  esbuild:{jsx:'automatic'},build:{assetsInlineLimit:5000000,write:false,modulePreload:false,cssCodeSplit:false,
    rollupOptions:{input:'src/main.tsx',output:{format:'iife',inlineDynamicImports:true}}}})
const js=result.output.find(x=>x.type==='chunk').code
const css=result.output.find(x=>x.fileName.endsWith('.css')).source
if(/黑板在流泪|import\(|\.png["']|设置（开发中）/i.test(js))throw Error('Check references: '+js.match(/.{0,35}(黑板在流泪|import\(|\.png["']|设置（开发中）).{0,35}/i)?.[0])
const title=readFileSync('index.html','utf8').match(/<title>.*?<\/title>/)[0]
writeFileSync('60s.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; connect-src https://api.deepseek.com; img-src data:; font-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">'+title+'<!--'+readFileSync('src/assets/brush-LICENSE.txt','utf8').replaceAll('--','—')+'--><style>'+css+'</style><body><div id="root"></div><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>')
