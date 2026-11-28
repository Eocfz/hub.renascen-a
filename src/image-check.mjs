export async function confirmImage(file){
  if(!file||!file.size||file.size>10485760)throw Error('Selecione uma imagem de até 10 MB.');
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const matches=(start,arr)=>arr.every((v,i)=>bytes[start+i]===v);
  const mime=matches(0,[137,80,78,71,13,10,26,10])?'image/png':matches(0,[255,216,255])?'image/jpeg':matches(0,[82,73,70,70])&&matches(8,[87,69,66,80])?'image/webp':null;
  if(!mime||mime!==file.type)throw Error('O conteúdo do arquivo não corresponde ao formato de imagem informado.');
}
