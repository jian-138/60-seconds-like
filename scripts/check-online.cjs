const {chromium}=require("playwright"),assert=require("node:assert/strict")
;(async()=>{
const b=await chromium.launch({channel:"chrome"})
const p=await b.newPage({viewport:{width:1366,height:768},deviceScaleFactor:.75})
p.setDefaultTimeout(3500)
const key="test-only-no-network"
const errors=[]
p.on("pageerror",e=>errors.push(e.message))
p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,120))})
const click=name=>p.getByRole("button",{name,exact:true}).last().click()
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("60s-online-flash-v1")))
const setup={items:Array.from("甲乙丙丁戊己庚辛壬癸子丑",(v,i)=>({name:"胶带"+v,use:"修补",consume:i%2===0})),pet:{name:"深海鸡",description:"一只跑得飞快的鸡"},stories:Array.from("春夏秋冬",v=>({name:v+"之卷",theme:"高考"+v,final:"毕业了。"}))}
let requests=0, malformed=0
await p.route("https://**/*",async route=>{
 const r=route.request()
 assert.equal(r.url(),"https://api.deepseek.com/chat/completions")
 const body=r.postDataJSON(),user=JSON.parse(body.messages[1].content)
 assert(!r.postData().includes(key))
 requests++
 if(requests===2)return route.fulfill({status:429,body:"busy"})
 const intent=user.intent
 let reply=user.proposal?{passed:true,result:"成功修补。",effect:"relief",used:[]}:intent?{title:"第"+user.day+"次点名",description:"教室里需要做出选择",choices:Array.from({length:intent.targets.length||({NONE:1,SELECT:3,YES_NO:2})[intent.kind]},(_,i)=>({label:"选项"+i,result:"得到补给。",effect:"food"}))}:setup
 if(intent && !user.proposal && user.day>=3){reply.title=user.recent.at(-1)[0];reply.description="新的值日通知，第"+user.day+"天。";reply.choices=[[],Array(9).fill(null),null,{slot_2:{label:"处理",result:"完成",effect:"neutral"}},undefined][malformed++]}
 return route.fulfill({json:{choices:[{message:{content:JSON.stringify(reply)}}]}})
})
try{
 await p.goto(require("url").pathToFileURL(require("path").resolve("60s.html")).href)
 await click("开始游戏");await click("连接设置")
 await p.locator("input").fill(key);await click("保存并重试")
 await click("进入物资分配");await click("马建国饮水")

 await click("确认分配");await click("是");await click("继续");await click("进入下一天")
 let g=await state()
 assert.equal(g.day,2)
 g.intent={category:"DANGER",kind:"RESOURCE_PICK",targets:[]}
 await p.evaluate(g=>localStorage.setItem("60s-online-flash-v1",JSON.stringify(g)),g)
 await p.reload()
 await click("读取存档");await click("进入物资分配");await click("确认分配")
 await click("是");await p.locator(".picks button").last().click();await p.locator(".chips button").last().click();await click("确认出发")
 await click("连接设置");await p.locator("input").fill(key);await click("保存并重试")
 await click("重试")
 await p.locator('textarea').fill("用胶带修补漏水处")

 await click("提交方案");await p.getByText("成功修补。",{exact:true}).waitFor()
 await p.reload();await click("读取存档");await click("进入下一天")
 g=await state()
 assert.equal(g.day,3);assert.equal(g.history.length,2)
 assert(!JSON.stringify(g).includes(key))
 assert.equal(g.expedition.itemIds.length,1)

 await click("返回封面")
 await click("连接设置")
 await p.locator("input").fill(key);await click("本页使用")
 await click("读取存档")
 const base=requests
 for(let day=3;day<=7;day++){
   if(await p.getByRole("heading",{name:"归来报告"}).count())await click("继续")
   await click("进入物资分配");await click("确认分配")
   await click((await state()).expedition?"跳过探索":"否")
   await p.getByRole("heading",{name:"当日事件"}).waitFor()
   await p.locator(".page .picks button:enabled,.page > button.ink").first().click()
   await click("进入下一天")
   const n=await state()
   assert.equal(n.day,day+1)
   assert.equal(n.history.length,day)
   assert.equal(requests-base,day-2)
   assert.notEqual(n.history.at(-1).title,n.history.at(-2).title)
 }
 assert.equal(malformed,5)
 console.log("PASS: five consecutive duplicate titles + invalid/missing choices. Day 8, 5 requests, 0 retries.")
 assert.deepEqual(errors,[])
 console.log("PASS: bootstrap, allocation, trip, retry, free text, reload result, advance once. requests",requests)
}catch(e){console.log(errors,e.message.slice(0,450),(await p.locator("body").innerText()).slice(-470));process.exitCode=1}finally{await b.close()}
})()
