var SCR=[
  {k:'ozet',t:'Özet'},
  {k:'fatura',t:'Faturalar',d:['Elektrik','Doğalgaz','Su','Turkcell fatura','Türk Telekom fatura','Aidat']},
  {k:'akbank',t:'Akbank',d:['Avans hesap borcu','Kredi kartı borcu','Kredi 1','Kredi 2']},
  {k:'qmb',t:'QMB',d:['Kredi kartı borcu']},
  {k:'bagkur',t:'Bağkur',d:['Bağkur borcu']},
  {k:'sirket',t:'Şirket',d:['Şirket borcu']},
  {k:'ali',t:'Ali',d:['Ali borcu']}
];
var KEY='borc_takip_v1',D={};
var COL=['#7aa2ff','#4fd1a5','#f2b84b','#ff6b6b','#b794f6','#63d2ff','#ff9f7a'];

var now,AY,BUGUN,AYGUN;
function setDate(){
  now=new Date();
  AY=now.getFullYear()+'-'+(now.getMonth()+1);
  BUGUN=now.getDate();
  AYGUN=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
}
setDate();

function $(id){return document.getElementById(id)}

function ayIndex(ym){
  if(!ym)return -1;
  var p=ym.split('-');
  return parseInt(p[0],10)*12+(parseInt(p[1],10)-1);
}

/* ---------- Veri yardımcıları ---------- */
function tl(n){return(n||0).toLocaleString('tr-TR',{maximumFractionDigits:2})+' ₺'}
function esc(t){return String(t).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function gE(x){return Math.min(x.gun||1,AYGUN)}

/* Bu ay kısmi ödenen tutar */
function kismiVar(x){return x.kismiAy===AY?(x.kismi||0):0}
/* Bu ay hâlâ ödenmesi gereken tutar */
function due(x){
  if(x.odendi===AY)return 0;
  return Math.max(0,(x.aylik||0)-kismiVar(x));
}
function paid(x){
  return x.odendi===AY||((x.aylik||0)>0&&kismiVar(x)>=x.aylik);
}
/* Bu ay toplam ödenen (ilerleme çubuğu için) */
function odenen(x){
  var o=0;
  if(x.odendi===AY){o=x.dusen||0;if(!o&&!kismiVar(x))o=x.aylik||0}
  return o+kismiVar(x);
}
function late(x){return !paid(x)&&x.aylik>0&&gE(x)<BUGUN}
function soon(x){return !paid(x)&&x.aylik>0&&gE(x)>=BUGUN&&(gE(x)-BUGUN)<=5}
function total(x){return x.tutar>0?x.tutar:due(x)}
function all(){var a=[];SCR.forEach(function(s){(D[s.k]||[]).forEach(function(x,idx){a.push({s:s,x:x,idx:idx})})});return a}

/* Ödemeyi geri alırken ana paraya geri eklenecek tutar */
function geriEklenecek(x){
  if(x.tutarDus!==undefined)return x.tutarDus||0;
  // eski veri: tahmin
  return (x.tutar>0||x.taksit>0)?(x.dusen||0):0;
}

/* ---------- Otomatik işlemler ---------- */
/* Sabit aylık tutar (Aidat: her ay otomatik 400 ₺) */
function applySabit(){
  var degisti=false;
  (D.fatura||[]).forEach(function(x){
    if(x.ad==='Aidat'&&!x.sabit){x.sabit=400;degisti=true}
    if(x.sabit&&x.sabitAy!==AY){
      x.aylik=x.sabit;x.sabitAy=AY;degisti=true;
    }
  });
  if(degisti)save();
}

/* Kalan taksit sayısı her ay otomatik azalır.
   Ana para (tutar) sadece ödeme işaretlenince düşer; böylece çifte düşme olmaz. */
function applyAutoInstallments(){
  var curIdx=ayIndex(AY),degisti=false;
  SCR.forEach(function(s){
    (D[s.k]||[]).forEach(function(x){
      var t=parseInt(x.taksit,10)||0;
      if(t>0){
        if(!x.sonDusumAy){x.sonDusumAy=AY;degisti=true}
        else{
          var gecen=curIdx-ayIndex(x.sonDusumAy);
          if(gecen>0){
            x.taksit=Math.max(0,t-gecen);
            x.sonDusumAy=AY;degisti=true;
            if(x.taksit===0){
              x.taksitBitti=true;
              if(!(x.tutar>0))x.aylik=0; // taksit bitti, ödenecek kalmadı
            }
          }
        }
      }
    });
  });
  if(degisti)save();
}

function ensureDefaults(){
  if(!D||typeof D!=='object'||Array.isArray(D))D={};
  SCR.forEach(function(s){
    if(s.k==='ozet')return;
    if(!Array.isArray(D[s.k])){
      D[s.k]=(s.d||[]).map(function(n,i){
        return{id:s.k+i,ad:n,tutar:0,aylik:0,gun:1,taksit:0,sonDusumAy:AY,odendi:'',dusen:0,tutarDus:0,kismi:0,kismiAy:'',kismiDus:0};
      });
    }
  });
}

function load(){
  try{D=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){D={}}
  ensureDefaults();
  applyAutoInstallments();
  applySabit();
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(D))}catch(e){}}

/* ---------- Bildirim (toast) ---------- */
function toast(m){
  var t=$('toast');t.textContent=m;t.classList.add('show');
  clearTimeout(toast._t);
  toast._t=setTimeout(function(){t.classList.remove('show')},2400);
}

function goPage(idx){
  var pg=$('pager');
  pg.scrollTo({left:idx*pg.clientWidth,behavior:'smooth'});
}

/* ---------- Çizim ---------- */
function render(){
  var h='';
  var A=all(),T=0,B_kalan=0,B_odenen=0,G=0,gl=[],sl=[];

  A.forEach(function(o){
    T+=total(o.x);
    B_odenen+=odenen(o.x);
    if(!paid(o.x)){
      B_kalan+=due(o.x);
      if(late(o.x)){G+=due(o.x);gl.push(o)}
      else if(soon(o.x)){sl.push(o)}
    }
  });

  var B_toplam=B_kalan+B_odenen;
  var yuzde=B_toplam>0?Math.round((B_odenen/B_toplam)*100):0;

  // --- ÖZET ---
  h+='<section><div class="hint"><span>'+now.toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'})+'</span><span>Sola kaydır →</span></div>'
    +'<div class="big"><small>Toplam Kalan Borç</small><b>'+tl(T)+'</b></div>'
    +'<div class="grid2">'
    +'<div class="big a"><small>Bu Ay Kalan</small><b>'+tl(B_kalan)+'</b></div>'
    +'<div class="big r"><small>Geciken Tutar</small><b>'+tl(G)+'</b></div>'
    +'</div>';

  if(B_toplam>0){
    h+='<div class="prog-wrap"><div class="prog-top"><span>Bu Ayki Ödeme İlerlemesi</span><b>%'+yuzde+' ('+tl(B_odenen)+')</b></div>'
      +'<div class="bar"><i style="width:'+yuzde+'%"></i></div></div>';
  }

  if(gl.length){
    h+='<h3>Geciken Ödemeler ('+gl.length+')</h3>';
    gl.forEach(function(o){
      var sIdx=SCR.findIndex(function(item){return item.k===o.s.k});
      h+='<div class="cat alert-r" onclick="goPage('+sIdx+')"><span>'+esc(o.s.t)+' – '+esc(o.x.ad)+' <small style="color:var(--red)">('+gE(o.x)+'. gün)</small></span><span style="color:var(--red)">'+tl(due(o.x))+'</span></div>';
    });
  }

  if(sl.length){
    h+='<h3>Yaklaşan Ödemeler (5 Gün İçinde)</h3>';
    sl.forEach(function(o){
      var sIdx=SCR.findIndex(function(item){return item.k===o.s.k});
      var gunFark=gE(o.x)-BUGUN;
      var gunTxt=gunFark===0?'Bugün son gün!':gunFark+' gün kaldı';
      h+='<div class="cat alert-a" onclick="goPage('+sIdx+')"><span>'+esc(o.s.t)+' – '+esc(o.x.ad)+' <small style="color:var(--amb)">('+gunTxt+')</small></span><span style="color:var(--amb)">'+tl(due(o.x))+'</span></div>';
    });
  }

  h+='<h3>Dağılım</h3><div class="chart-box" id="chBox"><canvas id="chCat"></canvas></div>';
  h+='<h3>Kategoriler</h3>';
  SCR.slice(1).forEach(function(s,idx){
    var t=0,kalanAy=0;
    D[s.k].forEach(function(x){t+=total(x);kalanAy+=due(x)});
    h+='<div class="cat" onclick="goPage('+(idx+1)+')"><span>'+esc(s.t)+(kalanAy>0?' <small style="color:var(--mut)">(Bu ay: '+tl(kalanAy)+')</small>':'')+'</span><span>'+tl(t)+'</span></div>';
  });

  h+='<div class="backup-box">'
    +'<button onclick="exportData()">Verileri Yedekle (Kopyala)</button>'
    +'<button onclick="exportFile()">Dosya Yedeği</button>'
    +'<button onclick="importData()">Yedekten Yükle</button>'
    +'</div></section>';

  // --- KATEGORİ SAYFALARI ---
  SCR.slice(1).forEach(function(s){
    var L=D[s.k],t=0,b=0;
    L.forEach(function(x){t+=total(x);b+=due(x)});

    h+='<section><div class="sum"><span>Toplam Borç: <b>'+tl(t)+'</b></span><span>Bu Ay Kalan: <b>'+tl(b)+'</b></span></div>';

    L.forEach(function(x,i){
      var isPaid=paid(x),isLate=late(x),isSoon=soon(x);
      var tak=parseInt(x.taksit,10)||0;
      var kv=kismiVar(x);
      var st='';
      if(isPaid){
        st='Bu ay ödendi';
      }else if(x.aylik>0){
        if(isLate)st='Gecikti · Ayın '+x.gun+'. günüydü';
        else if(gE(x)===BUGUN)st='Bugün son ödeme günü!';
        else st='Son gün ayın '+gE(x)+'. günü';
        if(kv>0)st+=' · Ödenen: '+tl(kv);
      }else{
        st=x.taksitBitti?'Taksit bitti ✓':(x.tutar>0?'Aylık tutar girilmedi':'Tutar girilmedi');
      }
      if(tak>0)st+=' · '+tak+' taksit kaldı';

      var cls=isPaid?'ok':(isLate?'late':(isSoon?'soon':''));
      var ana=x.aylik>0?(kv>0&&!isPaid?due(x):x.aylik):x.tutar;
      h+='<div class="row '+cls+'">'
        +'<div class="chk" onclick="tog(\''+s.k+'\','+i+')">'+(isPaid?'✓':'')+'</div>'
        +'<div class="m" onclick="edit(\''+s.k+'\','+i+')">'
        +'<div class="n">'+esc(x.ad)+'</div>'
        +'<div class="s">'+st+'</div>'
        +'</div>'
        +'<div class="p" onclick="edit(\''+s.k+'\','+i+')">'
        +tl(ana)
        +(x.tutar>0&&x.aylik>0?'<small>Kalan: '+tl(x.tutar)+'</small>':'')
        +'</div></div>';
    });
    h+='<button class="add" onclick="edit(\''+s.k+'\',-1)">+ Yeni Kalem Ekle</button></section>';
  });

  // Kaydırma konumlarını koru (yatay + her sayfanın dikey konumu)
  var pg=$('pager'),sx=pg.scrollLeft,sy=[].map.call(pg.children,function(c){return c.scrollTop});
  pg.style.scrollBehavior='auto';
  pg.innerHTML=h;
  pg.scrollLeft=sx;
  [].forEach.call(pg.children,function(c,j){if(sy[j])c.scrollTop=sy[j]});
  pg.style.scrollBehavior='';
  drawChart();
}

/* ---------- Ödeme işlemleri ---------- */
function tog(k,i){
  var x=D[k][i];
  if(x.odendi===AY){
    // tam ödemeyi geri al
    x.tutar=(x.tutar||0)+geriEklenecek(x);
    x.odendi='';x.dusen=0;x.tutarDus=0;
  }else if(paid(x)){
    // kısmi ödemelerle kapanmış, geri al
    x.tutar=(x.tutar||0)+(x.kismiDus||0);
    x.kismi=0;x.kismiDus=0;
  }else{
    var d=due(x),dd=0;
    if(x.tutar>0){dd=Math.min(x.tutar,d);x.tutar-=dd}
    x.odendi=AY;x.dusen=d;x.tutarDus=dd;
  }
  save();render();
}

function kismiOde(k,i){
  var val=parseFloat($('kp_val').value);
  if(!(val>0)){toast('Geçerli bir tutar girin');return}
  var x=D[k][i];
  if(x.odendi===AY){toast('Bu ay zaten ödendi');return}
  if(x.kismiAy!==AY){x.kismi=0;x.kismiDus=0;x.kismiAy=AY}
  var d=Math.min(x.tutar||0,val);
  x.tutar=(x.tutar||0)-d;
  x.kismiDus=(x.kismiDus||0)+d;
  x.kismi=(x.kismi||0)+val;
  save();closeS();render();
  toast(tl(val)+' düşüldü');
}

/* ---------- Düzenleme ---------- */
function edit(k,i){
  var x=i<0?{ad:'',tutar:'',aylik:'',gun:1,taksit:''}:D[k][i];
  var sh=$('sheet');
  var h='<h2><span>'+(i<0?'Yeni Kalem':'Kalemi Düzenle')+'</span></h2>'
    +'<label>Kalem Adı</label><input id="f1" placeholder="Örn: Konut Kredisi" value="'+esc(x.ad)+'">'
    +'<label>Toplam Borç / Kalan Anapara (₺) <small>(Fatura ise boş bırakın)</small></label><input id="f2" type="number" inputmode="decimal" min="0" placeholder="0" value="'+(x.tutar||'')+'">'
    +'<label>Aylık Taksit / Ödenecek Tutar (₺)</label><input id="f3" type="number" inputmode="decimal" min="0" placeholder="0" value="'+(x.aylik||'')+'">'
    +'<div class="form-row2">'
    +'<div><label>Ödeme Günü (1-31)</label><input id="f4" type="number" inputmode="numeric" min="1" max="31" value="'+x.gun+'"></div>'
    +'<div><label>Kalan Taksit Sayısı</label><input id="f5" type="number" inputmode="numeric" min="0" placeholder="Örn: 12" value="'+(x.taksit||'')+'"></div>'
    +'</div>';

  if(i>=0&&(x.tutar>0||x.aylik>0)&&x.odendi!==AY){
    h+='<div class="quick-pay"><label style="margin:0;color:var(--tx)">Ara / Kısmi Ödeme Düş (₺)</label>'
      +'<div class="quick-pay-row"><input id="kp_val" type="number" inputmode="decimal" min="0" placeholder="Ödenen tutar...">'
      +'<button onclick="kismiOde(\''+k+'\','+i+')">Borçtan Düş</button></div></div>';
  }

  h+='<div class="btns">'+(i<0?'':'<button class="dl" onclick="askDel(\''+k+'\','+i+')">Sil</button>')
    +'<button onclick="closeS()">Vazgeç</button><button class="sv" onclick="sv(\''+k+'\','+i+')">Kaydet</button></div>';

  sh.innerHTML=h;
  $('ov').classList.add('show');
}

function closeS(){$('ov').classList.remove('show')}

function sv(k,i){
  var n=$('f1').value.trim();
  if(!n){$('f1').focus();return}
  var o={
    ad:n,
    tutar:Math.max(0,+$('f2').value||0),
    aylik:Math.max(0,+$('f3').value||0),
    gun:Math.min(31,Math.max(1,parseInt($('f4').value,10)||1)),
    taksit:Math.max(0,parseInt($('f5').value,10)||0)
  };
  if(i<0){
    o.id=k+Date.now();o.odendi='';o.dusen=0;o.tutarDus=0;o.kismi=0;o.kismiAy='';o.kismiDus=0;o.sonDusumAy=AY;
    D[k].push(o);
  }else{
    var x=D[k][i];
    x.ad=o.ad;x.tutar=o.tutar;x.aylik=o.aylik;x.gun=o.gun;x.taksit=o.taksit;
    x.sonDusumAy=AY;
    if(o.taksit>0)x.taksitBitti=false;
    if(x.sabit&&o.aylik>0)x.sabit=o.aylik; // sabit tutar (Aidat) kullanıcı değişikliğini korusun
  }
  save();closeS();render();
}

function askDel(k,i){
  var x=D[k][i];
  $('sheet').innerHTML='<h2>Silinsin mi?</h2><p><b style="color:var(--tx)">'+esc(x.ad)+'</b> kalıcı olarak silinecek.</p>'
    +'<div class="btns"><button onclick="closeS()">Vazgeç</button><button class="dl" onclick="del(\''+k+'\','+i+')">Evet, Sil</button></div>';
}
function del(k,i){
  D[k].splice(i,1);save();closeS();render();toast('Kalem silindi');
}

/* ---------- Yedekleme ---------- */
function exportData(){
  var dataStr=JSON.stringify(D);
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(dataStr).then(function(){
      toast('Veriler panoya kopyalandı');
    }).catch(function(){showBackupSheet(dataStr)});
  }else{showBackupSheet(dataStr)}
}

function showBackupSheet(txt){
  $('sheet').innerHTML='<h2>Yedek Verisi</h2><label>Aşağıdaki metni kopyalayıp saklayın:</label>'
    +'<textarea rows="5" readonly onclick="this.select()">'+esc(txt)+'</textarea>'
    +'<div class="btns"><button class="sv" onclick="closeS()">Tamam</button></div>';
  $('ov').classList.add('show');
}

function importData(){
  $('sheet').innerHTML='<h2>Yedekten Geri Yükle</h2><label>Daha önce kopyaladığınız yedek kodunu buraya yapıştırın:</label>'
    +'<textarea id="imp_txt" rows="5" placeholder=\'{"fatura":[...]}\'></textarea>'
    +'<p style="margin-top:8px">Not: Mevcut veriler yedekteki verilerle değiştirilir.</p>'
    +'<div class="btns"><button onclick="closeS()">Vazgeç</button><button class="sv" onclick="doImport()">Yükle</button></div>';
  $('ov').classList.add('show');
}

function doImport(){
  var parsed;
  try{parsed=JSON.parse($('imp_txt').value.trim())}catch(e){toast('Geçersiz yedek kodu. Metnin tamamını yapıştırın.');return}
  var gecerli=parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&SCR.some(function(s){return Array.isArray(parsed[s.k])});
  if(!gecerli){toast('Bu bir borç yedeği gibi görünmüyor');return}
  D=parsed;ensureDefaults();applyAutoInstallments();applySabit();save();closeS();render();
  toast('Veriler geri yüklendi');
}

function exportFile(){
  var txt=JSON.stringify(D),name='borc-yedek-'+AY+'.json';
  try{
    var f=new File([txt],name,{type:'application/json'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f],title:name}).catch(function(){});return}
  }catch(e){}
  try{
    var u=URL.createObjectURL(new Blob([txt],{type:'application/json'})),l=document.createElement('a');
    l.href=u;l.download=name;document.body.appendChild(l);l.click();l.remove();
  }catch(e){exportData()}
}

/* ---------- Grafik (internet yoksa çubuk listesi) ---------- */
var CH=null;
function drawChart(){
  if(CH){try{CH.destroy()}catch(e){}CH=null}
  var box=$('chBox');if(!box)return;
  var lb=[],dt=[];
  SCR.slice(1).forEach(function(s){var t=0;D[s.k].forEach(function(x){t+=total(x)});if(t>0){lb.push(s.t);dt.push(t)}});
  if(!dt.length){box.classList.add('fb');box.innerHTML='<div class="empty">Henüz borç tutarı girilmedi</div>';return}
  if(typeof Chart==='undefined'){
    var sum=dt.reduce(function(a,b){return a+b},0),f='';
    dt.forEach(function(v,j){
      var p=Math.round(v/sum*100);
      f+='<div class="fbrow"><div class="fbtop"><span>'+esc(lb[j])+' · %'+p+'</span><span>'+tl(v)+'</span></div>'
        +'<div class="fbbar"><i style="width:'+p+'%;background:'+COL[j%COL.length]+'"></i></div></div>';
    });
    box.classList.add('fb');box.innerHTML=f;return;
  }
  var cv=$('chCat');if(!cv)return;
  CH=new Chart(cv,{type:'doughnut',data:{labels:lb,datasets:[{data:dt,borderColor:'#1b1f29',backgroundColor:COL}]},
    options:{animation:false,maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'right',labels:{color:'#e9eaf0',boxWidth:12}},tooltip:{callbacks:{label:function(c){return c.label+': '+tl(c.parsed)}}}}}});
}

/* ---------- Bildirimler ---------- */
function bildir(t,b){
  try{if(window.AndroidAPI&&AndroidAPI.showNotification){AndroidAPI.showNotification(t,b);return}}catch(e){}
  try{if(window.Notification&&Notification.permission==='granted')new Notification(t,{body:b})}catch(e){}
}
function bildirimKontrol(){
  setDate();
  var gun=now.getFullYear()+'-'+(now.getMonth()+1)+'-'+BUGUN,k='borc_bildirim_'+gun,g={};
  try{g=JSON.parse(localStorage.getItem(k))||{}}catch(e){}
  var bugun=[],gec=[];
  all().forEach(function(o){
    var x=o.x;if(paid(x)||!(x.aylik>0))return;
    var s=o.s.t+' – '+x.ad+' ('+tl(due(x))+')';
    if(gE(x)===BUGUN)bugun.push(s);else if(gE(x)<BUGUN)gec.push(s);
  });
  if(bugun.length&&!g.b){bildir('Bugün ödeme günü',bugun.join('\n'));g.b=1}
  if(gec.length&&!g.g){bildir('Geciken borçlar',gec.join('\n'));g.g=1}
  try{localStorage.setItem(k,JSON.stringify(g))}catch(e){}
}
function bildirimBaslat(){
  var P='android.permission.POST_NOTIFICATIONS';
  if(window.AndroidAPI&&AndroidAPI.getPermissionStatus){
    var st='';try{st=AndroidAPI.getPermissionStatus(P)}catch(e){}
    if(st==='granted'){bildirimKontrol();return}
    window.onAndroidEvent=function(ev,data){
      if(ev==='permissionsDetailedResult'&&data.callbackId==='perm'&&data.results&&data.results[P]==='granted')bildirimKontrol()
    };
    try{AndroidAPI.requestPermissionsDetailed(JSON.stringify([P]),'perm')}catch(e){}
  }else if(window.Notification){
    if(Notification.permission==='granted')bildirimKontrol();
    else if(Notification.permission==='default')Notification.requestPermission().then(function(r){if(r==='granted')bildirimKontrol()});
  }
}

/* ---------- Başlangıç ---------- */
$('ov').addEventListener('click',function(e){if(e.target===this)closeS()});

var dots=$('dots');
dots.innerHTML=SCR.map(function(_,i){return'<i onclick="goPage('+i+')"></i>'}).join('');

$('pager').addEventListener('scroll',function(){
  var p=Math.round(this.scrollLeft/this.clientWidth);
  [].forEach.call(dots.children,function(d,j){d.className=j===p?'on':''});
  $('ttl').textContent=SCR[p]?SCR[p].t:'';
});

load();render();dots.children[0].className='on';
setTimeout(bildirimBaslat,600);

/* Uygulama arka plandan dönünce / gün veya ay değişince yenile */
document.addEventListener('visibilitychange',function(){
  if(document.hidden)return;
  setDate();applyAutoInstallments();applySabit();render();bildirimKontrol();
});
