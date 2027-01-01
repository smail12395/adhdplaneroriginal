const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../release11/download-site');
const files = {
  '/': ['index.html','text/html; charset=utf-8'],
  '/index.html': ['index.html','text/html; charset=utf-8'],
  '/icon.png': ['icon.png','image/png'],
  '/SHA256.txt': ['SHA256.txt','text/plain; charset=utf-8'],
  '/ADHD-Planner-Setup.exe': ['ADHD-Planner-Setup.exe','application/vnd.microsoft.portable-executable']
};
function createServer() {
  return http.createServer((req,res)=>{
    const entry=files[new URL(req.url,'http://localhost').pathname];
    if (!entry || !['GET','HEAD'].includes(req.method)) {res.writeHead(404).end();return;}
    const file=path.join(root,entry[0]);
    if (!fs.existsSync(file)) {res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':entry[1],'Content-Length':fs.statSync(file).size});
    if(req.method==='HEAD')res.end();
    else fs.createReadStream(file).pipe(res);
  });
}
if(require.main===module) {
  const port=Number(process.env.PORT||4175);
  createServer().listen(port,'127.0.0.1',()=>console.log('Download site: http://127.0.0.1:'+port+'/'));
}
module.exports={createServer};
