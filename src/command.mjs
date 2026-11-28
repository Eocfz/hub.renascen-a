import {query,rpc} from './backend.mjs';
import {element,field,button} from './terminal.mjs';
import {artNode} from './art-v31.mjs';
export const masterRoutes={dashboard:'Central de Comando',admin:'Controle da campanha',ficha:'Ficha do operador',habilidades:'Habilidades',inventario:'Inventário',base:'Almoxarifado',oficina:'Bancada',cartas:'Catálogo de cartas',receitas:'Administração da Oficina',melhorias:'Melhorias da Base',assets:'Arquivo visual',revisao:'Revisão de fichas',mapa:'Mapa e jornadas',campo:'Sobrevivência',documentos:'Arquivo documental',ajustes:'Preferências'};
export async function dashboard(panel,{client,campaign,go,selectCharacter,art}){
  const [[state],operators,resources,stock,projects,improvements,events]=await Promise.all([
    query(client,'ren_campaigns',campaign),query(client,'ren_characters',campaign),query(client,'ren_resources',campaign),
    query(client,'ren_stock',campaign),query(client,'ren_projects',campaign),query(client,'ren_improvements',campaign),query(client,'ren_field_events',campaign)
  ]);
  panel.append(element('p',state.name+' · Dia '+(state.day??'—'),'eyebrow'));
  const metrics=element('div',null,'metrics');
  for(const [label,value] of [['Atenção regional',(state.regional_attention??'—')+'/6'],['Oficina','Tier '+state.workshop_tier],['Projetos abertos',projects.filter(x=>!x.completed).length],['Tipos em estoque',stock.filter(x=>x.qty>0).length],['Melhorias ativas',improvements.filter(x=>x.status==='ativa').length]]){
    const cell=element('div',null,'metric');cell.append(element('small',label),element('strong',value));metrics.append(cell)
  }
  panel.append(metrics,element('h2','Efetivo da operação'));const grid=element('div',null,'operator-grid');panel.append(grid);
  const picker=()=>document.querySelector('#nav select[aria-label="Personagem"]');
  for(const operator of operators){
    const card=element('article',null,'operator-card');const image=artNode(art,'portrait/'+operator.id,'operator-thumb');if(image)card.append(image);
    card.append(element('h3',operator.name));const r=resources.filter(x=>x.character_id===operator.id&&['pv','pe','san'].includes(x.code));
    card.append(element('p',r.map(x=>x.code.toUpperCase()+' '+(x.current_value??'—')+'/'+(x.maximum??'—')).join(' · ')||'Recursos aguardando revisão.'));
    card.append(button('Abrir ficha de '+operator.name,()=>{if(picker())picker().value=operator.id;selectCharacter(operator.id);go('ficha')}));grid.append(card);
  }
  const log=element('section',null,'section');log.append(element('h2','Últimos eventos'));
  for(const ev of events.sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,6))log.append(element('p','Dia '+(ev.day??'—')+' · '+ev.title));
  if(!events.length)log.append(element('p','Nenhum evento registrado.'));panel.append(log);
  const add=element('details',null,'section');add.append(element('summary','Cadastrar operador'));const k=field(add,'Identificador do operador'),name=field(add,'Nome confirmado'),message=element('p');panel.append(add);
  const save=button('Cadastrar',async()=>{save.disabled=true;try{await rpc(client,'ren_create_operator',{c:campaign,k:k.value.trim(),label:name.value.trim()});message.textContent='Operador cadastrado. Reabra a campanha para atualizar o seletor.';k.value='';name.value=''}catch{message.textContent='Cadastro recusado. Confira o identificador e a campanha.'}finally{save.disabled=false}});add.append(save,message);
}
export async function transferArt(panel,{client,campaign,notice}){
  const [slots,assets,campaigns,members]=await Promise.all([query(client,'ren_visual_slots',campaign),query(client,'ren_assets',campaign),query(client,'ren_campaigns'),query(client,'ren_members',null,{role:'master',active:true})]);
  const targets=campaigns.filter(c=>c.id!==campaign&&members.some(m=>m.campaign_id===c.id));
  if(!targets.length||!slots.length)return;
  const box=element('details',null,'section');box.append(element('summary','Transferir arte revisada para outra campanha'));panel.append(box);
  const slot=field(box,'Arte vinculada','select',slots.map(s=>[s.slot,s.slot]));
  const target=field(box,'Campanha de destino','select',targets.map(c=>[c.id,c.name]));
  const visibility=field(box,'Audiência após revisão','select',[['master','Mestre'],['owner','Dono da ficha'],['members','Membros']]);
  const owner=field(box,'ID da ficha de destino (para retratos ou audiência individual)');
  const preview=element('img',null,'v311-preview');preview.hidden=true;box.append(preview);
  let seen=null,blob=null,seq=0;
  slot.onchange=()=>{seq++;seen=null;blob=null;preview.hidden=true;preview.removeAttribute('src')};
  const check=button('Examinar imagem',async()=>{const n=++seq;check.disabled=true;try{
    const s=slots.find(x=>x.slot===slot.value),asset=assets.find(x=>x.id===s.asset_id);const {data,error}=await client.storage.from('ren-cards-v3').download(asset.object_path);
    if(error)throw error;if(n!==seq)return;
    const u=URL.createObjectURL(data);preview.onload=()=>{URL.revokeObjectURL(u);if(n===seq){seen=s.slot;blob=data;preview.hidden=false}};preview.onerror=()=>{URL.revokeObjectURL(u);notice('Falha na leitura da imagem.')};preview.alt=asset.alt||s.slot;preview.src=u;
  }catch{notice('A imagem não pôde ser carregada.')}finally{check.disabled=false}});
  const save=button('Vincular cópia autorizada',async()=>{if(!blob||seen!==slot.value){notice('Examine a imagem selecionada primeiro.');return}
    if(!confirm('Liberar esta imagem para a audiência escolhida na campanha de destino?'))return;box.inert=true;
    try{const slotName=slot.value,t=target.value,v=visibility.value,k=owner.value.trim()||null;
      const existing=await query(client,'ren_visual_slots',t,{slot:slotName});
      if(existing.length)throw Error('O destino já possui este slot. O vínculo foi preservado.');
      if((slotName.startsWith('prop/')||slotName.startsWith('improvement/')||slotName==='map/karsk'||/^module\/(admin|cartas|receitas|assets|revisao|melhorias)$/.test(slotName))&&v!=='master')throw Error('Esta imagem exige audiência Mestre.');
      const s=slots.find(x=>x.slot===seen),a=assets.find(x=>x.id===s.asset_id);
      const ext={ 'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[blob.type];if(!ext)throw Error('Formato não aceito.');
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));const hash=[...digest].map(b=>b.toString(16).padStart(2,'0')).join('');
      const id=hash.slice(0,8)+'-'+hash.slice(8,12)+'-'+hash.slice(12,16)+'-'+hash.slice(16,20)+'-'+hash.slice(20,32);
      const path=t+'/'+id+'.'+ext;const bucket=client.storage.from('ren-cards-v3');const upload=await bucket.upload(path,blob,{upsert:false,contentType:blob.type});
      if(upload.error){const remote=await bucket.download(path);if(remote.error||!remote.data)throw upload.error;const actual=new Uint8Array(await crypto.subtle.digest('SHA-256',await remote.data.arrayBuffer()));if(!actual.every((b,i)=>b===digest[i]))throw Error('Conflito de arquivo no destino.');}
      await rpc(client,'ren_link_new_visual',{c:t,s:slotName,path,description:a.alt||slotName,k,visibility:v});notice('Arte vinculada no destino.');
    }catch(e){notice(e.message||'Transferência não confirmada.')}finally{box.inert=false}
  });box.append(check,save);
}
