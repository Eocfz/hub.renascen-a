// Matching uses SHA-256 of bytes, never filename, ETag or size alone.
export const sha=async f=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
export const extension=f=>({'image/png':'png','image/webp':'webp','image/jpeg':'jpg'}[f.type]);
export function stablePath(c,h,ext){if(!/^[0-9a-f-]{36}$/.test(c)||! /^[0-9a-f]{64}$/.test(h)||!['png','webp','jpg'].includes(ext))throw Error('Identificador inválido');return `${c}/${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}.${ext}`;}
export async function matchExisting(file,expected,candidates,download,cache=new Map()){
 const matches=[];let uncertain=false;
 for(const o of candidates){if(o.size!=null&&Number(o.size)!==file.size)continue;
  try{if(!cache.has(o.path))cache.set(o.path,await sha(await download(o.path)));if(cache.get(o.path)===expected)matches.push(o.path);}catch{uncertain=true;}
 }
 return {path:matches[0]||null,matches:matches.length,uncertain};
}
