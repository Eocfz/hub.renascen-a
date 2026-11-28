import {element,field,button} from './terminal.mjs';
import {rpc} from './backend.mjs';
export function totals(base,modifiers){
  const result={...base};
  for(const m of modifiers)if(m.active&&m.kind==='atributo'&&m.duration!=='situacional'&&Number.isFinite(result[m.target]))result[m.target]+=m.amount;
  return result;
}
export function modifierPanel(parent,{client,campaign,character,role,notice},base,skills,rows,refresh){
  const d=element('details',null,'section');d.append(element('summary','Valores base e modificadores'));parent.append(d);
  for(const [key,value] of Object.entries(base))d.append(element('span',key+' '+(value??'—')+'  ','base-value'));
  async function save(m){
    const result=await rpc(client,'ren_modifier_save',{c:campaign,k:character,i:m.id,expected:m.revision??null,name_value:m.label,kind_value:m.kind,target_value:m.target,duration_value:m.duration,amount_value:m.amount,active_value:m.active});
    if(result!=null){notice('Modificador salvo.');await refresh()}
  }
  for(const m of rows){
    const line=element('p',m.target+' · '+m.label+' · '+(m.amount>=0?'+':'')+m.amount+' · '+m.duration+(m.active?'':' · inativo'));
    if(role==='master')line.append(button(m.active?'Desativar':'Reativar',async()=>{try{await save({...m,active:!m.active})}catch{notice('Alteração não confirmada. Reabra a ficha.')}}));d.append(line)
  }
  if(role!=='master')return;
  const kind=field(d,'Aplicar a','select',[['atributo','Atributo'],['perícia','Perícia']]);const target=field(d,'Atributo ou perícia','select');
  function options(){target.replaceChildren();for(const name of (kind.value==='atributo'?['AGI','FOR','INT','PRE','VIG']:skills.map(x=>x.name))){target.append(element('option',name))}}kind.onchange=options;options();
  const name=field(d,'Origem do modificador'),duration=field(d,'Duração','select',[['temporário','Temporário'],['permanente','Permanente'],['situacional','Situacional']]);const amount=field(d,'Valor com sinal');amount.type='number';amount.step=1;amount.required=true;const id=crypto.randomUUID();
  const commit=button('Registrar modificador',async()=>{if(!amount.reportValidity()||!name.value.trim()||!target.value)return;commit.disabled=true;try{await save({id,label:name.value.trim(),kind:kind.value,target:target.value,duration:duration.value,amount:Number(amount.value),active:true})}catch{notice('O servidor não confirmou o modificador.')}finally{commit.disabled=false}});
  d.append(commit);
}
