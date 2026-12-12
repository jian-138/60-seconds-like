import {useEffect,useState} from "react"
import {ArrowRight, Backpack, BookOpen, Bug, Check, ChevronRight, Compass, Cross, Droplet, Fish, House, Maximize, Minimize, PawPrint, Play, Radio, School, Soup, Trash2, Waves, X} from "lucide-react"
import {getAssetUrl} from "@/data/artLibrary"
import {useGameStore,loadGameState,configured,configure} from "@/store/onlineStore"
import {getHomeCharacters,getCharacterConditionText,getMoodText,buildDebugSnapshot} from "@/lib/gameEngine"
import {canAllocate,availableItems,remaining,stockText,isCarried} from "@/lib/inventoryRules"
import type {SupplySelection,ExpeditionPlan} from "@/types/game"
import "./campus.css"
import "./online.css"

const portrait:Record<string,string>={laoma:"char_laoma_default",meili:"char_liuli_default",tiezhu:"char_wangtz_default",xiaoyu:"char_zhaoxy_default"}
const labels={diary:"值日日记",supply:"物资分配",expedition:"外出探索",event:"当日事件",game_over:"生存记录",bag:"书包"}
const stages=["diary","supply","expedition","event"] as const
const stock=[["food","食物",Soup],["water","饮水",Droplet],["medkit","医疗箱",Cross]] as const
const place={home:"在场",mad:"疯狂",away:"外出中",dead:"已死亡"}
const pad=(n:number)=>String(n).padStart(2,"0")
const clean=(line:string)=>line.replace(/Food/g,"食物").replace(/Water/g,"饮水")
function Crest(){
  return <div className="crest"><span><School size={23}/><Waves size={20}/></span><div>海景第一高中<small>HAIJING HIGH SCHOOL</small></div></div>
}
function Bubbles(){
 return <div className="foam" aria-hidden>{Array.from({length:36},(_,i)=><i key={i} style={{left:(i*31%100)+"%",width:2+i%7,animationDelay:-i*3.27+"s",animationDuration:10+i%9+"s"}}/>)}</div>
}
function Full(){
 const [on,set]=useState(!!document.fullscreenElement)
 useEffect(()=>{const update=()=>set(!!document.fullscreenElement);document.addEventListener("fullscreenchange",update);return ()=>document.removeEventListener("fullscreenchange",update)},[])
 return document.fullscreenEnabled?<button className="tool" aria-label={on?"退出全屏":"全屏"} title={on?"退出全屏":"全屏"} onClick={()=>on?document.exitFullscreen():document.documentElement.requestFullscreen()}>{on?<Minimize/>:<Maximize/>}</button>:null
}
function Cover({settings}:{settings:()=>void}){
 const {startNewGame,loadFromSave,restart}=useGameStore()
 const saved=loadGameState()
 const [modal,set]=useState<"help"|"erase"|"new"|null>(null)
 return <main className="sea cover" style={{backgroundImage:"url("+getAssetUrl("title_main")+")"}}>
  <Bubbles/>
  <header><Crest/><div className="tools"><button className="tool" onClick={settings}>连接设置</button><button className="tool" onClick={()=>set("help")}><BookOpen size={18}/>玩法说明</button><Full/></div></header>
  <section className="poster">
    <h1 aria-label="海平面上升一万米，但是学校没说放假">
      <span>海平面上升</span>
      <strong>一万米</strong>
      <small>但是学校没说<em>放假<svg viewBox="0 0 140 80"><path d="M106 8C42 -4 -10 23 7 54S133 83 134 37Q134 1 56 13"/></svg></em></small>
    </h1>
    <nav>
      <button className="start" onClick={()=>saved?set("new"):startNewGame()}><Play size={20} fill="currentColor"/>开始游戏<ArrowRight/></button>
      <button className="resume" disabled={!saved} onClick={loadFromSave} aria-label="读取存档"><BookOpen size={19}/>读取存档<small>{saved?"第 "+saved.day+" 天":"暂无存档"}</small></button>
    </nav>
  </section>
  <div className="ruler" aria-hidden><span>▽</span></div>
  <footer><div><Waves/> 太平洋深处 <b>−3,872 M</b></div>{saved?<button onClick={()=>set("erase")}><Trash2 size={15}/>清空存档</button>:<div><Radio size={18}/> 2077.09.01</div>}</footer>
  {modal&&<div className="shade" onClick={()=>set(null)}><article className="paper dialog" role="dialog" aria-modal onClick={e=>e.stopPropagation()}>
    <button className="close" aria-label="关闭" onClick={()=>set(null)}><X/></button>
    <h2>{modal==="help"?"生存手册":modal==="erase"?"清空存档？":"重新开始？"}</h2>
    {modal==="help"?<>
      <p>学校沉到了海底。你要照顾四位师生，设法让他们活到放假那天。</p>
      <ol><li>读日记，查看昨日的结果。点人物照片可以查看身体状况。</li><li>分配食物、饮水和医疗箱。每罐 4 份，每逢偶数日消耗饱食和水分。</li><li>提前一天准备探索，次日可派一人带至多两件道具出门。</li><li>处理当日事件。部分事件可以写下方案，由 AI 判定，消耗与奖励按本地规则结算。</li></ol>
      <p>联网版将局内状态和自拟方案交给 DeepSeek 生成内容，API 按账户计费。进度自动保存在当前浏览器。用同一浏览器打开原文件即可继续。</p>
      <button className="ink" onClick={()=>set(null)}>知道了<Check/></button>
    </>:<><p>第 {saved?.day} 天的进度将被{modal==="erase"?"删除":"覆盖"}，此操作无法撤销。</p><div className="pair"><button onClick={()=>set(null)}>取消</button><button className="ink" onClick={()=>{set(null);if(modal==="erase")restart();else startNewGame()}}>确认</button></div></>}
  </article></div>}
 </main>
}

export default function Online(){
 const store=useGameStore()
 const [settings,open]=useState(false)
 const [key,input]=useState("")
 const [active,activate]=useState(configured())
 const close=()=>{open(false);input("")}
 return <>
 {store.screen==="cover"?<Cover settings={()=>open(true)}/>:<Campus/>}
 {(settings||store.busy||store.error)&&<div className="sea shade connection">
 <article className="paper dialog">
 {settings?<><h2>连接设置</h2><button className="close" aria-label="关闭" onClick={close}><X/></button>
 <p>DeepSeek · deepseek-v4-flash</p>
 <small>密钥仅保留在此页面内存。关闭或刷新后需重新输入。局内状态与自拟方案将发往 DeepSeek，使用你的 API 额度。</small>
 <input type="password" autoComplete="off" aria-label="DeepSeek API Key" placeholder={active?"已配置 · 输入新密钥替换":"输入 DeepSeek API Key"} value={key} onChange={ev=>input(ev.target.value)}/>
 <div className="pair">{active&&<button onClick={()=>{configure("");activate(false);close()}}>清除密钥</button>}
 <button className="ink" disabled={!key.trim()} onClick={()=>{configure(key);activate(true);close();if(store.error)store.retryLoading()}}>{store.error?"保存并重试":"本页使用"}</button></div></>
 :store.busy?<><Radio/><h3>{store.busy}</h3><button onClick={store.showCover}>返回封面</button></>
 :<><h2>{configured()?"广播中断":"连接 DeepSeek"}</h2><p>{store.error}</p><button onClick={()=>open(true)}>连接设置</button>
 <div className="pair"><button onClick={store.showCover}>返回封面</button><button className="ink" onClick={store.retryLoading}>重试</button></div></>}
 </article></div>}
 </>
}
function Campus(){

 const s=useGameStore(), g=s.game, e=g.scene, ui=g.ui, phase=g.phase
 const [supply,allocate]=useState<SupplySelection>({})
 const [planned,plan]=useState(false)
 const [trip,pack]=useState<ExpeditionPlan>({enabled:true,characterId:null,itemIds:[]})
 const [text,write]=useState("")

 const [view,inspect]=useState<string>("")
 const [showDebug,debug]=useState(false)
 const people=g.characters.filter(x=>x.state!=="dead")
 const member=people.find(x=>x.id===view)
 const owned=availableItems(g)
 const over=phase==="game_over"
 const report=g.report
 useEffect(()=>{allocate({});plan(false);pack({enabled:true,characterId:null,itemIds:[]});write(g.draft??"");inspect("")},[g.day,phase,s.screen==="cover"])
 useEffect(()=>{const escape=(ev:KeyboardEvent)=>{if(ev.key==="Escape"){inspect("");debug(false)}};window.addEventListener("keydown",escape);return ()=>window.removeEventListener("keydown",escape)},[])
 const art=(id:string)=>getAssetUrl(portrait[id])
 return <main className="sea game">
  <div className="scene" style={{backgroundImage:"url("+getAssetUrl(over?"ending_vacation":"bg_classroom_interior")+")"}}/>
  <header><Crest/><div className="stores">{stock.map(([k,name,Icon])=><div key={k}><Icon size={19}/><span>{name}</span><b>{k==="medkit"?remaining(g,{},k):stockText(g.resources[k])}</b></div>)}</div>
  <div className="tools"><button className="tool" aria-label="书包" onClick={()=>inspect("bag")}><Backpack/><span>书包</span></button><button className="tool" title="返回封面" aria-label="返回封面" onClick={s.showCover}><House/></button><Full/></div></header>
  <div className="desk">
   <section className="room">
    <div className="day"><div>第 <strong>{pad(g.day)}</strong> 天</div><span><Waves/>水下 3,872 米</span></div>
    <div className="classmates">
      <div className="line"><span>幸存者　{people.length} / 4</span><small>↙ 点照片查看状态</small><i/></div>
      <div className="roll">{people.map(x=><button key={x.id} onClick={()=>inspect(x.id)} className={x.state}>
       <div className="portrait"><img src={art(x.id)} alt={x.name}/></div>
       <b>{x.name}</b><small>{x.state!=="home"?place[x.state]:x.title}</small>
       <div className="meters">{[x.health,x.hunger,x.thirst].map((v,i)=><span key={i}><i style={{width:v/6*100+"%"}}/></span>)}</div>
      </button>)}</div>
      <div className="companions"><PawPrint size={17}/>{g.pets.map(x=><span key={x.id}>{x.name} <b>{x.adopted?"已领养":x.progress+"%"}</b></span>)}</div>
    </div>
   </section>
   <section className="folio">
    {!over&&<nav className="tabs">{stages.map((k,i)=><button key={k} className={phase===k?"current":""} disabled={k!=="diary"||phase==="event"||phase==="diary"} onClick={()=>inspect("journal")}>{stages.indexOf(phase as typeof k)>i?<Check size={14}/>:pad(i+1)} {labels[k].slice(2)}</button>)}</nav>}
    <article className={"paper page phase-"+phase} key={g.day+phase+planned+!!g.result+!!g.arrival}>
     <div className="foliohead"><span>海景第一高中　/　值日簿</span><b>NO. {String(g.day).padStart(3,"0")}</b></div>
     <h2>{g.arrival?"归来报告":g.result?"事件结果":over?g.currentEnding:labels[phase]}</h2>
{g.arrival&&<><p>{g.arrival}</p><button className="ink" onClick={s.closeReport}>继续<ArrowRight/></button></>}
{g.result&&<><h3>{g.result.title}</h3><p>{g.result.text}</p><ul>{g.result.changes.map((l,i)=><li key={i}>{l}</li>)}</ul><button className="ink" onClick={s.next}>{g.currentEnding?"查看结局":"进入下一天"}<ArrowRight/></button></>}
     {phase==="diary"&&!g.arrival&&<>
       <div className="stamp">已阅</div>
       <h3>{report.title.replace(/^Day \d+：/,"")}</h3>
       <p>{ui.diaryEnhanced??report.summary}</p>
       <ul>{report.highlights.map((l,i)=><li key={i}>{clean(l)}</li>)}</ul>
       <div className="signature"><Fish/>海景第一高中 · 值日生</div>
       <button className="ink" onClick={s.goToSupply}>进入物资分配<ArrowRight/></button>
     </>}
     {phase==="supply"&&<>
      <small>点击物资进行分配，再点一次取消。数字为可分配份数。<br/>食物 {stockText(remaining(g,supply,"food"))}　饮水 {stockText(remaining(g,supply,"water"))}<br/>随身物资 · {owned.map(i=>i.name).join("、")||"暂无"}</small>
      <div className="allot"><aside><span>今日配给</span><span>食物</span><span>饮水</span><span>医疗箱</span></aside>{getHomeCharacters(g).map(x=><div key={x.id}>
       <div><b>{x.name}</b><small>饱食 {x.hunger}　水分 {x.thirst}　疾病 {x.sick}<br/>健康 {x.health}　心态 {x.mood} {x.state==="mad"?"· 疯狂":""}</small></div>
       {stock.map(([k,name,Icon])=>{
        const active=supply[x.id]?.[k]??false
        const left=remaining(g,supply,k)
        return <button key={k} title={name} aria-label={x.name+name} aria-pressed={active} disabled={!canAllocate(g,supply,x.id,k)} onClick={()=>allocate(prev=>({...prev,[x.id]:{food:false,water:false,medkit:false,...prev[x.id],[k]:!active}}))}><Icon size={17}/>{active?<Check size={14}/>:Math.max(0,left)}</button>
       })}
      </div>)}</div>
      {g.characters.filter(x=>x.state==="away"||x.state==="dead").map(x=><small key={x.id}>{x.name} · {place[x.state]}，不可分配</small>)}<button className="ink" onClick={()=>s.confirmSupply(supply)}>确认分配<ArrowRight/></button>
     </>}
     {phase==="expedition"&&<>
      {!planned&&<div className="compass"><Compass size={90} strokeWidth={1}/></div>}
      {g.expedition?.active?<><p>队员仍在外探索，预计第 {g.expedition.returnDay} 天返回。</p><button className="ink" onClick={s.skipExpedition}>跳过探索<ArrowRight/></button></>:<>
       {!planned?<><h3>{g.expeditionPrepared?"准备完毕，今天是否出发？":"今天要为明天的探索做准备吗？"}</h3><p>{g.expeditionPrepared?"选一位在场的师生，带上最多两件物品。":"需要提前一天准备，才能派人外出寻找补给。"}</p>
       <div className="pair"><button className="ink" aria-label="是" onClick={()=>g.expeditionPrepared?plan(true):s.setExpeditionPreparation(true)}>是，{g.expeditionPrepared?"选择队员":"准备探索"}</button><button aria-label="否" onClick={()=>g.expeditionPrepared?s.skipExpedition():s.setExpeditionPreparation(false)}>否，留在教室</button></div></>:<>
       <div className="picks">{g.characters.filter(x=>x.state==="home").map(x=><button key={x.id} aria-pressed={trip.characterId===x.id} onClick={()=>pack({...trip,characterId:x.id})}><b>{x.name}</b> {x.ability}</button>)}</div>
       <h3>携带道具 · {trip.itemIds.length}/2</h3>
       <div className="chips">{owned.map(({name})=><button key={name} aria-pressed={trip.itemIds.includes(name)} onClick={()=>pack({...trip,itemIds:trip.itemIds.includes(name)?trip.itemIds.filter(v=>v!==name):[...trip.itemIds,name].slice(-2)})}>{name}</button>)}</div>
       <div className="pair"><button onClick={s.skipExpedition}>取消探索</button><button className="ink" disabled={!trip.characterId} onClick={()=>s.confirmExpedition(trip)}>确认出发</button></div></>}
      </>}
     </>}
     {phase==="event"&&e&&!g.result&&<>
      <h3>{e.title}</h3><p>{e.description}</p>{g.intent?.focus&&<small>当事人 · {people.find(x=>x.id===g.intent.focus)?.name}</small>}
      {e.interactionType==="NONE"?<button className="ink" onClick={()=>s.resolveEvent(e.choices[0].id)}>继续<ArrowRight/></button>:<div className="picks">{e.choices.map(c=><button key={c.id} disabled={!!c.disabledReason} onClick={()=>s.resolveEvent(c.id)}><ChevronRight size={16}/>{c.label}{c.cost?<small>消耗 1 份</small>:c.item?<small>{c.consume?"消耗":"可保留"}</small>:null}{c.disabledReason&&<small>{clean(c.disabledReason)}</small>}</button>)}</div>}
      {e.interactionType==="RESOURCE_PICK"&&<div className="custom">
        <h3>写下你的方案</h3>
        <textarea placeholder="提出自己的方案，最多 50 字" maxLength={50} value={text} onChange={ev=>write(ev.target.value)}/>
<button className="ink" disabled={!text.trim()} onClick={()=>s.submitFreeText(text.trim())}>提交方案<ArrowRight/></button>
      </div>}
     </>}
     {over&&!g.arrival&&<><h3>第 {report.day} 天 · 幸存 {people.length} 人</h3><p>{report.summary}</p><ul>{report.highlights.map((l,i)=><li key={i}>{clean(l)}</li>)}</ul><div className="pair"><button onClick={s.showCover}>返回封面</button><button className="ink" onClick={s.startNewGame}>再来一局</button></div></>}
    </article>
   </section>
  </div>
  {(view||showDebug)&&<div className="shade" onClick={()=>{inspect("");debug(false)}}><article className="paper dialog" role="dialog" aria-modal onClick={ev=>ev.stopPropagation()}>
    <button className="close" aria-label="关闭" onClick={()=>{inspect("");debug(false)}}><X/></button>
    {showDebug?<pre>{JSON.stringify(buildDebugSnapshot(g),null,2)}</pre>:member?<><h2>{member.name}</h2><div className="profile"><img src={art(member.id)} alt={member.name}/><div><h3>{member.title} · {place[member.state]}</h3><p>{member.ability}</p><small>{getCharacterConditionText(member)}</small><p>健康 {member.health}/6　饱食 {member.hunger}/6<br/>水分 {member.thirst}/6　疾病 {member.sick}/6<br/>心态 {member.mood}/3 · {getMoodText(member.mood)}</p></div></div><p>“{member.quote}”</p></>:view==="bag"?<>
     <h2>书包</h2>{[true,false].map(a=><section key={String(a)}><h3>{a?"可用":"不可用"}</h3><div className="bag">{g.inventory.items.filter(i=>(i.owned&&!isCarried(g,i))===a).map(i=><div key={i.id}>{i.name}<small>{isCarried(g,i)?"外出携带":i.sourceLabel}</small></div>)}</div></section>)}<button className="ink" onClick={()=>inspect("")}>关闭书包<Check/></button></>:<><h2>值日日记</h2><p>{ui.diaryEnhanced??report.summary}</p><ul>{report.highlights.map((l,i)=><li key={i}>{clean(l)}</li>)}</ul><button className="ink" onClick={()=>inspect("")}>返回{labels[phase]}<ArrowRight/></button></>}
  </article></div>}
 </main>
}
