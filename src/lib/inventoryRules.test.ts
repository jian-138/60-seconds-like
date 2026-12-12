import {describe,expect,it} from "vitest"
import {createInitialGame} from "./gameEngine"
import {availableItems,canAllocate,remaining,resourceOptions,rewardUnique,splitStock,tradeCandidates,tradeItem,validSupply} from "./inventoryRules"
import {buildInventoryItem} from "@/data/gameData"
function fixture(){
  const g=createInitialGame("enabled")
  g.resources={food:1,water:0,medkit:true}
  g.inventory.items=[buildInventoryItem("胶带"),buildInventoryItem("发光拖鞋"),buildInventoryItem("旧校服"),
    buildInventoryItem("医疗箱",{kind:"medical"}),buildInventoryItem("高考试卷",{kind:"fixed"})]
  g.expedition={active:true,characterId:"xiaoyu",itemIds:["旧校服",g.inventory.items[3].id],returnDay:6,riskBonus:0,rewardBonus:0}
  g.characters.find(c=>c.id==="xiaoyu")!.state="away"
  return g
}
const portion={food:true,water:false,medkit:false}
describe("物资交互约束",()=>{
 it("按四份换罐，保留余量",()=>{
   expect(splitStock(4-1+4)).toEqual({cans:1,loose:3})
   expect(()=>splitStock(-1)).toThrow()
 })
 it("最后一份由玩家选择，不按名单顺序抢占",()=>{
   const g=fixture(), plan={tiezhu:portion}
   expect(remaining(g,plan,"food")).toBe(0)
   expect(canAllocate(g,plan,"tiezhu","food")).toBe(true)
   expect(canAllocate(g,plan,"laoma","food")).toBe(false)
   expect(validSupply(g,{...plan,laoma:portion})).toBe(false)
   expect(validSupply(g,{xiaoyu:portion})).toBe(false)
   expect(validSupply(g,plan)).toBe(true)
 })
 it("带出的物品同时退出校内配给、交易和事件候选",()=>{
   const g=fixture()
   expect(remaining(g,{},"medkit")).toBe(0)
   expect(tradeCandidates(g).map(i=>i.name)).toEqual(["胶带","发光拖鞋"])
   expect(resourceOptions(g,"equipment").map(i=>i.name)).toEqual(["胶带","发光拖鞋","高考试卷"])
   expect(resourceOptions(g,"rations").map(x=>[x.name,x.available])).toEqual([["食物",true],["饮水",false]])
   expect(availableItems(g)).toHaveLength(3)
 })
 it("只交易同意交出的那件，拒绝固定、外带和重复扣除",()=>{
   const g=fixture(), [tape,shoe,shirt,kit,paper]=g.inventory.items
   for(const i of [shirt,kit,paper]) expect(tradeItem(g,i.id)).toBeNull()
   const result=tradeItem(g,shoe.id)!
   expect(result.items[0]).toEqual(tape)
   expect(shoe.owned).toBe(true)
   g.inventory=result
   expect(tradeItem(g,shoe.id)).toBeNull()
   expect(tradeCandidates(g)).toEqual([tape])
 })
 it("唯一奖励不能重复生成或覆盖携带状态",()=>{
   const g=fixture(), [tape,,shirt]=g.inventory.items
   expect(rewardUnique(g,tape.id,3,"event")).toBeNull()
   shirt.owned=false
   expect(rewardUnique(g,shirt.id,3,"event")).toBeNull()
   g.expedition=null
   g.inventory=rewardUnique(g,shirt.id,6,"expedition")!
   expect(g.inventory.items).toHaveLength(5)
   expect(g.inventory.items[2].acquiredDay).toBe(6)
   expect(rewardUnique(g,shirt.id,7,"event")).toBeNull()
 })
})
