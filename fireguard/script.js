/* ============================================================
   FireGuard 3E — script.js
   Contiene:
     1. QR Code generator (estratto dal file originale)
     2. Funzioni di navigazione / notifica (fallback critici)
     3. Firebase Auth (SDK modulare v10) + Firestore data loaders
   ============================================================ */

/* ──────────────────────────────────────────────────────────
   SEZIONE 1 — QR Code generator
   (codice originale invariato, solo spostato qui da <head>)
   ────────────────────────────────────────────────────────── */
var QRCode=(function(){
'use strict';
var ECC={L:1,M:0,Q:3,H:2};
var MATH=(function(){
  var exp=new Array(256),log=new Array(256);
  for(var i=0;i<8;i++)exp[i]=1<<i;
  for(var i=8;i<256;i++)exp[i]=exp[i-4]^exp[i-5]^exp[i-6]^exp[i-8];
  for(var i=0;i<255;i++)log[exp[i]]=i;
  return{
    glog:function(n){if(n<1)throw new Error('glog('+n+')');return log[n];},
    gexp:function(n){while(n<0)n+=255;while(n>=256)n-=255;return exp[n];},
    multiply:function(a,b){if(a==0||b==0)return 0;return exp[(log[a]+log[b])%255];}
  };
})();
function Poly(num,shift){this.num=num.slice(0);this.shift=shift||0;}
Poly.prototype={
  get:function(i){return this.num[i];},
  len:function(){return this.num.length;},
  mul:function(e){var n=new Array(this.len()+e.len()-1);for(var i=0;i<n.length;i++)n[i]=0;for(var i=0;i<this.len();i++)for(var j=0;j<e.len();j++)n[i+j]^=MATH.multiply(this.get(i),e.get(j));return new Poly(n,0);},
  mod:function(e){if(this.len()-e.len()<0)return this;var r=MATH.gexp(MATH.glog(this.get(0))-MATH.glog(e.get(0)));var n=new Array(this.len());for(var i=0;i<this.len();i++)n[i]=this.get(i);for(var i=0;i<e.len();i++)n[i]^=MATH.multiply(e.get(i),r);return new Poly(n,0).mod(e);}
};
var RSPOLY=(function(){var c={};return function(e){if(c[e])return c[e];var p=new Poly([1],0);for(var i=0;i<e;i++)p=p.mul(new Poly([1,MATH.gexp(i)],0));return(c[e]=p);};})();
var PATS=[[1,1,1,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,1],[1,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,1],[1,0,1,1,1,0,1,0,0,0,0,0,0,0,1,0,1,1,1,0,1],[1,0,1,1,1,0,1,0,0,0,0,0,0,0,1,0,1,1,1,0,1],[1,0,1,1,1,0,1,0,0,0,0,0,0,0,1,0,1,1,1,0,1],[1,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,1],[1,1,1,1,1,1,1,0,1,0,1,0,1,0,1,1,1,1,1,1,1],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0],[1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[1,0,1,1,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[1,0,1,1,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[1,0,1,1,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0]];
var ALIGN=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]];
var BLKS=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]];
function Model(ver,ecc){this.ver=ver;this.ecc=ecc;this.mod=ver*4+17;this.data=[];for(var i=0;i<this.mod;i++){this.data[i]=[];for(var j=0;j<this.mod;j++)this.data[i][j]=null;}this.func=[];for(var i=0;i<this.mod;i++){this.func[i]=[];for(var j=0;j<this.mod;j++)this.func[i][j]=false;}}
Model.prototype={
  isDark:function(r,c){return this.data[r][c]===true;},
  getModuleCount:function(){return this.mod;},
  make:function(){this._setup(0,0);var mask=this._bestMask();this._setup(true,mask);},
  _setup:function(test,mask){this._setupPos();this._setupTiming();this._setupAlign();this._setupFormatInfo(test,mask);if(this.ver>=7)this._setupVerInfo(test);this._mapData(this._createData(),mask);},
  _setupPos:function(){for(var r=0;r<8;r++)for(var c=0;c<8;c++){var v=(r<7&&c<7)?PATS[r][c]:null;if(v!==null){this.data[r][c]=!!v;this.func[r][c]=true;}if(v!==null&&this.mod>8){this.data[this.mod-8+r-1][c]=!!(r<7&&c<7?PATS[6-r+(r<7?0:0)][c]:null);}}for(var i=0;i<21;i++)for(var j=0;j<21;j++){if(PATS[i]&&PATS[i][j]!==undefined&&i<21&&j<21){this.data[i][j]=!!PATS[i][j];this.func[i][j]=true;}}for(var i=0;i<21;i++)for(var j=0;j<21;j++){if(i<this.mod&&j<this.mod&&this.func[i][j]===false&&i<21&&j<21)this.func[i][j]=true;}var me=this;function setFinder(rOff,cOff){for(var r=0;r<7;r++)for(var c=0;c<7;c++){var v=(r==0||r==6||c==0||c==6)?true:(r>=2&&r<=4&&c>=2&&c<=4)?true:false;me.data[rOff+r][cOff+c]=v;me.func[rOff+r][cOff+c]=true;}}setFinder(0,0);setFinder(this.mod-7,0);setFinder(0,this.mod-7);for(var i=0;i<8;i++){if(this.data[7][i]===null){this.data[7][i]=false;this.func[7][i]=true;}if(this.data[i][7]===null){this.data[i][7]=false;this.func[i][7]=true;}if(this.data[this.mod-8][i]===null){this.data[this.mod-8][i]=false;this.func[this.mod-8][i]=true;}if(this.data[i][this.mod-8]===null){this.data[i][this.mod-8]=false;this.func[i][this.mod-8]=true;}if(this.data[7][this.mod-8+i]===null){this.data[7][this.mod-8+i]=false;this.func[7][this.mod-8+i]=true;}if(this.data[this.mod-8+i][7]===null){this.data[this.mod-8+i][7]=false;this.func[this.mod-8+i][7]=true;}}this.data[this.mod-8][8]=true;this.func[this.mod-8][8]=true;},
  _setupTiming:function(){for(var i=8;i<this.mod-8;i++){if(this.data[6][i]===null){this.data[6][i]=(i%2==0);this.func[6][i]=true;}if(this.data[i][6]===null){this.data[i][6]=(i%2==0);this.func[i][6]=true;}}},
  _setupAlign:function(){var pos=ALIGN[this.ver-1]||[];for(var i=0;i<pos.length;i++)for(var j=0;j<pos.length;j++){var r=pos[i],c=pos[j];if(this.func[r][c])continue;for(var dr=-2;dr<=2;dr++)for(var dc=-2;dc<=2;dc++){var v=(dr==-2||dr==2||dc==-2||dc==2)?true:(dr==0&&dc==0)?true:false;this.data[r+dr][c+dc]=v;this.func[r+dr][c+dc]=true;}}},
  _setupFormatInfo:function(test,mask){var data=(ECC[this.ecc]||1)<<3|mask;var d=data;for(var i=0;i<10;i++)d=(d<<1)^((d>>9)*1335);var bits=((data<<10)|d)^21522;for(var i=0;i<6;i++){this.data[8][i]=!!(bits>>(14-i)&1);this.func[8][i]=true;this.data[i][8]=!!(bits>>(14-i)&1);this.func[i][8]=true;}this.data[8][7]=!!(bits>>7&1);this.func[8][7]=true;this.data[8][8]=!!(bits>>6&1);this.func[8][8]=true;this.data[7][8]=!!(bits>>5&1);this.func[7][8]=true;for(var i=9;i<15;i++){this.data[14-i][8]=!!(bits>>(14-i)&1);this.func[14-i][8]=true;}for(var i=0;i<8;i++){this.data[this.mod-1-i][8]=!!(bits>>i&1);this.func[this.mod-1-i][8]=true;this.data[8][this.mod-8+i]=!!(bits>>(7-i)&1);this.func[8][this.mod-8+i]=true;}},
  _setupVerInfo:function(test){var d=this.ver;for(var i=0;i<12;i++)d=(d<<1)^((d>>11)*7973);var bits=(this.ver<<12)|d;for(var i=0;i<18;i++){var v=!!(bits>>i&1);this.data[Math.floor(i/3)][this.mod-11+i%3]=v;this.func[Math.floor(i/3)][this.mod-11+i%3]=true;this.data[this.mod-11+i%3][Math.floor(i/3)]=v;this.func[this.mod-11+i%3][Math.floor(i/3)]=true;}},
  _createData:function(){var buf=[];var bits=0,blen=0;function add(v,n){bits=(bits<<n)|v;blen+=n;while(blen>=8){buf.push((bits>>(blen-8))&255);blen-=8;}}var bytes=[];var t=this._text||'';for(var i=0;i<t.length;i++){var c=t.charCodeAt(i);if(c<128)bytes.push(c);else if(c<2048){bytes.push(192|(c>>6));bytes.push(128|(c&63));}else{bytes.push(224|(c>>12));bytes.push(128|((c>>6)&63));bytes.push(128|(c&63));}}add(4,4);add(bytes.length,8+(this.ver>9?8:0));for(var i=0;i<bytes.length;i++)add(bytes[i],8);var spec=this._spec();var maxDC=this._maxDC(spec);add(0,4);while(blen>0)add(0,1);var pad=[236,17];while(buf.length<maxDC)buf.push(pad[buf.length%2]);return this._interleave(buf,spec);},
  _spec:function(){var b=BLKS[(this.ver-1)*4+(ECC[this.ecc]||1)];var r=[];for(var i=0;i<b.length;i+=3)r.push([b[i],b[i+1],b[i+2]]);return r;},
  _maxDC:function(spec){var n=0;for(var i=0;i<spec.length;i++)n+=spec[i][0]*spec[i][2];return n;},
  _interleave:function(buf,spec){var dc=[],ec=[];var idx=0;for(var i=0;i<spec.length;i++){var cnt=spec[i][0],tot=spec[i][1],dat=spec[i][2];for(var j=0;j<cnt;j++){var blk=buf.slice(idx,idx+dat);idx+=dat;var rs=RSPOLY(tot-dat);var p=new Poly(blk,tot-dat).mod(rs);dc.push(blk);ec.push([]);for(var k=0;k<tot-dat;k++)ec[ec.length-1].push(p.get(k));}}var out=[];var maxDC=Math.max.apply(null,dc.map(function(b){return b.length;}));for(var i=0;i<maxDC;i++)for(var j=0;j<dc.length;j++)if(i<dc[j].length)out.push(dc[j][i]);var maxEC=ec[0].length;for(var i=0;i<maxEC;i++)for(var j=0;j<ec.length;j++)out.push(ec[j][i]);return out;},
  _mapData:function(data,mask){var bitIdx=0;var me=this;function masked(r,c,m){switch(m){case 0:return(r+c)%2==0;case 1:return r%2==0;case 2:return c%3==0;case 3:return(r+c)%3==0;case 4:return(Math.floor(r/2)+Math.floor(c/3))%2==0;case 5:return(r*c)%2+(r*c)%3==0;case 6:return((r*c)%2+(r*c)%3)%2==0;case 7:return((r+c)%2+(r*c)%3)%2==0;}return false;}var bits=[];for(var i=0;i<data.length;i++)for(var b=7;b>=0;b--)bits.push(!!(data[i]>>b&1));for(var right=me.mod-1;right>=1;right-=2){if(right==6)right=5;for(var vert=0;vert<me.mod;vert++){for(var j=0;j<2;j++){var c=right-j,r=((right+1)/2%2==0)?me.mod-1-vert:vert;if(me.func[r][c])continue;var bit=(bitIdx<bits.length)?bits[bitIdx++]:false;me.data[r][c]=bit^masked(r,c,mask);}}}},
  _bestMask:function(){var best=-1,bestScore=99999;for(var m=0;m<8;m++){this._setup(false,m);var s=this._penalty();if(s<bestScore){bestScore=s;best=m;}}return best;},
  _penalty:function(){var n=0,mod=this.mod,d=this.data;for(var r=0;r<mod;r++){var run=0,cur=null;for(var c=0;c<mod;c++){var v=d[r][c];if(v===cur)run++;else{if(run>=5)n+=run-2;run=1;cur=v;}if(run>=5)n+=run-2;}run=0;cur=null;for(var c=0;c<mod;c++){var v=d[c][r];if(v===cur)run++;else{if(run>=5)n+=run-2;run=1;cur=v;}if(run>=5)n+=run-2;}}for(var r=0;r<mod-1;r++)for(var c=0;c<mod-1;c++){var t=d[r][c];if(t===d[r][c+1]&&t===d[r+1][c]&&t===d[r+1][c+1])n+=3;}var dark=0;for(var r=0;r<mod;r++)for(var c=0;c<mod;c++)if(d[r][c])dark++;var pct=Math.abs(dark*100/(mod*mod)-50)/5;n+=pct*10;return n;}
};
window._QRModel=Model; window._QRECC=ECC; window._QRBLKS=BLKS;
return{
  toDataURL:function(text,opts,cb){
    if(typeof opts==='function'){cb=opts;opts={};}opts=opts||{};
    var ecc=opts.errorCorrectionLevel||'L';var w=opts.width||200;var margin=opts.margin!=null?opts.margin:1;
    try{
      var ver=1;
      for(var v=1;v<=40;v++){var blkIdx=(v-1)*4+(ECC[ecc]||1);if(blkIdx>=BLKS.length)break;var b=BLKS[blkIdx];if(!b)continue;var maxBytes=b[2]*b[0];var bytes=[];for(var i=0;i<text.length;i++){var c=text.charCodeAt(i);if(c<128)bytes.push(c);else if(c<2048){bytes.push(0);bytes.push(0);}else bytes.push(0);}if(maxBytes>=bytes.length+3){ver=v;break;}}
      var qr=new Model(ver,ecc);qr._text=text;qr.make();
      var mc=qr.getModuleCount();var cell=Math.max(1,Math.floor(w/(mc+margin*2)));var side=(mc+margin*2)*cell;
      var cv=document.createElement('canvas');cv.width=cv.height=side;
      var ctx=cv.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,side,side);ctx.fillStyle='#000000';
      for(var r=0;r<mc;r++)for(var c=0;c<mc;c++)if(qr.isDark(r,c))ctx.fillRect((margin+c)*cell,(margin+r)*cell,cell,cell);
      if(cb)cb(null,cv.toDataURL('image/png'));
    }catch(e){if(cb)cb(e);}
  }
};
})();

/* ──────────────────────────────────────────────────────────
   SEZIONE 2 — Navigazione e notifiche (fallback critici)
   ────────────────────────────────────────────────────────── */
window.notifica = function(msg, tipo){
  var el = document.getElementById('toast');
  if(el){ el.textContent=msg; el.style.display='block'; setTimeout(function(){ el.style.display='none'; },3000); }
  else { console.log('[notifica]', msg); }
};

window.S = function(id){
  document.querySelectorAll('.sec').forEach(function(s){ s.classList.remove('active'); });
  var el = document.getElementById(id);
  if(el) el.classList.add('active');
  document.querySelectorAll('.nb').forEach(function(b){ b.classList.remove('active'); });
  var ids=['dashboard','clienti','presidi','schede','import','registro','scadenze','qrcode','schede-blank','rapporti','manuale','ditta','targhette'];
  var i=ids.indexOf(id); if(i>=0) document.querySelectorAll('.nb')[i].classList.add('active');
};

window.openM  = function(id){ var m=document.getElementById(id); if(m) m.classList.add('open'); };
window.closeM = function(id){ var m=document.getElementById(id); if(m) m.classList.remove('open'); };

['renderRegistro','renderClienti','renderPresidi','buildDashboard','renderBianche',
 'renderDePaloTable','salvaLS','aggiornaSelectClienti','ricalcolaFineVitaTutti',
 'renderTipiGrid','aggiornaLSBadge','setCloudStatus','renderGrigliaMesi',
 'calcolaFineVitaModal','tgAggiorna','tgTipo','tgStampa','tgSalva','tgGeneraQR',
 'tgRimuoviSlot','tgClickSlot','tgLoadImg','fcChange',
 'cercaGlobale','chiudiRicerca','eseguiLogout',
 'apriModificaCliente','apriSchedaCliente','apriQRModCliente','apriStoricoCliente',
 'eliminaCliente','generaReportAnnuale','mostraDialogoUnisci','eliminaDuplicatiPresidi',
 'salvaCliente','salvaPresidio','apriSchedaPresidio','eliminaPresidio','apriModaleMese',
 'stampaMesiElenco','apriModalSnapshot','salvaSnapshot','apriModalBackup','eseguiBackupManuale',
 'eseguiMigrazioneCollezioni','apriModalEmail','scaricaFileSoftware',
 'esportaWord','esportaStoricoClientePDF','renderStoricoCliente','ristampaSchedaStorico',
 'eliminaScheda','toggleSessione','vediPresidiFuoriVita',
 'salvaDitta','aggiungiTecnico','caricaTimbro','rimuoviTimbro',
 'salvaM','generaQRpresidio','generaQRcliente',
].forEach(function(fn){ window[fn] = window[fn] || function(){ console.warn('[stub] '+fn+' non ancora definita'); }; });

window._cleanUndef = window._cleanUndef || function(x){ return x; };

/* ──────────────────────────────────────────────────────────
   SEZIONE 3 — Firebase Auth + Firestore (SDK modulare v10)
   ────────────────────────────────────────────────────────── */

/* ATTENZIONE: questo blocco usa import() dinamico per caricare
   l'SDK modulare Firebase come ES module, compatibile con tag
   <script src="script.js"> classici grazie all'IIFE asincrona. */

(async function initFirebase(){
  try {
    const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.4.0/firebase-app.js');
    const {
      getAuth,
      signInWithEmailAndPassword,
      signOut,
      onAuthStateChanged
    } = await import('https://www.gstatic.com/firebasejs/10.4.0/firebase-auth.js');
    const {
      getFirestore,
      collection,
      getDocs,
      doc,
      getDoc,
      addDoc,
      setDoc,
      updateDoc,
      deleteDoc,
      query,
      orderBy,
      where,
      onSnapshot
    } = await import('https://www.gstatic.com/firebasejs/10.4.0/firebase-firestore.js');

    /* ── Inizializza App ── */
    const app  = initializeApp(window.FIREBASE_CONFIG);
    const auth = getAuth(app);
    const db   = getFirestore(app);

    /* Esponi globalmente per uso da altri script */
    window._fbAuth = auth;
    window._fbDb   = db;
    window._fbLib  = { collection, getDocs, doc, getDoc, addDoc, setDoc,
                       updateDoc, deleteDoc, query, orderBy, where, onSnapshot };

    /* ── Login / Logout ── */
    window.eseguiLogin = async function(){
      const email = document.getElementById('login-email').value.trim();
      const pwd   = document.getElementById('login-password').value;
      const errEl = document.getElementById('loginError');
      errEl.style.display='none';
      try {
        await signInWithEmailAndPassword(auth, email, pwd);
      } catch(e) {
        errEl.textContent = tradurciErroreAuth(e.code);
        errEl.style.display = 'block';
      }
    };

    window.eseguiLogout = async function(){
      if(!confirm('Vuoi disconnetterti?')) return;
      await signOut(auth);
    };

    /* ── Auth state observer — BLOCCO REALE ── */
    onAuthStateChanged(auth, function(user){
      const overlay = document.getElementById('loginOverlay');
      if(user){
        /* Utente autenticato: nascondi overlay e carica dati */
        if(overlay) overlay.style.display='none';
        _avviaApp(user);
      } else {
        /* Non autenticato: mostra overlay, non caricare nulla */
        if(overlay) overlay.style.display='flex';
        _pulisciApp();
      }
    });

    /* ── Caricamento dati post-login ── */
    async function _avviaApp(user){
      console.log('[FireGuard] Utente autenticato:', user.email);
      try {
        await Promise.all([
          _caricaClienti(),
          _caricaPresidi(),
          _caricaRegistro(),
          _caricaDitta(),
        ]);
        if(typeof buildDashboard === 'function')    buildDashboard();
        if(typeof renderClienti === 'function')     renderClienti();
        if(typeof renderPresidi === 'function')     renderPresidi();
        if(typeof renderRegistro === 'function')    renderRegistro();
        if(typeof renderGrigliaMesi === 'function') renderGrigliaMesi();
        if(typeof aggiornaSelectClienti === 'function') aggiornaSelectClienti();
      } catch(e) {
        console.error('[FireGuard] Errore caricamento dati:', e);
        notifica('⚠️ Errore caricamento dati da Firestore');
      }
    }

    function _pulisciApp(){
      /* Svuota i contenitori dati in caso di logout */
      ['tbl-clienti','tbl-presidi','dash-reg','dash-est',
       'alerts-dash','mesi-grid-dash','mMesi-body',
       'storico-cli-contenuto'].forEach(function(id){
        var el=document.getElementById(id);
        if(el) el.innerHTML='';
      });
      window._clienti  = [];
      window._presidi  = [];
      window._registro = [];
    }

    /* ── Lettura collezioni Firestore ── */
    async function _caricaClienti(){
      const snap = await getDocs(collection(db, 'clienti'));
      window._clienti = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    async function _caricaPresidi(){
      const snap = await getDocs(collection(db, 'presidi'));
      window._presidi = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    async function _caricaRegistro(){
      const q    = query(collection(db, 'registro'), orderBy('data','desc'));
      const snap = await getDocs(q);
      window._registro = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    async function _caricaDitta(){
      const ref  = doc(db, 'ditta', 'config');
      const snap = await getDoc(ref);
      if(snap.exists()) window._ditta = snap.data();
    }

  } catch(err) {
    console.error('[FireGuard] Errore inizializzazione Firebase:', err);
    var msg = document.getElementById('loginError');
    if(msg){ msg.textContent='Errore configurazione Firebase: '+err.message; msg.style.display='block'; }
  }
})();

/* ── Traduzione errori Firebase Auth in italiano ── */
function tradurciErroreAuth(code){
  var map = {
    'auth/invalid-email':         'Email non valida.',
    'auth/user-not-found':        'Utente non trovato.',
    'auth/wrong-password':        'Password errata.',
    'auth/invalid-credential':    'Credenziali errate. Controlla email e password.',
    'auth/too-many-requests':     'Troppi tentativi. Riprova più tardi.',
    'auth/network-request-failed':'Errore di rete. Controlla la connessione.',
    'auth/user-disabled':         'Account disabilitato.',
  };
  return map[code] || 'Errore: '+code;
}

/* ── Aggiorna data display ── */
(function(){
  var el = document.getElementById('data-oggi');
  if(el){
    var d=new Date();
    var gg=['dom','lun','mar','mer','gio','ven','sab'];
    var mm=['gennaio','febbraio','marzo','aprile','maggio','giugno',
            'luglio','agosto','settembre','ottobre','novembre','dicembre'];
    el.textContent = gg[d.getDay()]+' '+d.getDate()+' '+mm[d.getMonth()]+' '+d.getFullYear();
  }
})();
