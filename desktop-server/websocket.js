'use strict';
const crypto = require('crypto');
const peers = new Set();
const limit = 1024*1024;

function send(socket, opcode, payload) {
  if (socket.destroyed || socket.writableEnded) return;
  if (socket.writableLength > 8*limit) return socket.destroy();
  const n = payload.length;
  const h = Buffer.alloc(n<126 ? 2 : n<=65535 ? 4 : 10);
  h[0]=128|opcode;
  h[1]=n<126 ? n : h.length===4 ? 126 : 127;
  if (h.length===4) h.writeUInt16BE(n,2);
  if (h.length===10) h.writeBigUInt64BE(BigInt(n),2);
  socket.write(Buffer.concat([h,payload]));
}
function upgrade(req,socket,head) {
  const key=req.headers['sec-websocket-key'];
  if (req.method!=='GET' || req.headers.upgrade?.toLowerCase()!=='websocket' ||
      !/^[A-Za-z0-9+/]{22}==$/.test(key)) return socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  if (req.headers['sec-websocket-version']!=='13') return socket.end('HTTP/1.1 426 Upgrade Required\r\nSec-WebSocket-Version: 13\r\n\r\n');
  const accept=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
  peers.add(socket);
  let data=Buffer.alloc(0), fragment=0, length=0, alive=true;
  const decoder=new TextDecoder('utf8',{fatal:true});
  const timer=setInterval(()=>{
    if (!alive) return socket.destroy();
    alive=false;
    send(socket,9,Buffer.alloc(0));
  },30000);
  socket.on('close',()=>{clearInterval(timer); peers.delete(socket)});
  function close(code,payload=Buffer.from([code>>8,code&255])) {
    send(socket,8,payload);
    socket.end();
    setTimeout(()=>socket.destroy(),2000).unref();
  }
  function receive(chunk) {
    data=data.length ? Buffer.concat([data,chunk]) : chunk;
    while(data.length>=2 && !socket.writableEnded) {
      const fin=data[0]&128, op=data[0]&15;
      let n=data[1]&127, offset=2;
      if ((data[0]&112)||!(data[1]&128)||![0,1,2,8,9,10].includes(op)||
          (op>=8 && (!fin||n>125))) return close(1002);
      if(n===126) {
        if(data.length<4) return;
        n=data.readUInt16BE(2); offset=4;
        if(n<126) return close(1002);
      } else if(n===127) {
        if(data.length<10) return;
        n=Number(data.readBigUInt64BE(2)); offset=10;
        if(data[2]&128 || n<65536) return close(1002);
      }
      if(n>limit) return close(1009);
      if(data.length<offset+4+n) return;
      const body=data.subarray(offset+4,offset+4+n);
      for(let i=0;i<n;i++) body[i]^=data[offset+(i%4)];
      data=data.subarray(offset+4+n);
      if(op===9) { send(socket,10,body); continue; }
      if(op===10) { alive=true; continue; }
      if(op===8) {
        if(n===1) return close(1002);
        if(n>=2) {
          const c=body.readUInt16BE();
          if(!((c>=1000&&c<=1014&&![1004,1005,1006].includes(c))||(c>=3000&&c<=4999))) return close(1002);
          try { decoder.decode(body.subarray(2)); } catch { return close(1007); }
        }
        return close(1000,body);
      }
      // Client messages are consumed and validated. Commands use HTTP only.
      if(Boolean(op)===Boolean(fragment)) return close(1002);
      fragment ||= op;
      length+=n;
      if(length>limit) return close(1009);
      if(fragment===1) {
        try { decoder.decode(body,{stream:!fin}); } catch { return close(1007); }
      }
      if(fin) { fragment=0; length=0; }
    }
  }
  socket.on('data',receive);
  receive(head);
}
function broadcast(event) {
  const payload=Buffer.from(JSON.stringify(event));
  for(const socket of peers) send(socket,1,payload);
}
module.exports={upgrade,broadcast,count:()=>peers.size};
