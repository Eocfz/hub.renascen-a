import {rpc} from './backend.mjs';
const decode=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
export async function unseal(ticket){
 const [file,rawKey,iv]=ticket.split('.');
 if(!/^[a-f0-9]{64}$/.test(file))throw Error('Referência visual inválida.');
 const response=await fetch(new URL('../assets/arquivo/'+file+'.bin',import.meta.url));
 if(!response.ok)throw Error('Imagem indisponível.');
 const key=await crypto.subtle.importKey('raw',decode(rawKey),'AES-GCM',false,['decrypt']);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},key,await response.arrayBuffer());
 return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(new Blob([plain],{type:'image/webp'}))});
}
export async function protectedImage(client,campaign,slot){
 const rows=await rpc(client,'ren_mesa_arte',{c:campaign,slots:[slot]});
 if(!rows.length)throw Error('Arte indisponível para este acesso.');
 return unseal(rows[0].imagem);
}
