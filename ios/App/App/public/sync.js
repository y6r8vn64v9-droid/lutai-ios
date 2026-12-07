/* ===========================================================
   数据互通中心 —— 选择性互补（苹果 / 安卓 / 电脑 三方）
   - 网页由数据中心电脑提供，location.origin 即中心地址
   - 每台设备保留自己的本地数据，逐条勾选上传 / 下载
   - 删除用墓碑标记，避免"删了又被同步回来"
   =========================================================== */
(function(){
  "use strict";
  var $ = function(s){ return document.querySelector(s); };
  var DEVICE_KEY = "crm_device_name";
  var DC_URL_KEY = "crm_dc_url";
  var TOKEN_KEY = "crm_dc_token";
  var rows = [];
  var centerStore = null;
  var busy = false;
  /* v4.98：电脑端自动接收开关与去重标记（声明前置，供 bind / apply 共用） */
  var _autoEnabled = true, _lastCenterAt = "", _lastSelfWriteAt = "", _autoBusy = false, _autoTimer = null;

  function clone(o){ return JSON.parse(JSON.stringify(o)); }
  function getDevice(){ try{ return localStorage.getItem(DEVICE_KEY)||""; }catch(e){ return ""; } }
  function setDevice(v){ try{ localStorage.setItem(DEVICE_KEY,v); }catch(e){} }
  function getDcUrl(){ try{ return localStorage.getItem(DC_URL_KEY)||""; }catch(e){ return ""; } }
  function setDcUrl(v){ try{ localStorage.setItem(DC_URL_KEY,v); }catch(e){} }
  function getToken(){ try{ return localStorage.getItem(TOKEN_KEY)||""; }catch(e){ return ""; } }
  function setToken(v){ try{ localStorage.setItem(TOKEN_KEY,v); }catch(e){} }
  /* 令牌非空才加自定义头；为空时完全不加，保证与旧「局域网数据中心」
     的请求 100% 一致（不触发额外 CORS 预检、不被旧服务端拒绝）。
     公网中继部署时三端填同一令牌即可鉴权。 */
  function withAuth(opt){
    var o = opt || {};
    var t = getToken();
    if(t){ o.headers = o.headers || {}; o.headers["X-Lutai-Token"] = t; }
    return o;
  }
  function isNativeApp(){
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }
  function baseUrl(){
    if(!getDcUrl() && $("#dcUrl") && !$("#dcUrl").value.trim() && isNativeApp()) return "";
    var v = ($("#dcUrl")&&$("#dcUrl").value.trim()) || getDcUrl() || (location.origin||"");
    v = String(v).replace(/\/+$/,"");
    return v;
  }
  function status(msg){ var el=$("#dcStatus"); if(el) el.textContent=msg; }
  function stampNum(s){
    if(!s) return 0;
    var x=String(s).trim().replace(/\//g,"-").replace(" ","T");
    if(/^\d{4}-\d{2}-\d{2}$/.test(x)) x+="T00:00:00";
    var t=Date.parse(x);
    return isNaN(t)?0:t;
  }
  function stampOf(r){ return (r&&(r.updatedAt||r.createdAt))||""; }
  /* v4.99 安全护栏：一键同步绝不拿空壳记录或纯墓碑抹掉本机有内容的资料。 */
  function hasContentRec(r){
    if(!r) return false;
    return Object.keys(r).some(function(k){
      if(k==="id"||k==="createdAt"||k==="updatedAt") return false;
      return !isEmptyVal(r[k]);
    });
  }

  /* ===== v4.54 需求9：集合型数据「互补合并」=====
     客户/商机逐条按时间互补；产品目录、网盘、模板/发票附件则取并集，
     把各方独有的内容都补进来，而不是用一方整体覆盖另一方。 */
  function fileKey(f){
    if(f==null) return "";
    if(typeof f==="string") return "s:"+f;
    var parts=[f.kind||"", f.name||"", f.ref||"", f.data||""];
    return parts.join("|");
  }
  function mergeFileArr(a, b){
    var out=[], seen={};
    [a,b].forEach(function(arr){
      (Array.isArray(arr)?arr:[]).forEach(function(f){
        var k=fileKey(f)||("j:"+JSON.stringify(f));
        if(seen[k]) return;
        seen[k]=1; out.push(clone(f));
      });
    });
    return out;
  }
  function mergeCatalog(a, b){
    var out=clone(a||{});
    function walk(dst, src){
      if(!src||typeof src!=="object") return;
      Object.keys(src).forEach(function(k){
        var sv=src[k], dv=dst[k];
        if(Array.isArray(sv)){
          dst[k]=mergeFileArr(Array.isArray(dv)?dv:[], sv);
        }else if(sv&&typeof sv==="object"){
          if(!dv||typeof dv!=="object"||Array.isArray(dv)) dv=dst[k]={};
          walk(dv, sv);
        }
      });
    }
    walk(out, b||{});
    return out;
  }
  function mergeNetdisks(a, b){
    var out=[], seen={};
    [a,b].forEach(function(arr){
      (Array.isArray(arr)?arr:[]).forEach(function(d){
        var k=String((d&&(d.id||d.name||d.url||d.path))||JSON.stringify(d));
        if(seen[k]) return;
        seen[k]=1; out.push(clone(d));
      });
    });
    return out;
  }
  /* 字段级互补：以较新记录为主，把较旧记录里「主记录为空但对方有值」的字段补进来。
     冲突字段以较新者为准；空数组/空对象这类占位才会被对方非空值补齐，避免覆盖新数据。 */
  function isEmptyVal(v){
    if(v==null) return true;
    if(typeof v==="string") return v.trim()==="";
    if(Array.isArray(v)) return v.length===0;
    if(typeof v==="object") return Object.keys(v).length===0;
    return false;
  }
  /* v5.03：一键互补时数组按身份取并集——联系人、电话、设备清单不再被较新的一侧整组覆盖 */
  function arrayItemKey(x){
    if(x==null) return "s:";
    if(typeof x!=="object") return "s:"+String(x);
    var id=(x.id!=null?String(x.id):"");
    var nm=String(x.name||x.label||x.title||"");
    var ph=Array.isArray(x.phones)?x.phones.join("|"):String(x.phone||"");
    var tm=String(x.createdAt||x.date||x.time||"");
    return ["o",id,nm.replace(/\s/g,""),ph,tm].join("\u0001");
  }
  function mergeArrayComplement(newArr, oldArr){
    var out=(Array.isArray(newArr)?newArr:[]).map(function(x){ return clone(x); });
    var seen={};
    out.forEach(function(x){ seen[arrayItemKey(x)]=1; });
    (Array.isArray(oldArr)?oldArr:[]).forEach(function(x){
      var k=arrayItemKey(x); if(seen[k]) return;
      seen[k]=1; out.push(clone(x));
    });
    return out;
  }
  function mergeRecord(newer, older, complementArrays){
    var out=clone(newer||{}), old=older||{};
    Object.keys(old).forEach(function(k){
      if(k==="id"||k==="updatedAt"||k==="createdAt") return;
      if(complementArrays && Array.isArray(out[k]) && Array.isArray(old[k])){
        out[k]=mergeArrayComplement(out[k],old[k]); return;
      }
      if(isEmptyVal(out[k]) && !isEmptyVal(old[k])) out[k]=clone(old[k]);
    });
    return out;
  }
  /* v4.89：工厂项目专用合并。
     旧实现用 mergeFileArr（只按 name 去重），完全没处理 id：
     两端各自新建的项目 id 都从 1 开始，合并后 id 重复，
     手机端点项目时 find(x=>x.id===activeFactoryId) 命中第一条，导致「点A进B」。
     新实现：① 同一项目（名称+公司+创建时间相同）按时间取较新、字段互补；
             ② 不同项目但 id 撞车 → 顺延分配全局唯一 id，保证两端 id 一致且唯一。 */
  function factoryFingerprint(p){
    return [String((p&&p.name)||""),String((p&&p.company)||""),String((p&&p.createdAt)||"")].join("\u0001");
  }
  function mergeFactoryProjects(a, b){
    var out=[], byKey={}, byId={}, maxId=0;
    [a,b].forEach(function(arr){ (Array.isArray(arr)?arr:[]).forEach(function(p){
      var n=Number(p&&p.id); if(isFinite(n)&&n>maxId) maxId=n;
    }); });
    function nextId(){ do{ maxId++; }while(byId[maxId]); return maxId; }
    [a,b].forEach(function(arr){ (Array.isArray(arr)?arr:[]).forEach(function(p){
      if(!p||typeof p!=="object") return;
      var key=factoryFingerprint(p);
      if(byKey[key]){
        var cur=byKey[key];
        var merged = stampNum(stampOf(p))>=stampNum(stampOf(cur)) ? mergeRecord(p,cur) : mergeRecord(cur,p);
        merged.id=cur.id;
        var idx=out.indexOf(cur); if(idx>=0) out[idx]=merged;
        byKey[key]=merged; return;
      }
      var cp=clone(p), id=Number(p.id);
      if(!isFinite(id)||id<1||byId[id]) cp.id=nextId(); else cp.id=id;
      byId[cp.id]=1; byKey[key]=cp; out.push(cp);
    }); });
    return out;
  }
  /* v5.00：客户 / 商机身份指纹。两端独立新建时 id 都从 1 开始，
     旧逻辑按 id 认定「同一条记录」，结果互相覆盖，客户永远同步不过来。
     身份用名称 + 创建时间 + 关键业务字段，不用可变的 id。 */
  function recFingerprint(kind, r){
    if(!r) return "";
    var name=String(r.name||"").replace(/\s/g,"").toLowerCase();
    var created=String(r.createdAt||"");
    /* 指纹只取稳定身份字段；地址 / 联系人 / 备注属于可互补的业务字段，
       放进指纹会导致同一客户在两端因补全程度不同而无法合并。 */
    if(kind==="customers"){
      return ["C",name,created].join("\u0001");
    }
    return ["O",name,created].join("\u0001");
  }
  function mergeRecordsByIdentity(localStore, centerStore, complementArrays){
    var kinds=["customers","opp"];
    kinds.forEach(function(kind){
      var la=Array.isArray(localStore[kind])?localStore[kind]:[];
      var ca=Array.isArray(centerStore[kind])?centerStore[kind]:[];
      var maxId=0;
      [la,ca].forEach(function(arr){ arr.forEach(function(r){
        var n=Number(r&&r.id); if(isFinite(n)&&n>maxId) maxId=n;
      }); });
      function nextId(){ do{ maxId++; }while(used[maxId]); return maxId; }
      var groups={}, order=[], used={};
      [la,ca].forEach(function(arr){ arr.forEach(function(r){
        if(!r||typeof r!=="object") return;
        var fp=recFingerprint(kind,r)||("raw:"+JSON.stringify(r));
        if(!groups[fp]){ groups[fp]=[]; order.push(fp); }
        groups[fp].push(r);
      }); });
      var merged=[], canonical={};
      order.forEach(function(fp){
        var list=groups[fp];
        /* 同一身份：较早创建的作为主记录，较新的字段优先、空字段互补 */
        var best=list.slice().sort(function(a,b){
          var d=stampNum(stampOf(a))-stampNum(stampOf(b));
          if(d) return d;
          return (Number(a.id)||0)-(Number(b.id)||0);
        })[0];
        var rec=clone(best);
        list.forEach(function(other){
          if(other===best) return;
          var newer=stampNum(stampOf(other))>=stampNum(stampOf(rec));
          rec=newer?mergeRecord(other,rec,complementArrays):mergeRecord(rec,other,complementArrays);
        });
        var id=Number(rec.id);
        if(!isFinite(id)||id<1||used[id]) id=nextId();
        rec.id=id; used[id]=1; canonical[fp]=id;
        merged.push(rec);
      });
      merged.sort(function(a,b){ return (Number(a.id)||0)-(Number(b.id)||0); });
      /* 每端旧 id -> 统一后 id 的映射，用于修正关联引用 */
      function sideMap(arr){
        var m={};
        arr.forEach(function(r){
          if(!r) return;
          var fp=recFingerprint(kind,r)||("raw:"+JSON.stringify(r));
          if(canonical[fp]!=null) m[String(r.id)]=canonical[fp];
        });
        return m;
      }
      var lm=sideMap(la), cm=sideMap(ca);
      function remap(store,map){
        (store.opp||[]).forEach(function(o){
          if(o&&map[String(o.custId)]!=null) o.custId=map[String(o.custId)];
        });
        (store.factoryProjects||[]).forEach(function(p){
          if(p&&p.convertedCustId!=null&&map[String(p.convertedCustId)]!=null) p.convertedCustId=map[String(p.convertedCustId)];
        });
      }
      /* 先映射引用，再替换数组本体 */
      remap(localStore,lm); remap(centerStore,cm);
      localStore[kind]=clone(merged); centerStore[kind]=clone(merged);
      /* 有实际在档记录的 id 不再保留墓碑，避免旧墓碑又把刚合并进来的客户删掉 */
      localStore.deleted=localStore.deleted||{}; centerStore.deleted=centerStore.deleted||{};
      localStore.deleted[kind]=localStore.deleted[kind]||{}; centerStore.deleted[kind]=centerStore.deleted[kind]||{};
      merged.forEach(function(r){
        delete localStore.deleted[kind][String(r.id)];
        delete centerStore.deleted[kind][String(r.id)];
      });
    });
  }
  function mergeCollections(localStore, centerStore){
    /* 目录 / 网盘 / 模板 / 发票：两边并集，各自独有的都保留 */
    var catMerged=mergeCatalog(localStore.catalog, centerStore.catalog);
    var netMerged=mergeNetdisks(localStore.netdisks, centerStore.netdisks);
    var tplMerged=mergeFileArr(localStore.templateFiles, centerStore.templateFiles);
    var invMerged=mergeFileArr(localStore.invoiceFiles, centerStore.invoiceFiles);
    /* v4.89：工厂项目改用专用合并，按身份去重并为撞车 id 重新编号，杜绝点A进B */
    var facMerged=mergeFactoryProjects(localStore.factoryProjects, centerStore.factoryProjects);
    /* v4.98：工厂项目删除墓碑双向同步。过去墓碑完全没参与合并，一端删除的项目
       会被另一端以「并集」重新合回来。墓碑按时间取较新；只有项目更新时间晚于
       墓碑（删除后又重建的新记录）才保留。 */
    var facDel={};
    var dloc=(localStore.deleted&&localStore.deleted.factoryProjects)||{};
    var dctr=(centerStore.deleted&&centerStore.deleted.factoryProjects)||{};
    Object.keys(dloc).forEach(function(id){ facDel[id]=dloc[id]; });
    Object.keys(dctr).forEach(function(id){
      if(!facDel[id]||stampNum(dctr[id])>stampNum(facDel[id])) facDel[id]=dctr[id];
    });
    facMerged=(facMerged||[]).filter(function(p){
      var d=facDel[String(p&&p.id)];
      return !d || stampNum(d)<stampNum(stampOf(p));
    });
    var catNames=[];
    (localStore.factoryCategories||[]).concat(centerStore.factoryCategories||[]).forEach(function(x){
      if(typeof x==="string"&&x&&catNames.indexOf(x)<0) catNames.push(x);
    });
    if(!catNames.length) catNames=["未分类"];
    /* v4.83：数据互通合并时不再带回合弃用的「垃圾项目」栏 */
    var ji=catNames.indexOf("垃圾项目");
    if(ji>=0){ catNames.splice(ji,1); if(!catNames.length) catNames.push("未分类");
      (facMerged||[]).forEach(function(p){ if(p&&p.category==="垃圾项目") p.category="未分类"; }); }
    localStore.catalog=catMerged; centerStore.catalog=catMerged;
    localStore.netdisks=netMerged; centerStore.netdisks=netMerged;
    localStore.templateFiles=tplMerged; centerStore.templateFiles=tplMerged;
    localStore.invoiceFiles=invMerged; centerStore.invoiceFiles=invMerged;
    localStore.factoryProjects=facMerged; centerStore.factoryProjects=facMerged;
    localStore.factoryCategories=catNames.slice(); centerStore.factoryCategories=catNames.slice();
    localStore.deleted=localStore.deleted||{}; centerStore.deleted=centerStore.deleted||{};
    localStore.deleted.factoryProjects=facDel; centerStore.deleted.factoryProjects=facDel;
  }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  }); }

  function openSync(){
    var inp=$("#dcUrl"); if(inp) inp.value = getDcUrl() || (isNativeApp()?"":(location.origin||""));
    var dn=$("#dcDevice"); if(dn) dn.value = getDevice();
    var tk=$("#dcToken"); if(tk) tk.value = getToken();
    var m=$("#syncModal"); if(m) m.classList.add("show");
    status(isDesktopApp()?("电脑数据中心已就绪，点「一键互补」即可；手机首次使用可点「显示二维码」配对。"):("电脑需打开且在同一 WiFi；点「一键互补」会自动查找，找不到再扫码配对。"));
    /* 性能修复：打开弹层时绝不自动 compare()。
       compare() 会做全量数据快照(JSON 深拷贝全部客户/商机)+ 网络请求(最长 6 秒阻塞)
       + 一次性渲染所有差异行 DOM，在老手机 WebView 上是明显卡顿的主因。
       现在打开弹层只有轻量 DOM 显示，零网络、零计算；所有同步都由用户主动点击触发。 */
  }


  /* ===== v5.03：局域网一键发现与安全互补 ===== */
  var _discoverCache={at:0,url:""};
  function hostOf(u){
    try{ return new URL(String(u)).hostname; }catch(e){ var m=/^https?:\/\/([^\/:]+)/.exec(String(u)); return m?m[1]:String(u); }
  }
  function localIPv4s(){
    return new Promise(function(resolve){
      var ips=[], done=false, pc=null;
      function finish(){ if(done) return; done=true; try{ pc&&pc.close&&pc.close(); }catch(e){} resolve(ips); }
      try{
        if(!window.RTCPeerConnection) return finish();
        pc=new window.RTCPeerConnection({iceServers:[]});
        pc.onicecandidate=function(e){
          if(!e||!e.candidate) return finish();
          var m=/(?:^|\s)((?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})/.exec(e.candidate.candidate||"");
          if(m&&ips.indexOf(m[1])<0&&!/^127\./.test(m[1])) ips.push(m[1]);
        };
        pc.createDataChannel("lutai-discover");
        var offer=pc.createOffer&&pc.createOffer();
        if(offer&&offer.then) offer.then(function(sd){ return pc.setLocalDescription(sd); }).catch(finish);
        else if(pc.setLocalDescription) pc.setLocalDescription(offer);
      }catch(e){ return finish(); }
      setTimeout(finish,1200);
    });
  }
  async function probeCenter(base, ms){
    if(!base) return null;
    var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
    var tm=ctl?setTimeout(function(){ ctl.abort(); },ms||650):null;
    try{
      var opt=withAuth({cache:"no-store"}); if(ctl) opt.signal=ctl.signal;
      var resp=await fetch(String(base).replace(/\/+$/,"")+"/api/ping",opt);
      if(!resp.ok) return null;
      var j=await resp.json();
      return (j&&j.ok&&j.app==="crm-data-center")?j:null;
    }catch(e){ return null; }
    finally{ if(tm) clearTimeout(tm); }
  }
  async function ensureCenterUrl(){
    var inp=$("#dcUrl"), remembered=(inp&&inp.value.trim())||getDcUrl();
    var fixed=(window.LutaiNative&&window.LutaiNative.syncBase&&window.LutaiNative.syncBase())||window.LUTAI_SYNC_ORIGIN||"";
    if(fixed && await probeCenter(fixed,1200)){ setDcUrl(fixed); if(inp) inp.value=fixed; return fixed; }
    if(remembered && await probeCenter(remembered,1200)) return remembered;
    if(_discoverCache.url && Date.now()-_discoverCache.at<60000 && await probeCenter(_discoverCache.url,1200)) return _discoverCache.url;
    var candidates=[];
    if(!isNativeApp()) candidates.push("http://127.0.0.1:8740");
    if(/^https?:\/\//.test(location.origin||"")) candidates.push(location.origin);
    var locals=await localIPv4s(), prefixes=[];
    locals.forEach(function(ip){
      var m=/^(\d+)\.(\d+)\.(\d+)\.\d+$/.exec(ip);
      if(m) prefixes.push(m[1]+"."+m[2]+"."+m[3]);
    });
    if(!prefixes.length) prefixes=["192.168.1","192.168.0"];
    prefixes.slice(0,3).forEach(function(pre){
      candidates.push("http://"+pre+".1:8740");
      for(var i=2;i<=254;i++) candidates.push("http://"+pre+"."+i+":8740");
    });
    var seen={}, pool=[];
    candidates.forEach(function(u){ if(!seen[u]){ seen[u]=1; pool.push(u); } });
    var deadline=Date.now()+5200;
    for(var i=0;i<pool.length;i+=24){
      if(Date.now()>deadline) break;
      var batch=pool.slice(i,i+24);
      var found=await Promise.all(batch.map(function(u){ return probeCenter(u,650); }));
      for(var k=0;k<found.length;k++){
        var j=found[k];
        if(j&&j.ok&&j.app==="crm-data-center"){
          var ip=(j.ips&&j.ips[0])||hostOf(batch[k]);
          /* 电脑端命中本机回环地址时继续用 127.0.0.1，避免多网卡选错地址 */
          var url=(!isNativeApp()&&/^127\.0\.0\.1$/.test(hostOf(batch[k])))
            ?("http://127.0.0.1:"+(j.port||8740))
            :("http://"+ip+":"+(j.port||8740));
          setDcUrl(url); if(inp) inp.value=url;
          _discoverCache={at:Date.now(),url:url};
          return url;
        }
      }
    }
    return "";
  }
  async function fetchCenter(url, ms){
    var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
    var tm=ctl?setTimeout(function(){ ctl.abort(); },ms||9000):null;
    try{
      var opt=withAuth({cache:"no-store"}); if(ctl) opt.signal=ctl.signal;
      var resp=await fetch(String(url).replace(/\/+$/,"")+"/api/data",opt);
      if(!resp.ok) throw new Error("HTTP "+resp.status);
      var d=await resp.json();
      if(!d||d.version!==1||!Array.isArray(d.customers)||!Array.isArray(d.opp)) throw new Error("中心数据格式不正确");
      return d;
    }catch(e){
      if(e&&e.name==="AbortError") throw new Error("连接超时");
      throw e;
    }finally{ if(tm) clearTimeout(tm); }
  }
  async function postCenter(url, data){
    var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
    var tm=ctl?setTimeout(function(){ ctl.abort(); },20000):null;
    try{
      var opt=withAuth({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      if(ctl) opt.signal=ctl.signal;
      var resp=await fetch(String(url).replace(/\/+$/,"")+"/api/data",opt);
      if(resp.status===401) throw new Error("访问令牌不正确（401）");
      if(resp.status===429) throw new Error("尝试次数过多，请稍后再试（429）");
      if(!resp.ok) throw new Error("HTTP "+resp.status);
    }catch(e){
      if(e&&e.name==="AbortError") throw new Error("写入超时（网络不稳定）");
      throw e;
    }finally{ if(tm) clearTimeout(tm); }
  }

  /* ------- v5.03：一键互补——自动发现电脑，只补资料、绝不自动删除 ------- */
  async function quickSync(){
    if(busy || _applying) return;
    busy=true;
    try{
      /* 电脑端继续优先使用本机数据中心探测到的局域网地址 */
      if(!isNativeApp() && typeof _centerInfo!=="undefined" && _centerInfo && _centerInfo.addr){
        setDcUrl(_centerInfo.addr);
        var ci=$("#dcUrl"); if(ci) ci.value=_centerInfo.addr;
      }
      status("正在查找同一局域网的电脑 …");
      var url=await ensureCenterUrl();
      if(!url){
        status("没有找到电脑数据中心。请让电脑保持打开，点上方「首次配对」扫一次码；以后就能一键互补。");
        var ad=$("#dcAdvanced"); if(ad) ad.open=true;
        return;
      }
      setDcUrl(url);
      var addr=$("#dcUrl"); if(addr) addr.value=url;
      status("已连接 "+esc(hostOf(url))+"，正在一键互补 …");
      var center=await fetchCenter(url,9000);
      centerStore=center;
      await quickMerge(center,url);
    }catch(e){
      status("一键互补失败："+((e&&e.message)||"请重试")+"。本机数据未改动，可重试或先扫码配对。");
    }finally{ busy=false; }
  }
  async function quickMerge(center, url){
    if(_applying) return;
    _applying=true;
    try{
      try{ var bk=window.__lutaiSavePresync&&window.__lutaiSavePresync(); if(bk&&bk.catch) bk.catch(function(){}); }catch(e){}
      var localSnap=snapshotStore();
      var beforeLocal=JSON.stringify(localSnap), beforeCenter=JSON.stringify(center);
      var beforeL=(localSnap.customers||[]).length, beforeC=(center.customers||[]).length;
      var localNext=clone(localSnap), centerNext=clone(center);
      localNext.deleted=localNext.deleted||{}; centerNext.deleted=centerNext.deleted||{};
      /* 一键模式不承认任何删除：客户/商机/工厂项目的墓碑全部清空，
         两端有内容的记录一律取并集，避免旧墓碑把资料冲掉。 */
      ["customers","opp","factoryProjects"].forEach(function(k){
        localNext.deleted[k]={}; centerNext.deleted[k]={};
      });
      mergeRecordsByIdentity(localNext,centerNext,true);
      mergeCollections(localNext,centerNext);
      var afterL=(localNext.customers||[]).length, afterC=(centerNext.customers||[]).length;
      if(beforeL>=5 && afterL<beforeL*0.5){
        status("已中止：本机客户将从 "+beforeL+" 条降到 "+afterL+" 条，疑似数据异常；请先备份再核对。"); return;
      }
      if(beforeC>=5 && afterC<beforeC*0.5){
        status("已中止：电脑客户将从 "+beforeC+" 条降到 "+afterC+" 条，疑似数据异常；请先备份再核对。"); return;
      }
      var localChanged=JSON.stringify(localNext)!==beforeLocal;
      var centerChanged=JSON.stringify(centerNext)!==beforeCenter;
      if(!localChanged && !centerChanged){
        status("本机与电脑的数据已一致，无需互补。"); toast("数据已一致"); return;
      }
      /* 增量写回：只有合并结果真的变了才落盘，避免每次一键互补都全量重写两端 */
      var dev=($("#dcDevice")&&$("#dcDevice").value.trim())||getDevice()||"未命名设备";
      setDevice(dev);
      if(centerChanged){
        centerNext.updatedAt=nowStr(); centerNext.device=dev;
        _lastSelfWriteAt=centerNext.updatedAt;
        status("正在写回电脑数据中心 …");
        await postCenter(url,centerNext);
      }else{
        status("电脑数据已是最新，跳过写回。");
      }
      if(localChanged){ applyStore(localNext); persistNow(); refreshAll(); }
      else { status("本机数据已是最新，无需重绘。"); }
      centerStore=centerNext; rows=[];
      var box=$("#dcList");
      if(box) box.innerHTML='<div style="color:var(--sub);font-size:13px;padding:16px;text-align:center">一键互补已完成；逐条差异可在「连接并比较」中查看。</div>';
      _discoverCache={at:Date.now(),url:url};
      status("一键互补完成：本机客户 "+afterL+" 条，电脑客户 "+afterC+" 条；只补资料，没有自动删除。");
      toast("一键互补完成");
    }finally{ _applying=false; }
  }

  /* ------- 扫码连接电脑：实时相机取景自动识别（优先）+ 拍照/相册降级 -------
     v4.54：优先用 getUserMedia 打开实时取景，jsQR 每 180ms 解码一帧，
     对准电脑二维码即自动识别填入地址——这才是真正的「扫码功能」。
     若 WebView 无 CAMERA 权限 getUserMedia 失败，自动降级到系统相机拍照/相册选图。 */
  var _scanStream=null, _scanTimer=null, _scanning=false;
  var _scanCtx=null, _decodeFails=0, _decodeBusy=false, _scanCvW=0, _scanCvH=0;
  function stopScan(){
    _scanning=false;
    if(_scanTimer){ clearInterval(_scanTimer); _scanTimer=null; }
    if(_scanStream){ try{ _scanStream.getTracks().forEach(function(t){ try{t.stop();}catch(e){} }); }catch(e){} _scanStream=null; }
    var vd=$("#qrVideo"); if(vd){ try{ vd.pause(); vd.srcObject=null; }catch(e){} }
    var box=$("#qrScanBox"); if(box) box.style.display="none";
    _scanCtx=null; _decodeFails=0; _decodeBusy=false;
  }
  /* v4.54：切后台 / 退出时释放相机，避免摄像头常亮占用与后台解码耗电卡顿 */
  try{
    document.addEventListener("visibilitychange",function(){
      if(document.hidden && _scanning){ try{ stopScan(); }catch(e){} }
    });
    window.addEventListener("pagehide",function(){ try{ stopScan(); }catch(e){} });
  }catch(e){}
  function decodeImageFile(file, cb){
    var url=URL.createObjectURL(file), img=new Image();
    img.onload=function(){
      try{
        var cv=$("#qrCanvas"); var got=null;
        if(cv){
          var w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;
          var scale=Math.min(1, 1000/Math.max(w||1,h||1));
          cv.width=Math.max(1,Math.round(w*scale)); cv.height=Math.max(1,Math.round(h*scale));
          var ctx=cv.getContext("2d");
          ctx.drawImage(img,0,0,cv.width,cv.height);
          var d=ctx.getImageData(0,0,cv.width,cv.height);
          if(typeof window.jsQR==="function"){
            var code=window.jsQR(d.data,cv.width,cv.height,{inversionAttempts:"attemptBoth"});
            got=code&&code.data?code.data:null;
          }
        }
        URL.revokeObjectURL(url); cb(got);
      }catch(e){ try{URL.revokeObjectURL(url);}catch(_){} cb(null); }
    };
    img.onerror=function(){ try{URL.revokeObjectURL(url);}catch(e){} cb(null); };
    img.src=url;
  }
  function applyScannedUrl(text){
    if(!text) return false;
    var m=String(text).match(/https?:\/\/[^\s"'<>\u4e00-\u9fa5]+/);
    var url=m?m[0]:String(text).trim();
    if(!/^https?:\/\//i.test(url)) return false;
    url=url.replace(/\/+$/,"");
    setDcUrl(url);
    var inp=$("#dcUrl"); if(inp) inp.value=url;
    stopScan();
    status("已识别地址 "+esc(url)+"，正在比较数据 …");
    try{ const r=compare(); if(r&&typeof r.catch==="function") r.catch(e=>{ busy=false; status("比较失败："+((e&&e.message)||"请重试")); }); }catch(e){ busy=false; }
    return true;
  }
  function onQrPicked(inputId){
    var fi=$(inputId); if(!fi) return;
    /* 打开系统相机/相册属于「临时离开」，标记忙以避免被原生层的退出检测误杀。
       app.js 暴露了全局 _extBusy；找不到时静默跳过，不影响功能。 */
    try{ if(typeof window._extBusy==="function") window._extBusy(true); }catch(e){}
    fi.value=""; fi.click();
  }
  function handleQrFile(file){
    if(!file) return;
    try{ if(typeof window.releaseBusy==="function") window.releaseBusy(); }catch(e){}
    decodeImageFile(file,function(got){
      if(got && applyScannedUrl(got)){ setTimeout(function(){ toast("二维码识别成功"); },60); }
      else toast("未识别到二维码，请确认拍到完整的电脑二维码");
    });
  }
  function showFallback(msg){
    var fb=$("#qrFallback"), live=$("#qrLiveBox"), hint=$("#qrHint");
    if(live) live.style.display="none";
    if(fb) fb.style.display="flex";
    if(hint && msg) hint.textContent=msg;
  }
  /* 从 video 当前帧解码二维码
     v4.54 优化：① 画布尺寸只在首帧设置，避免每帧改宽高触发重排；
     ② 缓存 2d context；③ 560px 采样足够识别二维码且大幅降低 getImageData 开销；
     ④ 忙锁防止上一帧未解码完又叠加新帧；⑤ 页面隐藏时跳过。 */
  function decodeVideoFrame(){
    if(!_scanning) return;
    try{ if(document.hidden) return; }catch(e){}
    if(_decodeBusy) return;
    var vd=$("#qrVideo"), cv=$("#qrCanvas");
    if(!vd || !cv || typeof window.jsQR!=="function") return;
    try{
      if(!vd.videoWidth || vd.readyState<2) return;
      var w=vd.videoWidth, h=vd.videoHeight;
      if(!_scanCtx || cv.width!==_scanCvW || cv.height!==_scanCvH){
        var scale=Math.min(1, 560/Math.max(w||1,h||1));
        cv.width=_scanCvW=Math.max(1,Math.round(w*scale));
        cv.height=_scanCvH=Math.max(1,Math.round(h*scale));
        _scanCtx=cv.getContext("2d",{willReadFrequently:true});
      }
      _decodeBusy=true;
      _scanCtx.drawImage(vd,0,0,cv.width,cv.height);
      var d=_scanCtx.getImageData(0,0,cv.width,cv.height);
      var code=window.jsQR(d.data,cv.width,cv.height,{inversionAttempts:"attemptBoth"});
      if(code && code.data){
        if(applyScannedUrl(code.data)){ setTimeout(function(){ toast("二维码识别成功"); },60); }
      }
    }catch(e){}
    finally{ _decodeBusy=false; }
  }
  function startScan(){
    var box=$("#qrScanBox"); if(!box) return;
    /* 取景层移到 body 下，避开 .modal 的 transform 包含块裁剪，确保真正全屏。 */
    try{ if(box.parentNode!==document.body) document.body.appendChild(box); }catch(e){}
    box.style.display="flex";
    box.style.zIndex="10001";
    var live=$("#qrLiveBox"), fb=$("#qrFallback"), hint=$("#qrHint");
    if(fb) fb.style.display="none";
    if(live) live.style.display="none";
    if(hint) hint.textContent="将二维码放入框内，自动识别";
    /* 优先实时相机取景 */
    var md = navigator.mediaDevices || (window.Capacitor && navigator.mediaDevices);
    if(md && typeof md.getUserMedia==="function"){
      try{
        md.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false}).then(function(stream){
          _scanStream=stream;
          var vd=$("#qrVideo");
          if(!vd){ showFallback("实时取景不可用，请拍照或选图"); return; }
          vd.srcObject=stream;
          vd.play().then(function(){
            if(live) live.style.display="block";
            if(fb) fb.style.display="none";
            if(hint) hint.textContent="对准电脑二维码，识别后自动填入地址";
            _scanning=true;
            if(_scanTimer) clearInterval(_scanTimer);
            _scanTimer=setInterval(decodeVideoFrame,180);
          }).catch(function(){ showFallback("相机预览失败，请拍照或选图"); });
        }).catch(function(){ showFallback("未获得相机权限，请拍照或从相册选图"); });
        return;
      }catch(e){ /* 落到降级 */ }
    }
    showFallback("当前环境不支持实时取景，请拍照或选图");
  }

  /* ------- 比较：逐条生成差异行 ------- */
  function buildRows(local, center){
    var out=[];
    var kinds=[{k:"customers",label:"客户"},{k:"opp",label:"商机"}];
    kinds.forEach(function(item){
      var k=item.k;
      var lmap={}, cmap={};
      (local[k]||[]).forEach(function(r){ if(r&&r.id!=null) lmap[String(r.id)]=r; });
      (center[k]||[]).forEach(function(r){ if(r&&r.id!=null) cmap[String(r.id)]=r; });
      var ld=(local.deleted&&local.deleted[k])||{};
      var cd=(center.deleted&&center.deleted[k])||{};
      var ids={};
      Object.keys(lmap).forEach(function(i){ ids[i]=1; });
      Object.keys(cmap).forEach(function(i){ ids[i]=1; });
      Object.keys(ld).forEach(function(i){ ids[i]=1; });
      Object.keys(cd).forEach(function(i){ ids[i]=1; });
      Object.keys(ids).forEach(function(id){
        var lr=lmap[id]||null, cr=cmap[id]||null;
        var lts=lr?stampNum(stampOf(lr)):0, cts=cr?stampNum(stampOf(cr)):0;
        var ldel=ld[id]?stampNum(ld[id]):0, cdel=cd[id]?stampNum(cd[id]):0;
        var lState=lr?"present":(ldel?"deleted":"none");
        var cState=cr?"present":(cdel?"deleted":"none");
        var rec="skip", note="";
        function name(x){ return x?(x.name||"(未命名)"):""; }
        /* 每侧的"有效时间"：记录存在用记录时间，已删除用墓碑时间 */
        var lEff=lState==="present"?lts:(lState==="deleted"?ldel:0);
        var cEff=cState==="present"?cts:(cState==="deleted"?cdel:0);
        if(lState==="present" && cState==="present"){
          var lRaw=stampOf(lr), cRaw=stampOf(cr);
          if(JSON.stringify(lr)===JSON.stringify(cr)) return; /* 完全一致 */
          if(lts>cts){ rec="up"; note="本机较新 "+lRaw; }
          else if(cts>lts){ rec="down"; note="中心较新 "+cRaw; }
          else { rec="up"; note="时间相同，默认以本机为准"; }
        } else if(lState==="deleted" && cState==="deleted"){
          return; /* 两边都删了 */
        } else if(lState==="none" && cState==="none"){
          return;
        } else {
          /* 一侧有记录 / 已删除，另一侧无或状态不同：有效时间新的一侧胜出 */
          if(lEff>=cEff){ rec="up"; note=(lState==="deleted"?"本机已删除":"本机")+"较新"; }
          else { rec="down"; note=(cState==="deleted"?"中心已删除":"中心")+"较新"; }
          if(lState!=="none"&&cState==="none") note="仅本机有";
          if(lState==="none"&&cState!=="none") note="仅中心有";
        }
        out.push({
          kind:k, label:item.label, id:id,
          name:name(lr||cr),
          lState:lState, cState:cState,
          lStamp:lr?stampOf(lr):(ld[id]||""), cStamp:cr?stampOf(cr):(cd[id]||""),
          rec:rec, dir:rec, checked:true, note:note, dirs:["up","down"],
          localRec:lr, centerRec:cr
        });
      });
    });
    out.sort(function(a,b){ return (a.label===b.label)?String(a.name).localeCompare(String(b.name),"zh"):(a.label==="客户"?-1:1); });
    return out;
  }

  function renderRows(){
    var box=$("#dcList"); if(!box) return;
    if(!rows.length){
      box.innerHTML='<div style="color:var(--sub);font-size:13px;padding:16px;text-align:center">两边数据一致，暂无需要互补的记录</div>';
      return;
    }
    var html="";
    rows.forEach(function(r,i){
      var lTag = r.lState==="present"?"本机有":(r.lState==="deleted"?"本机已删":"—");
      var cTag = r.cState==="present"?"中心有":(r.cState==="deleted"?"中心已删":"—");
      var upOn = r.dir==="up"?"on":"";
      var downOn = r.dir==="down"?"on":"";
      html+='<div class="dc-row" data-i="'+i+'" style="border-bottom:1px solid var(--line);padding:9px 4px;display:flex;gap:8px;align-items:flex-start">'
        +'<input type="checkbox" class="dc-chk" data-i="'+i+'" '+(r.checked?"checked":"")+' style="margin-top:3px;width:16px;height:16px;flex:0 0 auto">'
        +'<div style="flex:1;min-width:0">'
        +'<div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(r.name)+' <span style="font-weight:400;font-size:11px;color:var(--sub)">· '+esc(r.label)+'</span></div>'
        +'<div style="font-size:11px;color:var(--sub);line-height:1.6;margin-top:2px">'+esc(lTag)+' / '+esc(cTag)+' · '+esc(r.note)+'</div>'
        +'<div class="dc-dirs" style="display:flex;gap:6px;margin-top:5px">'
        +'<span class="chip dc-dir '+upOn+'" data-i="'+i+'" data-dir="up" style="font-size:11px;padding:3px 9px">↑ 上传本机</span>'
        +'<span class="chip dc-dir '+downOn+'" data-i="'+i+'" data-dir="down" style="font-size:11px;padding:3px 9px">↓ 下载中心</span>'
        +'</div></div></div>';
    });
    box.innerHTML=html;
    box.querySelectorAll(".dc-chk").forEach(function(el){
      el.onchange=function(){ rows[+el.dataset.i].checked=el.checked; };
    });
    box.querySelectorAll(".dc-dir").forEach(function(el){
      el.onclick=function(){
        var r=rows[+el.dataset.i], d=el.dataset.dir;
        if(r.dirs.indexOf(d)<0) return;
        r.dir=d; renderRows();
      };
    });
  }

  async function compare(){
    if(busy) return;
    busy=true;
    var url=baseUrl();
    if(!url){ status("请先填写数据中心地址。"); busy=false; return; }
    status("正在连接 "+url+" …"); setDcUrl(url);
    try{
      var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
      var timer=setTimeout(function(){ ctl&&ctl.abort(); },6000);
      var opt=withAuth({cache:"no-store"}); if(ctl) opt.signal=ctl.signal;
      var resp=await fetch(url+"/api/data",opt);
      clearTimeout(timer);
      if(!resp.ok) throw new Error("HTTP "+resp.status);
      var d=await resp.json();
      if(!d||d.version!==1||!Array.isArray(d.customers)||!Array.isArray(d.opp)) throw new Error("中心数据格式不正确");
      centerStore=d;
      var dev=($("#dcDevice")&&$("#dcDevice").value.trim())||getDevice();
      if(dev) setDevice(dev);
      var local=snapshotStore();
      rows=buildRows(local,d);
      renderRows();
      var nc=(d.customers||[]).length, no=(d.opp||[]).length;
      var changed=d.updatedAt?("，中心最后更新 "+esc(d.updatedAt)+(d.device?"（"+esc(d.device)+"）":"")):"";
      status("已连接。中心：客户 "+nc+" 条 / 商机 "+no+" 条"+changed+"。发现 "+rows.length+" 条差异，请勾选后点「应用所选」。");
    }catch(e){
      var msg=(e&&e.name==="AbortError")?"连接超时":((e&&e.message)||String(e));
      status("连接失败："+msg+"。局域网请确认「启动数据中心」开着且同一 WiFi；云端中继请确认 HTTPS 地址与访问令牌正确。未连接时本机数据不受影响，也可用「备份数据 / 从备份恢复」离线摆渡。");
    }finally{ busy=false; }
  }

  var _applying=false;
  async function apply(quick, localOnly){
    if(busy || _applying) return;
    if(!centerStore){ status("请先点「连接并比较」。"); return; }
    _applying=true;                       /* v4.55：防重入——写入期间快速连点不再并发 */
    /* v4.99：任何实际写入前先留一份同步前快照，出问题可一键回滚。 */
    try{ var _bk=window.__lutaiSavePresync&&window.__lutaiSavePresync(); if(_bk&&_bk.catch) _bk.catch(function(){}); }catch(e){}
    /* 一键模式：所有差异按系统推荐方向（较新者胜出）自动合并 */
    if(quick){ rows.forEach(function(r){ r.checked=true; r.dir=r.rec; }); }
    var picked=rows.filter(function(r){ return r.checked; });
    var catMode=quick?"merge":(($("#dcCatalog")&&$("#dcCatalog").value)||"merge");
    /* v4.98：工厂项目/目录/网盘/模板/发票不生成逐条差异行。过去只要客户和商机
       一致，rows 就为空并提前返回，这些数据永远得不到合并——这正是「有时
       候互通不充分」的根因。现在即使没有逐条勾选，也照常执行集合互补。 */
    if(!picked.length && catMode==="keep"){
      _applying=false; status("没有勾选任何记录，集合数据保持不动。"); return;
    }
    var localSnap=snapshotStore();
    var beforeLocal=JSON.stringify(localSnap);
    var beforeCenter=JSON.stringify(centerStore);
    var beforeCenterCustomers=(centerStore.customers||[]).length;
    var dev=($("#dcDevice")&&$("#dcDevice").value.trim())||getDevice()||"未命名设备";
    setDevice(dev);
    var localNext, centerNext, stat={up:0,down:0,delL:0,delC:0};
    /* v4.55：数据合并计算纳入兜底——异常时释放锁并明确提示，不再静默卡住 */
    try{
    localNext=clone(localSnap);
    centerNext=clone(centerStore);
    picked.forEach(function(r){
      var k=r.kind;
      /* v5.00：客户 / 商机统一交给 mergeRecordsByIdentity() 按身份互补，
         不再按 id 逐条覆盖，否则同 id 不同客户会互相吃掉。 */
      if(k==="customers"||k==="opp") return;
      var larr=localNext[k], carr=centerNext[k];
      var ld=localNext.deleted[k], cd=centerNext.deleted[k];
      var li=larr.findIndex(function(x){ return String(x.id)===r.id; });
      var ci=carr.findIndex(function(x){ return String(x.id)===r.id; });
      var now=nowStr();
      /* 需求9：两边都存在同一条记录时，先做字段级互补，确保各方独有的字段
         都能进入对端（以较新记录为主，空字段用对端非空值补齐）。 */
      if(r.lState==="present" && r.cState==="present" && r.localRec && r.centerRec){
        var lts=stampNum(stampOf(r.localRec)), cts=stampNum(stampOf(r.centerRec));
        var merged = lts>=cts ? mergeRecord(r.localRec, r.centerRec) : mergeRecord(r.centerRec, r.localRec);
        var li2=larr.findIndex(function(x){ return String(x.id)===r.id; });
        var ci2=carr.findIndex(function(x){ return String(x.id)===r.id; });
        if(li2>=0) larr[li2]=clone(merged);
        if(ci2>=0) carr[ci2]=clone(merged);
        r.localRec=clone(merged); r.centerRec=clone(merged);
      }
      function applySide(srcArr, srcDel, dstArr, dstDel){
        var srcPresent = srcArr===larr ? r.lState==="present" : r.cState==="present";
        var srcDeleted = srcArr===larr ? r.lState==="deleted" : r.cState==="deleted";
        var srcRec = srcArr===larr ? r.localRec : r.centerRec;
        var srcStamp = srcArr===larr ? r.lStamp : r.cStamp;
        var di = dstArr.findIndex(function(x){ return String(x.id)===r.id; });
        if(srcPresent && srcRec){
          if(di>=0) dstArr[di]=clone(srcRec); else dstArr.push(clone(srcRec));
          delete dstDel[r.id];
        } else if(srcDeleted){
          if(di>=0) dstArr.splice(di,1);
          dstDel[r.id]=srcStamp||now;
        }
      }
      if(r.dir==="up"){
        applySide(larr, ld, carr, cd);
        stat.up++;
      } else {
        applySide(carr, cd, larr, ld);
        stat.down++;
      }
    });
    /* v5.00：客户 / 商机按身份互补合并，的两端各自新建的客户都能保留。 */
    mergeRecordsByIdentity(localNext, centerNext);
    if(catMode==="merge"){
      /* 需求9：产品目录 / 网盘 / 模板 / 发票取并集，互补各方独有的内容 */
      mergeCollections(localNext, centerNext);
    }else if(catMode==="up"){
      centerNext.catalog=clone(localNext.catalog); centerNext.netdisks=clone(localNext.netdisks);
      centerNext.templateFiles=clone(localNext.templateFiles); centerNext.invoiceFiles=clone(localNext.invoiceFiles);
      centerNext.factoryProjects=clone(localNext.factoryProjects); centerNext.factoryCategories=clone(localNext.factoryCategories);
    }else if(catMode==="down"){
      localNext.catalog=clone(centerNext.catalog); localNext.netdisks=clone(centerNext.netdisks);
      localNext.templateFiles=clone(centerNext.templateFiles); localNext.invoiceFiles=clone(centerNext.invoiceFiles);
      localNext.factoryProjects=clone(centerNext.factoryProjects); localNext.factoryCategories=clone(centerNext.factoryCategories);
    }
    }catch(e){ _applying=false; status("数据合并失败："+((e&&e.message)||"请重试")+"。本机数据未改动。"); return; }
    /* v4.98：先判断是否真的有变化，再写时间戳。集合数据也可能在 rows 为空时
       发生变化，只有两边都完全没变才提示「数据已一致」。 */
    var localChanged=JSON.stringify(localNext)!==beforeLocal;
    var centerChanged=JSON.stringify(centerNext)!==beforeCenter;
    /* v4.99：大批量数据骤减护栏。一键同步若会让任一端客户掉到一半以下，
       立即中止并提示手动核对，避免旧墓碑/空壳数据把整库冲掉。 */
    if(!localOnly && quick){
      var beforeCust=(localSnap.customers||[]).length, afterCust=(localNext.customers||[]).length;
      if(beforeCust>=5 && afterCust<beforeCust*0.5){
        _applying=false; status("已中止同步：本机客户将从 "+beforeCust+" 条降到 "+afterCust+" 条，疑似旧墓碑误删。请用「连接并比较」逐条核对，或先备份。"); return;
      }
      var afterCenterCust=(centerNext.customers||[]).length;
      if(beforeCenterCustomers>=5 && afterCenterCust<beforeCenterCustomers*0.5){
        _applying=false; status("已中止同步：数据中心客户将从 "+beforeCenterCustomers+" 条降到 "+afterCenterCust+" 条，疑似旧墓碑误删。请用「连接并比较」逐条核对。"); return;
      }
    }
    if(!picked.length && !localChanged && !centerChanged){
      _applying=false; status("本机与数据中心数据一致，无需同步。"); if(quick) toast("数据已一致"); return;
    }
    centerNext.updatedAt=nowStr();
    centerNext.device=dev;
    if(localOnly){
      /* v4.99：自动接收改为「只接收、不回写」。电脑端只把中心较新的有内容
         记录补进本机；本机资料仍由用户主动一键同步上传。绝不自动回写中心，
         避免电脑旧状态覆盖数据中心后再把手机数据冲掉。 */
      status("正在接收数据中心变更 …");
      try{
        applyStore(localNext); persistNow(); refreshAll();
        rows=buildRows(snapshotStore(),centerStore);
        var mdl=$("#syncModal");
        if(mdl && mdl.classList && mdl.classList.contains("show")) renderRows();
        status("已接收数据中心的新变更（不自动回写、不自动删除本机记录）。");
      }catch(e){
        status("自动接收失败："+((e&&e.message)||"请重试")+"。本机数据未改动。");
      }
      _applying=false;
      return;
    }
    _lastSelfWriteAt=centerNext.updatedAt;   /* 记住自己写入的时间，自动接收时跳过 */
    status("正在写入数据中心 …");
    /* 公网写入同样设超时：大备份可能较慢，给 20 秒；超时后本机绝不落盘，
       避免「以为传成功、其实只改了内存」的假同步。 */
    var pctl=(typeof AbortController!=="undefined")?new AbortController():null;
    var ptimer=pctl?setTimeout(function(){ pctl.abort(); },20000):null;
    try{
      var popt=withAuth({
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(centerNext)
      });
      if(pctl) popt.signal=pctl.signal;
      var resp=await fetch(baseUrl()+"/api/data",popt);
      if(ptimer) clearTimeout(ptimer);
      if(resp.status===401) throw new Error("访问令牌不正确（401）");
      if(resp.status===429) throw new Error("尝试次数过多，请稍后再试（429）");
      if(!resp.ok) throw new Error("HTTP "+resp.status);
      applyStore(localNext); persistNow(); refreshAll();
      centerStore=centerNext;
      rows=buildRows(snapshotStore(),centerStore);
      renderRows();
      status(quick?("一键同步完成：上传 "+stat.up+" 条，下载 "+stat.down+" 条。较新的一方已自动覆盖旧数据。"):("完成：上传 "+stat.up+" 条，下载 "+stat.down+" 条。本机与中心已按所选记录互补。"));
      toast(quick?"一键同步完成":"数据互通完成");
    }catch(e){
      if(ptimer) clearTimeout(ptimer);
      var pm=(e&&e.name==="AbortError")?"写入超时（网络不稳定）":((e&&e.message)||String(e));
      status("写入中心失败："+pm+"。本机数据未改动，请重试；也可改用「备份数据 / 从备份恢复」离线摆渡。");
    }finally{
      _applying=false;                     /* v4.55：无论成败都释放防重入锁 */
    }
  }

  /* ------- 事件绑定（在 app.js 之后加载，覆盖旧同步入口） ------- */
  function bind(){
    var entry=$("#syncEntry"); if(entry) entry.onclick=openSync;
    var c=$("#syncCancel"); if(c) c.onclick=function(){ $("#syncModal").classList.remove("show"); stopScan(); };
    var b=$("#dcCompare"); if(b) b.onclick=function(){ apply._quick=false; try{ const r=compare(); if(r&&typeof r.catch==="function") r.catch(e=>{ busy=false; }); }catch(e){ busy=false; } };
    var a=$("#dcApply"); if(a) a.onclick=function(){ try{ const r=apply(false); if(r&&typeof r.catch==="function") r.catch(e=>{ busy=false; status("同步失败："+((e&&e.message)||"请重试")); }); }catch(e){ busy=false; } };
    var ao=$("#dcAdvancedOpen"); if(ao) ao.onclick=function(){ var ad=$("#dcAdvanced"); if(ad) ad.open=!ad.open; };
    var qk=$("#dcOneKey"); if(qk) qk.onclick=quickSync;
    var sq=$("#dcScanQr"); if(sq) sq.onclick=function(){ var ad=$("#dcAdvanced"); if(ad) ad.open=true; startScan(); };
    var qc=$("#qrCancel"); if(qc) qc.onclick=stopScan;
    var qt=$("#qrTakePhoto"); if(qt) qt.onclick=function(){ onQrPicked("#qrFileInput"); };
    var qa=$("#qrPickAlbum"); if(qa) qa.onclick=function(){ onQrPicked("#qrAlbumInput"); };
    var qf=$("#qrFileInput"); if(qf) qf.onchange=function(){ handleQrFile(this.files&&this.files[0]); };
    var qa2=$("#qrAlbumInput"); if(qa2) qa2.onchange=function(){ handleQrFile(this.files&&this.files[0]); };
    var all=$("#dcAll"); if(all) all.onclick=function(){ rows.forEach(function(r){ r.checked=true; }); renderRows(); };
    var none=$("#dcNone"); if(none) none.onclick=function(){ rows.forEach(function(r){ r.checked=false; }); renderRows(); };
    var rec=$("#dcRec"); if(rec) rec.onclick=function(){ rows.forEach(function(r){ r.dir=r.rec; r.checked=true; }); renderRows(); };
    var du=$("#dcUrl"); if(du) du.onchange=function(){ setDcUrl(this.value.trim()); };
    var tk=$("#dcToken"); if(tk) tk.onchange=function(){ setToken(this.value.trim()); };
    var au=$("#dcAuto"); if(au){ au.checked=_autoEnabled; au.onchange=function(){ _autoEnabled=!!this.checked; }; }
    var rs=$("#dcRestore"); if(rs) rs.onclick=function(){
      try{
        var p=window.__lutaiRestorePresync&&window.__lutaiRestorePresync();
        if(p&&p.then) p.then(function(ok){ status(ok?"已恢复到本次同步前的数据。":"没有找到同步前快照。"); refreshAll(); }).catch(function(){ status("恢复失败，请改用「从备份恢复」。"); });
        else status(p?"已恢复到本次同步前的数据。":"没有找到同步前快照。");
      }catch(e){ status("恢复失败，请改用「从备份恢复」。"); }
    };
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",bind);
  else bind();
  /* v4.98：电脑端自动接收数据中心的新变更。
     手机把数据上传到中心后，只更新了 center.json，电脑端界面仍停留在旧的
     localStorage，必须再手动点一次同步才看得到——这也是「互通不充分」的
     重要来源。这里只在电脑端启用轻量轮询：发现中心 updatedAt 来自其它设备，
     只接收中心较新的有内容记录，不自动删除、不回写中心，避免自激与误删。 */
  function isDesktopApp(){ try{ return window.__LUTAI_DESKTOP__===true; }catch(e){ return false; } }
  async function autoReceive(){
    if(!_autoEnabled || !isDesktopApp() || _autoBusy || busy || _applying) return;
    if(window.__lutaiStableMode) return;   /* v5.01：异常保护模式下暂停自动接收，避免雪崩 */
    try{ if(document.hidden || document.visibilityState==="hidden") return; }catch(e){}
    var url=baseUrl(); if(!url) return;
    _autoBusy=true;
    try{
      var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
      var tm=ctl?setTimeout(function(){ ctl.abort(); },4000):null;
      var opt=withAuth({cache:"no-store"}); if(ctl) opt.signal=ctl.signal;
      var resp=await fetch(url+"/api/data",opt);
      if(tm) clearTimeout(tm);
      if(!resp.ok) return;
      var d=await resp.json();
      if(!d||d.version!==1||!Array.isArray(d.customers)||!Array.isArray(d.opp)) return;
      var at=d.updatedAt||"";
      if(!at || at===_lastCenterAt || at===_lastSelfWriteAt) return;
      if(!_lastCenterAt){ _lastCenterAt=at; return; }   /* 首次只记基线，不改动本机 */
      _lastCenterAt=at;
      centerStore=d;
      rows=buildRows(snapshotStore(),d).filter(function(r){
        if(r.dir==="down" && r.cState==="deleted") return false;
        if(r.dir==="down" && r.cState==="present" && r.lState==="present" && !hasContentRec(r.centerRec) && hasContentRec(r.localRec)) return false;
        return true;
      });
      if(!rows.length){ _lastCenterAt=at; return; }
      await apply(true,true);
    }catch(e){}
    finally{ _autoBusy=false; }
  }
  function startAutoReceive(){
    if(_autoTimer || !isDesktopApp()) return;
    if(!getDcUrl()) setDcUrl("http://127.0.0.1:8740");
    _lastCenterAt="";
    _autoTimer=setTimeout(function(){
      autoReceive();
      _autoTimer=setInterval(autoReceive,30000);
    },8000);
  }
  /* 供测试与用户开关使用 */
  window.__lutaiAutoSync=function(on){
    if(typeof on==="boolean") _autoEnabled=on;
    return _autoEnabled;
  };
  try{ setTimeout(startAutoReceive,100); }catch(e){}
  /* v4.54：暴露统一清理钩子，供退出流程释放相机/定时器，避免残留占用 */
  window.__lutaiSyncCleanup=function(){
    try{ stopScan(); }catch(e){}
    try{ if(_autoTimer){ clearTimeout(_autoTimer); clearInterval(_autoTimer); _autoTimer=null; } }catch(e){}
  };
})();
