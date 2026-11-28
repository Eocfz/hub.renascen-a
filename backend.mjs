import {config} from './config.mjs';
export async function createBackend(){if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url)||!/^sb_publishable_/.test(config.publishableKey))return null;
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');return createClient(config.url,config.publishableKey,{auth:{storage:window.sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});}
export async function query(client,table,campaign,filter={}){let q=client.from(table).select('*');if(campaign)q=q.eq(table==='ren_campaigns'?'id':'campaign_id',campaign);for(const [k,v] of Object.entries(filter))q=q.eq(k,v);const {data,error}=await q;if(error)throw error;return data;}
export async function rpc(client,name,payload){const {data,error}=await client.rpc(name,payload);if(error)throw error;return data;}
