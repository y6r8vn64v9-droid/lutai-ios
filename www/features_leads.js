/* v5.25 / v5.26：企业线索查询 —— 演示数据 + 风鸟真实企业查询（工商 / 风险）。
   风鸟接口为公开 HTTP 接口：先按名称模糊搜索取 entid，再按维度取数据；
   API Key 读取顺序：用户在数据源设置填写 > 软件内置（构建时注入） > 公用 Key。
   本文件完全自包含（注入视图、入口、事件），双端逐字节一致，不侵入 app.js 业务函数。 */
(function(){
  "use strict";
  if(window.__leadsLoaded) return;
  window.__leadsLoaded=true;

  function $(s,r){ return (r||document).querySelector(s); }
  function $$(s,r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(m){
    return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[m];
  }); }
  function toast(msg){ try{ if(typeof window.toast==="function") window.toast(msg); }catch(e){} }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function safeText(s){ return String(s==null?"":s).replace(/<[^>]*>/g,""); }

  /* ---------- 演示数据源：一批虚构企业，覆盖多个地区 / 日期 / 行业 ---------- */
  var DEMO=[
    {name:"武汉华锐精密机械有限公司",region:"湖北省",city:"武汉市",district:"洪山区",date:"2026-03-15",industry:"专用设备制造业",legal:"张明",capital:500,status:"存续"},
    {name:"武汉中科检测技术有限公司",region:"湖北省",city:"武汉市",district:"江夏区",date:"2026-03-15",industry:"专业技术服务业",legal:"李伟",capital:300,status:"存续"},
    {name:"武汉光谷智能装备有限公司",region:"湖北省",city:"武汉市",district:"洪山区",date:"2026-05-20",industry:"通用设备制造业",legal:"王强",capital:1200,status:"存续"},
    {name:"襄阳恒达汽车零部件有限公司",region:"湖北省",city:"襄阳市",district:"襄州区",date:"2026-03-15",industry:"汽车制造业",legal:"陈刚",capital:800,status:"存续"},
    {name:"宜昌长信新材料有限公司",region:"湖北省",city:"宜昌市",district:"夷陵区",date:"2026-07-08",industry:"非金属矿物制品业",legal:"刘洋",capital:600,status:"存续"},
    {name:"长沙星城自动化设备有限公司",region:"湖南省",city:"长沙市",district:"岳麓区",date:"2026-03-15",industry:"专用设备制造业",legal:"赵磊",capital:450,status:"存续"},
    {name:"长沙湘江计量检测有限公司",region:"湖南省",city:"长沙市",district:"天心区",date:"2026-06-12",industry:"专业技术服务业",legal:"孙浩",capital:200,status:"存续"},
    {name:"株洲鼎力轨道交通有限公司",region:"湖南省",city:"株洲市",district:"石峰区",date:"2026-08-01",industry:"铁路船舶航空航天制造业",legal:"周涛",capital:2000,status:"存续"},
    {name:"郑州中原重工机械有限公司",region:"河南省",city:"郑州市",district:"",date:"2026-03-15",industry:"专用设备制造业",legal:"吴昊",capital:1500,status:"存续"},
    {name:"郑州天一仪器有限公司",region:"河南省",city:"郑州市",district:"",date:"2026-09-18",industry:"仪器仪表制造业",legal:"郑凯",capital:350,status:"存续"},
    {name:"深圳前海智造科技有限公司",region:"广东省",city:"深圳市",district:"",date:"2026-03-15",industry:"专用设备制造业",legal:"冯超",capital:3000,status:"存续"},
    {name:"东莞精密模具有限公司",region:"广东省",city:"东莞市",district:"",date:"2026-04-22",industry:"专用设备制造业",legal:"何俊",capital:700,status:"存续"},
    {name:"佛山顺德家电制造有限公司",region:"广东省",city:"佛山市",district:"",date:"2026-10-05",industry:"电气机械器材制造业",legal:"高翔",capital:2200,status:"存续"},
    {name:"苏州工业园区精工机械有限公司",region:"江苏省",city:"苏州市",district:"",date:"2026-03-15",industry:"通用设备制造业",legal:"林峰",capital:1800,status:"存续"},
    {name:"无锡华测检测技术有限公司",region:"江苏省",city:"无锡市",district:"",date:"2026-05-30",industry:"专业技术服务业",legal:"徐斌",capital:500,status:"存续"},
    {name:"南京江北新材料有限公司",region:"江苏省",city:"南京市",district:"",date:"2026-11-11",industry:"化学原料化学制品制造业",legal:"马超",capital:2600,status:"存续"},
    {name:"杭州钱塘智能科技有限公司",region:"浙江省",city:"杭州市",district:"",date:"2026-03-15",industry:"专用设备制造业",legal:"朱磊",capital:900,status:"存续"},
    {name:"宁波海曙精密传动有限公司",region:"浙江省",city:"宁波市",district:"",date:"2026-07-21",industry:"通用设备制造业",legal:"胡军",capital:1100,status:"存续"},
    {name:"合肥高新机器人有限公司",region:"安徽省",city:"合肥市",district:"",date:"2026-03-15",industry:"专用设备制造业",legal:"郭强",capital:2000,status:"存续"},
    {name:"合肥包河质检技术有限公司",region:"安徽省",city:"合肥市",district:"",date:"2026-08-16",industry:"专业技术服务业",legal:"罗伟",capital:280,status:"存续"},
    {name:"青岛即墨机械制造有限公司",region:"山东省",city:"青岛市",district:"",date:"2026-03-15",industry:"通用设备制造业",legal:"宋涛",capital:1300,status:"存续"},
    {name:"济南高新测控技术有限公司",region:"山东省",city:"济南市",district:"",date:"2026-09-02",industry:"仪器仪表制造业",legal:"谢鹏",capital:420,status:"存续"},
    {name:"成都高新精工设备有限公司",region:"四川省",city:"成都市",district:"",date:"2026-03-15",industry:"专用设备制造业",legal:"唐勇",capital:1600,status:"存续"},
    {name:"重庆两江智能装备有限公司",region:"重庆市",city:"重庆市",district:"",date:"2026-06-28",industry:"通用设备制造业",legal:"彭浩",capital:2400,status:"存续"},
    {name:"西安高新航空零部件有限公司",region:"陕西省",city:"西安市",district:"",date:"2026-03-15",industry:"铁路船舶航空航天制造业",legal:"曹阳",capital:1900,status:"存续"},
    {name:"北京中关村科技有限公司",region:"北京市",city:"北京市",district:"",date:"2026-03-15",industry:"软件和信息技术服务业",legal:"刘杰",capital:5000,status:"存续"}
  ];
  var INDUSTRIES=["专用设备制造业","通用设备制造业","专业技术服务业","汽车制造业","仪器仪表制造业","电气机械器材制造业","铁路船舶航空航天制造业","非金属矿物制品业","化学原料化学制品制造业","软件和信息技术服务业"];

  /* ---------- 风鸟企业查询（真实数据） ---------- */
  var FN_BASE="https://m.riskbird.com/prod-qbb-api";
  var FN_CHANNEL="clawhub";
  var FN_RISKS=[["被执行人","C2"],["失信被执行人","C3"],["限制高消费","C4"],["经营异常","D1"],["严重违法","D2"],["行政处罚","D11"]];
  function fnKey(){
    /* 优先级：数据源设置里填写的 Key > 旧版独立存储 > 构建时注入的 Key */
    var k=String((cfg()||{}).fnKey||"").trim();
    if(k && k!=="__FN_API_KEY_FROM_ENV__") return k;
    k=String(lsGet("crm_fengniao_key")||"").trim();
    if(k && k!=="__FN_API_KEY_FROM_ENV__") return k;
    k=String(window.__FN_API_KEY__||"").trim();
    if(k && k!=="__FN_API_KEY_FROM_ENV__") return k;
    return "";
  }
  /* 所有维度统一走 GET；apikey / channel 通过 URL 参数传递（风鸟接口约定） */
  function fnApi(endpoint, params, cb){
    try{
      var key=fnKey();
      if(!key) throw new Error("未配置风鸟 Key，请到「数据源」设置里填写");
      var u=FN_BASE+endpoint;
      var q=["apikey="+encodeURIComponent(key),"channel="+encodeURIComponent(FN_CHANNEL)];
      Object.keys(params||{}).forEach(function(k){
        if(params[k]!=null && params[k]!=="") q.push(encodeURIComponent(k)+"="+encodeURIComponent(params[k]));
      });
      u+=(u.indexOf("?")>=0?"&":"?")+q.join("&");
      fetch(u,{method:"GET",headers:{Accept:"application/json"}}).then(function(r){
        if(!r.ok) throw new Error("HTTP "+r.status);
        return r.json();
      }).then(function(j){
        if(j && j.code===9999 && /上限|频次/.test(String(j.msg||""))) throw new Error("风鸟当日额度已用完，可在数据源设置里更换 Key");
        if(j && j.code===9999 && /apikey|key/i.test(String(j.msg||""))) throw new Error("风鸟 Key 无效或已失效，请在「数据源」设置里更换 Key");
        if(j && j.code!==20000 && j.code!==3000000) throw new Error("风鸟接口："+safeText(j.msg||("code "+j.code)));
        cb(j||{},null);
      }).catch(function(e){ cb(null, e&&e.message||"风鸟请求失败"); });
    }catch(e){ cb(null, e&&e.message||"配置错误"); }
  }
  function splitRegion(text){
    var out={region:"",city:"",district:""};
    var t=String(text||"");
    try{
      Object.keys(REGION).some(function(p){
        if(t.indexOf(p)!==0) return false;
        out.region=p;
        var rest=t.slice(p.length);
        var hit=false;
        Object.keys(REGION[p]||{}).some(function(ct){
          if(rest.indexOf(ct)===0){ out.city=ct; out.district=rest.slice(ct.length); hit=true; return true; }
          return false;
        });
        if(!hit) out.city=rest;
        return true;
      });
    }catch(e){}
    if(!out.region && t) out.region=t;
    return out;
  }
  function fnNormalize(s, b){
    var rg=splitRegion(b.regionName||"");
    return {
      name:b.entName||s.entName||s.ENTNAME||"",
      region:rg.region, city:rg.city, district:rg.district, regionFull:b.regionName||"",
      date:b.esDate||"", industry:b.nicName||"", legal:b.personName||"",
      capital:b.regCap||"", status:b.entStatus||s.entStatus||s.ENTSTATUS||"",
      creditCode:b.uniscid||"", address:b.dom||"", scope:b.opScope||"",
      tel:b.tel||"", email:b.email||"", tags:b.tags||[], riskTags:b.riskTags||[],
      entid:s.entid||"", source:"fengniao", _raw:b
    };
  }
  function applyFilters(list, c){
    return list.filter(function(x){
      if(c.region && x.region!==c.region && String(x.regionFull||"").indexOf(c.region)<0) return false;
      if(c.city && x.city!==c.city && String(x.regionFull||"").indexOf(c.city)<0) return false;
      if(c.district && String(x.district||"").indexOf(c.district)<0 && String(x.regionFull||"").indexOf(c.district)<0) return false;
      if(c.date && String(x.date)<String(c.date)) return false;
      if(c.dateEnd && String(x.date)>String(c.dateEnd)) return false;
      if(c.industry && String(x.industry||"").indexOf(String(c.industry))<0) return false;
      return true;
    });
  }
  /* 风鸟只有模糊搜索接口，没有纯日期/行业检索接口。
     未填企业名时，用地区/行业或通用宽泛词做探查，再把地区/日期/行业条件在本地二次过滤。 */
  var FN_BROAD=["实业","中国","厂","中心","武汉","深圳","上海"];
  function fnSearchWords(criteria){
    var kw=String(criteria.keyword||"").trim();
    if(kw) return {list:[kw],broad:false};
    var seeds=[];
    if(criteria.city) seeds.push(String(criteria.city));
    if(criteria.region) seeds.push(String(criteria.region));
    if(criteria.industry) seeds.push(String(criteria.industry).replace(/业$/,""));
    seeds=seeds.filter(function(v,i,a){ return v && a.indexOf(v)===i; });
    if(!seeds.length) seeds=FN_BROAD.slice(0,4);
    return {list:seeds.slice(0,4),broad:true};
  }
  function searchFengniao(c, criteria, cb, override){
    var words=override||fnSearchWords(criteria);
    var pending=words.list.length, rawAll=[], errs=[];
    words.list.forEach(function(kw){
      fnApi("/skills/searchHint",{key:kw},function(j,err){
        if(err) errs.push(err);
        else ((j&&j.data)||[]).forEach(function(s){
          if(!rawAll.some(function(x){ return x.entid===s.entid; })) rawAll.push(s);
        });
        if(--pending>0) return;
        if(!rawAll.length){
          /* 省份/行业词在风鸟侧没有命中时，退回通用宽泛词再试一次 */
          if(!override && words.broad){ searchFengniao(c,criteria,cb,{broad:true,list:FN_BROAD.slice(0,3)}); return; }
          cb([], errs.length?errs[0]:null, {broad:words.broad}); return;
        }
        var left=rawAll.length, out=[], bErrs=[];
        rawAll.forEach(function(s){
          fnApi("/skills/dataDimension?version=B1",{entid:s.entid},function(bj,berr){
            if(berr) bErrs.push(berr);
            else out.push(fnNormalize(s,(bj&&bj.data&&bj.data.apiData)||{}));
            if(--left>0) return;
            if(!out.length && bErrs.length){ cb([], bErrs[0], {broad:words.broad}); return; }
            cb(applyFilters(out,criteria),null,{broad:words.broad,words:words.list,scanned:out.length});
          });
        });
      });
    });
  }

  /* ---------- 数据源适配层：默认风鸟真实数据，另保留演示 / 自定义 REST ---------- */
  var CFG_KEY="crm_leads_source";
  function cfg(){
    var d={provider:"fengniao",endpoint:"",token:"",appKey:"",secretKey:"",fnKey:""};
    try{
      var s=JSON.parse(lsGet(CFG_KEY)||"null");
      if(s&&typeof s==="object"){
        Object.keys(d).forEach(function(k){ if(s[k]!=null) d[k]=s[k]; });
        /* 老版本默认演示数据平滑迁移到真实数据源，用户仍可在设置里切回 */
        if(s.provider==="demo" && !s.__fnMigrated){ d.provider="fengniao"; d.__fnMigrated=1; }
      }
    }catch(e){}
    return d;
  }
  function saveCfg(c){ lsSet(CFG_KEY,JSON.stringify(c)); }
  function regionText(r){ return [r.region,r.city,r.district].filter(Boolean).join("")||r.regionFull||""; }

  /* 查询：criteria={region,city,district,date,dateEnd,industry,keyword}；回调 cb(list, err) */
  function search(criteria, cb){
    var c=cfg();
    if(c.provider==="fengniao"){ searchFengniao(c, criteria, cb); return; }
    if(c.provider==="rest" && c.endpoint){ searchRest(c, criteria, cb); return; }
    var q=String(criteria.keyword||"").trim().toLowerCase();
    var out=DEMO.filter(function(x){
      if(criteria.region && x.region!==criteria.region) return false;
      if(criteria.city && x.city!==criteria.city) return false;
      if(criteria.district && String(x.district||"").indexOf(criteria.district)<0) return false;
      if(criteria.date && String(x.date)<String(criteria.date)) return false;
      if(criteria.dateEnd && String(x.date)>String(criteria.dateEnd)) return false;
      if(criteria.industry && x.industry!==criteria.industry) return false;
      if(q){
        var hay=[x.name,x.region,x.city,x.district,x.industry,x.legal].join(" ").toLowerCase();
        if(hay.indexOf(q)<0) return false;
      }
      return true;
    });
    setTimeout(function(){ cb(out,null); }, 120);
  }

  /* 自定义商业 API 预留：按常见网关约定拼接参数，字段映射可在脚本中调整 */
  function searchRest(c, criteria, cb){
    try{
      var url=c.endpoint;
      if(typeof url!=="string" || !/^https?:\/\//i.test(url)) throw new Error("接口地址无效");
      var params=[];
      ["region","city","district","date","dateEnd","industry","keyword"].forEach(function(k){
        if(criteria[k]) params.push(encodeURIComponent(k)+"="+encodeURIComponent(criteria[k]));
      });
      if(params.length) url+=(url.indexOf("?")>=0?"&":"?")+params.join("&");
      var headers={"Content-Type":"application/json"};
      if(c.token) headers["Authorization"]="Bearer "+c.token;
      if(c.appKey) headers["X-App-Key"]=c.appKey;
      if(c.secretKey) headers["X-App-Secret"]=c.secretKey;
      fetch(url,{method:"GET",headers:headers}).then(function(r){
        if(!r.ok) throw new Error("HTTP "+r.status);
        return r.json();
      }).then(function(j){
        var arr=Array.isArray(j)?j:(j&&Array.isArray(j.data)?j.data:(j&&Array.isArray(j.result)?j.result:[]));
        cb(normalizeRemote(arr),null);
      }).catch(function(e){ cb([], e&&e.message||"请求失败"); });
    }catch(e){ cb([], e&&e.message||"配置错误"); }
  }
  function normalizeRemote(arr){
    return arr.map(function(x){
      return {
        name:x.name||x.entName||x.companyName||"",
        region:x.region||x.province||"", city:x.city||"", district:x.district||"",
        date:x.date||x.esDate||x.establishDate||(String(x.establishTime||"").slice(0,10))||"",
        industry:x.industry||x.industryName||"",
        legal:x.legal||x.legalPerson||x.legalRep||"",
        capital:x.capital||x.regCapital||"", status:x.status||x.entStatus||""
      };
    }).filter(function(x){ return x.name; });
  }
  window.__leadsSetSource=function(o){ saveCfg(Object.assign(cfg(),o||{})); };

  /* ---------- 视图与样式注入 ---------- */
  function injectStyle(){
    if($("#uiLeads")) return;
    var css=''
      +'.ld-hero{padding:12px 14px 8px}'
      +'.ld-title{font-size:17px;font-weight:600;color:var(--txt)}'
      +'.ld-sub{font-size:12px;color:var(--sub);margin-top:4px;line-height:1.5}'
      +'.ld-form{padding:6px 12px 10px;display:flex;flex-direction:column;gap:9px}'
      +'.ld-row{display:grid;grid-template-columns:76px 1fr;gap:8px;align-items:center}'
      +'.ld-row label{font-size:13px;color:var(--txt-2)}'
      +'.ld-row input,.ld-row select{width:100%;height:38px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--txt);padding:0 9px;font-size:14px;box-sizing:border-box}'
      +'.ld-btns{display:flex;gap:10px;margin-top:2px}'
      +'.ld-btns button{flex:1;height:40px;border:none;border-radius:9px;font-size:14px}'
      +'.ld-search{background:#8a6514;color:#fff}'
      +'.ld-reset{background:var(--card);color:var(--txt);border:1px solid var(--line)!important}'
      +'.ld-tools{display:flex;align-items:center;justify-content:space-between;padding:4px 14px 8px;font-size:13px;color:var(--sub)}'
      +'.ld-tools .ld-imp-all{color:#8a6514;font-weight:500}'
      +'.ld-list{padding:0 12px 16px;display:flex;flex-direction:column;gap:9px}'
      +'.ld-card{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:11px 12px}'
      +'.ld-card-top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}'
      +'.ld-name{font-size:14px;font-weight:600;color:var(--txt);line-height:1.4}'
      +'.ld-badge{font-size:11px;color:#0F6E56;background:#E1F5EE;border-radius:6px;padding:2px 6px;white-space:nowrap}'
      +'.ld-meta{margin-top:7px;font-size:12px;color:var(--sub);line-height:1.7}'
      +'.ld-meta b{color:var(--txt-2);font-weight:500}'
      +'.ld-card-btns{display:flex;gap:8px;margin-top:9px;flex-wrap:wrap}'
      +'.ld-card-btns button{height:32px;padding:0 12px;border-radius:8px;font-size:13px;border:1px solid var(--line);background:var(--card);color:var(--txt)}'
      +'.ld-card-btns .ld-import{background:#8a6514;color:#fff;border:none}'
      +'.ld-empty{text-align:center;color:var(--sub);font-size:13px;padding:32px 12px}'
      +'.ld-cfg-mask,.ld-info-mask{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:200;display:none;align-items:center;justify-content:center;padding:20px}'
      +'.ld-cfg-mask.show,.ld-info-mask.show{display:flex}'
      +'.ld-cfg,.ld-info{width:100%;max-width:440px;max-height:82vh;overflow:auto;background:var(--card);border-radius:14px;padding:18px}'
      +'.ld-cfg h3,.ld-info h3{margin:0 0 12px;font-size:16px;color:var(--txt)}'
      +'.ld-cfg .ld-row{margin-bottom:10px}'
      +'.ld-cfg-tip{font-size:12px;color:var(--sub);line-height:1.6;margin:10px 0}'
      +'.ld-cfg-btns{display:flex;gap:10px;margin-top:14px}'
      +'.ld-cfg-btns button{flex:1;height:40px;border-radius:9px;font-size:14px;border:1px solid var(--line);background:var(--card);color:var(--txt)}'
      +'.ld-cfg-btns .ld-cfg-save{background:#8a6514;color:#fff;border:none}'
      +'.ld-kv{font-size:13px;color:var(--txt);line-height:1.8;margin-bottom:6px;word-break:break-all}'
      +'.ld-kv b{color:var(--sub);font-weight:500;display:inline-block;min-width:72px}'
      +'.ld-sec{font-size:13px;font-weight:600;color:#8a6514;margin:14px 0 6px;padding-bottom:5px;border-bottom:1px solid var(--line)}'
      +'.ld-risk-ok{color:#0F6E56}.ld-risk-bad{color:#B42318;font-weight:600}'
      +'.ld-more{font-size:12px;color:var(--sub);margin:8px 0}';
    var st=document.createElement("style"); st.id="uiLeads"; st.textContent=css; document.head.appendChild(st);
  }

  function injectView(){
    if($("#view-leads")) return;
    var views=$("#views"); if(!views) return;
    var sec=document.createElement("section");
    sec.className="view"; sec.id="view-leads";
    sec.innerHTML=''
      +'<div class="detail-head"><div class="back" data-act="back">返回</div><div class="nm">企业线索查询</div><div class="hd-act" data-act="cfg" style="font-size:13px;color:var(--sub)">数据源</div></div>'
      +'<div class="ld-hero"><div class="ld-title">查企业 · 看风险 · 导入客户</div>'
      +'<div class="ld-sub" id="ldSub">默认使用风鸟真实企业数据：输入企业名称或简称查询最准；不填名称时按省份 / 城市 / 行业或通用词宽泛检索，再用日期二次筛选。结果可查工商信息、风险速览并导入客户库。</div></div>'
      +'<div class="ld-form">'
        +'<div class="ld-row"><label>省份</label><select id="ldProv"><option value="">全部省份</option></select></div>'
        +'<div class="ld-row"><label>城市</label><select id="ldCity"><option value="">全部城市</option></select></div>'
        +'<div class="ld-row"><label>成立日期</label><input type="date" id="ldDate"></div>'
        +'<div class="ld-row"><label>结束日期</label><input type="date" id="ldDateEnd"></div>'
        +'<div class="ld-row"><label>行业类型</label><select id="ldIndustry"><option value="">全部行业</option></select></div>'
        +'<div class="ld-row"><label>企业名称</label><input id="ldKeyword" placeholder="企业全称或简称（选填；不填按筛选条件宽泛检索）"></div>'
        +'<div class="ld-btns"><button class="ld-search" data-act="search">查询企业</button><button class="ld-reset" data-act="reset">重置</button></div>'
      +'</div>'
      +'<div class="ld-tools"><span id="ldCount">请输入企业名称查询</span><span><span class="ld-imp-all" data-act="impall">导入全部</span> · <span data-act="export">导出Excel</span></span></div>'
      +'<div class="ld-list" id="ldList"></div>';
    views.appendChild(sec);

    var mask=document.createElement("div");
    mask.className="ld-cfg-mask"; mask.id="ldCfgMask";
    mask.innerHTML='<div class="ld-cfg"><h3>数据源设置</h3>'
      +'<div class="ld-row"><label>类型</label><select id="ldProvider"><option value="fengniao">风鸟企业查询（真实数据）</option><option value="demo">演示数据（内置）</option><option value="rest">商业 API</option></select></div>'
      +'<div class="ld-row"><label>风鸟 Key</label><input id="ldFnKey" type="password" placeholder="留空则使用软件内置 Key"></div>'
      +'<div class="ld-row"><label>接口地址</label><input id="ldEndpoint" placeholder="自定义商业 API（可选）"></div>'
      +'<div class="ld-row"><label>Token</label><input id="ldToken" placeholder="Bearer Token（可选）"></div>'
      +'<div class="ld-cfg-tip">风鸟 Key 已内置于软件，开箱即用；如使用自己的付费 Key，在此填写即可覆盖。密钥仅保存在本机浏览器存储中，请勿在公共设备填写。</div>'
      +'<div class="ld-cfg-btns"><button data-act="cfg-close">取消</button><button class="ld-cfg-save" data-act="cfg-save">保存</button></div>'
      +'</div>';
    document.body.appendChild(mask);

    var dm=document.createElement("div");
    dm.className="ld-info-mask"; dm.id="ldDetailMask";
    dm.innerHTML='<div class="ld-info"><h3 id="ldDetailTitle">企业工商档案</h3><div id="ldDetailBody">加载中…</div>'
      +'<div class="ld-cfg-btns"><button data-act="detail-close">关闭</button></div></div>';
    document.body.appendChild(dm);

    var rm=document.createElement("div");
    rm.className="ld-info-mask"; rm.id="ldRiskMask";
    rm.innerHTML='<div class="ld-info"><h3 id="ldRiskTitle">企业风险速览</h3><div id="ldRiskBody">加载中…</div>'
      +'<div class="ld-cfg-btns"><button data-act="risk-close">关闭</button></div></div>';
    document.body.appendChild(rm);
  }

  /* ---------- 入口注入 ---------- */
  function injectEntries(){
    try{
      var about=$("#aboutEntry");
      if(about && !$("#ldMeEntry")){
        var row=document.createElement("div");
        row.className="set-row"; row.id="ldMeEntry";
        row.innerHTML='<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></div>'
          +'<div class="lb">企业线索查询</div><div class="rv">风鸟工商·风险查询</div>';
        about.parentNode.insertBefore(row, about);
        row.onclick=function(){ go("leads"); };
      }
    }catch(e){}
    try{
      var side=$(".desk-side .ds-group:last-of-type");
      if(side && !$(".desk-side [data-nav='leads']")){
        var item=document.createElement("div");
        item.className="ds-item"; item.setAttribute("data-nav","leads");
        item.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>企业线索</span>';
        side.appendChild(item);
        item.onclick=function(){ if(typeof window.go==="function") window.go("leads"); };
      }
    }catch(e){}
  }

  /* ---------- 表单初始化 ---------- */
  function fillSelects(){
    var prov=$("#ldProv"); if(!prov || prov.dataset.filled) return;
    var names=[];
    try{ if(typeof REGION!=="undefined") names=Object.keys(REGION); }catch(e){}
    if(!names.length) names=["湖北省","湖南省","广东省","江苏省","浙江省","山东省","四川省","北京市"];
    names.forEach(function(n){ var o=document.createElement("option"); o.value=n; o.textContent=n; prov.appendChild(o); });
    prov.dataset.filled="1";
    var ind=$("#ldIndustry");
    INDUSTRIES.forEach(function(n){ var o=document.createElement("option"); o.value=n; o.textContent=n; ind.appendChild(o); });
    ind.dataset.filled="1";
  }
  function onProvChange(){
    var prov=$("#ldProv"), city=$("#ldCity"); if(!prov||!city) return;
    city.innerHTML='<option value="">全部城市</option>';
    var list=[];
    try{ if(typeof REGION!=="undefined" && REGION[prov.value]) list=Object.keys(REGION[prov.value]); }catch(e){}
    DEMO.forEach(function(x){ if(x.region===prov.value && x.city && list.indexOf(x.city)<0) list.push(x.city); });
    list.forEach(function(n){ var o=document.createElement("option"); o.value=n; o.textContent=n; city.appendChild(o); });
  }
  function updateSub(){
    var el=$("#ldSub"); if(!el) return;
    var p=cfg().provider;
    el.textContent = p==="fengniao"
      ? "默认使用风鸟真实企业数据：输入企业名称或简称即可查询工商信息、风险速览，可一键导入客户库。地区 / 日期 / 行业用于二次筛选。"
      : (p==="rest" ? "自定义商业 API 模式：接口地址与鉴权由数据源设置决定。"
                    : "当前为内置演示数据（虚构企业），可在数据源设置切换为风鸟真实数据。");
  }

  /* ---------- 查询与渲染 ---------- */
  var lastResults=[], lastHint="";
  function criteria(){
    return {
      region:($("#ldProv")||{}).value||"",
      city:($("#ldCity")||{}).value||"",
      district:"",
      date:($("#ldDate")||{}).value||"",
      dateEnd:($("#ldDateEnd")||{}).value||"",
      industry:($("#ldIndustry")||{}).value||"",
      keyword:($("#ldKeyword")||{}).value||""
    };
  }
  function doSearch(){
    fillSelects();
    var c=criteria();
    if(c.date && c.dateEnd && c.date>c.dateEnd){ toast("起始日期不能晚于结束日期"); return; }
    var cnt=$("#ldCount"); if(cnt) cnt.textContent="查询中…";
    search(c, function(list, err, info){
      if(err){ if(cnt) cnt.textContent="查询失败："+err; toast(err); return; }
      lastResults=list||[];
      lastHint=(info&&info.broad)?"按筛选条件宽泛检索（结果有限，填企业名更准）":"";
      renderResults();
    });
  }
  function renderResults(){
    var list=$("#ldList"), cnt=$("#ldCount"); if(!list) return;
    cnt.textContent="共 "+lastResults.length+" 家企业"+(cfg().provider==="fengniao"?"（风鸟真实数据）":"")+(lastHint?" · "+lastHint:"");
    if(!lastResults.length){ list.innerHTML='<div class="ld-empty">没有符合条件的企业，试试放宽条件或换个关键词</div>'; return; }
    list.innerHTML=lastResults.map(function(x,i){
      var dup=isDup(x.name);
      return '<div class="ld-card">'
        +'<div class="ld-card-top"><div class="ld-name">'+esc(x.name)+'</div><span class="ld-badge">'+esc(x.status||"存续")+'</span></div>'
        +'<div class="ld-meta">'
          +'<div><b>地区：</b>'+esc(regionText(x)||"—")+'</div>'
          +'<div><b>成立：</b>'+esc(x.date||"—")+'　<b>行业：</b>'+esc(x.industry||"—")+'</div>'
          +'<div><b>法人：</b>'+esc(x.legal||"—")+'　<b>资本：</b>'+esc(x.capital||"—")+'万</div>'
        +'</div>'
        +'<div class="ld-card-btns"><button class="ld-import" data-idx="'+i+'" '+(dup?'disabled style="opacity:.5"':'')+'>'+(dup?"已在客户库":"导入客户")+'</button>'
        +(x.source==="fengniao"?'<button class="ld-detail" data-idx="'+i+'">工商信息</button><button class="ld-risk" data-idx="'+i+'">风险速览</button>':'')
        +'</div>'
        +'</div>';
    }).join("");
    $$(".ld-card-btns .ld-import",list).forEach(function(b){
      b.onclick=function(){ var x=lastResults[+b.getAttribute("data-idx")]; if(x) importOne(x); };
    });
    $$(".ld-card-btns .ld-detail",list).forEach(function(b){
      b.onclick=function(){ var x=lastResults[+b.getAttribute("data-idx")]; if(x) openDetail(x); };
    });
    $$(".ld-card-btns .ld-risk",list).forEach(function(b){
      b.onclick=function(){ var x=lastResults[+b.getAttribute("data-idx")]; if(x) openRisk(x); };
    });
  }

  /* ---------- 工商档案 / 风险速览 ---------- */
  function kv(k,v){ return '<div class="ld-kv"><b>'+esc(k)+'：</b>'+esc(v||"—")+'</div>'; }
  function openDetail(x){
    var m=$("#ldDetailMask"); if(!m) return;
    $("#ldDetailTitle").textContent=x.name+" · 工商档案";
    $("#ldDetailBody").innerHTML="加载中…";
    m.classList.add("show");
    var b=x._raw||{};
    var base=kv("企业全称",b.entName||x.name)+kv("统一社会信用代码",b.uniscid)+kv("经营状态",b.entStatus||x.status)
      +kv("企业类型",b.entType)+kv("注册资本",b.regCap)+kv("成立日期",b.esDate)
      +kv("注册地址",b.dom)+kv("所属行业",b.nicName)+kv("法定代表人",b.personName)
      +kv("登记机关",b.regOrg)+kv("联系电话",b.tel)+kv("联系邮箱",b.email)
      +kv("经营范围",b.opScope);
    $("#ldDetailBody").innerHTML=base+'<div class="ld-sec">股东 / 高管</div><div id="ldDetailMore">加载中…</div>';
    var eid=x.entid, done=0, html="";
    function finish(){
      if(++done<2) return;
      $("#ldDetailMore").innerHTML=html||'<div class="ld-more">暂无记录</div>';
    }
    fnApi("/skills/dataDimension?version=B2",{entid:eid},function(j){
      var a=(j&&j.data&&j.data.apiData)||[];
      html+='<div class="ld-sec">股东（最多 5 条）</div>'+(Array.isArray(a)?a.slice(0,5):[]).map(function(s){
        return kv(s.shaName,(s.invType||"")+" "+(s.fundedRatio||""));
      }).join("")||'<div class="ld-more">暂无记录</div>';
      finish();
    });
    fnApi("/skills/dataDimension?version=B3",{entid:eid},function(j){
      var a=(j&&j.data&&j.data.apiData)||[];
      html+='<div class="ld-sec">主要人员（最多 5 条）</div>'+(Array.isArray(a)?a.slice(0,5):[]).map(function(s){
        return kv(s.personName,s.position||"");
      }).join("")||'<div class="ld-more">暂无记录</div>';
      finish();
    });
  }
  function openRisk(x){
    var m=$("#ldRiskMask"); if(!m) return;
    $("#ldRiskTitle").textContent=x.name+" · 风险速览";
    $("#ldRiskBody").innerHTML="正在查询 6 个风险维度…";
    m.classList.add("show");
    var pending=FN_RISKS.length, rows=[], bad=0;
    FN_RISKS.forEach(function(pair, idx){
      fnApi("/skills/dataDimension?version="+pair[1],{entid:x.entid},function(j){
        var d=(j&&j.data)||{};
        var n=Number(d.totalCount||0);
        var arr=d.SERILLEGAL||d.apiData||[];
        if(!Array.isArray(arr)) arr=[];
        if(n>0) bad++;
        rows[idx]='<div class="ld-kv"><b>'+esc(pair[0])+'：</b><span class="'+(n>0?"ld-risk-bad":"ld-risk-ok")+'">'+(n>0?(n+" 条记录"):"未查询到记录")+'</span></div>'
          +(n>0?arr.slice(0,2).map(function(r){
            var s=r.altItemCodeCn||r.caseReason||r.type||r.reason||r.entName||r.name||JSON.stringify(r).slice(0,80);
            return '<div class="ld-more">· '+esc(safeText(s))+'</div>';
          }).join(""):"");
        if(--pending===0){
          $("#ldRiskBody").innerHTML='<div class="ld-kv"><b>风险维度：</b><span class="'+(bad?"ld-risk-bad":"ld-risk-ok")+'">'+(bad?("发现 "+bad+" 类风险记录"):"6 个维度均未发现记录")+'</span></div>'
            +rows.join("")+'<div class="ld-more">数据来源：风鸟结构化风险接口；无记录不代表完全无风险，签约前请结合工商档案综合判断。</div>';
        }
      });
    });
  }

  /* ---------- 一键导入客户库 ---------- */
  function normName(s){ return String(s||"").replace(/[\s　（）()]/g,"").toLowerCase(); }
  function isDup(name){
    var n=normName(name); if(!n) return false;
    try{ return (CUSTOMERS||[]).some(function(c){ return normName(c.name)===n; }); }catch(e){ return false; }
  }
  function introOf(x){
    var bits=["来源："+(x.source==="fengniao"?"风鸟企业查询":"企业线索查询")];
    if(x.date) bits.push("成立日期："+x.date);
    if(x.legal) bits.push("法定代表人："+x.legal);
    if(x.capital) bits.push("注册资本："+x.capital+"万");
    if(x.creditCode) bits.push("统一社会信用代码："+x.creditCode);
    if(x.address) bits.push("注册地址："+x.address);
    if(x.tel) bits.push("电话："+x.tel);
    if(x.email) bits.push("邮箱："+x.email);
    return bits.join("；");
  }
  function importOne(x){
    if(isDup(x.name)){ toast("客户库已存在：「"+x.name+"」"); return; }
    try{
      var id=window.nextId(CUSTOMERS, DELETED.customers);
      var cust=window.normalizeCust({
        id:id, name:x.name,
        types:[], industries:[x.industry].filter(Boolean), value:"B",
        region:regionText(x), address:x.address||"",
        intro:introOf(x),
        contacts:[], createdAt:window.todayStr?window.todayStr():new Date().toISOString().slice(0,10), updatedAt:window.nowStr?window.nowStr():new Date().toISOString()
      });
      CUSTOMERS.push(cust);
      window.persist();
      try{ window.renderChips(); window.renderCust(); }catch(e){}
      toast("已导入客户库："+x.name);
      renderResults();
    }catch(e){ toast("导入失败："+(e&&e.message||"未知错误")); }
  }
  function importAll(){
    var todo=lastResults.filter(function(x){ return x&&!isDup(x.name); });
    if(!todo.length){ toast("没有可导入的新企业"); return; }
    try{
      var added=0;
      todo.forEach(function(x){
        var id=window.nextId(CUSTOMERS, DELETED.customers);
        var cust=window.normalizeCust({
          id:id, name:x.name, types:[], industries:[x.industry].filter(Boolean), value:"B",
          region:regionText(x), address:x.address||"",
          intro:introOf(x),
          contacts:[], createdAt:window.todayStr?window.todayStr():new Date().toISOString().slice(0,10), updatedAt:window.nowStr?window.nowStr():new Date().toISOString()
        });
        CUSTOMERS.push(cust); added++;
      });
      window.persist();
      try{ window.renderChips(); window.renderCust(); }catch(e){}
      toast("已导入 "+added+" 家企业到客户库");
      renderResults();
    }catch(e){ toast("导入失败："+(e&&e.message||"未知错误")); }
  }

  /* ---------- 导出 Excel（复用页面已加载的 XLSX） ---------- */
  function exportXlsx(){
    if(!lastResults.length){ toast("请先查询出企业"); return; }
    try{
      if(typeof XLSX==="undefined"){ toast("表格组件未就绪，请稍后重试"); return; }
      var rows=[["企业名称","省份","城市","区县","成立日期","行业类型","法定代表人","注册资本(万)","经营状态","统一社会信用代码","注册地址"]];
      lastResults.forEach(function(x){
        rows.push([x.name,x.region||"",x.city||"",x.district||"",x.date||"",x.industry||"",x.legal||"",x.capital||"",x.status||"",x.creditCode||"",x.address||""]);
      });
      var wb=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "企业线索");
      var out=XLSX.write(wb,{bookType:"xlsx",type:"array"});
      var blob=new Blob([out],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
      var name="企业线索_"+new Date().toISOString().slice(0,10)+".xlsx";
      if(window.LutaiNative && typeof window.LutaiNative.downloadBlob==="function"){
        window.LutaiNative.downloadBlob(blob, name, {title:name, text:"鹿台企业线索"}).then(function(ok){
          toast(ok?"已打开分享面板":"分享已取消或失败");
        });
      }else{
        var url=URL.createObjectURL(blob);
        var a=document.createElement("a"); a.href=url; a.download=name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
        toast("已导出 Excel");
      }
    }catch(e){ toast("导出失败："+(e&&e.message||"未知错误")); }
  }

  /* ---------- 数据源弹层 ---------- */
  function openCfg(){
    var c=cfg();
    var mask=$("#ldCfgMask"); if(!mask) return;
    $("#ldProvider").value=c.provider||"fengniao";
    $("#ldFnKey").value=c.fnKey||"";
    $("#ldEndpoint").value=c.endpoint||"";
    $("#ldToken").value=c.token||"";
    mask.classList.add("show");
  }
  function closeCfg(){ var m=$("#ldCfgMask"); if(m) m.classList.remove("show"); }
  function saveCfgFromUi(){
    var next=cfg();
    next.provider=$("#ldProvider").value;
    next.fnKey=$("#ldFnKey").value.trim();
    next.endpoint=$("#ldEndpoint").value.trim();
    next.token=$("#ldToken").value.trim();
    saveCfg(next);
    updateSub();
    closeCfg(); toast("数据源设置已保存");
  }

  /* ---------- 事件绑定（统一委托） ---------- */
  function bind(){
    document.addEventListener("click", function(e){
      var act=e.target&&e.target.getAttribute?e.target.getAttribute("data-act"):null;
      if(!act){ var t=e.target&&e.target.closest?e.target.closest("[data-act]"):null; act=t&&t.getAttribute("data-act"); }
      if(!act) return;
      if(act==="back"){ go("cust"); }
      else if(act==="search"){ doSearch(); }
      else if(act==="reset"){
        ["ldDate","ldDateEnd","ldKeyword"].forEach(function(id){ var el=$("#"+id); if(el) el.value=""; });
        var p=$("#ldProv"), c=$("#ldCity"), i=$("#ldIndustry");
        if(p) p.value=""; if(c) c.innerHTML='<option value="">全部城市</option>'; if(i) i.value="";
        lastResults=[]; lastHint=""; var cnt=$("#ldCount"); if(cnt) cnt.textContent="请输入企业名称查询";
        var list=$("#ldList"); if(list) list.innerHTML="";
      }
      else if(act==="impall"){ importAll(); }
      else if(act==="export"){ exportXlsx(); }
      else if(act==="cfg"){ openCfg(); }
      else if(act==="cfg-close"){ closeCfg(); }
      else if(act==="cfg-save"){ saveCfgFromUi(); }
      else if(act==="detail-close"){ var m=$("#ldDetailMask"); if(m) m.classList.remove("show"); }
      else if(act==="risk-close"){ var m=$("#ldRiskMask"); if(m) m.classList.remove("show"); }
    }, false);
    $("#ldProv") && $("#ldProv").addEventListener("change", onProvChange);
    $("#ldCfgMask") && $("#ldCfgMask").addEventListener("click", function(e){ if(e.target===this) closeCfg(); });
    $("#ldDetailMask") && $("#ldDetailMask").addEventListener("click", function(e){ if(e.target===this) this.classList.remove("show"); });
    $("#ldRiskMask") && $("#ldRiskMask").addEventListener("click", function(e){ if(e.target===this) this.classList.remove("show"); });
  }

  /* ---------- go() 钩子：进入 leads 页时填充下拉与说明 ---------- */
  (function hookGo(){
    var orig=window.go;
    if(typeof orig!=="function") return;
    window.go=function(view, opts){
      var r=orig.apply(this, arguments);
      if(view==="leads"){
        fillSelects();
        updateSub();
        if(typeof window.__leadsOnEnter==="function") window.__leadsOnEnter();
      }
      return r;
    };
  })();

  function boot(){
    injectStyle();
    injectView();
    injectEntries();
    fillSelects();
    updateSub();
    bind();
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", boot, {once:true});
  else boot();
})();
