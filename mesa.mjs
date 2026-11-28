import {unseal} from './mesa-image.mjs';
import {element as e,button,field} from './terminal.mjs';
import {query,rpc} from './backend.mjs';
import {totals,modifierPanel} from './modifiers.mjs';
import {artNode,portraitPanel} from './art-v31.mjs';
import {markdown} from './markdown.mjs';
import {bundled} from './mesa-assets.mjs';

const attributes=['AGI','FOR','INT','PRE','VIG'];
const titles={pv:'Vida',pe:'Esforço',san:'Sanidade',energia:'Energia',acoes:'Ações de sobrevivência'};
const defenses=['Defesa','Esquiva','Bloqueio','Deslocamento'];
const display=value=>value??'—';
function details(parent,label){const box=e('details');box.append(e('summary',label));parent.append(box);return box}
function heading(parent,text){const h=e('div',null,'sectionhead');h.append(e('h2',text));parent.append(h)}
export function menu(nav,routes,role,go){
 const groups=role==='master'?[['Sessão',['dashboard','mapa','campo','documentos']],['Operadores',['ficha','habilidades','inventario']],['Base e Oficina',['base','oficina','melhorias']],['Administração',['admin','cartas','receitas','assets','revisao','ajustes']]]:[['Operador',['ficha','habilidades','inventario','documentos']],['Operação',['base','oficina','mapa','campo','resumo','ajustes']]];
 for(const [name,keys] of groups){const group=details(nav,name);group.open=name==='Sessão'||role!=='master';for(const k of keys){if(!routes[k])continue;const b=button(routes[k],()=>go(k));b.dataset.route=k;group.append(b)}}
}
export async function chooseTable(panel,choices,memberships,ctx){
 const official=choices.filter(c=>c.mesa_oficial===true);
 if(official.length===1)return ctx.enter(official[0].id,memberships);
 if(official.length){panel.append(e('h2','Suas mesas'));for(const c of official)panel.append(button(c.name,()=>ctx.enter(c.id,memberships)));return}
 const origins=choices.filter(c=>memberships.some(m=>m.role==='master'&&m.campaign_id===c.id));
 if(!origins.length){panel.append(e('p','O mestre precisa vincular sua conta a uma ficha da mesa oficial.'));return}
 if(choices.some(c=>typeof c.mesa_oficial!=='boolean')){panel.append(e('p','Instale a atualização 018 no Supabase e entre novamente.'));return}
 panel.append(e('h2','Ativar a mesa oficial'),e('p','Escolha a campanha em que você já é mestre. A ativação cria as sete fichas, integra as artes e mantém o histórico anterior na campanha de origem.'));
 const source=field(panel,'Campanha de origem','select',origins.map(c=>[c.id,c.name]));
 const day=field(panel,'Dia de sobrevivência atual');day.type='number';day.min='1';day.step='1';day.required=true;
 const start=button('Ativar Operação Código Makarov',async()=>{if(!day.reportValidity())return;start.disabled=true;try{await rpc(ctx.client,'ren_abrir_mesa',{origem:source.value,dia_inicial:Number(day.value)});await ctx.refresh()}catch(err){ctx.notice(err.message||'Falha ao ativar a mesa. Tente novamente.');start.disabled=false}});
 panel.append(start);
}
export async function officialArt(client,campaign,route,character,art,data){
 for(const [slot,file] of Object.entries(bundled))if(!art.has(slot))art.set(slot,{url:new URL('../assets/'+file,import.meta.url).href,alt:''});
 let slots=[];
 if(route==='ficha')slots=['portrait/'+character,'portrait/'+character+'/costas'];
 if(route==='dashboard')slots=(await query(client,'ren_characters',campaign)).map(c=>'portrait/'+c.id);
 if(route==='oficina')slots=['icon/encaixe-sincronizacao-perfeita','icon/encaixe-convergencia'];
 if(route==='melhorias')slots=[...data.map(x=>'improvement/'+x.id),'prop/ufg-2-helios-bastion/frente','prop/ufg-2-helios-bastion/verso'];
 if(route==='mapa')slots=[...data[0].map(x=>'location/'+x.id),'map/karsk'];
 slots=slots.filter(s=>!art.has(s));
 if(slots.length){const tickets=await rpc(client,'ren_mesa_arte',{c:campaign,slots});await Promise.all(tickets.map(async r=>{try{const url=await unseal(r.imagem);art.set(r.slot,{url,alt:r.slot.startsWith('portrait/')?'Retrato do operador':''})}catch{ /* A ficha continua disponível se a imagem não responder. */ }}))}
}
export function sheetHead(panel,c,route,go){
 const head=e('header',null,'mesa-head'),id=c.identity||{};head.append(e('p',id['Organização']||'Operador','eyebrow'),e('h2',c.name),e('p',[id['Arquétipo personalizado']||id['Patente ou função'],id['Classe'],id['Nível']?'Nível '+id['Nível']:null,id['Nome do jogador']].filter(Boolean).join(' · ')));
 const tabs=e('nav',null,'tabs');tabs.setAttribute('aria-label','Abas da ficha');
 for(const [key,title] of [['ficha','Ficha'],['habilidades','Habilidades'],['inventario','Inventário'],['documentos','Registros'],['base','Base'],['oficina','Oficina']]){const b=button(title,()=>go(key));if(route===key){b.className='active';b.setAttribute('aria-current','page')}tabs.append(b)}panel.append(head,tabs);
}
function editSheet(box,c,skills,ctx,refresh){
 const form=e('form'),objects={};box.append(form);
 for(const [title,source,keys] of [['Atributos',c.attributes,attributes],['Combate',c.combat,[...new Set([...defenses,'Resistências','Condições',...Object.keys(c.combat||{})])]],['Identificação',c.identity,[...new Set(['Nome do jogador','Arquétipo personalizado','Patente ou função','NEX ou Exposição Paranormal',...Object.keys(c.identity||{})])]]]){
 const group=e('fieldset');group.append(e('legend',title));form.append(group);objects[title]={};for(const key of keys){const i=field(group,key);i.value=source?.[key]??'';if(title==='Atributos'){i.type='number';i.min='0';i.max='99';i.step='1'}objects[title][key]=i}}
 const group=e('fieldset');group.append(e('legend','Perícias'));form.append(group);const lines=new Set();
 function add(s={}){const row=e('div',null,'mesa-edit-skill'),inputs={};for(const [key,title] of [['name','Nome'],['attribute','Atributo'],['grade','Treinamento'],['bonus','Bônus'],['notes','Observação']]){const input=key==='attribute'?field(row,title,'select',['',...attributes].map(a=>[a,a||'—'])):field(row,title);input.value=s[key]??'';if(key==='name')input.required=true;if(key==='bonus'){input.type='number';input.step='1'}inputs[key]=input}row.append(button('Remover perícia',()=>{lines.delete(inputs);row.remove()}));group.append(row);lines.add(inputs)}
 for(const s of skills)add(s);group.append(button('Incluir perícia',()=>add()));const save=e('button','Salvar ficha');save.type='submit';form.append(save);
 form.onsubmit=async ev=>{ev.preventDefault();save.disabled=true;const values=(obj,num=false)=>Object.fromEntries(Object.entries(obj).map(([k,input])=>[k,input.value.trim()===''?null:num||k==='bonus'?Number(input.value):input.value.trim()]));try{await rpc(ctx.client,'ren_mesa_editar_ficha',{c:ctx.campaign,k:c.id,expected:c.sheet_revision??0,attrs:values(objects.Atributos,true),defenses:values(objects.Combate),identity_fields:values(objects.Identificação),skill_rows:[...lines].map(i=>values(i))});await refresh();ctx.notice('Ficha atualizada.')}catch(err){ctx.notice(err.message)}finally{save.disabled=false}};
}
export async function sheet(panel,c,data,ctx,act,refresh){
 const [resources,skills,sections,mods,consumed,states,entries]=data;
 const grid=e('div',null,'sheet mesa-sheet'),left=e('div'),right=e('div',null,'sheet-right');grid.append(left,right);panel.append(grid);
 const portrait=e('div',null,'portrait'),image=portraitPanel(ctx.art,c.id);if(image)portrait.append(image);else portrait.append(e('span',c.name));left.append(portrait);
 const extra=details(panel,'Recursos de campo e ajustes');extra.className='mesa-fold';
 for(const code of Object.keys(titles)){const r=resources.find(x=>x.code===code);if(!r)continue;const base=['pv','pe','san'].includes(code),dest=base?left:extra;
 const block=e('div',null,'res '+code);block.dataset.code=code;const head=e('div',null,'res-head'),label=e('span');label.append(e('strong',code.toUpperCase()),document.createTextNode(titles[code]));head.append(label,e('b',display(r.current_value)+' / '+display(r.maximum)));block.append(head);
 const line=e('div',null,'meterrow');const change=(label,delta)=>{const b=button(label,async()=>{b.disabled=true;try{await rpc(ctx.client,'ren_resource_current',{c:ctx.campaign,k:c.id,r:code,expected:r.revision,amount:r.current_value+delta});await refresh()}catch(err){await refresh();ctx.notice(err.code==='40001'?'Outro dispositivo alterou este recurso. Confira o valor atualizado.':err.message)}});b.setAttribute('aria-label',(delta>0?'Aumentar ':'Diminuir ')+titles[code]);b.disabled=r.current_value==null||(delta<0?r.current_value<=0:r.maximum!=null&&r.current_value>=r.maximum);return b};
 const bar=e('progress');bar.max=Math.max(1,r.maximum??1);bar.value=r.current_value??0;bar.setAttribute('aria-label',titles[code]);line.append(change('−',-1),bar,change('+',1));block.append(line);dest.append(block);
 const opts=details(extra,titles[code]+' · ajuste de valor');const val=field(opts,'Valor atual');val.type='number';val.min=0;val.step=1;val.required=true;if(r.maximum!=null)val.max=r.maximum;val.value=r.current_value??'';
 opts.append(button('Aplicar valor',async()=>{if(!val.reportValidity())return;try{await rpc(ctx.client,'ren_resource_current',{c:ctx.campaign,k:c.id,r:code,expected:r.revision,amount:Number(val.value)});await refresh()}catch(err){ctx.notice(err.message)}}));
 if(ctx.role==='master'){const limit=field(opts,'Pontos acima do máximo base');limit.type='number';limit.min=0;limit.value=r.reference_maximum!=null?r.maximum-r.reference_maximum:0;const why=field(opts,'Motivo da exceção');opts.append(button('Aplicar limite temporário',async()=>{if(!limit.reportValidity()||!why.value.trim())return;try{await rpc(ctx.client,'ren_limit_exception',{c:ctx.campaign,k:c.id,r:code,expected:r.revision,extra:Number(limit.value),reason:why.value.trim()});await refresh()}catch(err){ctx.notice(err.message)}}))}
 }
 heading(left,'Atributos');const attrs=e('div',null,'attrs'),scores=totals(c.attributes||{},mods);for(const key of attributes){const box=e('div',key,'attr');box.append(e('strong',display(scores[key])));attrs.append(box)}left.append(attrs);
 const needs=e('div',null,'needs');const day=states[0]?.day;
 for(const [code,title,slot] of [['agua','Água','water'],['comida','Comida','food']]){const used=consumed.find(x=>x.day===day&&x.kind===code);const b=button('',()=>{const d=e('dialog');d.className='mesa-consume';d.append(e('h2',title+' · Dia '+day),e('p','De onde retirar uma unidade?'));for(const [source,label] of [['mochila','Minha mochila'],['base','Estoque da base']])d.append(button(label,()=>{d.close();act('ren_consume',{kind:code,source})}));d.append(button('Cancelar',()=>d.close()));d.onclose=()=>d.remove();document.body.append(d);d.showModal()});const icon=artNode(ctx.art,'icon/'+slot,'icon');if(icon)b.append(icon);const label=e('span',title.toUpperCase());label.append(e('small',used?'Consumida · '+used.source:'Registrar consumo'));b.append(label);b.disabled=!!used||!day;if(used)b.className='checked';needs.append(b)}left.append(needs,e('p',day?'Dia '+day:'O mestre precisa definir o dia da operação.','hint'));
 heading(right,'Perícias');right.append(e('p','Role os dados na mesa.','hint'));for(const s of skills.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))){const row=e('div',null,'skill'),name=e('span',s.name,'skillname');name.append(e('small',s.attribute||s.grade||''));const score=scores[s.attribute],bonus=s.bonus==null?null:s.bonus+mods.filter(m=>m.active&&m.kind==='perícia'&&m.target===s.name&&m.duration!=='situacional').reduce((v,m)=>v+m.amount,0);const formula=e('span',score===0?'2↓':String(display(score)),'formula');const die=artNode(ctx.art,'icon/d20','icon');if(die){die.alt='d20';formula.append(die)}else formula.append(e('small','d20'));formula.append(e('b',bonus==null?'—':(bonus>=0?'+':'')+bonus));row.append(name,formula);right.append(row)}
 if(!skills.length)right.append(e('p','Graduações aguardando registro.','hint'));heading(right,'Defesas');const def=e('div',null,'defenses');for(const key of defenses){const d=e('div');d.append(e('small',key),e('strong',display(c.combat?.[key])));def.append(d)}right.append(def);heading(right,'Resistências');right.append(e('p',c.combat?.Resistências||'Sem valor registrado.'));heading(right,'Condições');const conditions=entries.filter(x=>['condição','ferimento'].includes(x.category));if(c.combat?.Condições)right.append(e('p',c.combat.Condições));for(const r of conditions){const d=details(right,r.title);d.append(markdown(r.body))}if(!conditions.length&&!c.combat?.Condições)right.append(e('p','Sem condição registrada.','hint'));
 modifierPanel(extra,ctx,c.attributes||{},skills,mods,refresh);
 if(sections.length){const files=details(panel,'Dossiê do operador');files.className='mesa-fold';for(const s of sections.sort((a,b)=>a.section_no-b.section_no)){const d=details(files,s.title+(s.audience==='master'?' · Mestre':''));d.append(markdown(s.body))}}
 if(ctx.role==='master'){const admin=details(panel,'Editar ficha e vincular jogador');admin.className='mesa-fold';editSheet(details(admin,'Identificação, atributos e perícias'),c,skills,ctx,refresh);(await import('./sheet-admin.mjs')).masterControls(admin,{...ctx,resources,refresh})}
}
