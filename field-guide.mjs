import {element,field,button} from './terminal.mjs';
import {query,rpc} from './backend.mjs';
const subjects=['Ações de Sobrevivência','Energia de Jornada','Alimentação','Hidratação','Descanso','Recuperação','Moral','Cozinha','Caça','Pesca','Leitura','Revisitar Caso','Atenção Regional','Condições ambientais','Procissão dos Antigos','Ringue','Limiar da Alma'];
export async function fieldGuide(panel,{client,campaign,character,role,notice}){
  const events=await query(client,'ren_entries',campaign,{category:'campo'});
  const area=element('section',null,'section');panel.append(area);
  const topic=field(area,'Caderno de sobrevivência','select',subjects.map(s=>[s,s]));
  const list=element('div');area.append(list);
  function draw(){list.replaceChildren();const relevant=events.filter(x=>x.title===topic.value);
    for(const e of relevant){const a=element('article',null,'panel');a.append(element('p',e.body,'text-source'),element('small',new Date(e.updated_at).toLocaleString('pt-BR')));list.append(a)}
    if(!relevant.length)list.append(element('p','Nenhuma orientação ou ocorrência liberada para este assunto.'));
  }topic.onchange=draw;draw();
  if(role!=='master')return;
  const body=field(area,'Orientação ou resultado confirmado na mesa','textarea');
  const audience=field(area,'Audiência do registro','select',[['master','Mestre'],['owner','Ficha selecionada'],['members','Campanha']]);
  let id=crypto.randomUUID();
  const save=button('Registrar no caderno',async()=>{
    if(!body.value.trim()){body.focus();return}save.disabled=true;
    try{const visibility=audience.value,k=visibility==='owner'?character:null;
      if(visibility==='owner'&&!k){notice('Selecione uma ficha na navegação.');return}
      await rpc(client,'ren_entry_save',{c:campaign,k,i:id,expected:null,category_value:'campo',label:topic.value,body_text:body.value,visibility});
      events.unshift({title:topic.value,body:body.value,updated_at:new Date().toISOString()});id=crypto.randomUUID();body.value='';draw();notice('Registro confirmado.');
    }catch{notice('Registro não confirmado. O texto foi preservado.')}finally{save.disabled=false}
  });area.append(save);
}
