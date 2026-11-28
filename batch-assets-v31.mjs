import {query,rpc} from './backend.mjs';
import {sha,extension,stablePath,matchExisting} from './recovery-v311.mjs';
const n=(t,v)=>{const e=document.createElement(t);if(v!=null)e.textContent=v;return e};
const button=(v,fn)=>{const e=n('button',v);e.type='button';e.onclick=fn;return e};
const errorText=e=>[e?.message||String(e),e?.code,e?.details,e?.hint].filter(Boolean).join(' · ');
export function batchAssets(panel,{client,campaign,chars,notice,refresh}){
 const box=n('section');box.className='section v31-batch';
 box.append(n('h2','Recuperação e importação · V3.1.1'),n('p','Selecione a pasta asset_import. A conferência compara o SHA-256 dos arquivos originais com objetos privados sem vínculo. Nenhuma publicação é feita nesta operação.'));
 const input=n('input');input.type='file';input.multiple=true;input.setAttribute('webkitdirectory','');input.setAttribute('aria-label','Pasta asset_import');
 const msg=n('p');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');const list=n('div');const controls=n('div');controls.className='v311-controls';box.append(input,msg,controls,list);panel.append(box);
 const storage=client.storage.from('ren-cards-v3');const download=async path=>{const {data,error}=await storage.download(path);if(error||!data)throw error||Error('Objeto indisponível');return data;};
 input.onchange=async()=>{list.replaceChildren();controls.replaceChildren();input.disabled=true;try{
  const files=new Map(Array.from(input.files).map(f=>[f.name,f]));const mf=files.get('manifest.json');if(!mf)throw Error('manifest.json não encontrado na pasta.');
  const manifest=JSON.parse(await mf.text());if(manifest.version!==1||!Array.isArray(manifest.entries)||manifest.entries.length>500)throw Error('Manifesto inválido.');
  const [slots,drafts,candidates,review]=await Promise.all([query(client,'ren_visual_slots',campaign),rpc(client,'ren_cards_drafts',{c:campaign}),rpc(client,'ren_asset_recovery_candidates',{c:campaign}),rpc(client,'ren_review_list',{c:campaign})]);
  if(!box.isConnected)return;const documentary=review.length>0;const items=[],seen=new Set();
  for(const x of manifest.entries){if(!/^[a-z0-9][a-z0-9/_-]{0,119}$/.test(x.id)||!['card','visual'].includes(x.kind)||!files.has(x.file)||seen.has(x.id)||!/^[0-9a-f]{64}$/.test(x.sha256))continue;seen.add(x.id);
   const draft=drafts.find(d=>d.id===x.id),existing=x.kind==='card'?draft?.data?.image_path:slots.find(s=>s.slot===x.id);const unavailable=x.kind==='card'?!draft:!!x.owner&&!documentary&&!chars.some(c=>c.id===x.owner);
   const row=n('label');row.className='v31-import-row';const check=n('input');check.type='checkbox';check.disabled=!!existing||unavailable||!!x.blocked;check.checked=!check.disabled;
   const mismatch=x.kind==='card'&&!!draft?.original?.imagem?.sha256&&draft.original.imagem.sha256!==x.sha256;
   const txt=n('span',`${x.name} · ${x.id}${existing?' · já vinculado':unavailable?' · falta ficha/rascunho':x.blocked?' · bloqueado para revisão':''}${mismatch?' · hash diferente da fonte digitalizada':''}`);row.append(check,txt);list.append(row);items.push({x,check,draft,mismatch,file:files.get(x.file),txt});
  }
  const allowNew=n('input');allowNew.type='checkbox';const allowLabel=n('label',' Enviar também imagens que não existem no Storage (opcional)');allowLabel.prepend(allowNew);
  const release=n('input');release.type='checkbox';release.disabled=documentary;const releaseLabel=n('label',documentary?' Campanha documental: somente mestre.':' Liberar apenas sugestões neutras e retratos ao dono (opcional)');releaseLabel.prepend(release);
  const scan=button('Conferir e recuperar selecionados',async()=>{
   const chosen=items.filter(i=>i.check.checked&&!i.check.disabled);if(!chosen.length){msg.textContent='Nenhum arquivo selecionado.';return;}
   scan.disabled=input.disabled=allowNew.disabled=true;release.disabled=true;const newAllowed=allowNew.checked,releaseAllowed=!documentary&&release.checked;for(const i of items)i.check.disabled=true;
   const cache=new Map(),used=new Set(),plans=[];let errors=0,skipped=0,ok=0,reused=0,uploaded=0;
   try{
    for(const [idx,i] of chosen.entries()){
     if(!box.isConnected)return;msg.textContent=`Conferindo ${idx+1}/${chosen.length}: ${i.x.name}`;
     try{const {x,file}=i;const ext=extension(file);if(!ext||file.size>10485760||await sha(file)!==x.sha256)throw Error('Arquivo inválido ou hash divergente do manifesto');
      const m=await matchExisting(file,x.sha256,candidates.filter(o=>!used.has(o.path)),download,cache);
      if(m.path){used.add(m.path);plans.push({i,path:m.path,ext});i.txt.textContent+=' · SHA-256 confirmado no Storage';}
      else if(m.uncertain){throw Error('Não foi possível verificar todos os candidatos; não será reenviado');}
      else if(newAllowed){plans.push({i,path:null,ext});i.txt.textContent+=' · novo envio necessário';}
      else{i.txt.textContent+=' · sem cópia idêntica; envio novo desabilitado';skipped++;}
     }catch(e){i.txt.textContent+=' · falha: '+errorText(e);errors++;}
    }
    const found=plans.filter(p=>p.path).length,news=plans.length-found;
    msg.textContent=`Conferência: ${found} recuperáveis · ${news} novos · ${skipped} sem cópia · ${errors} falhas.`;
    if(!plans.length||!confirm(`${msg.textContent}\nVincular os arquivos confirmados? ${releaseAllowed?'Audiências sugeridas autorizadas.':'Somente mestre.'}`))return;
    if(plans.some(p=>p.i.mismatch)&&!confirm('Cartas com hash divergente da digitalização anterior: vincular como rascunho, sem publicar?'))return;
    for(const [idx,p] of plans.entries()){
     if(!box.isConnected)return;const {i,ext}=p;const {x,file}=i;msg.textContent=`Vinculando ${idx+1}/${plans.length}: ${x.name}`;
     try{let path=p.path;
      if(!path){path=stablePath(campaign,x.sha256,ext);const {error}=await storage.upload(path,file,{contentType:file.type,upsert:false});if(error){if(await sha(await download(path))!==x.sha256)throw Error('Conflito no caminho de recuperação; nenhum arquivo substituído');reused++;}else uploaded++;}else reused++;
      if(x.kind==='card'){await rpc(client,'ren_card_save',{c:campaign,i:x.id,expected:i.draft.revision,p:{...i.draft.data,image_path:path,filename:file.name}});}
      else{const v=releaseAllowed&&['members','owner'].includes(x.suggested)?x.suggested:'master';await rpc(client,'ren_visual_save',{c:campaign,s:x.id,path,description:x.name,k:x.owner||null,visibility:v});}
      i.txt.textContent+=' · vínculo salvo';i.check.checked=false;ok++;
     }catch(e){i.txt.textContent+=' · falha ao vincular: '+errorText(e);errors++;}
    }
    msg.textContent=`${ok} vínculos salvos · ${reused} objetos reutilizados · ${uploaded} novos envios · ${skipped} sem cópia · ${errors} falhas.`;notice(msg.textContent);controls.append(button('Recarregar painel e conferir vínculos',refresh));
   }catch(e){msg.textContent=errorText(e);}finally{input.disabled=false;input.value='';/* Releitura obrigatória para atualizar revisões e evitar reexecução sobre estado antigo. */scan.disabled=true;msg.append(n('span',' Se precisar tentar novamente, selecione a pasta outra vez.'));}
  });
  controls.append(allowLabel,releaseLabel,scan);msg.textContent=`${items.length} arquivos reconhecidos · ${items.filter(i=>!i.check.disabled).length} disponíveis para conferência · ${candidates.length} objetos órfãos candidatos. Nenhum novo envio por padrão.`;
 }catch(e){msg.textContent=errorText(e);}finally{input.disabled=false;}};
}
