import { query, rpc } from './backend.mjs';
import { markdown } from './markdown.mjs';

export const playerRoutes = {
  resumo:'Visão geral', ficha:'Minha ficha', habilidades:'Habilidades', inventario:'Inventário',
  oficina:'Oficina', campo:'Sobrevivência', base:'Armazenamento da Base', mapa:'Mapa e jornadas',
  documentos:'Documentos e notas', ajustes:'Preferências'
};
export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function button(label, fn) {
  const node = element('button', label);
  node.type = 'button';
  node.onclick = fn;
  return node;
}
export function field(parent, label, tag='input', choices=[]) {
  const wrap=element('label',label,'admin-field'), input=element(tag);
  for(const [value,title] of choices){const option=element('option',title);option.value=value;input.append(option);}
  wrap.append(input);parent.append(wrap);return input;
}
export function preferences(panel) {
  const scale=field(panel,'Tamanho do texto','select',[['normal','Padrão'],['grande','Ampliado']]);
  const motion=field(panel,'Movimento da interface','select',[['sistema','Conforme o dispositivo'],['reduzido','Reduzido'],['desligado','Desligado']]);
  for (const [control,key] of [[scale,'scale'],[motion,'motion']]) {
    control.value=document.documentElement.dataset[key] || control.options[0].value;
    control.onchange=()=>{document.documentElement.dataset[key]=control.value;try{localStorage.setItem('ren.ui.'+key,control.value)}catch{}};
  }
}
export function applyPreferences(){
  try{for(const key of ['scale','motion']){const v=localStorage.getItem('ren.ui.'+key);if(v)document.documentElement.dataset[key]=v}}catch{}
}
export function searchable(parent,label,items,renderItem) {
  const input=field(parent,label);input.type='search';
  const list=element('div');parent.append(list);
  const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function draw(){
    list.replaceChildren();
    for(const item of items) if(fold(item.search).includes(fold(input.value)))list.append(renderItem(item));
    if(!list.childElementCount)list.append(element('p','Nenhum resultado.'));
  }
  input.oninput=draw;draw();
}
export async function overview(panel,{client,campaign,character,go}) {
  const [[state], [operator], resources,projects]=await Promise.all([
    query(client,'ren_campaigns',campaign),query(client,'ren_characters',campaign,{id:character}),
    query(client,'ren_resources',campaign,{character_id:character}),query(client,'ren_projects',campaign)
  ]);
  panel.append(element('p','Dia '+(state?.day??'não informado')+' · Atenção regional '+(state?.regional_attention??'—')+'/6','eyebrow'),element('h2',operator?.name));
  const metrics=element('div',null,'metrics');
  for(const r of resources){const m=element('div',null,'metric');m.append(element('small',r.code.toUpperCase()),element('strong',[r.current_value??'—',r.maximum??'—'].join(' / ')));metrics.append(m)}
  panel.append(metrics,button('Abrir minha ficha',()=>go('ficha')),button('Abrir projetos ('+projects.filter(p=>!p.completed).length+')',()=>go('oficina')));
}
export async function entries(panel,{client,campaign,character,role,session,notice},mode='documentos') {
  const items=await query(client,'ren_entries',campaign);
  const master=role==='master';
  const cats=mode==='habilidades'?['habilidade','ritual']:['documento','nota','condição','ferimento','vínculo','campo'];
  const relevant=items.filter(x=>cats.includes(x.category)&&(!x.character_id||!character||x.character_id===character));
  const editor=element('section',null,'entry-editor');
  function edit(record){
    editor.replaceChildren();
    editor.append(element('h3',record?'Editar registro':'Novo registro'));
    const type=field(editor,'Categoria','select',(master?cats:['nota']).map(v=>[v,v]));
    const audience=field(editor,'Quem pode ler','select',master?[['master','Somente Mestre'],['owner','Dono da ficha'],['members','Campanha']]:[['owner','Dono da ficha']]);
    const title=field(editor,'Título'), body=field(editor,'Texto integral','textarea');
    const scope=master?field(editor,'Destino','select',[[character??'','Ficha selecionada'],['','Campanha']]):null;
    title.maxLength=180;body.maxLength=48000;body.rows=8;
    if(record){title.value=record.title;body.value=record.body;type.value=record.category;audience.value=record.audience;if(scope)scope.value=record.character_id??''}
    const mechanicalFields={};
    let counter=null;
    if(mode==='habilidades'){
      for(const key of ['custo','ação','frequência','requisito','observação']){
        const input=field(editor,key.charAt(0).toUpperCase()+key.slice(1));input.value=record?.mechanics?.[key]??'';mechanicalFields[key]=input;
      }
      counter=field(editor,'Contador manual (vazio quando não se aplica)');counter.type='number';counter.min=0;counter.step=1;counter.value=record?.manual_counter??'';
    }
    const id=record?.id??crypto.randomUUID();
    const save=button('Salvar registro',async()=>{
      if(!title.value.trim()){title.focus();return}
      const target=scope?(scope.value||null):character;
      if(audience.value==='owner'&&!target){notice('Selecione uma ficha para a audiência individual.');return}
      save.disabled=true;
      try{const args={c:campaign,k:target,i:id,expected:record?.revision??null,category_value:type.value,label:title.value,body_text:body.value,visibility:audience.value};
        const mechanics=Object.fromEntries(Object.entries(mechanicalFields).filter(([,v])=>v.value.trim()).map(([k,v])=>[k,v.value.trim()]));
        const manual_counter=counter?.value?Number(counter.value):null;
        const revision=counter?await rpc(client,'ren_ability_save',{...args,fields:mechanics,initial_counter:manual_counter}):await rpc(client,'ren_entry_save',args);
        const row={id,character_id:target,revision,mechanics,manual_counter,category:type.value,title:title.value.trim(),body:body.value,audience:audience.value,author:record?.author??session.user.id};
        const n=relevant.findIndex(x=>x.id===id);if(n===-1)relevant.unshift(row);else relevant[n]=row;
        notice('Registro salvo.');editor.replaceChildren();draw();
      }catch(e){notice(e.code==='40001'?'Outra pessoa alterou este registro. Copie seu texto e reabra a página antes de conciliar.':'O servidor não confirmou a gravação. Seu texto continua no editor.')}finally{save.disabled=false}
    });
    editor.append(save,button('Cancelar edição',()=>editor.replaceChildren()));title.focus();
  }
  const list=element('div');panel.append(list,editor);
  function draw(){
    list.replaceChildren();
    if(master||mode==='documentos')list.append(button(master?'Novo registro':'Escrever nota pessoal',()=>edit(null)));
    searchable(list,'Buscar nos registros',relevant.map(row=>({...row,search:row.title+' '+row.category+' '+row.body})),row=>{
      const d=element('details',null,'ability');d.append(element('summary',row.title),element('small',row.category+' · '+({master:'Mestre',owner:'Individual',members:'Campanha'}[row.audience])),markdown(row.body));
      for(const [key,value] of Object.entries(row.mechanics??{}))d.append(element('p',key+' · '+value));
      if(row.manual_counter!=null&&(master||row.character_id===character)){
        const count=field(d,'Contador manual');count.type='number';count.min=0;count.step=1;count.required=true;count.value=row.manual_counter;
        const save=button('Atualizar contador',async()=>{if(!count.reportValidity())return;save.disabled=true;
          try{const revision=await rpc(client,'ren_ability_counter',{c:campaign,k:row.character_id,i:row.id,expected:row.revision,quantity:Number(count.value)});
            Object.assign(relevant.find(x=>x.id===row.id),{revision,manual_counter:Number(count.value)});draw();notice('Contador salvo.')}
          catch{notice('O contador não foi confirmado. Reabra o registro para conferir.')}finally{save.disabled=false}});
        d.append(save);
      }
      if(master||row.category==='nota'&&row.author===session.user.id)d.append(button('Editar',()=>edit(row)));return d;
    });
  }
  draw();
}
export async function movements(panel,{client,campaign,character}){
  const d=element('details',null,'section');d.append(element('summary','Histórico de movimentações desta ficha'));panel.append(d);
  let loaded=false;d.ontoggle=async()=>{if(!d.open||loaded)return;loaded=true;
    try{const rows=await rpc(client,'ren_movements',{c:campaign,k:character});
      const names={withdraw:'Retirada',deposit:'Depósito',grant:'Concessão',base:'Consumo da base',mochila:'Consumo da mochila'};
      for(const r of rows)d.append(element('p',new Date(r.moment).toLocaleString('pt-BR')+' · '+(names[r.direction]??r.direction)+' · '+r.quantity+' × '+r.reference));
      if(!rows.length)d.append(element('p','Nenhuma movimentação registrada.'));
    }catch{loaded=false;d.querySelector('.movement-error')?.remove();d.append(element('p','Falha na consulta. Feche e abra para tentar novamente.','movement-error'))}
  };
}
export function mapViewport(map){
  const frame=element('div',null,'map-viewport'),bar=element('div',null,'viewer-bar');
  frame.tabIndex=0;frame.setAttribute('aria-label','Mapa. Use as setas para deslocar a área ampliada.');
  map.before(bar,frame);frame.append(map);let scale=1;
  const output=element('output','100%');
  const zoom=value=>{scale=Math.min(5,Math.max(1,value));map.style.width=scale*100+'%';output.textContent=Math.round(scale*100)+'%'};
  bar.append(button('Diminuir mapa',()=>zoom(scale-.5)),output,button('Ampliar mapa',()=>zoom(scale+.5)),button('Ajustar mapa',()=>zoom(1)));
  let drag=null;
  frame.onpointerdown=e=>{if(e.pointerType!=='mouse'||e.target.closest('button')||scale===1)return;drag=[e.clientX,e.clientY,frame.scrollLeft,frame.scrollTop];frame.setPointerCapture(e.pointerId)};
  frame.onpointermove=e=>{if(drag){frame.scrollLeft=drag[2]+drag[0]-e.clientX;frame.scrollTop=drag[3]+drag[1]-e.clientY}};
  frame.onpointerup=frame.onpointercancel=()=>drag=null;
}
