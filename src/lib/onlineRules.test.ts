import {describe,it,expect,vi,afterEach} from "vitest"
import {newRun,setupSchema,weights,drawIntent,depart,prepare,compose,settle,tomorrow,textPlan,distribute} from "./onlineRules"
import {availableItems} from "./inventoryRules"
const setup={
 items:Array.from("甲乙丙丁戊己庚辛壬癸子丑",(n,i)=>({name:"胶带"+n,use:"修补",consume:i%2===0})),
 stories:Array.from("春夏秋冬",n=>({name:n+"之考",theme:"高考"+n,final:"恭喜毕业。"})),pet:{name:"游泳鸡",description:"喜欢跑步的鸡"}
}
const init=()=>newRun(setupSchema.parse(setup))
const opening=()=>depart(distribute({...init(),phase:"supply"},{}))
const choice={label:"行动",result:"有一份收获。",effect:"food" as const}
afterEach(()=>vi.restoreAllMocks())
describe("联网版日循环",()=>{
 it("拦截重复物品、食物道具和非高考结局",()=>{
  for(const name of ["医疗包","饼干","胶带乙"]){
   const v=structuredClone(setup);v.items[0].name=name;expect(setupSchema.safeParse(v).success).toBe(false)
  }
  const v=structuredClone(setup);v.stories[0].theme="去度假";expect(setupSchema.safeParse(v).success).toBe(false)
 })
 it("独立生成道具池、罐数和四条随机线",()=>{
   for(let i=0;i<60;i++){
    const g=init()
    const n=availableItems(g).filter(x=>x.kind==="random").length
    expect(n).toBeGreaterThanOrEqual(8);expect(n).toBeLessThanOrEqual(12)
    expect([16,20,24,28]).toContain(g.resources.water)
    expect([16,20,24,28]).toContain(g.resources.food)
    expect(g.lines.map(l=>l.key)).toEqual(["story_1","story_2","story_3","story_4","petTakeover"])
   }
 })
 it("缺粮不影响交易，重病影响卫生，危险间隔和开局生效",()=>{
   const g=init();g.day=2;g.resources.food=g.resources.water=0;g.characters[0].sick=4
   expect(weights(g)).toMatchObject({TRADE:1,DANGER:.5,HYGIENE:2,ENDING:0})
   g.day=9;g.deathDay=8;g.history=Array(5).fill({category:"PET"})
   expect(weights(g)).toMatchObject({DANGER:2,CHARACTER:.3})
 })
 it("第 10 天首次牵引保底，第 11 天结局入池",()=>{
   const g=init()
   for(const day of [2,10,11]){
    g.day=day
    for(let i=0;i<80;i++){
     const d=drawIntent(g)
     if(day<11)expect(d.category).not.toBe("ENDING")
     if(day===2)expect(d.line).toBeUndefined()
     if(day===10)expect(d.line).toBeTruthy()
    }
   }
   expect(weights(g).ENDING).toBe(1)
 })
 it("先看结果，偶数日代谢，不允许重复执行",()=>{
   const g=settle(opening(),"continue")
   expect(g.day).toBe(1);expect(()=>settle(g,"continue")).toThrow()
   const next=tomorrow(g)
   expect(next.day).toBe(2);expect(next.characters[0].thirst).toBe(5)
   expect(tomorrow(next).day).toBe(2)
   expect(tomorrow({...next,result:g.result}).characters[0].thirst).toBe(5)
 })
 it("动态候选不混排，外带物不可用，保留和消耗标记兑现",()=>{
   const g=opening();g.day=4;g.phase="expedition";g.expeditionPrepared=true
   const gear=availableItems(g).find(i=>i.kind==="random")!
   vi.spyOn(Math,"random").mockReturnValue(.85)
   g.intent={category:"DANGER",kind:"RESOURCE_PICK",targets:[]}
   const away=depart(g,{characterId:"laoma",itemIds:[gear.name],enabled:true})
   const t=away.intent!.targets
   expect(t).toHaveLength(3);expect(t.every(c=>!c.cost&&c.item!==gear.id)).toBe(true)
   away.scene=compose(away,{title:"漏水",description:"想办法",choices:t.map(()=>choice)})
   for(const c of t){
    const next=settle(away,c.id)
    expect(availableItems(next).some(i=>i.id===c.item)).toBe(!c.consume)
   }
   vi.mocked(Math.random).mockReturnValue(.1)
   expect(prepare(away,g.intent).targets.map(v=>v.cost)).toEqual(["food","water"])
 })
 it("只交易玩家点名的道具，按罐入账，上限 40 份",()=>{
   const g=opening();g.resources.food=39
   g.intent=prepare(g,{kind:"SELECT",category:"TRADE",targets:[]})
   g.scene=compose(g,{title:"交易",description:"换吗",choices:g.intent.targets.map(()=>choice)})
   const before=availableItems(g)
   const c=g.scene.choices[1]
   const n=settle(g,c.id)
   expect(availableItems(n)).toEqual(before.filter(i=>i.id!==c.item))
   expect(n.resources.food).toBe(40)
 })
 it("六个结局全部可达，推进事件与真正结局分开",()=>{
   const g=opening();g.day=11
   for(const l of g.lines){
     g.intent={kind:"NONE",category:"ENDING",line:l.key,targets:[]}
     l.score=6;const n=settle(g,"continue")
     expect(n.currentEnding).toBeNull();expect(n.lines.find(x=>x.key===l.key)?.score).toBe(8)
     l.score=8;const win=settle(g,"continue")
     expect(win.currentEnding).toBe(l.name);expect(tomorrow(win).phase).toBe("game_over");l.score=0
   }
   g.characters.forEach(x=>x.thirst=1)
   expect(tomorrow(settle(g,"continue")).currentEnding).toBe("全校变成海景房")
 })
 it("文字方案不能借用虚构道具，外带物归还与遗失分别处理",()=>{
   const g=opening();g.phase="expedition";g.expeditionPrepared=true
   const item=availableItems(g)[0]
   const out=depart(g,{characterId:"laoma",itemIds:[item.name],enabled:true})
   expect(()=>textPlan(out,{passed:true,used:[item.name],effect:"food",result:"好了"})).toThrow()
   const pending=settle(out,"continue");pending.day=4
   vi.spyOn(Math,"random").mockReturnValue(.5)
   const home=tomorrow(pending);expect(home.arrival).toContain("归还")
   expect(availableItems(home).some(i=>i.id===item.id)).toBe(true)
   vi.mocked(Math.random).mockReturnValue(.99)
   const lost=tomorrow(pending);expect(lost.arrival).toContain("没有回来")
   expect(availableItems(lost).some(i=>i.id===item.id)).toBe(false)
 })
})

describe("事件文案容错",()=>{
 it("五次同名且选项数错误都能组成可玩的事件",async()=>{
   const {eventSchema}=await import("./onlineRules")
   const g=opening()
   const title="失踪的广播员"
   g.history=[{day:2,eventId:"x",category:"DANGER",title,choiceId:"action_0",result:"等待"}]
   for(const [kind,n] of [["NONE",1],["YES_NO",2],["SELECT",3]] as const){
     g.intent={category:"DANGER",kind,targets:[]}
     for(const choices of [undefined,[],[null,null,null,null,null],{slot_2:{...choice}},Array(10).fill(choice)]){
       const scene=compose(g,eventSchema.parse({title,description:"走廊里传来脚步声。",choices}))
       expect(scene.title).not.toBe(title)
       expect(scene.choices).toHaveLength(n)
       expect(new Set(scene.choices.map(c=>c.id)).size).toBe(n)
       expect(scene.choices.every(c=>c.label&&c.result)).toBe(true)
     }
   }
   expect(eventSchema.safeParse({title,choices:[]}).success).toBe(false)
 })
 it("错序、缺失和伪造选项不改变本地扣费，重新确认不会再次结算",()=>{
   const g=opening()
   g.intent={category:"DANGER",kind:"RESOURCE_PICK",targets:[
     {id:"food",label:"食物",cost:"food",effect:"neutral",result:""},
     {id:"water",label:"饮水",cost:"water",effect:"neutral",result:""}
   ]}
   g.scene=compose(g,{title:"鱼群来访",description:"鱼群围住教室。",choices:{
     slot_2:{...choice,effect:"relief",result:"鱼群游开了。",cost:"food"},
     slot_3:{...choice,effect:"item"}
   }})
   expect(g.scene.choices.map(c=>c.cost)).toEqual(["food","water"])
   expect(g.scene.choices[1].result).toBe("鱼群游开了。")
   const n=settle(g,"water")
   expect(n.resources.water).toBe(g.resources.water-1)
   expect(n.resources.food).toBe(g.resources.food)
   expect(()=>settle(n,"water")).toThrow()
 })
 it("交易缺文案仍可拒绝，交换物品和显示回报一致",()=>{
   const g=opening()
   g.resources.food=15;g.resources.water=18
   g.intent=prepare(g,{category:"TRADE",kind:"SELECT",targets:[]})
   g.scene=compose(g,{title:"海底集市",description:"门外有商贩。",choices:[]})
   const item=g.scene.choices[0]
   expect(item.label).toContain("食物 1 罐")
   expect(settle(g,item.id).resources.food).toBe(19)
   const refused=settle(g,"refuse")
   expect(refused.inventory).toEqual(g.inventory)
   expect(refused.resources).toEqual(g.resources)
 })
})
