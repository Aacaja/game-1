// Produce a self-contained desktop build without a runtime server or CDN.
import {readFileSync,writeFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../demo/'+file,import.meta.url),'utf8');
const html=read('index.html')
  .replace(/<script src="([\w.-]+)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
  .replace(/<link rel="stylesheet" href="([\w.-]+)">/g,(_,file)=>'<style>'+read(file)+'</style>');
writeFileSync(new URL('../Prismatica.html',import.meta.url),html);
