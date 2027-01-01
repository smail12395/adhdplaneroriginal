const {createServer}=require('./serve-download.cjs');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const server=createServer();
server.listen(0,'127.0.0.1',async()=>{
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const page=await fetch(base+'/');const html=await page.text();
  if(!html.includes('href="./ADHD-Planner-Setup.exe"'))throw Error('Invalid link');
  const response=await fetch(base+'/ADHD-Planner-Setup.exe');if(!response.ok)throw Error('Download failed');
  const bytes=Buffer.from(await response.arrayBuffer());
  const hash=crypto.createHash('sha256').update(bytes).digest('hex');
  const manifest=fs.readFileSync('release11/download-site/SHA256.txt','utf8');
  if(!manifest.startsWith(hash))throw Error('Checksum mismatch');
  fs.mkdirSync('release11/test-download',{recursive:true});
  fs.writeFileSync('release11/test-download/ADHD-Planner-Setup.exe',bytes);
  console.log('Downloaded',bytes.length,'bytes; SHA-256 matches bundle:',hash);
 }catch(e){console.error(e.message);process.exitCode=1;}finally{server.close();}
});
