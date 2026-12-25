'use strict';
const {spawn} = require('child_process');

function powershell(script, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-STA','-Command',
      "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); " + script],
      {windowsHide:true, timeout:20000});
    const output = [];
    child.stdout.on('data', b => output.push(b));
    child.stderr.resume();
    child.on('error', reject);
    child.stdin.on('error', reject);
    child.stdin.end(Buffer.from(input).toString('base64'));
    child.on('close', code => code === 0 ? resolve(Buffer.concat(output).toString()) : reject(Error('Windows operation failed')));
  });
}

const decode = '$value=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())); ';
let cached = {text:'',updatedAt:null};
let queue = Promise.resolve();
function serialize(operation) {
  const result = queue.then(operation);
  queue = result.catch(()=>{});
  return result;
}
function write(text, callback) {
  return serialize(async () => {
    await powershell(decode + 'Add-Type -AssemblyName System.Windows.Forms; if ($value.Length) {[Windows.Forms.Clipboard]::SetText($value)} else {[Windows.Forms.Clipboard]::Clear()}', text);
    cached = {text,updatedAt:Date.now()};
    callback(cached);
    return cached;
  });
}
function poll(callback) {
  let pending = false;
  async function tick() {
    if (pending) return;
    pending = true;
    try {
      await serialize(async () => {
        const text = await powershell('Add-Type -AssemblyName System.Windows.Forms; [Console]::Write([Windows.Forms.Clipboard]::GetText())');
        if (cached.text === text && cached.updatedAt) return;
        const initialized = cached.updatedAt;
        cached = {text,updatedAt:Date.now()};
        if (initialized) callback(cached);
      });
    } catch {} finally { pending = false; }
  }
  tick();
  return setInterval(tick,800);
}
function showNotification(title,message) {
  powershell(decode + `
    $data=ConvertFrom-Json -InputObject $value
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $tip=New-Object Windows.Forms.NotifyIcon
    try {
      $tip.Icon=[Drawing.SystemIcons]::Information
      $tip.Visible=$true
      $tip.ShowBalloonTip(3000,$data.title,$data.message,[Windows.Forms.ToolTipIcon]::Info)
      Start-Sleep -Seconds 4
    } finally { $tip.Dispose() }`,JSON.stringify({title,message})).catch(()=>{});
}
module.exports = {powershell,write,poll,read:()=>cached,showNotification};
