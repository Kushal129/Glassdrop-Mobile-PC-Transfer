'use strict';
const http=require('http'), os=require('os'), path=require('path'), crypto=require('crypto');
const fs=require('fs'), disk=fs.promises, udp=require('dgram');
const {spawn}=require('child_process');
const clip=require('./clipboard'), ws=require('./websocket');
const port=Number(process.env.PORT || 47474);
const token=process.env.GLASSDROP_TOKEN || '';
const requireAuth=Boolean(token);
const hostname=os.hostname(), version='1.0.0';
const id=crypto.createHash('sha256').update('GlassDrop:'+hostname).digest('hex').slice(0,24);
let desktopPath;
function addresses() {
  const list=[];
  for(const [name,entries] of Object.entries(os.networkInterfaces())) {
    for(const {family,internal,address,netmask} of entries || []) {
      if(internal || family!=='IPv4') continue;
      const mask=netmask.split('.');
      const broadcast=address.split('.').map((v,i)=>v|(~mask[i]&255)).join('.');
      const rank=/vmware|virtual|hyper-v|vbox|wsl/i.test(name)?4:
        /^(192\.168|10|172)\./.test(address)?0:address.startsWith('100.')?1:2;
      list.push({address,broadcast,rank});
    }
  }
  return list.sort((a,b)=>a.rank-b.rank);
}
function info() {
  return {id,name:hostname,hostname,ips:addresses().map(x=>x.address),port,desktopPath,version,authRequired:requireAuth};
}
function discovery() {
  const socket=udp.createSocket('udp4');
  const packet=()=>Buffer.from(JSON.stringify({type:'GLASSDROP_PC',...info()}));
  socket.on('error',e=>console.warn('Discovery:',e.message));
  socket.on('message',(b,r)=>{
    if(b.toString().trim()==='GLASSDROP_DISCOVER' && r.port) socket.send(packet(),r.port,r.address,()=>{});
  });
  socket.bind(47475,'0.0.0.0',()=>{
    try {socket.setBroadcast(true)} catch {return}
    setInterval(()=>{
      const message=packet();
      for(const {address,broadcast} of addresses()) {
        if(address!==broadcast) socket.send(message,47475,broadcast,()=>{});
      }
    },4000);
  });
}
const historyPath=path.join(__dirname,'history.json');
let items=[];
try {
  const saved=JSON.parse(fs.readFileSync(historyPath,'utf8'));
  if(Array.isArray(saved)) items=saved.slice(0,100);
} catch(e) {if(e.code!=='ENOENT') console.warn('Cannot load history',e.message)}
function record(item) {
  items.unshift(item);
  items.length=Math.min(items.length,100);
  try {
    fs.writeFileSync(historyPath+'.tmp',JSON.stringify(items));
    fs.renameSync(historyPath+'.tmp',historyPath);
  } catch(e) {console.warn('Cannot persist history',e.message)}
}
function changed(state,source) {
  const event={type:'clipboard',...state,source};
  ws.broadcast(event);
  record({...event,text:event.text.slice(0,4096),timestamp:event.updatedAt});
}
function fail(message,status=400) {throw Object.assign(Error(message),{status})}
async function body(req,max=1024*1024) {
  const parts=[];
  let size=0;
  for await(const chunk of req.iterator({destroyOnReturn:false})) {
    if((size+=chunk.length)>max) fail('Body too large',413);
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}
function json(buffer) {
  let value;
  try {value=JSON.parse(buffer.toString())} catch {fail('Invalid JSON')}
  if(!value || typeof value!=='object'||Array.isArray(value)) fail('Expected JSON object');
  return value;
}
const reserved=/^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3]) *(\.|$)/i;
const invalid=/[<>:"/\\|?*\x00-\x1f]/g;
function clean(name) {
  if(typeof name!=='string') fail('Filename required');
  name=path.basename(name).replace(invalid,'').trim().replace(/[. ]+$/,'');
  if(!name || name.length>230) fail('Invalid filename');
  return reserved.test(name)?'_'+name:name;
}
async function create(name) {
  const {name:stem,ext}=path.parse(clean(name));
  for(let i=0;i<10000;i++) {
    const filename=stem+(i?' ('+i+')':'')+ext;
    const target=path.join(desktopPath,filename);
    try {return {filename,path:target,handle:await disk.open(target,'wx')}}
    catch(e) {if(e.code!=='EEXIST') throw e}
  }
  fail('Too many duplicates',409);
}
function multipart(b,type) {
  const match=/;\s*boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(type);
  if(!match) fail('Missing boundary');
  const marker=Buffer.from('\r\n--'+(match[1]||match[2]));
  let pos=marker.length, file, reveal=false;
  if(!b.subarray(0,pos-2).equals(marker.subarray(2))) fail('Invalid multipart');
  while(pos<b.length) {
    const end=b.indexOf('\r\n\r\n',pos);
    if(end<pos || end-pos>16384) fail('Invalid part');
    const headers=b.toString('utf8',pos,end);
    const start=end+4;
    let next=start;
    do {
      next=b.indexOf(marker,next);
      if(next<0) fail('Incomplete multipart');
      pos=next+marker.length;
      if(['--','\r\n'].includes(b.toString('ascii',pos,pos+2))) break;
      next++;
    } while(true);
    const filename=/;\s*filename="([^"]*)"/i.exec(headers)?.[1];
    if(filename) {
      if(file) fail('Send one file');
      file={filename,data:b.subarray(start,next),mimeType:/^content-type: *(.+)$/im.exec(headers)?.[1]};
    } else if(/;\s*name="reveal"/i.test(headers)) reveal=b.toString('utf8',start,next)==='true';
    if(b.toString('ascii',pos,pos+2)==='--') {
      if(!file) fail('Missing file');
      return {...file,reveal};
    }
    pos+=2;
  }
  fail('Incomplete multipart');
}
function launch(program,args) {
  return new Promise((resolve,reject)=>{
    const child=spawn(program,args,{stdio:'ignore',windowsHide:true});
    child.on('error',reject);
    child.once('spawn',()=>{child.unref();resolve()});
  });
}
async function upload(req) {
  const h=req.headers, type=h['content-type']||'';
  let filename=h['x-filename'],mimeType=h['x-mime-type'],reveal=h['x-reveal']==='true',data;
  if(filename) {
    try {filename=decodeURIComponent(filename)} catch {fail('Invalid filename encoding')}
    mimeType ||= type;
  } else {
    const b=await body(req,64*1024*1024);
    let part;
    if(/^multipart\/form-data/i.test(type)) part=multipart(b,type);
    else {
      part=json(b);
      const s=part.base64;
      if(typeof s!=='string'||s.length%4||/[^A-Za-z0-9+/=]/.test(s)||s.includes('=',0)&&s.indexOf('=')!==s.length-(s.endsWith('==')?2:1)) fail('Invalid base64');
      part.data=Buffer.from(s,'base64');
    }
    ({filename,data,mimeType}=part);
    reveal ||= part.reveal===true;
  }
  const target=await create(filename);
  let size=0;
  try {
    try {
      for await(const chunk of data?[data]:req.iterator({destroyOnReturn:false})) {
        size+=chunk.length;
        if(size>2**31) fail('File too large',413);
        await target.handle.write(chunk);
      }
    } finally {await target.handle.close()}
  } catch(e) {await disk.unlink(target.path).catch(()=>{}); throw e}
  const item={id:crypto.randomUUID(),type:'file',filename:target.filename,path:target.path,size,timestamp:Date.now(),
    mimeType:typeof mimeType==='string'?mimeType.slice(0,255):'application/octet-stream'};
  record(item);
  ws.broadcast({type:'file_received',item});
  if(reveal) launch('explorer.exe',['/select,'+item.path]).catch(()=>{});
  clip.showNotification('GlassDrop received a file',item.filename);
  return {ok:true,...item,item};
}

const keys=new Map([['mute',173],['play_pause',179],['vol_up',175],['vol_down',174]]);
async function action(a, value) {
  if(a==='lock') await launch('rundll32.exe',['user32.dll,LockWorkStation']);
  else if(a==='shutdown') {
    await launch('shutdown.exe',['/s','/t','15','/c','GlassDrop requested PC shutdown (15s). Run shutdown /a to cancel.']);
    return {ok:true,message:'PC shutting down in 15s (run shutdown /a to cancel)'};
  }
  else if(a==='reveal_desktop') await launch('explorer.exe',[desktopPath]);
  else if(keys.has(a)) {
    const k=keys.get(a);
    await clip.powershell(`
      Add-Type -Name Media -Namespace GlassDrop -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void keybd_event(byte key,byte scan,uint flags,System.UIntPtr extra);'
      [GlassDrop.Media]::keybd_event(${k},0,0,[UIntPtr]::Zero)
      [GlassDrop.Media]::keybd_event(${k},0,2,[UIntPtr]::Zero)`);
  } else if(a==='screenshot') {
    const base64=await clip.powershell(`
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type -AssemblyName System.Drawing
      $r=[Windows.Forms.Screen]::PrimaryScreen.Bounds
      $bmp=[Drawing.Bitmap]::new($r.Width,$r.Height)
      $g=[Drawing.Graphics]::FromImage($bmp)
      $s=[IO.MemoryStream]::new()
      try {
        $g.CopyFromScreen($r.Location,[Drawing.Point]::Empty,$r.Size)
        $bmp.Save($s,[Drawing.Imaging.ImageFormat]::Png)
        [Console]::Write([Convert]::ToBase64String($s.ToArray()))
      } finally {$g.Dispose(); $bmp.Dispose(); $s.Dispose()}`);
    const png=Buffer.from(base64,'base64');
    const target=await create('GlassDrop-Screenshot-'+Date.now()+'.png');
    try {await target.handle.writeFile(png)} finally {await target.handle.close()}
    return {ok:true,filename:target.filename,path:target.path,size:png.length};
  } else if(a==='set_volume') {
    const level=Math.max(0,Math.min(100,Number(value)));
    if(!Number.isFinite(level)) fail('Invalid volume');
    const scalar=(level/100).toFixed(2);
    await clip.powershell(`
      Add-Type -TypeDefinition @"
      using System.Runtime.InteropServices;
      [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
      interface IAudioEndpointVolume {
        int f(); int g(); int h(); int i();
        int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
        int j(); int GetMasterVolumeLevelScalar(out float pfLevel);
      }
      [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
      interface IMMDevice { int Activate(ref System.Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }
      [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
      interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
      [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
      public class GlassDropAudio {
        public static void Set(float v) {
          var enumerator = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
          IMMDevice dev = null;
          enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
          IAudioEndpointVolume epv = null;
          var iid = typeof(IAudioEndpointVolume).GUID;
          dev.Activate(ref iid, 23, 0, out epv);
          epv.SetMasterVolumeLevelScalar(v, System.Guid.Empty);
        }
      }
"@
      [GlassDropAudio]::Set(${scalar})`);
    return {ok:true,volume:Math.round(level)};
  } else fail('Unknown action');
  return {ok:true};
}
async function recent() {
  const files=[];
  for(const entry of await disk.readdir(desktopPath,{withFileTypes:true})) {
    const name=entry.name;
    if(!entry.isFile()||name.toLowerCase()==='desktop.ini') continue;
    const stat=await disk.lstat(path.join(desktopPath,name)).catch(()=>null);
    if(stat?.isFile()) files.push({name,size:stat.size,mtime:stat.mtimeMs,ext:path.extname(name)});
  }
  return files.sort((a,b)=>b.mtime-a.mtime).slice(0,40);
}
async function download(res,name) {
  if(!name || name!==path.basename(name)||name.replace(invalid,'')!==name||
    /[. ]$/.test(name)||reserved.test(name)) fail('Invalid filename');
  const target=path.resolve(desktopPath,name);
  if(path.dirname(target)!==path.resolve(desktopPath)) fail('Invalid location');
  const stat=await disk.lstat(target);
  if(!stat.isFile()||path.dirname(await disk.realpath(target))!==await disk.realpath(desktopPath)) fail('Unavailable',404);
  const file=await disk.open(target,'r');
  const stream=file.createReadStream();
  stream.on('error',()=>res.destroy());
  res.on('close',()=>stream.destroy());
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':stat.size,
    'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt().toString(16))});
  stream.pipe(res);
}
const page=`<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">
<title>GlassDrop</title><style>
body{background:#000;color:#f6f7ff;font:17px system-ui;display:grid;place-items:center;min-height:95vh}
main{width:min(80vw,480px);padding:6%;border:1px solid #ffffff24;border-radius:32px;background:linear-gradient(145deg,#14212499,#ffffff06)}
b{color:#74f6ce;float:right}h1{letter-spacing:-.04em;font-size:2.5em;overflow-wrap:anywhere}
p{border-top:1px solid #ffffff20;padding-top:16px;color:#b6c2c8}span{float:right;color:white}div{line-height:1.8;font-family:monospace}
</style><main><b id="live">Connecting</b>GlassDrop<h1 id="pc">Desktop</h1>
<p>LAN addresses</p><div id="ips"></div><p>Port<span id="port"></span></p><p>Connected clients<span id="clients"></span></p></main>
<script>
async function update(){
 const set=(id,v)=>document.getElementById(id).textContent=v;
 try{
 const d=await (await fetch('/api/ping',{signal:AbortSignal.timeout(2500)})).json();
 set('pc',d.name);set('ips',d.ips.join(' · ')||'No network');set('port',d.port);set('clients',d.clients);set('live','● Online')
 }catch{set('live','Offline')}
}
update();setInterval(update,3000)</script>`;
function authorized(req) {
  if(!requireAuth) return true;
  return req.headers.authorization==='Bearer '+token;
}
async function route(req,res) {
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Filename, X-Reveal, X-Mime-Type, Authorization');
  res.setHeader('Access-Control-Expose-Headers','Content-Disposition');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method==='OPTIONS') return res.writeHead(204).end();
  const url=new URL(req.url,'http://localhost');
  const key=req.method+' '+url.pathname;
  if(key==='GET /') return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page);
  if(key==='GET /api/ping') return {ok:true,app:'GlassDrop',...info(),platform:process.platform,uptime:process.uptime(),clients:ws.count()};
  if(!authorized(req)) fail('Bearer token required',401);
  switch(key) {
    case 'GET /api/history': return {ok:true,items};
    case 'GET /api/clipboard': return {ok:true,...clip.read()};
    case 'POST /api/clipboard': {
      const {text,source,notify}=json(await body(req));
      if(typeof text!=='string'||text.includes('\0')||!text.isWellFormed()) fail('Invalid clipboard text');
      const state=await clip.write(text,s=>changed(s,typeof source==='string'?source.slice(0,128):'mobile'));
      if(notify===true) clip.showNotification('GlassDrop','Clipboard updated');
      return {ok:true,...state};
    }
    case 'GET /api/desktop-files': return {ok:true,desktopPath,files:await recent()};
    case 'GET /api/download': return download(res,url.searchParams.get('name'));
    case 'POST /api/upload': return upload(req);
    case 'POST /api/pc-action': {
      const payload=json(await body(req));
      return action(payload.action, payload.value);
    }
    case 'POST /api/open-url': {
      const {url:raw}=json(await body(req));
      if(typeof raw!=='string'||!/^https?:\/\//i.test(raw)||/[\s\\\x00-\x1f]/.test(raw)||!URL.canParse(raw)) fail('Invalid URL');
      const u=new URL(raw);
      if(!['http:','https:'].includes(u.protocol)||u.username||u.password) fail('Invalid URL');
      await clip.powershell('$url=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())); Start-Process -FilePath $url',u.href);
      return {ok:true};
    }
    default: fail('Unknown endpoint',404);
  }
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json; charset=utf-8');
  try {
    const result=await route(req,res);
    if(!res.headersSent) res.end(JSON.stringify(result));
  } catch(e) {
    req.resume();
    if(res.headersSent) return res.destroy();
    const status=e.status || (e.code==='ENOENT'?404:500);
    if(status===500) console.error(e.message);
    res.writeHead(status).end(JSON.stringify({ok:false,error:e.status?e.message:status===404?'Not found':'Operation failed'}));
  }
});
server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>socket.destroy());
  if(!URL.canParse(req.url,'http://localhost')) return socket.destroy();
  const u=new URL(req.url,'http://localhost');
  if(requireAuth && !authorized(req) && u.searchParams.get('token')!==token) return socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
  ws.upgrade(req,socket,head);
});
async function start() {
  desktopPath=await clip.powershell("[Console]::Write([Environment]::GetFolderPath('Desktop'))").catch(()=>'') || path.join(os.homedir(),'Desktop');
  await disk.mkdir(desktopPath,{recursive:true});
  server.listen(port,'0.0.0.0',()=>{
    const d=info();
    console.log('\n  GlassDrop PC Server is running!');
    console.log('  PC Name :',d.name);
    console.log('  LAN IPs :',d.ips.join(', '));
    console.log('  Port    :',d.port,'(UDP discovery: 47475)');
    console.log('  Desktop :',d.desktopPath);
    console.log('  Auth    :',requireAuth?'Bearer token enabled':'Open on local LAN (set GLASSDROP_TOKEN to lock)');
    if(requireAuth) console.log('  Token   :',token);
    console.log('  Status  : http://localhost:'+d.port+'\n');
    discovery();
    clip.poll(s=>changed(s,'pc'));
  });
}
if(require.main===module) start();

