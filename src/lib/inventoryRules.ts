import type {GameState, InventoryItem, SupplySelection, GlobalResources} from "@/types/game"

type Resource = keyof GlobalResources
type StockState = Pick<GameState,"resources"|"inventory"|"expedition">
type SupplyState = StockState & Pick<GameState,"characters">

export const portionsPerCan = 4
export function splitStock(portions:number) {
  if(!Number.isSafeInteger(portions) || portions<0) throw new RangeError("库存必须是非负整数份")
  return {cans:Math.floor(portions/portionsPerCan), loose:portions%portionsPerCan}
}
export function stockText(portions:number){
  const {cans,loose}=splitStock(portions)
  return cans+" 罐 + "+loose+" 份"
}
export function isCarried(state:StockState, item:InventoryItem){
  const trip=state.expedition
  return !!trip?.active && (trip.itemIds.includes(item.id)||trip.itemIds.includes(item.name))
}
export function availableItems(state:StockState){
  return state.inventory.items.filter(item=>item.owned && !isCarried(state,item)
    && (item.kind!=="medical"||state.resources.medkit))
}
export function tradeCandidates(state:StockState){
  return availableItems(state).filter(item=>item.kind==="random")
}
export function remaining(state:StockState,selection:SupplySelection,key:Resource){
  const total=key==="medkit"?Number(availableItems(state).some(i=>i.kind==="medical")):state.resources[key]
  return total-Object.values(selection).filter(pick=>pick[key]).length
}
export function canAllocate(state:SupplyState,selection:SupplySelection,id:string,key:Resource){
  const member=state.characters.find(c=>c.id===id)
  if(!member || member.state==="away" || member.state==="dead" || (member.state==="mad"&&key==="medkit"))return false
  return !!selection[id]?.[key] || remaining(state,selection,key)>0
}
export function validSupply(state:SupplyState,selection:SupplySelection){
  const keys=["food","water","medkit"] as const
  return keys.every(key=>remaining(state,selection,key)>=0 &&
    Object.entries(selection).every(([id,pick])=>!pick[key]||canAllocate(state,selection,id,key)))
}
export function tradeItem(state:StockState,id:string){
  const chosen=tradeCandidates(state).find(i=>i.id===id)
  if(!chosen)return null
  return {items:state.inventory.items.map(i=>i===chosen?{...i,owned:false,sourceLabel:"已交易"}:i)}
}
export function rewardUnique(state:StockState,id:string,day:number,source:"event"|"expedition"){
  const item=state.inventory.items.find(i=>i.id===id)
  if(!item||item.owned||isCarried(state,item))return null
  return {items:state.inventory.items.map(i=>i===item?{...i,owned:true,acquiredDay:day,sourceType:source,
    sourceLabel:"第 "+day+" 天"+(source==="event"?"事件":"探索")+"获得"}:i)}
}
export function resourceOptions(state:StockState,mode:"rations"|"equipment"){
  if(mode==="rations")return (["food","water"] as const).map(id=>({id,name:id==="food"?"食物":"饮水",available:state.resources[id]>0}))
  return availableItems(state).map(({id,name})=>({id,name,available:true}))
}
