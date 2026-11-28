export function visibleSlot(slot,route,operator){
  if(slot==='brand/logo'||slot==='brand/background'||slot==='brand/sigil'||slot==='module/'+route)return true;
  if(route==='dashboard')return slot.startsWith('portrait/')&&!slot.endsWith('/costas');
  if(route==='ficha')return slot==='portrait/'+operator||slot==='portrait/'+operator+'/costas'||slot.startsWith('icon/');
  if(route==='oficina')return slot.startsWith('icon/encaixe-');
  if(route==='mapa')return slot.startsWith('location/');
  if(route==='melhorias')return slot.startsWith('improvement/')||slot.startsWith('prop/');
  if(route==='campo'||route==='base'||route==='inventario')return slot.startsWith('icon/');
  return false;
}
