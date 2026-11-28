import {query,rpc} from './backend.mjs';
import {element,field,button} from './terminal.mjs';
export async function recipeEditor(panel,{client,campaign,notice}){
  const [recipes,items]=await Promise.all([query(client,'ren_recipes',campaign),query(client,'ren_catalog',campaign)]);
  const materials=items.filter(x=>x.card_audience==='members');
  const editor=element('details',null,'section');editor.append(element('summary','Criar, editar ou arquivar receita nesta campanha'));panel.append(editor);
  const selected=field(editor,'Projeto','select',[['','Novo projeto'],...recipes.map(x=>[x.id,x.name])]);const body=element('div');editor.append(body);
  function draw(){
    body.replaceChildren();const record=recipes.find(x=>x.id===selected.value);
    const id=field(body,'Identificador'),name=field(body,'Nome'),cat=field(body,'Categoria'),tier=field(body,'Tier','select',[['1','I'],['2','II']]);
    const slots=field(body,'Encaixes em ordem, um por linha','textarea');const out=field(body,'Produto associado','select',[['','Pendente'],...materials.map(x=>[x.id,x.name])]);const qty=field(body,'Quantidade do produto');qty.type='number';qty.min=1;
    id.value=record?.id??'';id.readOnly=!!record;name.value=record?.name??'';cat.value=record?.category??'';tier.value=record?.tier??1;slots.value=(record?.slots??[]).join('\n');out.value=record?.output_item??'';qty.value=record?.output_qty??'';
    const lines=element('div');body.append(element('h3','Materiais'),lines);const add=(k='',q='')=>{
      const row=element('div',null,'admin-grid');const m=field(row,'Material','select',[['','Selecione'],...materials.map(x=>[x.id,x.name])]);m.value=k;const number=field(row,'Quantidade');number.type='number';number.min=1;number.value=q;
      row.append(button('Remover material',()=>row.remove()));lines.append(row)
    };for(const [k,q] of Object.entries(record?.cost??{}))if(q>0)add(k,q);
    const visible=field(body,'Estado','select',[['false','Arquivado / em revisão'],['true','Liberado conforme o Tier']]);visible.value=String(record?.approved??false);
    const save=button('Salvar receita',async()=>{const cost={};for(const row of lines.children){const key=row.querySelector('select').value;const n=Number(row.querySelector('input').value);if(!key||!Number.isInteger(n)||n<1||key in cost){notice('Revise os materiais e as quantidades.');return}cost[key]=n}
      const p={name:name.value.trim(),category:cat.value.trim(),tier:Number(tier.value),slots:slots.value.split('\n').map(s=>s.trim()).filter(Boolean),cost,approved:visible.value==='true',output_item:out.value||null,output_qty:qty.value?Number(qty.value):null};
      if(p.approved&&!confirm('Liberar a receita para a audiência autorizada pelo Tier desta campanha?'))return;
      save.disabled=true;
      try{const revision=await rpc(client,'ren_recipe_edit',{c:campaign,i:id.value.trim(),expected:record?.revision??null,p});const saved={...p,id:id.value.trim(),revision};if(record)Object.assign(record,saved);else{recipes.push(saved);const o=element('option',saved.name);o.value=saved.id;selected.append(o)}selected.value=saved.id;selected.selectedOptions[0].textContent=saved.name;notice('Receita salva. Projetos iniciados mantêm seus encaixes originais.');draw()}
      catch(e){notice(e.message||'A gravação não foi confirmada.')}finally{save.disabled=false}
    });body.append(button('Adicionar material',()=>add()),save)
  }selected.onchange=draw;draw();
}
