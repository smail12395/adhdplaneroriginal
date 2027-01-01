const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'release12');
const installer = path.join(output, 'ADHD-Planner-Setup.exe');
const site = path.join(output, 'download-site');
const pkg = require('../package.json');
if (!fs.existsSync(installer)) throw new Error('Build the NSIS installer first with npm run build.');
const bytes = fs.readFileSync(installer);
if (bytes.subarray(0,2).toString() !== 'MZ') throw new Error('Installer is not a Windows executable.');
const digest = crypto.createHash('sha256').update(bytes).digest('hex');
// The bundle is self-contained. Deploy the entire directory to a static host.
async function main() {
let url = './ADHD-Planner-Setup.exe';
if (process.env.DESKTOP_DOWNLOAD_URL) {
  const configured = new URL(process.env.DESKTOP_DOWNLOAD_URL);
  if (configured.protocol !== 'https:' || configured.username || configured.password)
    throw new Error('DESKTOP_DOWNLOAD_URL must be a public HTTPS URL without credentials.');
  const response = await fetch(configured.href, { redirect: 'follow' });
  if (!response.ok || new URL(response.url).protocol !== 'https:')
    throw new Error('Configured download URL did not return a successful HTTPS download.');
  const hash = crypto.createHash('sha256');
  for await (const chunk of response.body) hash.update(chunk);
  if (hash.digest('hex') !== digest) throw new Error('Hosted installer does not match the generated installer.');
  url = configured.href;
}
const escape = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const template = fs.readFileSync(path.join(root,'download','index.template.html'),'utf8');
fs.mkdirSync(site,{recursive:true});
fs.copyFileSync(installer,path.join(site,'ADHD-Planner-Setup.exe'));
fs.copyFileSync(path.join(root,'build','icon.png'),path.join(site,'icon.png'));
fs.writeFileSync(path.join(site,'index.html'),template.replaceAll('{{DOWNLOAD_URL}}',escape(url))
  .replaceAll('{{VERSION}}',escape(pkg.version)).replaceAll('{{SHA256}}',digest));
fs.writeFileSync(path.join(site,'SHA256.txt'),digest+'  ADHD-Planner-Setup.exe\n');
console.log('Download bundle:',site,'link:',url);

}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
