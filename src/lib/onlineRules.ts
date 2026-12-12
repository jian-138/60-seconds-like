import {z} from "zod"
import {buildInventoryItem,fixedDay1Event} from "@/data/gameData"
import {createInitialGame,getHomeCharacters,applySupplySelection} from "./gameEngine"
import {availableItems,tradeCandidates,tradeItem,rewardUnique,validSupply,stockText} from "./inventoryRules"
import type {GameState,ExpeditionPlan,SupplySelection} from "@/types/game"

const cn=z.string().trim().min(1).max(400).regex(/[\u3400-\u9fff]/)
const short=cn.pipe(z.string().max(22))
const itemTags=["修补","照明","容纳","沟通","防护","清洁","记录","引诱","搬运"] as const
const item=z.object({name:short,use:z.enum(itemTags),consume:z.boolean()})
const story=z.object({name:short,theme:cn,final:cn})
const semantics=z.enum(["food","water","heal","hurt","ill","relief","stress","item","lossFood","lossWater","neutral"])

export const setupSchema=z.object({
 items:z.array(item).length(12),pet:z.object({name:short,description:cn}),stories:z.array(story).length(4)
}).refine(v=>new Set(v.items.map(i=>i.name.normalize("NFKC").replace(/\s/g,""))).size===12
 && !v.items.some(i=>/医疗[包箱]|高考[试卷]|食物|饮水|罐头|饼干|矿泉水|面包|饮用水|饭团|泡面|方便面/.test(i.name))
 && new Set(v.stories.map(i=>i.name)).size===4
 && v.stories.every(i=>/高考|考场|志愿填报|分数线|准考证|监考|模拟考/.test(i.name+i.theme)))
// An AI scene needs a real narrative. Individual choice fields are optional
// suggestions and must never reject an otherwise playable event.
export const eventSchema=z.object({
 title:z.string().catch(""),
 description:z.string().trim().regex(/[\u3400-\u9fff]/).transform(s=>s.slice(0,800)),
 choices:z.unknown().optional()
})

export const rulingSchema=z.object({passed:z.boolean(),result:cn,effect:semantics,used:z.array(z.string().max(24)).max(1)})
export type Setup=z.infer<typeof setupSchema>
type Effect=z.infer<typeof semantics>
type Option={id:string,label:string,result:string,effect:Effect,item?:string,consume?:boolean,cost?:"food"|"water",disabledReason?:string,trade?:boolean,decline?:boolean}
type Category="TRADE"|"DANGER"|"HYGIENE"|"PET"|"CHARACTER"|"ENDING"
type Kind="NONE"|"YES_NO"|"SELECT"|"RESOURCE_PICK"
export type Intent={category:Category,kind:Kind,focus?:string,pet?:string,line?:string,targets:Option[],topic?:string}
type Scene={title:string,description:string,choices:Option[],interactionType:Kind}
export type Run=GameState & {pool:Setup["items"],lines:Array<Setup["stories"][number]&{key:string,score:number}>,intent?:Intent,scene?:Scene,
 result?:{title:string,text:string,changes:string[]},arrival?:string,led?:boolean,deathDay?:number,baseline:string[],draft?:string}
export const pick=<T>(list:T[])=>list[Math.floor(Math.random()*list.length)]
const random=(min:number,max:number)=>min+Math.floor(Math.random()*(max-min+1))
function shuffled<T>(list:T[]){
 const r=list.slice()
 for(let i=r.length-1;i>0;i--){const j=random(0,i);[r[i],r[j]]=[r[j],r[i]]}
 return r
}
function weighted<T>(list:T[],weight:(v:T)=>number){
 let r=Math.random()*list.reduce((n,v)=>n+weight(v),0)
 return list.find(v=>(r-=weight(v))<0)??list[list.length-1]
}
export function newRun(setup:Setup){
 const g=createInitialGame("enabled",[],{name:setup.pet.name,description:setup.pet.description,id:"visitor",adopted:false,progress:0}) as Run
 g.pool=shuffled(setup.items)
 g.lines=setup.stories.map((v,i)=>({...v,key:"story_"+(i+1),score:0}))
 g.lines.push({key:"petTakeover",name:"宠物占领学校",theme:"宠物逐步接管校务",final:"升旗仪式上，校长席摆了两只食盆。你们终于不用再听人类讲话了。",score:0})
 g.baseline=[]
 g.resources.food=random(4,7)*4;g.resources.water=random(4,7)*4
 const n=random(8,12)
 g.inventory.items.push(...g.pool.map(({name},i)=>({...buildInventoryItem(name,{owned:i<n,sourceLabel:i<n?"初始获得":"尚未获得"}),id:"gear_"+i})))
 g.loadoutStatus="ready";g.itemsGenerated=true
 g.report.highlights=["食物 "+stockText(g.resources.food),"饮水 "+stockText(g.resources.water),"获得 "+n+" 件随机物资，点击书包查看。"]
 return g
}
export function weights(g:Run):Record<Category,number>{
 const recent=g.history.slice().reverse().findIndex(h=>h.category==="DANGER")
 const gap=recent<0?g.history.length:recent
 const risk=gap<3?1:gap===3?1.2:gap===4?1.5:2
 return {TRADE:1,HYGIENE:getHomeCharacters(g).some(c=>c.sick>=4)?2:1,DANGER:risk*(g.day<=3?.5:1),PET:1,
 CHARACTER:getHomeCharacters(g).length?(g.day-(g.deathDay??-100)<2?.3:1):0,ENDING:g.day>=11?(g.lines.some(l=>l.score>=4)?2:1):0}
}
const opt=(id:string,label:string,extra:Partial<Option>={}):Option=>({id,label,result:"",effect:"neutral",...extra})
export function drawIntent(g:Run):Intent{
 const weightsNow=weights(g)
 const category=weighted(Object.keys(weightsNow) as Category[],k=>weightsNow[k])
 const kind=pick<Kind>(["NONE","YES_NO","SELECT","RESOURCE_PICK"])
 const intent:Intent={category,kind,targets:[],focus:pick(getHomeCharacters(g))?.id}
 if(category==="PET")intent.pet=pick(g.pets).id
 if(category==="ENDING"||g.day>=3&&((!g.led&&g.day>=10)||Math.random()<.5)){
   intent.line=category==="PET"?"petTakeover":weighted(g.lines,l=>l.score>=4?2:1).key
 }
 return intent
}
export function prepare(g:Run,seed:Intent){
 const d:Intent={...seed,targets:[]}
 if(!getHomeCharacters(g).some(c=>c.id===d.focus))d.focus=pick(getHomeCharacters(g))?.id
 if(!d.focus&&d.category==="CHARACTER")d.category="DANGER"
 if(d.category==="TRADE"){
   const options=shuffled(tradeCandidates(g)).slice(0,3)
   d.kind=d.kind==="YES_NO"?"YES_NO":"SELECT"
   d.targets=options.slice(0,d.kind==="YES_NO"?1:3).map(i=>opt(i.id,"交出"+i.name,{item:i.id,trade:true,consume:true}))
   if(!d.targets.length)d.targets.push(opt("unavailable","交换物资",{disabledReason:"没有可交易物资"}))
   d.targets.push(opt("refuse","谢绝交易",{decline:true}))
 }else if(d.kind==="RESOURCE_PICK"){
   const gear=availableItems(g).map(i=>({i,tag:g.pool.find(x=>x.name===i.name)??{use:i.kind==="medical"?"清洁":"记录",consume:i.kind==="medical"}}))
   const basic=g.resources.food>0||g.resources.water>0
   if(!gear.length||basic&&Math.random()<.5){
     d.targets=(["food","water"] as const).map(k=>opt(k,k==="food"?"食物":"饮水",{cost:k,disabledReason:g.resources[k]?undefined:"库存不足"}))
   }else{
     const themes={HYGIENE:["清洁","防护","容纳"],PET:["引诱","沟通","容纳"],DANGER:["防护","修补","照明","搬运"],CHARACTER:["沟通","记录","照明"],ENDING:["记录","沟通","修补"]}
     const relevant=gear.filter(x=>themes[d.category].includes(x.tag.use))
     const group=relevant.length?relevant:gear
     d.topic=pick(group).tag.use
     d.targets=shuffled(group).filter(x=>x.tag.use===d.topic).slice(0,3).map(({i,tag})=>opt(i.id,i.name,{item:i.id,consume:tag.consume}))
   }
 }
 return d
}
// The same ordered slots are used to request copy and to build the controls.
// Keep ids, quantities, inventory locks and payoffs out of model control.
export function eventSlots(d:Intent){
 const labels={NONE:["继续"],YES_NO:["接受提议","拒绝提议"],SELECT:["立即行动","先观察情况","暂不介入"],RESOURCE_PICK:[]}
 const slots=d.targets.length?d.targets:labels[d.kind].map((name,i)=>opt("action_"+i,name))
 return slots.map((target,i)=>({key:"slot_"+(i+1),target}))
}

const chinese=(v:unknown,limit:number)=>typeof v==="string"&&/[\u3400-\u9fff]/.test(v)?v.trim().slice(0,limit):""
const cleanKey=(v:string)=>v.normalize("NFKC").replace(/[\s，。？！、·：！?！.]/g,"")

function displayTitle(g:Run,title:string,description:string){
 const recent=new Set(g.history.slice(-5).map(h=>cleanKey(h.title)))
 const first=chinese(title,22)
 if(first&&!recent.has(cleanKey(first)))return first
 const lead=description.split(/[。？！；，\n]/).map(x=>chinese(x,16)).find(x=>x.length>=4&&!recent.has(cleanKey(x)))
 if(lead)return lead
 const base=first||"值日记录"
 let next=base+" · 第"+g.day+"天"
 while(recent.has(cleanKey(next)))next+="续"
 return next
}

type Suggestion={id?:unknown,key?:unknown,label?:unknown,result?:unknown,effect?:unknown}
function bindSuggestions(d:Intent,raw:unknown){
 const slots=eventSlots(d)
 const keyed=new Map<string,Suggestion>()
 const rows:Suggestion[]=Array.isArray(raw)?raw.map(row=>row&&typeof row==="object"?row:{}):[]
 if(raw&&typeof raw==="object"&&!Array.isArray(raw)){
   for(const [key,row] of Object.entries(raw)){
     if(row&&typeof row==="object")keyed.set(key,row)
   }
 }
 for(const row of rows){
   const k=row.key??row.id
   if(typeof k==="string"&&!keyed.has(k))keyed.set(k,row)
 }
 return slots.map(({key,target},i)=>{
   let row=keyed.get(key)??keyed.get(target.id)
   if(!row&&keyed.size===0){
     // Only align a legacy array by position when it is unambiguous.
     if(!d.targets.length||rows.length===slots.length)row=rows[i]
     else row=rows.find(r=>r.label===target.label)
   }
   return {target,row:row??{}}
 })
}

export function compose(g:Run,data:z.infer<typeof eventSchema>):Scene{
 const d=g.intent!
 const title=displayTitle(g,data.title,data.description)
 const labels=new Set<string>()
 const choices=bindSuggestions(d,data.choices).map(({target,row},i):Option=>{
   const parsed=semantics.safeParse(row.effect)
   let effect:Effect=parsed.success?parsed.data:"neutral"
   let result=chinese(row.result,400)
   let label=d.targets.length?target.label:chinese(row.label,22)||target.label
   if(!result)effect="neutral"
   if(target.decline){
     effect="neutral"
     result="你谢绝了这笔交易，双方各自收回了物资。"
   }else if(target.trade){
     // A malformed barter offer must never silently take the player's item.
     if(!["food","water","item"].includes(effect)){
       effect=g.resources.food<=g.resources.water?"food":"water"
       result=""
     }
     if(effect==="item"&&!g.inventory.items.some(x=>x.kind==="random"&&!x.owned&&x.id!==target.item)){
       effect="food";result=""
     }
     const gain=effect==="water"?"饮水 1 罐":effect==="food"?"食物 1 罐":"一件物资"
     label+=" → "+gain
     result ||= "你"+target.label+"，换回了"+gain+"。"
   }
   if(d.kind==="YES_NO"){
     label=(i===0?"是 · ":"否 · ")+label.replace(/^(是|否)[ ·，、：]+/,"")
   }
   if(labels.has(label)){
     label=target.label
     if(labels.has(label))label+="（"+(i+1)+"）"
     effect="neutral";result=""
   }
   labels.add(label)
   if(!result){
     if(d.kind==="NONE")result=data.description
     else if(target.cost||target.item)result="你用"+target.label+"处理了「"+title+"」。"+(target.consume||target.cost?"这次用掉了"+(target.cost?"一份":"这件物资")+"。":"物品已放回书包。")
     else result="面对「"+title+"」，你选择了「"+label+"」。"
   }
   return {...target,label,result,effect}
 })
 return {title,description:data.description,choices,interactionType:d.kind}
}
export function textPlan(g:Run,v:z.infer<typeof rulingSchema>):Option{
 const name=v.used[0]
 const obj=availableItems(g).find(i=>i.name===name)
 const cost=name==="食物"?"food":name==="饮水"?"water":undefined
 if(name&&!obj&&!cost||cost&&!g.resources[cost])throw Error("方案涉及不可用的物资，请调整方案。")
 if(!v.passed&&["heal","food","water","item","relief"].includes(v.effect))throw Error("方案判定前后矛盾，请重试。")
 return {...opt(v.passed?"free_text":"rejected","自拟方案"),result:v.result,effect:v.effect,item:obj?.id,cost,consume:!!obj}
}
function changes(a:Run,b:Run){
 const out:string[]=[]
 for(const k of ["food","water"] as const){
   const n=b.resources[k]-a.resources[k]
   if(n)out.push((k==="food"?"食物":"饮水")+(n>0?" +":" −")+(Math.abs(n)<4?Math.abs(n)+" 份":stockText(Math.abs(n))))
 }
 for(const i of b.inventory.items)if(a.inventory.items.find(o=>o.id===i.id)?.owned!==i.owned)out.push(i.name+" · "+i.sourceLabel)
 b.characters.forEach((x,j)=>{
   const p=a.characters[j], list=[]
   for(const [k,label] of [["health","健康"],["hunger","饱食"],["thirst","水分"],["mood","心态"],["sick","疾病"]] as const){
     const n=x[k]-p[k];if(n)list.push(label+(n>0?"+":"")+n)
   }
   if(x.state==="dead"&&p.state!=="dead")list.push("死亡")
   if(list.length)out.push(x.name+" · "+list.join(" "))
 })
 return out
}
function normalize(g:Run){
 for(const x of g.characters){
   if(x.state==="dead")continue
   for(const k of ["health","hunger","thirst","sick","mood"] as const)x[k]=Math.max(0,Math.min(k==="mood"?3:6,x[k]))
   if(!x.health||!x.hunger||!x.thirst||x.sick>=6){x.state="dead";x.health=0;x.mood=0;g.deathDay=g.day}
   else if(x.state!=="away")x.state=x.mood?"home":"mad"
 }
 if(g.characters.every(x=>x.state==="dead")){g.currentEnding="全校变成海景房";g.report={day:g.day,title:g.currentEnding,summary:"最后一次点名无人应答。教室成了鱼群的新家。",highlights:[]}}
}
function gain(g:Run,k:"food"|"water",cans:number){g.resources[k]=Math.min(40,g.resources[k]+4*cans)}
export function settle(before:Run,id:string,custom?:Option){
 const g=structuredClone(before),d=g.intent
 const c=custom??g.scene?.choices.find(x=>x.id===id)
 if(g.phase!=="event"||!d||!c||c.disabledReason||g.result||!g.scene)throw Error("当前操作已失效。")
 if(c.cost){if(!g.resources[c.cost])throw Error("库存不足。");g.resources[c.cost]--}
 const notes:string[]=[]
 if(c.item){
   const i=availableItems(g).find(x=>x.id===c.item)
   if(!i)throw Error("该物品已不可用。")
   if(c.trade){
     const result=tradeItem(g,c.item)
     if(!result)throw Error("不能交易该物品。")
     g.inventory=result
   }else if(c.consume){
     i.owned=false;i.sourceLabel="已消耗";if(i.kind==="medical")g.resources.medkit=false
   }else notes.push(i.name+" · 使用后保留")
 }
 const t=getHomeCharacters(g).find(x=>x.id===d.focus)
 switch(c.effect){
   case "food":case "water":gain(g,c.effect,1);break
   case "lossFood":case "lossWater":{
     const k=c.effect==="lossFood"?"food":"water"
     if(!c.cost&&!c.item&&g.resources[k])g.resources[k]--
     break
   }
   case "item":{
     const item=pick(g.inventory.items.filter(i=>i.kind==="random"&&!i.owned&&i.id!==c.item))
     const reward=item&&rewardUnique(g,item.id,g.day,"event")
     if(reward)g.inventory=reward
     else {gain(g,"food",1);notes.push("没有新的可领物资，折换为食物。")}
     break
   }
   case "heal":if(t){t.health++;t.sick-=2}break
   case "hurt":if(t)t.health--;break
   case "ill":if(t)t.sick+=2;break
   case "stress":if(t&&t.id!=="laoma")t.mood--;break
   case "relief":if(t)t.mood++;break
 }
 const positive=!c.decline&&c.id!=="rejected"&&!["lossFood","lossWater","hurt","ill","stress"].includes(c.effect)
 const pet=g.pets.find(p=>p.id===d.pet)
 if(pet&&positive&&!pet.adopted){
   pet.progress=Math.min(100,pet.progress+50);pet.adopted=pet.progress===100
   if(pet.adopted)for(const x of getHomeCharacters(g))x.mood=3
   notes.push(pet.name+(pet.adopted?" · 已领养":" · 更信任你了"))
 }
 normalize(g)
 const line=g.lines.find(l=>l.key===d.line)
 if(line&&!g.currentEnding){
   g.led=true;notes.push("线索 · "+line.name)
   if(!c.decline&&c.id!=="rejected"){
     line.score=Math.min(10,line.score+(d.category==="ENDING"?2:1))
     if(line.score===10){g.currentEnding=line.name;g.report={day:g.day,title:line.name,summary:line.final,highlights:[c.result]}}
   }
 }
 g.result={title:g.scene.title,text:c.result,changes:[...changes(before,g),...notes]}
 g.history.push({day:g.day,eventId:"day_"+g.day,title:g.scene.title,result:c.result,category:d.category,choiceId:c.id})
 return g
}
export function distribute(g:Run,selection:SupplySelection){
 if(g.phase!=="supply"||!validSupply(g,selection))throw Error("分配超过库存或角色不可用。")
 const n=applySupplySelection(g,selection) as Run
 n.baseline=changes(g,n);n.phase="expedition"
 return n
}
export function depart(before:Run,trip?:ExpeditionPlan,prepareNext=false){
 const g=structuredClone(before)
 if(g.phase!=="expedition")throw Error("今日已完成外出安排。")
 if(trip){
   const x=g.characters.find(v=>v.id===trip.characterId&&v.state==="home")
   if(!g.expeditionPrepared||g.expedition||!x||trip.itemIds.length>2||new Set(trip.itemIds).size!==trip.itemIds.length||trip.itemIds.some(name=>!availableItems(g).some(i=>i.name===name)))throw Error("人员或携带物不可用。")
   x.state="away"
   g.expedition={active:true,characterId:x.id,itemIds:trip.itemIds.slice(),returnDay:g.day+4,riskBonus:x.id==="tiezhu"?-.1:0,rewardBonus:x.id==="tiezhu"?1:0}
 }
 g.expeditionPrepared=prepareNext;g.phase="event"
 if(g.day===1){
   g.intent={category:"CHARACTER",kind:"NONE",targets:[]}
   g.scene={...fixedDay1Event,interactionType:"NONE",choices:[{...opt("continue","继续"),result:fixedDay1Event.choices[0].result}]}
 }else g.intent=prepare(g,g.intent??drawIntent(g))
 return g
}
export function tomorrow(before:Run){
 if(!before.result)return before
 const g=structuredClone(before)
 if(g.currentEnding){g.phase="game_over";delete g.result;return g}
 g.day++
 if(g.day%2===0)for(const x of g.characters)if(x.state!=="dead"){x.hunger--;x.thirst--}
 normalize(g)
 const trip=g.expedition
 if(trip){
   const x=g.characters.find(v=>v.id===trip.characterId)!
   if(x.state==="dead"||trip.returnDay<=g.day){
     const failed=x.state==="dead"||Math.random()+trip.riskBonus>.92
     if(failed){
       x.state="dead";x.health=0;x.mood=0;g.deathDay=g.day
       for(const i of g.inventory.items)if(trip.itemIds.includes(i.name)){
         i.owned=false;i.sourceLabel="外出遗失";if(i.kind==="medical")g.resources.medkit=false
       }
       g.arrival=x.name+" 没有回来。"+(trip.itemIds.length?"随身物品遗失。":"")
     }else{
       x.state=x.mood?"home":"mad"
       const food=random(1,5)+trip.rewardBonus,water=random(0,3)+trip.rewardBonus
       gain(g,"food",food);gain(g,"water",water)
       g.arrival=x.name+" 安全归来，带回食物 "+food+" 罐，饮水 "+water+" 罐。超出 10 罐的部分无法入库。"+(trip.itemIds.length?"归还了"+trip.itemIds.join("、")+"。":"")
     }
     g.expedition=null
   }
 }
 normalize(g)
 if(!g.currentEnding)g.report={day:g.day,title:"第 "+g.day+" 天",summary:before.result!.text,highlights:[...g.baseline,...before.result!.changes,...changes(before,g)]}
 delete g.scene;delete g.result;delete g.draft
 g.phase=g.currentEnding?"game_over":"diary";g.intent=g.currentEnding?undefined:drawIntent(g)
 return g
}
