/* ===== 鹿台 v3.90 启动终态拦截（仅本次进程有效，不再把 App 锁死） =====
   v3.88 把 lutai_exited 写进 localStorage：一次误触返回键后，之后每次冷启动都只显示
   「已退出」页，必须手动点「重新进入」，极易被当成 App 打不开（v3.90 修正）。
   现在改为 sessionStorage：进程结束即失效，下次冷启动正常进入；同一进程内被系统
   带回前台时仍只呈现静止退出页，不会重复弹业务界面。 */
window.__lutaiExitGuard=function(){
  var on=false;
  try{ on=sessionStorage.getItem("lutai_exited")==="1"; }catch(e){}
  try{ localStorage.removeItem("lutai_exited"); localStorage.removeItem("lutai_exited_at"); }catch(e){}
  if(!on){
    /* v3.92：进程被杀后系统又把 Activity 拉起（WebView 重建、sessionStorage 已丢），
       靠本机时间戳认出来：退出后 6 秒内又被打开 = 系统自动带回，不是用户点的图标。
       此时立即再关一次，并把时间戳往后推，形成"回来就关"的闭环；超过 6 秒才正常放行。 */
    var st=0, n=0;
    try{ st=Number(localStorage.getItem("lutai_exit_stamp")||0); n=Number(localStorage.getItem("lutai_autoclose_n")||0); }catch(e){}
    if(st && (Date.now()-st)<6000){
      if(n>=4){                                    /* 最多连推 4 次，避免和 ROM 无限拉扯 */
        try{ localStorage.removeItem("lutai_exit_stamp"); localStorage.removeItem("lutai_autoclose_n"); }catch(e){}
        return false;
      }
      try{ localStorage.setItem("lutai_autoclose_n", String(n+1)); }catch(e){}
      window.__exited=true; window.__lutaiExitSent=true;
      try{ window.__lutaiRenderExitPage(); }catch(e){}
      setTimeout(function(){ try{ window.__lutaiForceClose(); }catch(e){} },80);
      return true;
    }
  }
  if(!on) return false;
  window.__exited=true;
  try{ window.__lutaiRenderExitPage(); }catch(e){}
  return true;                              /* 阻断全部业务渲染 */
};
window.__lutaiRenderExitPage=function(){
  try{
    var b=document.body;
    if(!b || b.querySelector("#lutaiExitScreen")) return;   /* 幂等 */
    b.innerHTML='<div id="lutaiExitScreen" class="ex-screen">'+
      '<div class="ex-ic">✓</div>'+
      '<div class="ex-t">鹿台已退出</div>'+
      '<div class="ex-p">软件已停止运行。如需继续使用，请点击下方按钮重新进入；'+
      '此页面不会再自动跳转，也不会重复弹出。</div>'+
      '<button class="ex-btn" id="lutaiReenter">重新进入</button>'+
    '</div>';
    var btn=b.querySelector("#lutaiReenter");
    if(btn) btn.onclick=function(){
      try{ sessionStorage.removeItem("lutai_exited"); }catch(e){}
      try{ localStorage.removeItem("lutai_exited"); localStorage.removeItem("lutai_exited_at"); }catch(e){}
      try{ location.reload(); }catch(e){}
    };
  }catch(e){}
};

/* v3.92：被系统带回前台时「无条件再关一次」。
   v3.91 的补关用了 cap.nativeCallback，且带 60 秒 3 次上限；实测毫无效果 ——
   这里统一走与正常退出同一条通道（Plugins.App.exitApp 优先），并补发第二发，
   同时刷新 lutai_exit_stamp，保证「回来就关」能一直持续到系统放弃。 */
window.__lutaiForceClose=function(){
  try{ localStorage.setItem("lutai_exit_stamp", String(Date.now())); }catch(e){}
  window.__exited=true; window.__lutaiExitSent=true;
  try{ stopCrmServer(); }catch(e){}          /* 先掐掉 8731 常驻线程 */
  var fire=function(){
    window.__lutaiForceExit=true;             /* 让原生桥放行（Plugins 路径内部也走 nativeCallback） */
    try{
      var cap=window.Capacitor;
      if(cap && cap.Plugins && cap.Plugins.App && typeof cap.Plugins.App.exitApp==="function"){
        cap.Plugins.App.exitApp();
      }else if(cap && typeof cap.nativeCallback==="function"){
        cap.nativeCallback("App","exitApp",{});
      }else if(window.navigator && navigator.app && typeof navigator.app.exitApp==="function"){
        navigator.app.exitApp();
      }
    }catch(e){}
  };
  fire();
  setTimeout(fire, 700);                      /* 有些 ROM 会吞掉第一次 finish */
};
window.__lutaiHardExit=function(){
  if(!window.__exited) return;
  try{ if(typeof window.__lutaiSyncCleanup==="function") window.__lutaiSyncCleanup(); }catch(e){}
  try{ window.__lutaiForceClose(); }catch(e){}
};

/* ===== 覆盖层统一样式（错误对话框 / 图片画廊），两端通用 ===== */
(function injectOverlayCSS(){
  try{
    if(document.getElementById('lutaiOverlayCSS')) return;
    const st=document.createElement('style');
    st.id='lutaiOverlayCSS';
    st.textContent=
      '.err-mask{z-index:99999}'+
      '.err-dlg{width:min(92%,420px);background:#fff;border-radius:18px;padding:26px 24px 20px;box-shadow:0 18px 50px rgba(0,0,0,.35);text-align:center;box-sizing:border-box}'+
      '.err-dlg-ic{width:52px;height:52px;line-height:52px;border-radius:50%;background:#fdecea;color:#c0493b;font-size:30px;font-weight:700;margin:0 auto 12px}'+
      '.err-dlg-title{font-size:18px;font-weight:700;color:#c0493b;margin-bottom:10px}'+
      '.err-dlg-msg{font-size:13px;color:#5a6672;line-height:1.6;word-break:break-word;max-height:34vh;overflow:auto;text-align:left;background:#f7f9fb;border-radius:10px;padding:12px;margin-bottom:18px}'+
      '.err-dlg-back{border:none;background:#2f6bff;color:#fff;font-size:15px;padding:10px 30px;border-radius:10px;cursor:pointer}'+
      '.pv-nav{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;background:rgba(0,0,0,.5);color:#fff;font-size:30px;line-height:40px;text-align:center;cursor:pointer;user-select:none;z-index:3;-webkit-tap-highlight-color:transparent}'+
      '.pv-prev{left:16px}.pv-next{right:16px}'+
      '.pv-count{position:absolute;top:calc(14px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(0,0,0,.55);color:#fff;font-size:13px;padding:5px 12px;border-radius:14px;z-index:3}'+
      '.lic-rev{position:absolute;top:8px;right:8px;font-size:11px;line-height:1;padding:5px 9px;border-radius:9px;background:#fdecea;color:#c0493b;cursor:pointer}'+'.lic-rev.off{background:#eef1f4;color:#8a97a5;cursor:default}'+'.lic-issued-row{display:block;position:relative;padding:10px 12px 10px 12px!important}'+'.lic-issued-main{display:flex;flex-direction:column;gap:3px;font-size:12px}'+'.lic-time{color:var(--sub);font-size:11px}'+'.follow-row .follow-who[data-follow-row]{color:var(--brand-2);cursor:pointer;-webkit-tap-highlight-color:transparent}'+
      '.cat-home-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 0 10px}'+
      '.cat-home-tip{font-size:12px;color:var(--sub)}'+
      '.cat-section-add{flex:none;font-size:12px;color:var(--brand-2);background:#fff;border:1px solid var(--brand-2);border-radius:8px;padding:6px 10px;cursor:pointer;-webkit-tap-highlight-color:transparent;white-space:nowrap}'+
      '/* 工作台检索结果：与客户列表/概览保持左右 16px 边距，避免名称贴左屏幕 */'+
      '#homeResult .cust{padding-left:16px;padding-right:16px}'+
      '#homeResult .cust-body .top{gap:10px}';
    document.head.appendChild(st);
  }catch(e){}
})();

/* ===== 全局错误捕获（v3.90：不再弹阻塞对话框，只记录 + 轻提示） =====
   v3.88 之前任何一个小异常都会弹出全屏「运行错误」，用户必须点返回才能继续，
   实际使用中常被当成闪退。现在写入控制台，并给一条不打断操作的 toast。 */
window.__lutaiLastError="";
var _errBurst={n:0,t:0,last:""};
function showErrorDialog(msg){
  if(window.__exited) return;
  var s=String(msg||"未知错误");
  try{ window.__lutaiLastError=s; console.warn("[lutai]",s); }catch(e){}
  /* v4.54 错误熔断：同一错误短时间内反复出现（如渲染循环里的异常）时，
     只提示第一次，避免 toast 堆积 + 反复触发重排把主线程拖死。
     5 秒内超过 3 次相同错误即静默，仅保留日志供排查。 */
  try{
    var now=Date.now(), same=s===_errBurst.last;
    if(now-_errBurst.t>5000){ _errBurst.n=0; _errBurst.last=""; }
    if(same) _errBurst.n++; else { _errBurst.n=1; _errBurst.last=s; }
    _errBurst.t=now;
    if(_errBurst.n<=3 && typeof toast==="function") toast("操作未完成，请重试");
    /* v5.01：异常风暴时进入保护模式，暂停自动镜像，防止反复异常拖死 WebView */
    if(_errBurst.n>=10) window.__lutaiStableMode=true;
  }catch(e){ try{ if(typeof toast==="function") toast("操作未完成，请重试"); }catch(_){} }
}
window.onerror=function(msg,src,line,col,err){
  showErrorDialog('运行错误：'+msg+'（第 '+line+' 行）');
  return false;   /* 不吞掉错误，方便排查 */
};
window.addEventListener('unhandledrejection',function(ev){
  try{ var r=ev.reason; showErrorDialog('运行错误：'+((r&&r.message)||r||'异步操作失败')); }catch(e){}
});
/* ===== 示例数据（演示用，非真实数据） ===== */
const SEED_CUSTOMERS = [
  {id:1, name:"湖北恒力机械制造有限公司", createdAt:"2026-11-14",
    types:["生产型"], industries:["机械加工","汽车零部件"], value:"A",
    address:"湖北省武汉市江夏区金港新区工业园 12 号厂房",
    upstream:"武汉华鑫钢材贸易有限公司", downstream:"东风某零部件配套厂",
    website:"www.hl-jixie.example.com",
    intro:"成立于 2009 年，主营传动轴、法兰盘等机加工件，配套汽车零部件行业，现有员工 120 余人。",
    contacts:[
      {name:"王建国", role:"采购经理", phone:"138****2610", email:"wangjg@hl-jixie.example.com", personality:[], relation:[], prevCompany:"某汽配制造公司", status:["在职"], cardFront:"名片正面", cardBack:"名片背面"},
      {name:"李工", role:"技术负责人", phone:"139****8821", email:"ligong@hl-jixie.example.com", personality:[], relation:[], prevCompany:"—", status:["在职"], cardFront:"", cardBack:""}
    ],
    products:[],
    productInfo:"传动轴、法兰盘等精密机加工件，公差等级 IT6–IT7，配套汽车变速箱与传动轴总成。",
    prodEquip:{text:"",imgs:[],tags:[]},
    inspectEquip:{text:"",imgs:[],tags:[]},
    needList:[{text:"新增传动轴公差检测工位，需三坐标或影像测量仪", time:"2026-11-14 10:20"}],
    follow:[
      {time:"2026-11-14 10:20", tag:"上门拜访", person:["王建国"], p:"现场看了机加工车间，提到下月有一批传动轴公差检测需求，关心三坐标测量效率与报价。"},
      {time:"2026-11-11 15:40", tag:"电话", person:["李工"], p:"确认对方技术负责人李工本周可对接，约下周二带方案上门。"},
      {time:"2026-11-08 09:15", tag:"微信", person:["王建国"], p:"发送了测量设备样本和基础参数，等待反馈。"}
    ],
    quoteFiles:[{name:"三坐标测量机报价单.et", ext:"et", size:"186 KB", date:"2026-11-12 15:30"}],
    planFiles:[{name:"三坐标测量机方案.wps", ext:"wps", size:"320 KB", date:"2026-11-10 09:42"}],
    contractFiles:[]},
  {id:2, name:"长沙精工轴承有限公司", createdAt:"2026-11-14",
    types:["生产型","研发型"], industries:["轴承制造","机械加工"], value:"B",
    address:"湖南省长沙市望城区高新产业园 8 栋",
    upstream:"包头某钢管厂", downstream:"长沙某电机厂",
    website:"www.jg-bearing.example.com",
    intro:"专业生产圆柱滚子轴承，配套电机、减速机行业。",
    contacts:[
      {name:"陈思远", role:"设备部长", phone:"139****7742", email:"chensy@jg-bearing.example.com", personality:[], relation:[], prevCompany:"—", status:["在职"], cardFront:"名片正面", cardBack:""}
    ],
    products:[],
    productInfo:"圆柱滚子轴承，内径 20–120mm，配套电机、减速机行业。",
    prodEquip:{text:"",imgs:[],tags:[]},
    inspectEquip:{text:"",imgs:[],tags:[]},
    needList:[{text:"轴承套圈圆度测量，咨询圆度仪", time:"2026-11-13 14:05"}],
    follow:[{time:"2026-11-13 14:05", tag:"电话", person:["陈思远"], p:"咨询圆度仪测量轴承套圈圆度，预算区间待确认。"}],
    quoteFiles:[], planFiles:[], contractFiles:[]},
  {id:3, name:"武汉鑫模塑科技有限公司", createdAt:"2026-11-14",
    types:["生产型","装配型"], industries:["模具"], value:"B",
    address:"湖北省武汉市东西湖区吴家山工贸园 5 号",
    upstream:"某模具钢材商行", downstream:"武汉某家电注塑厂",
    website:"",
    intro:"注塑模具与结构件加工，常年配套家电行业。",
    contacts:[
      {name:"刘芳", role:"老板", phone:"137****0933", email:"", personality:[], relation:[], prevCompany:"—", status:["在职"], cardFront:"", cardBack:""}
    ],
    products:[],
    productInfo:"注塑模具与结构件，家电外壳、连接件加工。",
    prodEquip:{text:"",imgs:[],tags:[]},
    inspectEquip:{text:"",imgs:[],tags:[]},
    needList:[{text:"扩充模具尺寸检测能力", time:"2026-11-10 16:30"}],
    follow:[{time:"2026-11-10 16:30", tag:"微信", person:["刘芳"], p:"去年采购过一台影像仪，这次想扩充模具尺寸检测能力。"}],
    quoteFiles:[], planFiles:[], contractFiles:[]},
  {id:4, name:"江西赣江精密配件厂", createdAt:"2026-11-14",
    types:["生产型"], industries:["五金配件","压铸"], value:"C",
    address:"江西省南昌市青山湖区昌东工业区 19 号",
    upstream:"", downstream:"",
    website:"", intro:"小型五金冲压、压铸件配套厂。",
    contacts:[
      {name:"赵国强", role:"技术主管", phone:"135****5218", email:"", personality:[], relation:[], prevCompany:"—", status:["在职"], cardFront:"", cardBack:""}
    ],
    products:[],
    productInfo:"小型五金冲压件、压铸件，小批量配套。",
    prodEquip:{text:"",imgs:[],tags:[]},
    inspectEquip:{text:"",imgs:[],tags:[]},
    needList:[],
    follow:[], quoteFiles:[], planFiles:[], contractFiles:[]},
  {id:5, name:"华中数控配套有限公司", createdAt:"2026-11-14",
    types:["销售型","供应商"], industries:["机床配套"], value:"A",
    address:"湖北省武汉市武汉经开区沌口路 66 号",
    upstream:"主机厂", downstream:"区域内终端加工厂",
    website:"www.hz-cnc.example.com",
    intro:"机床及配件代理配套，覆盖鄂湘赣区域终端加工厂。",
    contacts:[
      {name:"周敏", role:"采购", phone:"136****8820", email:"zhoum@hz-cnc.example.com", personality:[], relation:[], prevCompany:"某机床销售公司", status:["在职"], cardFront:"名片正面", cardBack:"名片背面"}
    ],
    products:[],
    productInfo:"机床配件及整机代理，覆盖鄂湘赣区域终端加工厂。",
    prodEquip:{text:"",imgs:[],tags:[]},
    inspectEquip:{text:"",imgs:[],tags:[]},
    needList:[{text:"商谈代理合作，需产品目录与代理政策", time:"2026-11-12 11:00"}],
    follow:[{time:"2026-11-12 11:00", tag:"展会", person:["周敏"], p:"商谈代理合作意向，需提供产品目录与代理政策。"}],
    quoteFiles:[], planFiles:[{name:"代理合作意向书.pdf", ext:"pdf", size:"120 KB", date:"2026-11-12 11:18"}], contractFiles:[]}
];

/* 进行中项目的互斥分栏：唯一依据 = 项目时间 projTime，按序命中即止。
   前四栏为左开右闭互斥区间，一个日期只可能落进一栏；
   「未排期」独立承接无有效项目时间的项目，不参与任何区间，因此绝不重复。
   结束项目不在此列：由「项目结果」单独判定，归入「结束项目」大框。 */
const OPP_BUCKETS=["已逾期","近三个月","三个月至一年","一年以上","未排期"];
const SEED_OPP = [
  {id:1, name:"传动轴公差检测项目", createdAt:"2026-11-14", custId:1, content:"为传动轴生产线新增公差检测工位，评估三坐标 / 影像测量仪方案",
   contactPerson:"王建国", decisionMaker:"李工", schemeStatus:["认同"], price:"18.6 万",
   competitors:[{name:"竞品品牌 A", solution:"推荐国产三坐标，报价低约 15%，精度一般"}],
   prob:"60%", amount:18.6, budget:20, workDone:"已上门查看现场、发送样本资料、出具初步方案",
   group:"进行中", result:null, summary:""},
  {id:2, name:"轴承套圈圆度测量", createdAt:"2026-11-14", custId:2, content:"轴承套圈圆度检测，咨询圆度仪选型",
   contactPerson:"陈思远", decisionMaker:"陈思远", schemeStatus:[], price:"待报价",
   competitors:[], prob:"35%", amount:null, workDone:"电话沟通需求，待进一步对接技术参数",
   group:"进行中", result:null, summary:""},
  {id:3, name:"模具尺寸检测扩项", createdAt:"2026-11-14", custId:3, content:"模具车间尺寸检测能力扩充，评估影像仪",
   contactPerson:"刘芳", decisionMaker:"刘芳", schemeStatus:["不认同"], price:"9.8 万",
   competitors:[{name:"竞品 B", solution:"影像仪方案，交期较快"}],
   prob:"20%", amount:9.8, budget:12, workDone:"微信跟进，客户暂不认可当前价格",
   group:"进行中", result:null, summary:""},
  {id:4, name:"机床代理合作", createdAt:"2026-11-14", custId:5, content:"区域机床及配件代理合作洽谈",
   contactPerson:"周敏", decisionMaker:"周敏", schemeStatus:["认同"], price:"框架协议",
   competitors:[], prob:"75%", amount:null, workDone:"展会洽谈，提供产品目录与代理政策",
   group:"进行中", result:null, summary:""},
  {id:5, name:"影像仪采购（去年成交）", createdAt:"2026-11-14", custId:3, content:"模具车间影像仪采购交付",
   contactPerson:"刘芳", decisionMaker:"刘芳", schemeStatus:["认同"], price:"6.2 万",
   competitors:[], prob:"100%", amount:6.2, workDone:"报价、比价、成交并完成交付", resultTags:["成功"],
   group:"完成", result:"成功", summary:"老客户复购，交付顺利，后续可跟进检测扩项需求。"},
  {id:6, name:"磨床配套测量方案", createdAt:"2026-11-14", custId:4, content:"磨床配套测量设备方案对接",
   contactPerson:"赵国强", decisionMaker:"赵国强", schemeStatus:["不认同"], price:"—",
   competitors:[{name:"竞品 C", solution:"低价方案中标"}],
   prob:"0%", amount:null, workDone:"前期对接需求，最终丢单", resultTags:["失败"],
   group:"完成", result:"失败", summary:"客户预算有限，选择低价竞品，后续保持联系等待机会。"}
];

const SEED_CATALOG = {
  /* 两大栏目，每栏分国产/进口，种类初始空置，由用户自行添加 */
  "机床设备":{"国产":{}, "进口":{}},
  "检测设备":{"国产":{}, "进口":{}}
};

const SEED_NETDISKS = [];

/* ===== 本地持久化层（localStorage，打包后存应用沙箱） =====
   安卓原生端主数据写入 Filesystem 文件（无 WebView 5MB 配额限制），
   localStorage 仅作缓存/降级；启动后异步读回原生文件，以 _savedAt  newest 者为准。 */
const STORE_KEY="crm_local_v1";
const NATIVE_STORE_FILE="crm-data/store.json";
function loadStore(){
  try{ const raw=localStorage.getItem(STORE_KEY); if(raw){ const d=JSON.parse(raw); if(d&&d.version===1) return d; } }catch(e){}
  return null;
}
function seedStore(){ return {version:1, customers:SEED_CUSTOMERS, opp:SEED_OPP, catalog:SEED_CATALOG, netdisks:SEED_NETDISKS, templateFiles:[], invoiceFiles:[], deleted:{customers:{},opp:{}}}; }
function normalizeCatalog(cat){
  const base={"机床设备":{"国产":{},"进口":{}},"检测设备":{"国产":{},"进口":{}}};
  const isArr=Array.isArray;
  /* 保留用户自行新增的栏目（如自定义产品类别），否则重新打开软件后会被丢掉 */
  if(cat&&typeof cat==="object"){
    Object.keys(cat).forEach(sec=>{
      if(base[sec]) return;
      if(sec==="国产"||sec==="进口") return;  /* v3.87：旧结构迁移键，不是用户自定义栏目，避免残留顶层冗余键 */
      const src=cat[sec];
      if(!src||typeof src!=="object") return;
      const node={"国产":{},"进口":{}};
      Object.keys(src).forEach(g=>{
        if(!node[g]) node[g]={};
        const gp=src[g];
        if(gp&&typeof gp==="object") Object.keys(gp).forEach(k=>{ if(isArr(gp[k])) node[g][k]=gp[k]; });
      });
      base[sec]=node;
    });
  }
  /* 新结构：cat[栏目][国产|进口][种类]=附件 */
  ["机床设备","检测设备"].forEach(sec=>{
    ["国产","进口"].forEach(g=>{
      const src=cat&&cat[sec]&&cat[sec][g];
      if(src&&typeof src==="object"){
        for(const k in src){ if(isArr(src[k])) base[sec][g][k]=src[k]; }
      }
    });
  });
  /* 旧结构迁移：cat[国产|进口][种类]=附件。名称含「检测」的归入检测设备，其余归机床设备 */
  ["国产","进口"].forEach(g=>{
    const src=cat&&cat[g];
    if(src&&typeof src==="object"){
      for(const k in src){
        if(!isArr(src[k])) continue;
        const sec=/检测/.test(k)?"检测设备":"机床设备";
        base[sec][g][k]=(base[sec][g][k]||[]).concat(src[k]);
      }
    }
  });
  /* 更早的扁平结构迁移（分组对象含 items） */
  if(cat&&isArr(cat["机床"])){ cat["机床"].forEach(grp=>{ if(grp&&isArr(grp.items)){ base["机床设备"]["国产"]["机床"]=(base["机床设备"]["国产"]["机床"]||[]).concat(grp.items); } }); }
  if(cat&&isArr(cat["检测设备"])){ cat["检测设备"].forEach(grp=>{ if(grp&&isArr(grp.items)){ base["检测设备"]["国产"]["检测设备"]=(base["检测设备"]["国产"]["检测设备"]||[]).concat(grp.items); } }); }
  return base;
}

let _store=loadStore()||seedStore();
/* v3.86 模板库：全局附件，与「合同」同款，可打开 / 下载 / 删除 */
let TEMPLATE_FILES=(Array.isArray(_store.templateFiles)?_store.templateFiles:[]);
let INVOICE_FILES=(Array.isArray(_store.invoiceFiles)?_store.invoiceFiles:[]);
/* 启动时统一规范化，避免缺字段的旧存档在详情页抛错 */
let CUSTOMERS=(_store.customers||[]).map(normalizeCust), OPP=(_store.opp||[]).map(normalizeOpp), CATALOG=normalizeCatalog(_store.catalog), NETDISKS=_store.netdisks||[];
/* v4.78：新建工厂项目——独立数据集合 + 自定义栏目；旧备份缺字段时自动补空，不改动原有数据 */
let FACTORY_PROJECTS=dedupFactoryIds((Array.isArray(_store.factoryProjects)?_store.factoryProjects:[]).map(normalizeFactory));
let FACTORY_CATEGORIES=Array.isArray(_store.factoryCategories)&&_store.factoryCategories.length?_store.factoryCategories.slice():["未分类"];
let DELETED={customers:(_store.deleted&&_store.deleted.customers)||{}, opp:(_store.deleted&&_store.deleted.opp)||{}, factoryProjects:(_store.deleted&&_store.deleted.factoryProjects)||{}};
/* v4.83：一次性清理用户旧数据中的「垃圾项目」栏目（栏内项目移入「未分类」，不丢数据）。
   用标记保证只清一次，之后用户自己新建的同名栏目不受影响。 */
function purgeJunkCat(){
  if(FACTORY_CATEGORIES.indexOf("垃圾项目")<0) return false;
  FACTORY_PROJECTS.forEach(p=>{ if(p.category==="垃圾项目"){ p.category="未分类"; p.updatedAt=nowStr(); } });
  FACTORY_CATEGORIES=FACTORY_CATEGORIES.filter(c=>c!=="垃圾项目");
  if(!FACTORY_CATEGORIES.length) FACTORY_CATEGORIES.push("未分类");
  return true;
}
if(!_store._purgedJunkCatV1){
  purgeJunkCat();
  _store._purgedJunkCatV1=true; _store.factoryProjects=FACTORY_PROJECTS; _store.factoryCategories=FACTORY_CATEGORIES;
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(_store)); }catch(e){}
}
/* 一次性清理：删除「检测设备」栏 国产/进口 下名为「检测设备」的旧占位种类（旧结构迁移产生）。
   用标记保证只清一次，之后用户自己新增的同名种类不受影响。 */
if(!_store._cleanDetectKindV1){
  ["国产","进口"].forEach(g=>{
    if(CATALOG["检测设备"]&&CATALOG["检测设备"][g]) delete CATALOG["检测设备"][g]["检测设备"];
  });
  _store._cleanDetectKindV1=true;
  _store.catalog=CATALOG;
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(_store)); }catch(e){}
}
let _persistTimer=null;
let _storageWarned=false;
function _storageWarn(){
  if(_storageWarned) return; _storageWarned=true;
  try{ toast("警告：本机存储写入失败，本次改动可能无法保存，请立即导出备份！"); }catch(e){}
}
/* 原生端把主数据写入 Filesystem 文件： documents/crm-data/store.json
   用量大（>5MB）时 localStorage 会静默超限，这个文件才是安卓端的权威副本。
   ★ 关键：Capacitor Filesystem.writeFile 会把 data 经 encodeURIComponent + base64
   塞进 JS bridge，单次字符串过大（>1~2MB，尤其含中文）在部分 Android WebView 上
   会静默失败。因此采用「分片存储」：把 json 切成约 200KB 的小片逐个写，
   另写 store.meta 记录片数与保存时间。读取时按片拼接，彻底规避大字符串传输限制。 */
const NATIVE_CHUNK=200*1024;                 /* 每片 200KB 字符，远低于 bridge 限制 */
const NATIVE_META_FILE="crm-data/store.meta";
/* ★★★ v3.70 治本：改用 WebView 内置的 IndexedDB 作为安卓端主存储权威 ★★★
   背景：本机 APK 的桥接是自定义 native-bridge.js（cordova.js 为 0 字节），
   Filesystem 插件由原生注入、参数编码行为不透明且不可控，连续多版出现
   「导入后校验失败、重启丢失」。IndexedDB 是 WebView 标准内置 API：
   - 不经过任何原生桥接 / postMessage / JSON.stringify 大字符串传输；
   - 无 5MB 配额限制（存 10MB 级 JSON 轻松）；
   - 事务可靠、写入即持久化，重启 App 数据仍在（随应用沙盒数据保留）；
   - Android WebView 与 Electron 均原生支持。
   策略：IndexedDB 为权威；Filesystem 分片降级为冗余镜像（保留兼容旧存档读取）；
   localStorage 继续作缓存；三者取 _savedAt 最新者。 */
const IDB_DB="lutai_crm", IDB_STORE="kv", IDB_KEY="store";
let _idbPromise=null;
function idbOpen(){
  if(_idbPromise) return _idbPromise;
  _idbPromise=new Promise((resolve,reject)=>{
    try{
      if(typeof indexedDB==="undefined"){ reject(new Error("no indexedDB")); return; }
      /* v3.99：不指定版本，直接用库里现有版本，避免版本升级卡住/阻塞主数据读写 */
      const req=indexedDB.open(IDB_DB);
      req.onupgradeneeded=()=>{
        const db=req.result;
        if(!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>{ _idbPromise=null; reject(req.error||new Error("idb open failed")); };
      req.onblocked=()=>{ _idbPromise=null; reject(new Error("idb blocked")); };
    }catch(e){ _idbPromise=null; reject(e); }
  });
  return _idbPromise;
}
function idbWrite(json){
  /* v5.01：事务 8 秒未完成视为失败，防止数据库被独占时保存永久挂起 */
  return _withTimeout(idbOpen().then(db=>new Promise((resolve,reject)=>{
    try{
      const tx=db.transaction(IDB_STORE,"readwrite");
      tx.objectStore(IDB_STORE).put(json,IDB_KEY);
      tx.oncomplete=()=>resolve(true);
      tx.onerror=()=>reject(tx.error||new Error("idb write tx error"));
      tx.onabort=()=>reject(tx.error||new Error("idb write aborted"));
    }catch(e){ reject(e); }
  })), 8000, new Error("idb write timeout"));
}
/* v5.01：通用超时包装，避免任何 Promise 无限挂起导致界面卡住 */
function _withTimeout(p, ms, err){
  return new Promise(function(res,rej){
    var done=false;
    var t=setTimeout(function(){ if(!done){ done=true; rej(err||new Error("timeout")); } },ms);
    Promise.resolve(p).then(function(v){ if(!done){ done=true; clearTimeout(t); res(v); } },
                           function(e){ if(!done){ done=true; clearTimeout(t); rej(e); } });
  });
}
function idbRead(){
  return idbOpen().then(db=>new Promise((resolve,reject)=>{
    try{
      const tx=db.transaction(IDB_STORE,"readonly");
      const rq=tx.objectStore(IDB_STORE).get(IDB_KEY);
      rq.onsuccess=()=>resolve(typeof rq.result==="string"?rq.result:null);
      rq.onerror=()=>reject(rq.error||new Error("idb read tx error"));
    }catch(e){ reject(e); }
  }));
}

/* v4.99：同步前快照用同一个 IndexedDB 库、不同 key 保存，不占用主数据配额。 */
function idbPutKey(key,val){
  return idbOpen().then(db=>new Promise((resolve,reject)=>{
    try{
      const tx=db.transaction(IDB_STORE,"readwrite");
      tx.objectStore(IDB_STORE).put(val,key);
      tx.oncomplete=()=>resolve(true);
      tx.onerror=()=>reject(tx.error||new Error("idb put tx error"));
      tx.onabort=()=>reject(tx.error||new Error("idb put aborted"));
    }catch(e){ reject(e); }
  }));
}
function idbGetKey(key){
  return idbOpen().then(db=>new Promise((resolve,reject)=>{
    try{
      const tx=db.transaction(IDB_STORE,"readonly");
      const rq=tx.objectStore(IDB_STORE).get(key);
      rq.onsuccess=()=>resolve(typeof rq.result==="string"?rq.result:null);
      rq.onerror=()=>reject(rq.error||new Error("idb get tx error"));
    }catch(e){ reject(e); }
  }));
}
/* v3.99：图片预览单独一个数据库，绝不和主数据抢配额。
   一旦预览把配额吃满，主数据就写不进去，重启后照片/客户全没——3.97 的教训。 */
const PV_DB="lutai_prev", PV_STORE="p";
let _pvPromise=null;
function pvOpen(){
  if(_pvPromise) return _pvPromise;
  _pvPromise=new Promise((resolve,reject)=>{
    try{
      if(typeof indexedDB==="undefined"){ reject(new Error("no indexedDB")); return; }
      const req=indexedDB.open(PV_DB,1);
      let settled=false;
      /* v4.55：onblocked 超时兜底。旧版空处理会让 DB 被其他标签页/连接锁住时
         Promise 永不 settle，图片预览一直转圈。5 秒后主动失败，走文件读取兜底。 */
      const guard=setTimeout(()=>{ if(!settled){ settled=true; _pvPromise=null; reject(new Error("pv open blocked")); } },5000);
      req.onupgradeneeded=()=>{
        const db=req.result;
        if(!db.objectStoreNames.contains(PV_STORE)) db.createObjectStore(PV_STORE);
      };
      req.onsuccess=()=>{ if(settled) return; settled=true; clearTimeout(guard); resolve(req.result); };
      req.onerror=()=>{ if(settled) return; settled=true; clearTimeout(guard); _pvPromise=null; reject(req.error||new Error("pv open failed")); };
      req.onblocked=()=>{};
    }catch(e){ _pvPromise=null; reject(e); }
  });
  return _pvPromise;
}
let _pvBytes=0;
const PV_MAX=12*1024*1024;              /* v4.01：预览库总上限降到 12MB，绝不和主数据抢配额 */
function pvPut(key,val){
  if(!key || !val) return Promise.resolve(false);
  if(_pvBytes+String(val).length>PV_MAX) return Promise.resolve(false);
  const bytes=String(val).length;
  return pvOpen().then(db=>new Promise((resolve)=>{
    try{
      const tx=db.transaction(PV_STORE,"readwrite");
      tx.objectStore(PV_STORE).put(val,key);
      /* v4.55：只在写入成功后累加计数，失败/中止不再虚增，避免长期误判超限 */
      tx.oncomplete=()=>{ _pvBytes+=bytes; resolve(true); };
      tx.onerror=()=>resolve(false);
      tx.onabort=()=>resolve(false);
    }catch(e){ resolve(false); }
  })).catch(()=>false);
}
function pvGet(key){
  if(!key) return Promise.resolve("");
  return pvOpen().then(db=>new Promise((resolve)=>{
    try{
      const tx=db.transaction(PV_STORE,"readonly");
      const rq=tx.objectStore(PV_STORE).get(key);
      rq.onsuccess=()=>resolve(typeof rq.result==="string"?rq.result:"");
      rq.onerror=()=>resolve("");
    }catch(e){ resolve(""); }
  })).catch(()=>"");
}
/* Filesystem 文本读写仍保留（冗余镜像 / 兼容旧存档），显式 UTF8 */
function nativeWrite(fs,path,data){ return fs.writeFile({path:path, data:data, directory:"Documents", recursive:true, encoding:"utf8"}); }
function nativeRead(fs,path){ return fs.readFile({path:path, directory:"Documents", encoding:"utf8"}); }
let _nativeWriteChain=Promise.resolve();
let _mirrorSigs=[];             /* v5.01：只存分片签名，不再缓存整份 JSON 副本 */
let _lastFsMirrorAt=0;          /* v5.01：IndexedDB 为权威存储，分片镜像限频 */
function persistNativeStore(json){
  if(!IS_NATIVE) return Promise.resolve(true);           /* 桌面端由 localStorage 负责 */
  if(json==null) json=JSON.stringify(_store);
  /* ① 主写入：IndexedDB —— 事务成功即真正持久化，不经任何原生插件桥 */
  const idbTask=idbWrite(json).then(()=>true).catch((e)=>{ try{ console.warn("idb store write failed",e); }catch(_){ } return false; });
  /* ② 冗余镜像：Filesystem 分片（尽力而为，失败不影响权威结果）。
     v5.01：IndexedDB 才是权威存储，分片镜像限频到 8 秒一次，避免每次编辑都
     重写多片造成卡顿与内存峰值；主数据已由 IndexedDB 立即落盘，不会丢。 */
  const fs=fsPlugin();
  if(fs && (Date.now()-_lastFsMirrorAt>8000)){
    _lastFsMirrorAt=Date.now();
    _nativeWriteChain=_nativeWriteChain.catch(()=>{}).then(async()=>{
      try{
        const total=Math.max(1,Math.ceil(json.length/NATIVE_CHUNK));
        let mrCache="";
        try{ const mr=await nativeRead(fs,NATIVE_META_FILE); if(mr&&mr.data) mrCache=mr.data; }catch(e){}
        for(let i=0;i<total;i++){
          const part=json.slice(i*NATIVE_CHUNK,(i+1)*NATIVE_CHUNK);
          /* v3.90：上次已写入且内容没变的分片直接跳过，改一条数据不再重写全部 10MB */
          const sg=_fastSig(part);
          if(_mirrorSigs[i]===sg) continue;
          await nativeWrite(fs,NATIVE_STORE_FILE+".p"+i,part);
          _mirrorSigs[i]=sg;
        }
        if(_mirrorSigs.length>total) _mirrorSigs.length=total;
        const meta={n:total, len:json.length, savedAt:Number(_store._savedAt)||Date.now()};
        try{
          const prev=mrCache?JSON.parse(mrCache):null;
          if(prev && prev.n>total){ for(let i=total;i<prev.n;i++){ try{ await fs.deleteFile({path:NATIVE_STORE_FILE+".p"+i, directory:"Documents"}); }catch(e){} } }
        }catch(e){}
        await nativeWrite(fs,NATIVE_META_FILE,JSON.stringify(meta));
        if(json.length<=800*1024){ try{ await nativeWrite(fs,NATIVE_STORE_FILE,json); }catch(e){} }
        else{ try{ await fs.deleteFile({path:NATIVE_STORE_FILE, directory:"Documents"}); }catch(e){} }
      }catch(e){ try{ console.warn("fs mirror write skipped",e); }catch(_){ } }
    });
  }
  return idbTask;                                        /* 成功与否只由 IndexedDB 决定 */
}
/* v5.01：只保留轻量签名，不再缓存整份 JSON 字符串（大库内存峰值可降低约 2/3） */
let _lastPersistSig="";
function _fastSig(s){
  try{
    var n=(s&&s.length)||0, h=n>>>0, step=Math.max(1,Math.floor(n/512));
    for(var i=0;i<n;i+=step){ h=(Math.imul(h^s.charCodeAt(i),16777619))>>>0; }
    return n+":"+h.toString(36);
  }catch(e){ return ""; }
}
/* v4.45：全局检索 haystack 缓存；提前声明，避免早期持久化路径写入时触发 TDZ */
let _searchHayCache=null;
/* v4.90：客户列表上次/下次拜访汇总缓存，避免每次重绘都对每个客户的 follow 数组排序 */
let _custSummaryCache=null;
/* v4.83：跟进记录展平缓存；与上方缓存一起由 invalidateCaches 统一失效 */
let _allFollowCache=null;
/* v5.10：工作台统计与列表 HTML 缓存，避免同一批刷新重复遍历全库、重复重排 */
let _homeStatsCache=null, _homeStatsDay="", _lastCustListHtml=null;
/* v4.83：统一缓存失效 + 统一 _store 引用同步，消除 persist/persistNow/snapshotStore 的重复代码 */
function invalidateCaches(){
  try{ _custNameCache=null; }catch(e){}
  try{ _searchHayCache=null; }catch(e){}
  try{ _custSummaryCache=null; }catch(e){}
  try{ _allFollowCache=null; }catch(e){}
  try{ _homeStatsCache=null; }catch(e){}
  try{ _lastCustListHtml=null; }catch(e){}
}
/* v5.10：列表 HTML 没变化就不重写 innerHTML，避免无谓重排与滚动位置跳动 */
function _setCachedHtml(sel, html){
  const el=$(sel); if(!el) return;
  if(el.__v510Html===html) return;
  el.innerHTML=html; el.__v510Html=html;
}
function syncStoreRefs(){
  _store.customers=CUSTOMERS; _store.opp=OPP; _store.catalog=CATALOG; _store.netdisks=NETDISKS;
  _store.deleted=DELETED; _store.templateFiles=TEMPLATE_FILES; _store.invoiceFiles=INVOICE_FILES;
  _store.factoryProjects=FACTORY_PROJECTS; _store.factoryCategories=FACTORY_CATEGORIES;
}
function persistNow(){
  syncStoreRefs();
  if(_persistTimer){ clearTimeout(_persistTimer); _persistTimer=null; }
  /* v4.30：内容没变就别再序列化写三份。切后台 / beforeunload / 重复保存
     都会调到这里，大库时跳过可明显减少卡顿；失败时自动放行下次重试。
     比较时把时间戳归一，避免 Date.now() 让每次比较都"不同"。 */
  /* v4.45：用唯一哨兵归一化时间戳，序列化一次后直接替换该字段得到最终 json。
     旧逻辑序列化两次（check + json），大库每次保存要冻结主线程 200~800ms。 */
  const STAMP_SENTINEL=-987654321;
  const prevAt=_store._savedAt;
  try{ _store._savedAt=STAMP_SENTINEL; }catch(e){}
  let check="";
  try{ check=JSON.stringify(_store); }catch(e){ check=""; }
  _store._savedAt=prevAt;
  var sig=check?_fastSig(check):"";
  if(sig && sig===_lastPersistSig) return Promise.resolve(true);
  _lastPersistSig=sig;
  _store._savedAt=Date.now();
  /* 复用同一次序列化结果，只改顶层时间戳；序列化失败时才回退重算 */
  const json = check ? check.replace('"_savedAt":'+STAMP_SENTINEL, '"_savedAt":'+_store._savedAt) : JSON.stringify(_store);
  invalidateCaches();
  /* v3.90：安卓端 localStorage 上限 5MB，超限后每次 setItem 都会白跑一趟再抛异常；
     超过 4.5MB 直接跳过，主存储走 IndexedDB（桌面端仍必须写）。 */
  try{
    if(IS_NATIVE && json.length>4.5*1024*1024) throw new Error("skip-too-large");
    localStorage.setItem(STORE_KEY, json);
  }
  catch(e){
    /* 安卓端 localStorage 超 5MB 属预期情况，主数据以原生文件为准，不必报警 */
    if(!IS_NATIVE) _storageWarn();
  }
  reportMirror(json);
  const p=persistNativeStore(json);
  /* v5.01：写盘失败必须清掉去重签名，下一次保存强制重试。
     旧版只监听 reject，而 idbWrite 内部已把失败转成 false，导致失败后
     相同内容被永久跳过，是「改了数据重启又没了」的隐蔽原因。 */
  try{
    if(p && typeof p.then==="function") p.then(function(ok){ if(ok===false) _lastPersistSig=""; },
                                               function(){ _lastPersistSig=""; });
  }catch(e){}
  /* v5.01：每 5 分钟留一份独立自动备份，主数据损坏时可从「恢复同步前数据」回滚 */
  try{
    var bt=Date.now();
    if(bt-(window.__lutaiLastAutoBackup||0)>300000){
      /* 只有备份真正写入成功才更新时间，失败保留下一次重试机会 */
      idbPutKey("crm_auto_backup_v501",json).then(function(){ window.__lutaiLastAutoBackup=bt; }).catch(function(){});
    }
  }catch(e){}
  return p;
}
function persist(){
  syncStoreRefs();
  invalidateCaches();
  if(_persistTimer) return;
  _persistTimer=setTimeout(()=>{ _persistTimer=null; persistNow(); }, 600);   /* v5.01：合并高频编辑，减少序列化次数 */
}
/* 回读校验：从 IndexedDB 权威存储读回，核对客户数是否与内存一致。
   仅以权威存储为准，避免不可控 Filesystem 插件误报失败。 */
async function verifyNativeStore(expectCount){
  /* 两端都必须真正回读校验，不能无条件返回 true——否则导入"假成功"、重启丢数据。
     同时比对 _savedAt 与客户数：等量不同内容的导入若落盘失败也能被识别。 */
  const expectAt=Number(_store._savedAt)||0;
  const check=(d)=> !!(d && Array.isArray(d.customers) && d.customers.length===expectCount
      && (expectAt===0 || Number(d._savedAt)===expectAt));
  if(!IS_NATIVE){
    /* 桌面端：localStorage 也可能静默超限，必须回读确认 */
    try{
      const raw=localStorage.getItem(STORE_KEY);
      return check(raw?JSON.parse(raw):null);
    }catch(e){ return false; }
  }
  try{
    const raw=await idbRead();
    if(!raw) return false;
    return check(JSON.parse(raw));
  }catch(e){ return false; }
}
/* 启动后从原生文件恢复：仅当文件版本有效且比 localStorage 更新（按客户数或 updatedAt）时采用。
   返回 Promise，供启动流程 await，确保首屏渲染前数据已就位。 */
async function restoreNativeStore(){
  if(!IS_NATIVE) return false;
  const cands=[];                                /* 候选存档：{d, t, n, src} */
  const collect=(raw,src)=>{
    if(!raw) return;
    try{
      const d=JSON.parse(raw);
      /* 允许合法的空客户库：用户删光全部客户后重启，不能被旧存档"复活"。
         空库同样是有效存档，靠 _savedAt 判断新旧即可。 */
      if(!d || d.version!==1 || !Array.isArray(d.customers)) return;
      cands.push({d:d, t:Number(d._savedAt)||0, n:d.customers.length, src:src});
    }catch(e){}
  };
  /* ① 首选：IndexedDB 权威存储 */
  try{ collect(await idbRead(),"idb"); }catch(e){}
  /* ② 冗余镜像：Filesystem 分片 / 整块（兼容旧存档） */
  const fs=fsPlugin();
  if(fs){
    try{
      let raw="";
      try{
        const mr=await nativeRead(fs,NATIVE_META_FILE);
        const meta=mr&&mr.data?JSON.parse(mr.data):null;
        if(meta && meta.n>0){
          let ok=true;
          /* v5.01：每 4 片并发读取，老机启动等待时间明显缩短；顺序仍按片号拼接 */
          for(let i=0;i<meta.n;i+=4){
            var batch=[];
            for(var j=i;j<Math.min(i+4,meta.n);j++){
              batch.push((async function(idx){
                var pr=null;
                try{ pr=await nativeRead(fs,NATIVE_STORE_FILE+".p"+idx); }catch(e){}
                /* v4.50：单片偶发读失败重试一次，避免整份冗余存档被误判丢失 */
                if(!pr || typeof pr.data!=="string"){ try{ pr=await nativeRead(fs,NATIVE_STORE_FILE+".p"+idx); }catch(e){} }
                return (pr && typeof pr.data==="string") ? pr.data : null;
              })(j));
            }
            var parts=await Promise.all(batch);
            for(var k=0;k<parts.length;k++){
              if(parts[k]==null){ ok=false; break; }
              raw+=parts[k];
            }
            if(!ok) break;
          }
          if(!ok) raw="";
        }
      }catch(e){ raw=""; }
      if(!raw){ try{ const r=await nativeRead(fs,NATIVE_STORE_FILE); if(r&&r.data) raw=r.data; }catch(e){} }
      collect(raw,"fs");
    }catch(e){}
  }
  /* ③ localStorage 缓存（小数据时）
     v4.45：collect 内部自行 JSON.parse 且已校验 version，直接传原文即可；
     旧写法调用 loadStore() 两次（两次全量 parse）再 stringify 一次，大库启动会卡一下。 */
  try{ collect(localStorage.getItem(STORE_KEY)||"", "ls"); }catch(e){}
  if(!cands.length){ try{ window.__restoreInfo={sources:[],chosen:null,note:"no-candidate"}; }catch(e){} return false; }
  /* v4.50 关键修复：识别"种子存档"（5 个内置演示客户）。
     多版迭代中曾出现：localStorage/IndexedDB 里残留的种子存档 _savedAt 反而更新，
     启动时被当成"最新存档"恢复 → 用户真实客户被 5 个演示客户顶替，界面只剩 5 个；
     更糟的是这份错误数据还会被 shrinkStore 重新写盘固化，逐步覆盖真实存档。
     这里把种子存档降到最低优先级：只要存在任何真实存档，就绝不让种子上位。 */
  const SEED_NAMES=["湖北恒力机械制造有限公司","长沙精工轴承有限公司","武汉鑫模塑科技有限公司","江西赣江精密配件厂","华中数控配套有限公司"];
  const isSeed=(d)=>{
    const cs=d&&d.customers;
    if(!Array.isArray(cs)||cs.length<1||cs.length>5) return false;
    for(const c of cs){ if(!c || SEED_NAMES.indexOf(c.name)<0) return false; }
    return true;
  };
  cands.forEach(c=>{ c.seed=isSeed(c.d); });
  /* 排序：① 非种子存档优先（种子垫底）；② 时间新者优先；③ 客户数多者优先。
     "时间优先"保留用户主动删客户/清空后的正确语义（空库也是有效存档）；
     种子降权只针对演示数据这一个特定场景，不影响正常存档选择。 */
  cands.sort((a,b)=> (a.seed-b.seed) || (b.t-a.t) || (b.n-a.n));
  /* 若最佳候选字段损坏导致赋值抛错，依次尝试下一候选，不让整条恢复链崩掉后停留在种子 */
  let best=null, applied=false;
  for(const cand of cands){
    try{
      const d=cand.d;
      CUSTOMERS=(d.customers||[]).map(normalizeCust);
      OPP=(d.opp||[]).map(normalizeOpp);
      CATALOG=normalizeCatalog(d.catalog); NETDISKS=d.netdisks||[];
      DELETED={customers:(d.deleted&&d.deleted.customers)||{}, opp:(d.deleted&&d.deleted.opp)||{}, factoryProjects:(d.deleted&&d.deleted.factoryProjects)||{}};
      TEMPLATE_FILES=Array.isArray(d.templateFiles)?d.templateFiles:[];
      INVOICE_FILES=Array.isArray(d.invoiceFiles)?d.invoiceFiles:[];
      FACTORY_PROJECTS=dedupFactoryIds((Array.isArray(d.factoryProjects)?d.factoryProjects:[]).map(normalizeFactory));
      FACTORY_CATEGORIES=(Array.isArray(d.factoryCategories)&&d.factoryCategories.length)?d.factoryCategories.slice():["未分类"];
      purgeJunkCat();   /* v4.83：恢复旧备份时也清理「垃圾项目」栏，项目移入未分类 */
      best=cand; applied=true; break;
    }catch(e){ try{ console.warn("restore candidate failed",cand.src,e); }catch(_){} }
  }
  try{ window.__restoreInfo={sources:cands.map(c=>({src:c.src,n:c.n,t:c.t,seed:!!c.seed})), chosen:best?{src:best.src,n:best.n,t:best.t,seed:!!best.seed}:null, note:applied?"ok":"apply-failed"}; }catch(e){}
  if(!applied) return false;
  _store=best.d;
  invalidateCaches();
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(best.d)); }catch(e){}
  /* 发现更权威的存档时，用 IndexedDB 固化，确保下次启动直接命中 */
  if(best.src!=="idb"){ try{ await idbWrite(JSON.stringify(best.d)); }catch(e){} }
  invalidateTagCache();
  return true;
}

/* v5.02：联系人电话支持多个号码。phones 为权威数组，phone 保留兼容字段（顿号连接）。 */
function splitPhoneNumbers(v){
  var src=Array.isArray(v)?v:String(v==null?"":v).split(/[\r\n、,，;；|]+/);
  var out=[];
  src.forEach(function(x){ var t=String(x==null?"":x).trim(); if(t && out.indexOf(t)<0) out.push(t); });
  return out;
}
function contactPhones(r){ var a=splitPhoneNumbers(r&&r.phones); return a.length?a:splitPhoneNumbers(r&&r.phone); }
function contactPhoneText(r){ return contactPhones(r).join("、"); }
/* ===== 数据规范化与还原（供 sync.js 数据互通中心调用） ===== */
function normalizeCust(c){
  const d=Object.assign({types:[],industries:[],value:"",region:"",address:"",upstream:"",downstream:"",website:"",intro:"",productInfo:"",productText:"",contacts:[],products:[],prodEquip:{text:"",imgs:[],tags:[]},inspectEquip:{text:"",imgs:[],tags:[]},needList:[],follow:[],quoteFiles:[],planFiles:[],contractFiles:[],payInfo:{method:"",ratio:["","",""],form:"",mix:"",adjust:""}}, c||{});
  /* 数组字段兜底：脏备份/旧版本可能把数组写成字符串或数字，若不修正，
     openDetail 里 .forEach/.map 会抛 TypeError 导致详情页打不开。 */
  ["types","industries","contacts","products","needList","follow","quoteFiles","planFiles","contractFiles"].forEach(k=>{
    if(!Array.isArray(d[k])) d[k]=[];
    else d[k]=d[k].filter(x=>x!=null);   /* 过滤脏备份里的 null 元素，防渲染白屏 */
  });
  ["prodEquip","inspectEquip"].forEach(k=>{
    if(!d[k]||typeof d[k]!=="object") d[k]={text:"",imgs:[],tags:[],info:{}};
    else {
      if(!Array.isArray(d[k].imgs)) d[k].imgs=[];
      if(!Array.isArray(d[k].tags)) d[k].tags=[];   /* v4.65：旧备份补设备标签数组 */
      /* v4.71：品牌/型号/数量按标签存于 info，旧备份自动补空对象，原 text/imgs 数据保留不丢 */
      if(!d[k].info||typeof d[k].info!=="object"||Array.isArray(d[k].info)) d[k].info={};
    }
  });
  /* v3.85：旧备份 / Excel 导入的联系人可能没有 companyHistory，补空数组避免渲染异常 */
  d.contacts.forEach(ct=>{
    if(ct&&typeof ct==="object"){
      if(!Array.isArray(ct.companyHistory)) ct.companyHistory=[];
      const ps=contactPhones(ct); ct.phones=ps; ct.phone=ps.join("、");
    }
  });
  return cleanDispImgs(d);
}
function oppResultOf(group, tags){
  /* 归档结果只由「项目结果」多选决定；「报备情况」为手动说明，不参与。
     按勾选顺序取第一个「成功 / 失败」，与 oppEndResult 口径一致，
     避免依赖 RESULT_OPTS 顺序导致 tags=["失败","成功"] 被归档成「成功」。 */
  if(group!=="完成") return null;
  const arr=Array.isArray(tags)?tags:[];
  return arr.find(t=>t==="成功"||t==="失败")||null;
}
function normalizeOpp(o){
  const d=Object.assign({schemeStatus:[],competitors:[],resultTags:[],contactPerson:"",decisionMaker:"",content:"",prob:"",amount:null,budget:null,workDone:"",group:"进行中",result:null,pinnedBucket:"",reportStatus:"",summary:"",payProgress:[],drawings:[],drawingText:""}, o||{});
  /* 脏备份可能把数组写成 null/非数组或塞入 null 元素：显式兜底，
     否则详情页 o.schemeStatus.length / o.competitors.length 会抛错白屏。 */
  ["schemeStatus","resultTags","drawings"].forEach(k=>{
    if(!Array.isArray(d[k])) d[k]=[]; else d[k]=d[k].filter(x=>x!=null);
  });
  if(!Array.isArray(d.competitors)) d.competitors=[];
  else d.competitors=d.competitors.filter(x=>x&&typeof x==="object");
  if(!Array.isArray(d.payProgress)) d.payProgress=[];
  else d.payProgress=d.payProgress.filter(x=>x&&typeof x==="object")
    .map(x=>({label:String(x.label||""),time:String(x.time||""),status:String(x.status||"未完结")}));
  /* v3.78 起「结束态」唯一依据是项目结果（成功 / 失败），group 仅作表单状态镜像。
     旧备份里 group 可能是旧计划栏名（近期计划 / 本月计划…）或残留「完成」却无结果，
     载入时统一归一，避免工作台统计、客户详情相关项目、商机详情页锁死、编辑回填
     四处口径不一致；也让无结果的旧「完成」项目可继续编辑补选结果，不会卡死。 */
  const _ended=(d.result==="成功"||d.result==="失败")||d.resultTags.some(t=>t==="成功"||t==="失败");
  d.group=_ended?"完成":"进行中";
  return d;
}
function normalizeFactory(p){
  /* v4.79：新增项目联系人/联系方式、是否现场核实、核实结果（7 项）。
     旧备份缺字段时补默认值，核实结果用独立对象便于后续单项编辑。 */
  const d=Object.assign({id:null,name:"",company:"",contact:"",phone:"",address:"",region:"",detail:"",content:"",nature:"",time:"",budget:"",
    verified:"未核实", verify:{}, category:"",createdAt:"",updatedAt:"",convertedCustId:null},p||{});
  ["name","company","contact","phone","address","region","detail","content","nature","time","budget","verified","category","createdAt","updatedAt"].forEach(k=>{ d[k]=String(d[k]==null?"":d[k]); });
  /* v4.92：详细地址保留在项目详情与表单中，仅项目卡片（方框）不显示；
     旧项目只有 address 时仍迁移到 detail，避免历史数据丢失。 */
  if(!d.region && !d.detail && d.address) d.detail=d.address;
  if(!d.verified) d.verified="未核实";
  const v=Object.assign({contact:"",position:"",phone:"",purchase:"待确认",prodTime:"",product:"",prodEquip:"",inspectEquip:"",prodEquipTags:[],inspectEquipTags:[]},
    (d.verify&&typeof d.verify==="object"&&!Array.isArray(d.verify))?d.verify:{});
  ["contact","position","phone","purchase","prodTime","product","prodEquip","inspectEquip"].forEach(k=>{ v[k]=String(v[k]==null?"":v[k]); });
  ["prodEquipTags","inspectEquipTags"].forEach(k=>{ if(!Array.isArray(v[k])) v[k]=[]; });
  /* 旧的纯文本设备种类迁移为单个标签，避免升级后内容消失 */
  if(!v.prodEquipTags.length && v.prodEquip) v.prodEquipTags=[v.prodEquip];
  if(!v.inspectEquipTags.length && v.inspectEquip) v.inspectEquipTags=[v.inspectEquip];
  if(!v.purchase) v.purchase="待确认";
  d.verify=v;
  if(!d.category) d.category="未分类";
  if(!d.createdAt) d.createdAt=nowStr();
  return d;
}
/* v4.89：项目 id 统一为数字并去重。
   数据互通合并后，两端各自新建的项目可能带上重复的 id，或字符串/数字混用，
   导致 openFactoryDetail 的 find(x=>x.id===activeFactoryId) 命中错误项目（点A进B）。
   这里以「首次出现者保留原 id，后续重复者顺延到最大 id+1」的方式保证 id 全局唯一。 */
function dedupFactoryIds(list){
  const arr=Array.isArray(list)?list:[];
  let max=0;
  arr.forEach(p=>{ const n=Number(p&&p.id); if(isFinite(n)&&n>max) max=n; });
  const used={};
  arr.forEach(p=>{
    if(!p) return;
    let n=Number(p.id);
    if(!isFinite(n)||n<1||used[n]){ do{ max++; }while(used[max]); n=max; }
    p.id=n; used[n]=1;
  });
  return arr;
}
function applyStore(d){ if(d&&d.version===1){ CUSTOMERS=(d.customers||[]).map(normalizeCust); OPP=(d.opp||[]).map(normalizeOpp); CATALOG=normalizeCatalog(d.catalog); NETDISKS=d.netdisks||[]; DELETED={customers:(d.deleted&&d.deleted.customers)||{}, opp:(d.deleted&&d.deleted.opp)||{}, factoryProjects:(d.deleted&&d.deleted.factoryProjects)||{}}; if(Array.isArray(d.templateFiles)) TEMPLATE_FILES=d.templateFiles; if(Array.isArray(d.invoiceFiles)) INVOICE_FILES=d.invoiceFiles; FACTORY_PROJECTS=dedupFactoryIds((Array.isArray(d.factoryProjects)?d.factoryProjects:[]).map(normalizeFactory)); FACTORY_CATEGORIES=(Array.isArray(d.factoryCategories)&&d.factoryCategories.length)?d.factoryCategories.slice():["未分类"]; purgeJunkCat(); invalidateTagCache(); persist(); } }
/* ===== v4.54 流畅度增强：渲染合并调度 + 错误熔断 =====
   目的：一次数据变更常连续触发 5 个视图重绘，旧写法在同一事件循环里
   同步重建全部 DOM，大库时会冻结主线程。scheduleRefresh 把同一帧内的
   多次请求合并为一次 rAF 回调，既保证最终一致，又避免重复重绘。 */
var _refreshRaf=0;
/* v4.55 系统性优化：只重绘当前可见视图。
   旧版任何数据变更都用 innerHTML 重建全部 5 个主视图，大库时单帧冻结主线程。
   数据变更后只有当前视图需要立即刷新；其他视图在用户切过去时由 go() 渲染。 */
function _doRefresh(){
  _refreshRaf=0;
  if(window.__exited) return;
  try{ renderChips(); }catch(e){}
  try{
    if(curView==="home") renderHome();
    else if(curView==="cust") renderCust(false,true);   /* 刷新保留已加载分页，不打回前 30 条 */
    else if(curView==="opp") renderOpp();
    else if(curView==="follow") renderFollow();
    /* v4.90：数据变更后同步刷新当前所在的工厂/归档列表，避免切走再回来才看到旧数据 */
    else if(curView==="factory") renderFactory();
    else if(curView==="factory-category") renderFactoryCategory();
    else if(curView==="archive") renderArchive();
  }catch(e){}
  if(curView==="detail"){ try{ renderDetailBody(); }catch(e){} }
}
function scheduleRefresh(){
  if(window.__exited) return;
  if(_refreshRaf) return;                       /* 同一帧内已排队，直接复用 */
  try{
    if(typeof requestAnimationFrame==="function") _refreshRaf=requestAnimationFrame(_doRefresh);
    else _refreshRaf=setTimeout(_doRefresh,16);
  }catch(e){ _doRefresh(); }
}
function refreshAll(){ scheduleRefresh(); }
/* sync.js 数据互通中心依赖的函数：返回当前内存数据快照。
   ★ 必须定义在 app.js（全局函数），此前只有桌面端 desktop.js 补了它，
   安卓端缺失导致「连接并比较」抛 ReferenceError: snapshotStore is not defined。
   用实时数组而非 localStorage，保证刚编辑未落盘的数据也能参与比较。 */
function snapshotStore(){
  syncStoreRefs();
  return JSON.parse(JSON.stringify({version:1, customers:CUSTOMERS, opp:OPP,
    catalog:CATALOG, netdisks:NETDISKS, templateFiles:TEMPLATE_FILES, invoiceFiles:INVOICE_FILES,
    factoryProjects:FACTORY_PROJECTS, factoryCategories:FACTORY_CATEGORIES, deleted:DELETED,
    _savedAt:_store._savedAt}));
}

/* v4.99：同步前快照 / 一键回滚。IndexedDB 为主，localStorage 为兜底。 */
window.__lutaiSavePresync=function(){
  try{
    var json=JSON.stringify(snapshotStore());
    try{ localStorage.setItem("crm_sync_presync_v499",json); }catch(e){}
    return idbPutKey("sync_presync_v499",json).catch(function(){ return false; });
  }catch(e){ return Promise.resolve(false); }
};
window.__lutaiRestorePresync=async function(){
  try{
    var s="";
    try{ s=(await idbGetKey("sync_presync_v499"))||""; }catch(e){}
    if(!s){ try{ s=localStorage.getItem("crm_sync_presync_v499")||""; }catch(e){} }
    /* v5.01：没有同步前快照时，自动改用每 5 分钟轮转的静默备份 */
    if(!s){ try{ s=(await idbGetKey("crm_auto_backup_v501"))||""; }catch(e){} }
    if(!s) return false;
    var d; try{ d=JSON.parse(s); }catch(e){ return false; }
    if(!d||d.version!==1||!Array.isArray(d.customers)) return false;
    applyStore(d); await persistNow(); return true;
  }catch(e){ return false; }
};

/* ===== 内置服务端桥接：安卓本机作为局域网同步主机 ===== */
function crmServerPlugin(){ try{ return (IS_NATIVE && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CrmServer) ? window.Capacitor.Plugins.CrmServer : null; }catch(e){ return null; } }
function crmContactsPlugin(){ try{ return (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.CrmContacts) ? window.Capacitor.Plugins.CrmContacts : null; }catch(e){ return null; } }
/* v3.90：恢复「本机当数据中心」，但改成显式开关 + 防自激。
   v3.89 之所以整体停用，是因为服务端把数据回推 WebView → persistNow → setStore →
   服务端再回推，进后台也停不下来。现在：仅开关打开时镜像，回推期间禁止再镜像，
   并把镜像改成 2.5 秒合并写，后台自动暂停。默认仍关闭，避免老用户升级后突然耗电。 */
var DATA_CENTER_KEY="lutai_data_center";
function dataCenterOn(){ try{ return localStorage.getItem(DATA_CENTER_KEY)==="1"; }catch(e){ return false; } }
var _mirrorTimer=null, _lastMirrorSig="";
function reportMirror(json){
  if(!IS_NATIVE || !dataCenterOn() || window.__serverApplying || window.__lutaiStableMode) return;
  var _ms=_fastSig(json||"");
  if(_ms && _ms===_lastMirrorSig) return;
  clearTimeout(_mirrorTimer);
  _mirrorTimer=setTimeout(function(){
    if(window.__exited) return;                /* v4.55：退出后不再推数据，避免进程保活/数据竞争 */
    if(!dataCenterOn()) return;
    var p=crmServerPlugin(); if(!p||typeof p.setStore!=="function") return;
    try{ p.setStore({json:json}); _lastMirrorSig=_ms; }catch(e){}
  }, 4000);   /* v5.01：降低大 JSON 跨桥传递频率，减少主线程卡顿 */
}
function setDataCenter(on){
  try{ localStorage.setItem(DATA_CENTER_KEY, on?"1":"0"); }catch(e){}
  if(on){
    var json=JSON.stringify(snapshotStore());
    var p=crmServerPlugin();
    try{ if(p&&typeof p.setStore==="function"){ p.setStore({json:json}); _lastMirrorSig=_fastSig(json); } }catch(e){}
  }else{
    _lastMirrorSig=""; clearTimeout(_mirrorTimer);
    stopCrmServer();
  }
  renderDataCenterRow();
}
function renderDataCenterRow(){
  var rv=$("#dcToggleRv"), btn=$("#dcToggleBtn"); if(!rv||!btn) return;
  var on=dataCenterOn();
  rv.textContent=on?"开启 · 局域网可连本机":"关闭 · 仅本机使用";
  btn.textContent=on?"关闭":"开启";
}
function stopCrmServer(){
  try{ const p=crmServerPlugin(); if(p){
    if(typeof p.stopServer==="function") p.stopServer({});
    else if(typeof p.stop==="function") p.stop({});
  } }catch(e){}
}
/* 原生服务端收到其他设备回写的合并 store 后，推回 WebView 还原并重渲染 */
window.__applyServerStore=function(d){
  if(window.__exited) return;
  /* v3.89：后台期间一律丢弃原生推送，杜绝后台重绘 / 再次持久化形成循环 */
  try{ if(document.hidden || document.visibilityState==="hidden") return; }catch(e){}
  try{ if(d&&d.version===1){ window.__serverApplying=true; try{ applyStore(d); persistNow(); refreshAll(); }finally{ setTimeout(function(){ window.__serverApplying=false; }, 800); } } }catch(e){ window.__serverApplying=false; }
};
/* ===== 状态 ===== */
let curView = "lock";
let activeCust = null;
let activeContactIdx = 0;
let activeOppId = null;
let activeFollowRef = null;
let feCanEdit = true;        /* 当前拜访记录是否允许编辑（年份归档内为只读） */
let feTag = "上门拜访";
let dtab = "follow";
let followDetailFrom = "";   /* 从客户详情点拜访记录进来时，返回应回到客户详情 */
/* 详情页返回来源：记录「进入前的页面」，返回时退回该页 */
let needDetailFrom = "detail";   /* 需求详情的来源视图 */
let needDetailIdx = -1;          /* 当前查看的 needList 索引 */
let oppDetailFrom = "opp";       /* 商机详情的来源视图 */

const CUST_TYPES=["生产型","销售型","装配型","研发型","供应商"];
const VALUE_LEVELS=["A","B","C","D","E"];
/* 省市区联动数据：湖北、湖南详列区县，其余省份列地级市 */
const REGION={
"湖北省":{"武汉市":["江岸区","江汉区","硚口区","汉阳区","武昌区","青山区","洪山区","东西湖区","汉南区","蔡甸区","江夏区","黄陂区","新洲区"],"黄石市":["黄石港区","西塞山区","下陆区","铁山区","大冶市","阳新县"],"十堰市":["茅箭区","张湾区","郧阳区","丹江口市","郧西县","竹山县","竹溪县","房县"],"宜昌市":["西陵区","伍家岗区","点军区","猇亭区","夷陵区","宜都市","当阳市","枝江市","远安县","兴山县","秭归县","长阳土家族自治县","五峰土家族自治县"],"襄阳市":["襄城区","樊城区","襄州区","老河口市","枣阳市","宜城市","南漳县","谷城县","保康县"],"鄂州市":["梁子湖区","华容区","鄂城区"],"荆门市":["东宝区","掇刀区","钟祥市","京山市","沙洋县"],"孝感市":["孝南区","应城市","安陆市","汉川市","孝昌县","大悟县","云梦县"],"荆州市":["沙市区","荆州区","石首市","洪湖市","松滋市","监利市","公安县","江陵县"],"黄冈市":["黄州区","麻城市","武穴市","团风县","红安县","罗田县","英山县","浠水县","蕲春县","黄梅县"],"咸宁市":["咸安区","赤壁市","嘉鱼县","通城县","崇阳县","通山县"],"随州市":["曾都区","广水市","随县"],"恩施土家族苗族自治州":["恩施市","利川市","建始县","巴东县","宣恩县","咸丰县","来凤县","鹤峰县"],"仙桃市":[],"潜江市":[],"天门市":[],"神农架林区":[]},
"湖南省":{"长沙市":["芙蓉区","天心区","岳麓区","开福区","雨花区","望城区","浏阳市","长沙县","宁乡市"],"株洲市":["荷塘区","芦淞区","石峰区","天元区","醴陵市","株洲县","攸县","茶陵县","炎陵县"],"湘潭市":["雨湖区","岳塘区","湘乡市","韶山市","湘潭县"],"衡阳市":["珠晖区","雁峰区","石鼓区","蒸湘区","南岳区","耒阳市","常宁市","衡阳县","衡南县","衡山县","衡东县","祁东县"],"邵阳市":["双清区","大祥区","北塔区","邵东市","武冈市","新邵县","邵阳县","隆回县","洞口县","绥宁县","新宁县","城步苗族自治县"],"岳阳市":["岳阳楼区","云溪区","君山区","汨罗市","临湘市","岳阳县","华容县","湘阴县","平江县"],"常德市":["武陵区","鼎城区","津市市","安乡县","汉寿县","澧县","临澧县","桃源县","石门县"],"张家界市":["永定区","武陵源区","慈利县","桑植县"],"益阳市":["资阳区","赫山区","沅江市","南县","桃江县","安化县"],"郴州市":["北湖区","苏仙区","资兴市","桂阳县","宜章县","永兴县","嘉禾县","临武县","汝城县","桂东县","安仁县"],"永州市":["零陵区","冷水滩区","祁阳市","东安县","双牌县","道县","江永县","宁远县","蓝山县","新田县","江华瑶族自治县"],"怀化市":["鹤城区","洪江市","沅陵县","辰溪县","溆浦县","会同县","麻阳苗族自治县","新晃侗族自治县","芷江侗族自治县","靖州苗族侗族自治县","通道侗族自治县","中方县"],"娄底市":["娄星区","冷水江市","涟源市","双峰县","新化县"],"湘西土家族苗族自治州":["吉首市","泸溪县","凤凰县","花垣县","保靖县","古丈县","永顺县","龙山县"]},
"河南省":{"郑州市":[],"开封市":[],"洛阳市":[],"平顶山市":[],"安阳市":[],"鹤壁市":[],"新乡市":[],"焦作市":[],"濮阳市":[],"许昌市":[],"漯河市":[],"三门峡市":[],"南阳市":[],"商丘市":[],"信阳市":[],"周口市":[],"驻马店市":[],"济源市":[]},
"江西省":{"南昌市":[],"景德镇市":[],"萍乡市":[],"九江市":[],"新余市":[],"鹰潭市":[],"赣州市":[],"吉安市":[],"宜春市":[],"抚州市":[],"上饶市":[]},
"安徽省":{"合肥市":[],"芜湖市":[],"蚌埠市":[],"淮南市":[],"马鞍山市":[],"淮北市":[],"铜陵市":[],"安庆市":[],"黄山市":[],"滁州市":[],"阜阳市":[],"宿州市":[],"六安市":[],"亳州市":[],"池州市":[],"宣城市":[]},
"广东省":{"广州市":[],"韶关市":[],"深圳市":[],"珠海市":[],"汕头市":[],"佛山市":[],"江门市":[],"湛江市":[],"茂名市":[],"肇庆市":[],"惠州市":[],"梅州市":[],"汕尾市":[],"河源市":[],"阳江市":[],"清远市":[],"东莞市":[],"中山市":[],"潮州市":[],"揭阳市":[],"云浮市":[]},
"浙江省":{"杭州市":[],"宁波市":[],"温州市":[],"嘉兴市":[],"湖州市":[],"绍兴市":[],"金华市":[],"衢州市":[],"舟山市":[],"台州市":[],"丽水市":[]},
"江苏省":{"南京市":[],"无锡市":[],"徐州市":[],"常州市":[],"苏州市":[],"南通市":[],"连云港市":[],"淮安市":[],"盐城市":[],"扬州市":[],"镇江市":[],"泰州市":[],"宿迁市":[]},
"福建省":{"福州市":[],"厦门市":[],"莆田市":[],"三明市":[],"泉州市":[],"漳州市":[],"南平市":[],"龙岩市":[],"宁德市":[]},
"山东省":{"济南市":[],"青岛市":[],"淄博市":[],"枣庄市":[],"东营市":[],"烟台市":[],"潍坊市":[],"济宁市":[],"泰安市":[],"威海市":[],"日照市":[],"临沂市":[],"德州市":[],"聊城市":[],"滨州市":[],"菏泽市":[]},
"四川省":{"成都市":[],"自贡市":[],"攀枝花市":[],"泸州市":[],"德阳市":[],"绵阳市":[],"广元市":[],"遂宁市":[],"内江市":[],"乐山市":[],"南充市":[],"眉山市":[],"宜宾市":[],"广安市":[],"达州市":[],"雅安市":[],"巴中市":[],"资阳市":[]},
"重庆市":{"重庆市":[]},
"北京市":{"北京市":[]},"上海市":{"上海市":[]},"天津市":{"天津市":[]},
"河北省":{"石家庄市":[],"唐山市":[],"秦皇岛市":[],"邯郸市":[],"邢台市":[],"保定市":[],"张家口市":[],"承德市":[],"沧州市":[],"廊坊市":[],"衡水市":[]},
"山西省":{"太原市":[],"大同市":[],"阳泉市":[],"长治市":[],"晋城市":[],"朔州市":[],"晋中市":[],"运城市":[],"忻州市":[],"临汾市":[],"吕梁市":[]},
"陕西省":{"西安市":[],"铜川市":[],"宝鸡市":[],"咸阳市":[],"渭南市":[],"延安市":[],"汉中市":[],"榆林市":[],"安康市":[],"商洛市":[]},
"广西壮族自治区":{"南宁市":[],"柳州市":[],"桂林市":[],"梧州市":[],"北海市":[],"防城港市":[],"钦州市":[],"贵港市":[],"玉林市":[],"百色市":[],"贺州市":[],"河池市":[],"来宾市":[],"崇左市":[]},
"云南省":{"昆明市":[],"曲靖市":[],"玉溪市":[],"保山市":[],"昭通市":[],"丽江市":[],"普洱市":[],"临沧市":[]},
"贵州省":{"贵阳市":[],"六盘水市":[],"遵义市":[],"安顺市":[],"毕节市":[],"铜仁市":[]}
};
let cuTypes=[], cuIndustries=[], cuValue="B";
let ctPersonality=[], ctRelation=[], ctStatus=[], contactEditIdx=null;
var ctImportance="";
const PERSONALITY_OPTS=["容易接触","一般","不好接触","无法沟通"];
const RELATION_OPTS=["无话不说且乐意帮忙","未合作但乐意帮忙且收过礼物","合作过且收过回扣也乐意帮忙","未合作但一起坐过","一般关系","拒绝合作"];
const STATUS_OPTS=["在职","离职","去向不明"];
const PROB_OPTS=["10%","25%","50%","75%","90%"];
/* v4.65：商机「是否需要演示」多选标签（固定四项） */
const DEMO_OPTS=["已成功演示","演示失败","待演示","无需演示"];
/* 历史兼容：早期版本的多选结果候选。v3.78 起项目结果只认「成功 / 失败」单选，
   终态判定统一走 oppEndResult() / oppResultOf()，此常量不再参与归档计算。 */
const RESULT_OPTS=["成功","失败","延期","取消"];
const TYPE_OPTS=["生产型","销售型","装配型","研发型"];
/* v4.88：客户类型/行业标签支持新增与删除；删除记录固化，默认标签删掉后不会在下次启动复活 */
const EXTRA_TYPE_KEY="crm_extra_cust_types", DEL_TYPE_KEY="crm_deleted_cust_types";
function _dropDeletedFrom(arr,key){
  try{ (JSON.parse(localStorage.getItem(key)||"[]")||[]).forEach(d=>{ const i=arr.indexOf(d); if(i>=0) arr.splice(i,1); }); }catch(e){}
}
function _rememberDeleted(key,v){
  try{ const dl=JSON.parse(localStorage.getItem(key)||"[]"); if(dl.indexOf(v)<0){ dl.push(v); localStorage.setItem(key,JSON.stringify(dl)); } }catch(e){}
}
function _forgetDeleted(key,v){
  try{ const dl=JSON.parse(localStorage.getItem(key)||"[]"); const i=dl.indexOf(v); if(i>=0){ dl.splice(i,1); localStorage.setItem(key,JSON.stringify(dl)); } }catch(e){}
}
try{ (JSON.parse(localStorage.getItem(EXTRA_TYPE_KEY)||"[]")||[]).forEach(t=>{ if(t && TYPE_OPTS.indexOf(t)<0) TYPE_OPTS.push(t); }); }catch(e){}
_dropDeletedFrom(TYPE_OPTS,DEL_TYPE_KEY);
function addCustTypeTag(v){
  const nv=String(v||"").trim(); if(!nv) return false;
  if(TYPE_OPTS.indexOf(nv)<0){
    TYPE_OPTS.push(nv);
    try{ const ex=JSON.parse(localStorage.getItem(EXTRA_TYPE_KEY)||"[]"); if(ex.indexOf(nv)<0) ex.push(nv); localStorage.setItem(EXTRA_TYPE_KEY,JSON.stringify(ex)); }catch(e){}
  }
  _forgetDeleted(DEL_TYPE_KEY,nv);
  return true;
}
function delCustTypeTag(v){
  const nv=String(v||"").trim(); if(!nv) return false;
  const i=TYPE_OPTS.indexOf(nv); if(i>=0) TYPE_OPTS.splice(i,1);
  try{ const ex=JSON.parse(localStorage.getItem(EXTRA_TYPE_KEY)||"[]"); const j=ex.indexOf(nv); if(j>=0){ ex.splice(j,1); localStorage.setItem(EXTRA_TYPE_KEY,JSON.stringify(ex)); } }catch(e){}
  _rememberDeleted(DEL_TYPE_KEY,nv);
  try{ (CUSTOMERS||[]).forEach(c=>{ if(Array.isArray(c.types)) c.types=c.types.filter(t=>t!==nv); }); persist(); }catch(e){}
  return true;
}
const INDUSTRY_OPTS=["机械加工","研发","光学","半导体","机械设备","压铸","焊接","装配","大型结构件","超高精度"];
/* 新增的行业标签固化下来，之后在任意「所属行业」里都能直接选用 */
const EXTRA_IND_KEY="crm_extra_industries", DEL_IND_KEY="crm_deleted_industries";
try{ (JSON.parse(localStorage.getItem(EXTRA_IND_KEY)||"[]")||[]).forEach(t=>{ if(t && INDUSTRY_OPTS.indexOf(t)<0) INDUSTRY_OPTS.push(t); }); }catch(e){}
_dropDeletedFrom(INDUSTRY_OPTS,DEL_IND_KEY);
function addIndustryTag(v){
  const nv=String(v||"").trim(); if(!nv) return false;
  if(INDUSTRY_OPTS.indexOf(nv)<0){
    INDUSTRY_OPTS.push(nv);
    try{ const ex=JSON.parse(localStorage.getItem(EXTRA_IND_KEY)||"[]"); if(ex.indexOf(nv)<0) ex.push(nv); localStorage.setItem(EXTRA_IND_KEY,JSON.stringify(ex)); }catch(e){}
  }
  _forgetDeleted(DEL_IND_KEY,nv);
  return true;
}
function delIndustryTag(v){
  const nv=String(v||"").trim(); if(!nv) return false;
  const i=INDUSTRY_OPTS.indexOf(nv); if(i>=0) INDUSTRY_OPTS.splice(i,1);
  try{ const ex=JSON.parse(localStorage.getItem(EXTRA_IND_KEY)||"[]"); const j=ex.indexOf(nv); if(j>=0){ ex.splice(j,1); localStorage.setItem(EXTRA_IND_KEY,JSON.stringify(ex)); } }catch(e){}
  _rememberDeleted(DEL_IND_KEY,nv);
  try{ (CUSTOMERS||[]).forEach(c=>{ if(Array.isArray(c.industries)) c.industries=c.industries.filter(t=>t!==nv); }); persist(); }catch(e){}
  return true;
}
/* v4.69：现有生产/检测设备标签库彼此独立；v4.65 的共享库自动迁移，旧标签不丢 */
function _readTagList(key){ try{ const a=JSON.parse(localStorage.getItem(key)||"[]"); return Array.isArray(a)?a.filter(x=>typeof x==="string"&&x):[]; }catch(e){ return []; } }
function _saveTagList(key,arr){ try{ localStorage.setItem(key,JSON.stringify(arr)); }catch(e){} }
const PROD_EQUIP_TAG_KEY="crm_extra_prod_equip_tags";
const INSPECT_EQUIP_TAG_KEY="crm_extra_inspect_equip_tags";
const PROD_EQUIP_OPTS=_readTagList(PROD_EQUIP_TAG_KEY);
const INSPECT_EQUIP_OPTS=_readTagList(INSPECT_EQUIP_TAG_KEY);
/* v4.72：两栏标签库严格独立。旧版共享标签库不再同时复制到两栏，
   避免新增/删除一栏时另一栏跟着变；客户已勾选的旧标签会通过 renderVert 的 extra 原样显示，不丢数据。 */
function addEquipTag(v, kind){
  const nv=String(v||"").trim(); if(!nv) return false;
  const arr=(kind==="inspect")?INSPECT_EQUIP_OPTS:PROD_EQUIP_OPTS;
  const key=(kind==="inspect")?INSPECT_EQUIP_TAG_KEY:PROD_EQUIP_TAG_KEY;
  if(arr.indexOf(nv)<0){ arr.push(nv); _saveTagList(key,arr); }
  return true;
}
/* 删除标签：从对应分类库移除，并同步清理所有客户在该分类下已关联的同名标签 */
function delEquipTag(v, kind){
  const nv=String(v||"").trim(); if(!nv) return false;
  const arr=(kind==="inspect")?INSPECT_EQUIP_OPTS:PROD_EQUIP_OPTS;
  const key=(kind==="inspect")?INSPECT_EQUIP_TAG_KEY:PROD_EQUIP_TAG_KEY;
  const i=arr.indexOf(nv); if(i>=0) arr.splice(i,1);
  _saveTagList(key,arr);
  const field=(kind==="inspect")?"inspectEquip":"prodEquip";
  try{
    (CUSTOMERS||[]).forEach(c=>{
      const eq=c[field];
      if(eq && Array.isArray(eq.tags)) eq.tags=eq.tags.filter(t=>t!==nv);
      /* v4.76：详情页显示标签同步清理 */
      if(eq && Array.isArray(eq.shownTags)) eq.shownTags=eq.shownTags.filter(t=>t!==nv);
      /* v4.71：同步清掉该标签的品牌/型号/数量，避免残留脏数据 */
      if(eq && eq.info && typeof eq.info==="object") delete eq.info[nv];
    });
    persist();
  }catch(e){}
  return true;
}
const MAX_FILE_SIZE=50*1024*1024; /* 单个附件 50MB 上限（原生落盘应用目录） */

/* ===== 工具 ===== */
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
function debounce(fn, ms){ let t=null; return function(){ const a=arguments, th=this; clearTimeout(t); t=setTimeout(()=>fn.apply(th,a), ms); }; }
/* 安全绑定：元素存在才挂事件，避免单点缺失中断整段绑定 */
function click(id, fn){ const el=document.getElementById(id); if(el) el.onclick=fn; }
function onInput(id, fn){ const el=document.getElementById(id); if(el) el.oninput=fn; }
/* ===== 文本框随字数自动增高（项目内容/竞争对手/工作/总结/拜访内容等） =====
   内容变多时框自动长高、不出现内部滚动条；删减文字后自动缩回。 */
function autoGrow(ta){
  if(!ta) return;
  try{
    ta.style.height="auto";
    ta.style.overflowY="hidden";
    ta.style.height=(ta.scrollHeight+2)+"px";
  }catch(e){}
}
function bindAutoGrow(id){
  const ta=document.getElementById(id);
  if(!ta) return;
  autoGrow(ta);
  ta.addEventListener("input",()=>autoGrow(ta));
}
["opContent","opComp","opWork","odSummaryInput","feText","fText","teInput","cuProductInfo","cuIntro","fpContent","fvProduct","fvProdEquip","fvInspectEquip"].forEach(bindAutoGrow);
/* v4.70：弹窗打开后按已有文字重新撑高（程序赋值不会触发 input，且隐藏时 scrollHeight 为 0） */
function refreshCustTextAreas(){ ["cuProductInfo","cuIntro"].forEach(id=>autoGrow($("#"+id))); }
function onChange(id, fn){ const el=document.getElementById(id); if(el) el.onchange=fn; }
let _toastMuted=0;   /* v4.31：附件「打开」期间静音底部提示，避免每次打开都弹条 */
function toast(msg){ if(_toastMuted) return; const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove("show"),1300); }
/* 昵称（本地保存） */
const NAME_KEY="crm_name";
function getNick(){ try{ return localStorage.getItem(NAME_KEY)||"经理"; }catch(e){ return "经理"; } }
function setNick(v){ try{ localStorage.setItem(NAME_KEY,v); }catch(e){} }
function hiPrefix(){ const h=new Date().getHours(); return h<12?"上午好":h<18?"下午好":"晚上好"; }
function renderNick(){
  const n=getNick();
  const av=document.getElementById("meAvatar"); if(av) av.textContent=(n.charAt(0)||"经");
  const t=document.getElementById("meName"); if(t) t.textContent=n;
  const rv=document.getElementById("nameEntryRv"); if(rv) rv.textContent=n;
  const hi=document.getElementById("helloHi"); if(hi) hi.textContent=hiPrefix()+"，"+n;
  const pr=document.getElementById("pwdEntryRv"); if(pr) pr.textContent=getSavedPwd()?"6 位数字 · 已设置":"6 位数字 · 未设置";
}
function toggleIn(arr,v){ const i=arr.indexOf(v); i>=0?arr.splice(i,1):arr.push(v); }
function todayStr(){ const d=new Date(),p=n=>(n<10?"0":"")+n; return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; }
function parseAmount(text){
  if(text==null) return null;
  let raw=String(text).trim();
  /* 先去千分位逗号（如 186,000），再把中文逗号当小数点 */
  raw=raw.replace(/(\d),(\d{3})(?=\d|,)/g,"$1$2").replace(/，/g,".");
  const m=raw.match(/(\d+(?:\.\d+)?)/);
  if(!m) return null;
  const v=parseFloat(m[1]); if(isNaN(v)) return null;
  return raw.indexOf("万")>=0 ? v : v/10000;
}
function fmtAmt(n){ if(n==null||isNaN(n)) return "—"; return (Math.round(n*10)/10)+" 万"; }
function daysBetween(aStr,bStr){
  const a=new Date(aStr+"T00:00:00"), b=new Date((bStr||todayStr())+"T00:00:00");
  if(isNaN(a.getTime())||isNaN(b.getTime())) return null;
  return Math.round((b.getTime()-a.getTime())/86400000);
}
function storageUsageKB(){
  /* v3.90：旧实现读 localStorage，安卓超过 5MB 后 setItem 静默失败，读数永远是旧值/0。
     现在直接按当前权威库（_store）序列化后的字节数计算，真实反映数据体积。 */
  try{ const s=JSON.stringify(_store||{}); return Math.round(new Blob([s]).size/1024); }catch(e){ return 0; }
}
function countMedia(){
  let n=0;
  const cnt=m=>{ if(!m) return; if(Array.isArray(m)){ n+=m.filter(x=>x&&(x.data||x.ref||x.thumb)).length; } else if(m.data||m.ref) n++; };
  try{
    CUSTOMERS.forEach(c=>{ cnt(c.products); cnt(c.prodEquip&&c.prodEquip.imgs); cnt(c.inspectEquip&&c.inspectEquip.imgs);
      [c.quoteFiles,c.planFiles,c.contractFiles].forEach(a=>(a||[]).forEach(f=>{ if(f&&(f.data||f.ref)) n++; }));
      (c.contacts||[]).forEach(x=>{ if(x.cardFront) n++; if(x.cardBack) n++; });
    });
    OPP.forEach(o=>cnt(o.drawings));
    (TEMPLATE_FILES||[]).forEach(f=>{ if(f&&(f.data||f.ref)) n++; });
    (INVOICE_FILES||[]).forEach(f=>{ if(f&&(f.data||f.ref)) n++; });
  }catch(e){}
  return n;
}
function multiChips(boxSel, options, selected, onToggle){
  $(boxSel).innerHTML=options.map(o=>`<div class="chip ${selected.includes(o)?'on':''}" data-v="${escAttr(o)}">${escHtml(o)}</div>`).join("");
  $$(boxSel+" .chip").forEach(ch=>ch.onclick=()=>onToggle(ch.dataset.v));
}
function singleChips(boxSel, options, selected, onPick){
  $(boxSel).innerHTML=options.map(o=>`<div class="chip ${o===selected?'on':''}" data-v="${escAttr(o)}">${escHtml(o)}</div>`).join("");
  $$(boxSel+" .chip").forEach(ch=>ch.onclick=()=>onPick(ch.dataset.v));
}
function bindTagNew(inputSel, arr, renderFn){
  $(inputSel).onkeydown=e=>{
    if(e.key==="Enter"){ const v=e.target.value.trim(); if(v&&!arr.includes(v)) arr.push(v); e.target.value=""; renderFn(); }
  };
}
/* 省市区三级联动 */
function fillRegionSelect(sel, arr, placeholder){
  sel.innerHTML=`<option value="">${placeholder}</option>`+arr.map(x=>`<option value="${x}">${x}</option>`).join("");
}
function initRegion(){
  fillRegionSelect($("#cuProvince"), Object.keys(REGION), "选择省份");
  fillRegionSelect($("#cuCity"), [], "选择城市");
  fillRegionSelect($("#cuDistrict"), [], "选择区县");
}
function onRegionProvince(){
  const p=$("#cuProvince").value;
  fillRegionSelect($("#cuCity"), p?Object.keys(REGION[p]||{}):[], "选择城市");
  fillRegionSelect($("#cuDistrict"), [], "选择区县");
}
function onRegionCity(){
  const p=$("#cuProvince").value, c=$("#cuCity").value;
  fillRegionSelect($("#cuDistrict"), (p&&c)?(REGION[p][c]||[]):[], "选择区县");
}
/* 历史合并地址串拆分为 省市区 + 详细地址 */
function splitRegion(addr){
  addr=String(addr||"").trim();
  if(!addr) return {region:"", detail:""};
  for(const prov of Object.keys(REGION)){
    if(addr.startsWith(prov)){
      const r1=addr.slice(prov.length);
      const cities=Object.keys(REGION[prov]||{});
      for(const city of cities){
        if(r1.startsWith(city)){
          const r2=r1.slice(city.length);
          const dists=REGION[prov][city]||[];
          for(const dist of dists){
            if(r2.startsWith(dist)) return {region:prov+city+dist, detail:r2.slice(dist.length).trim()};
          }
          return {region:prov+city, detail:r2.trim()};
        }
      }
      return {region:prov, detail:r1.trim()};
    }
  }
  return {region:"", detail:addr};
}
/* v4.96：项目地址兜底拆分——v4.91 曾把老项目详细地址并入 region 并清空 detail，
   这里按省市区前缀拆回，恢复详情页 / 编辑 / 转客户里的详细地址 */
function factoryAddrParts(p){
  p=p||{};
  const region=String(p.region||"").trim(), detail=String(p.detail||"").trim();
  if(detail) return {region, detail};
  if(region){ const sp=splitRegion(region); if(sp.region && sp.detail) return {region:sp.region, detail:sp.detail}; }
  const old=String(p.address||"").trim();
  if(old && old!==region) return {region, detail:old};
  return {region, detail:""};
}
/* 取客户的省市区与详细地址（兼容老合并串） */
function addrParts(c){
  c=c||{};
  if(c.region) return {region:c.region, detail:c.address||""};
  return splitRegion(c.address);
}
/* 列表/导出用完整展示地址 */
function fullAddr(c){
  const p=addrParts(c);
  return [p.region, p.detail].filter(Boolean).join(" ");
}
/* 按省市区文本回填三级下拉（编辑客户时） */
function fillRegionFromText(text){
  const p=$("#cuProvince"), c=$("#cuCity"), d=$("#cuDistrict");
  let prov="", city="", dist="";
  for(const k of Object.keys(REGION)){ if(text.startsWith(k)){prov=k;break;} }
  if(prov){
    const r1=text.slice(prov.length);
    for(const k of Object.keys(REGION[prov]||{})){ if(r1.startsWith(k)){city=k;break;} }
    if(city){
      const r2=r1.slice(city.length);
      for(const k of (REGION[prov][city]||[])){ if(r2.startsWith(k)){dist=k;break;} }
    }
  }
  p.value=prov; onRegionProvince();
  c.value=city; onRegionCity();
  d.value=dist;
}

/* ===== 媒体存储兼容层 =====
   原生（Capacitor + Filesystem）：图片/附件写入应用专属目录，本地库仅存引用与缩略图，
   可用空间接近手机剩余存储；浏览器/旧版环境回退 base64 内嵌。 */
const IS_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const MEDIA_DIR="crm-media";
function fsPlugin(){ return (IS_NATIVE && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem) ? window.Capacitor.Plugins.Filesystem : null; }
async function mediaWriteFile(name, b64){
  const fs=fsPlugin();
  if(!fs) return false;
  await fs.writeFile({path:MEDIA_DIR+"/"+name, data:b64, directory:"Documents", recursive:true});
  return true;
}
/* 安全图片地址：仅 data:/http(s)/file:/capacitor/blob 可用于 <img src>，其余（裸文件名/乱码/路径）一律视为不可用 */
function isSafeImgSrc(u){ return typeof u==="string" && /^(data:|https?:|file:|capacitor:|blob:)/i.test(u.trim()); }
function looksB64(s){ s=String(s||"").trim(); return s.length>=24 && /^[A-Za-z0-9+/=\s]+$/.test(s) && /[A-Za-z0-9+/]/.test(s); }
function ensureDataUrl(u){ if(isSafeImgSrc(u)) return u.trim(); if(looksB64(u)) return "data:image/jpeg;base64,"+String(u).trim(); return ""; }
/* WPS 单元格内嵌图私有公式 =DISPIMG("ID_xxx",1)，标准表格无法解析出图片，识别为无效图片 */
function isDispImgFormula(v){
  if(v==null) return false;
  if(typeof v==="string") return /^\s*=?\s*DISPIMG\s*\(/i.test(v.trim());
  if(typeof v==="object") return isDispImgFormula(v.data)||isDispImgFormula(v.thumb)||isDispImgFormula(v.ref);
  return false;
}
/* 剥离文字说明字段里残留的 DISPIMG 公式片段（多个公式用分号/逗号连接的情况） */
function cleanDispText(t){
  if(typeof t!=="string"||!t) return t||"";
  if(!/DISPIMG/i.test(t)) return t;
  let s=t.replace(/=?\s*DISPIMG\s*\(\s*"ID_[0-9A-Za-z]+"\s*,\s*\d+\s*\)/gi,"");
  s=s.replace(/ID_[0-9A-Za-z]+/g,"");
  s=s.replace(/[；;、,，\s]+/g," ").trim();
  return s;
}
/* 清洗单条客户记录里已入库的 DISPIMG 公式串（图廊数组剔除、名片字段置空、文字字段剥离公式） */
function cleanDispImgs(c){
  if(!c||typeof c!=="object") return c;
  const cleanArr=(arr)=>Array.isArray(arr)?arr.filter(x=>!isDispImgFormula(x)):[];
  if(Array.isArray(c.products)) c.products=cleanArr(c.products);
  if(c.prodEquip&&Array.isArray(c.prodEquip.imgs)) c.prodEquip.imgs=cleanArr(c.prodEquip.imgs);
  if(c.inspectEquip&&Array.isArray(c.inspectEquip.imgs)) c.inspectEquip.imgs=cleanArr(c.inspectEquip.imgs);
  if(c.prodEquip&&typeof c.prodEquip.text==="string") c.prodEquip.text=cleanDispText(c.prodEquip.text);
  if(c.inspectEquip&&typeof c.inspectEquip.text==="string") c.inspectEquip.text=cleanDispText(c.inspectEquip.text);
  if(typeof c.productText==="string") c.productText=cleanDispText(c.productText);
  if(Array.isArray(c.contacts)) c.contacts.forEach(ct=>{
    if(ct&&isDispImgFormula(ct.cardFront)) ct.cardFront="";
    if(ct&&isDispImgFormula(ct.cardBack)) ct.cardBack="";
  });
  return c;
}
/* 归一化图片：兼容旧版字符串 dataURL、纯 base64、旧 {data} 对象与 file 引用；file/对象分支原样保留存储值（对齐 v3.35） */
function normImg(v){
  if(v==null) return null;
  if(isDispImgFormula(v)) return null;
  if(typeof v==="string"){
    if(v.startsWith("data:")) return {kind:"data",data:v,thumb:v};
    const d=ensureDataUrl(v); return d?{kind:"data",data:d,thumb:d}:null;
  }
  if(v.kind==="file") return v;
  return {kind:"data", data:v.data||"", thumb:v.thumb||v.data||""};
}
function imgThumb(v){
  const n=normImg(v); if(!n) return "";
  /* v3.95：没了缩略图也别留空——文件型直接给 WebView 可用地址，保证列表/详情看得见图 */
  return n.thumb || (n.kind==="file" && n.src ? n.src : "") || n.data || "";
}
async function imgFull(v){ const n=normImg(v); if(!n) return ""; if(n.kind==="file") return await mediaResolve(n); return n.data||""; }
async function fileDataUrl(f){ if(!f) return ""; if(typeof f==="string") return f; if(f.kind==="file") return await mediaResolve(f, true); return f.data||""; }
function probeImg(url){
  return new Promise((res)=>{
    if(!url) return res(false);
    try{
      const im=new Image();
      let done=false;
      const fin=(ok)=>{ if(done) return; done=true; clearTimeout(t); res(ok); };
      /* v4.56：本地缩略图探测无需等 4 秒，1.5 秒足够，失败尽快走文件读取兜底 */
      const t=setTimeout(()=>fin(false),1500);
      im.onload=()=>fin(true); im.onerror=()=>fin(false);
      im.src=url;
    }catch(e){ res(false); }
  });
}
async function mediaResolve(ref, raw){
  if(!ref) return "";
  if(typeof ref==="string") return ref;
  if(ref.kind==="file"){
    /* v3.96：先用导入时存下的可访问地址，再依次换目录直接读原始 base64。
       任何一步成功都能把图显示出来；全失败才提示"无法打开"。 */
    /* v4.28：raw=true（下载/打开/导出）跳过 src 的可显示地址，只要原始字节 */
    if(!raw && typeof ref.src==="string" && ref.src){
      if(await probeImg(ref.src)) return ref.src;
      try{ delete ref.src; }catch(e){}
    }
    /* 预览图先取：导入时已存进 IndexedDB，文件系统读不出来也照样能看。
       raw=true 时跳过预览（导出/备份要原图） */
    if(!raw){
      try{
        const pv=await pvGet(ref.ref||"");
        if(pv) return pv;
      }catch(e){}
    }
    const fs=fsPlugin();
    if(fs){
      const dir=ref.dir||"Documents";
      /* v4.54 需求3：界面看图(raw=false)时优先读真实字节 → 回填 IndexedDB 预览缓存。
         这样每张打开过的图都有一份与应用数据共存的可放大副本，
         即使平台里的原图文件被删除，之后点开仍能从缓存放大查看。
         raw=true（下载/导出）跳过缓存写入，只要字节本身。 */
      for(const d of [dir,"Documents","Cache","External","ExternalStorage"]){
        try{
          const r=await fs.readFile({path:ref.ref, directory:d});
          const b64=(r&&r.data)||"";
          if(b64){
            const dataUrl="data:"+mimeOf(ref.ref)+";base64,"+b64;
            if(!raw){ try{ await pvPut(ref.ref||"", dataUrl); }catch(e){} }
            return dataUrl;
          }
        }catch(e){ window.__mediaLast={err:"read("+d+"):"+((e&&(e.message||e.code))||e), ref:ref.ref}; }
      }
      /* v4.28：raw=true 时绝不能返回 convertFileSrc 的 http/content URI（不是 base64）。
         只有 raw=false 且上面读取都失败时，才退回可显示 URI 兜底。 */
      if(!raw){
        try{
          if(fs.getUri && window.Capacitor && window.Capacitor.convertFileSrc){
            const u=await fs.getUri({path:ref.ref, directory:dir});
            if(u&&u.uri) return window.Capacitor.convertFileSrc(u.uri);
          }
        }catch(e){ window.__mediaLast={err:"getUri:"+((e&&(e.message||e.code))||e), ref:ref.ref}; }
        /* 最后兜底：连文件都没有了就用缩略图，至少能看见、可点开放大 */
        if(ref.thumb) return ref.thumb;
      }
    }
    return "";
  }
  return ref.data||"";
}
/* 图片落盘：存引用 + 缩略图；浏览器回退内嵌全图 */
async function mediaSaveImage(thumb, full){
  const fs=fsPlugin();
  if(!fs) return {kind:"data", data:full, thumb};
  try{
    /* v4.00：手机上拍的照片也先压成长边 1600px 的 JPEG 再落盘，
       单张从几 MB 降到几百 KB，不再吃光手机空间。 */
    let full2=full, thumb2=thumb;
    try{
      /* v4.45：readImageThumbs 已把照片压到 1200px / JPEG 0.75。
         小于 400KB 时可直接使用，省掉一次画布解码+编码（连续选多张时卡顿主要来源）。 */
      const alreadyFit = typeof full==="string" && full.indexOf("data:image/jpeg")===0 && full.length<400*1024;
      const p = alreadyFit ? full : await makePreview(full, 1280, 0.72);
      if(p && p.indexOf("data:image")===0){
        full2=p;
        const t=await makeTinyThumb(p);
        if(t && t.indexOf("R0lGODlh")<0 && t.length<=40*1024) thumb2=t;
      }
    }catch(e){}
    const name="m"+Date.now()+"-"+Math.random().toString(36).slice(2,8)+".jpg";
    const b64=String(full2).split(",")[1]||"";
    await mediaWriteFile(name,b64);
    const ref=MEDIA_DIR+"/"+name;
    try{ await pvPut(ref, full2); }catch(e){}         /* 预览另存一份，点开不依赖文件系统 */
    return {kind:"file", ref:ref, dir:"Documents", thumb:thumb2};
  }catch(e){ return {kind:"data", data:full, thumb}; }
}
/* 附件落盘：存引用 + 元信息；浏览器回退内嵌 */
async function mediaSaveFile(meta, dataUrl){
  const fs=fsPlugin();
  if(!fs) return Object.assign({kind:"data",data:dataUrl},meta);
  try{
    const ext=meta.ext||"bin";
    const name="f"+Date.now()+"-"+Math.random().toString(36).slice(2,8)+"."+ext;
    const b64=String(dataUrl).split(",")[1]||"";
    await mediaWriteFile(name,b64);
    return Object.assign({kind:"file", ref:MEDIA_DIR+"/"+name},meta);
  }catch(e){ return Object.assign({kind:"data",data:dataUrl},meta); }
}

/* ===== 密码 / 图片 / 文件辅助 ===== */
const PWD_KEY="crm_pwd_v1";
/* 口令不再明文保存：加盐 + 多轮散列。仅用于本机防窥，非加密级保护。 */
function _pwdHash(v){
  const salt="haofeng-crm-v3.42";
  let h=2166136261>>>0;
  const str=salt+"|"+String(v)+"|"+salt;
  for(let round=0;round<2000;round++){
    for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619)>>>0; }
    h=(h+round)>>>0;
  }
  return "h1$"+h.toString(16).padStart(8,"0");
}
var _pwdMemCache=null;   /* v5.01：localStorage 读取异常时兜底，避免输对密码却进不去 */
function getSavedPwd(){
  try{ var v=localStorage.getItem(PWD_KEY)||""; if(v) _pwdMemCache=v; return v||_pwdMemCache||""; }
  catch(e){ return _pwdMemCache||""; }
}
function setSavedPwd(v){ var h=_pwdHash(v); _pwdMemCache=h; try{localStorage.setItem(PWD_KEY,h);}catch(e){} }
function verifyPwd(v){
  const saved=getSavedPwd();
  if(!saved) return "first";
  /* 兼容旧版明文口令：验证成功后自动升级为散列 */
  if(/^\d{6}$/.test(saved)) return saved===String(v) ? "ok-upgrade" : "bad";
  return saved===_pwdHash(v) ? "ok" : "bad";
}

/* ===== 软件所有权与授权机制 =====
   所有权永久归使用者本人；任何他人使用须由本人生成并交付授权码。
   离线校验：设备码 + 有效期 + 内部密钥散列签名，授权记录存本机。 */
const LIC_KEY="crm_license_v1", DEV_KEY="crm_device_id_v1", LIC_ISS_KEY="crm_license_issued_v1";
const LIC_SECRET="haofeng-crm-license-2026";
function _licHash(raw){
  const s=LIC_SECRET+"|"+raw+"|"+LIC_SECRET;
  let h=2166136261>>>0;
  for(let r=0;r<900;r++){
    for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619)>>>0; }
    h=(h+r)>>>0;
  }
  return h.toString(16).toUpperCase().padStart(8,"0");
}
function _licToday(){ const d=new Date(); return ""+d.getFullYear()+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0"); }
function getDeviceId(){
  try{
    let id=localStorage.getItem(DEV_KEY);
    if(!id){
      const r=(Date.now().toString(36)+Math.random().toString(36).slice(2,10)).toUpperCase();
      id="HF-"+r.slice(0,4)+"-"+r.slice(4,8)+"-"+r.slice(8,12);
      localStorage.setItem(DEV_KEY,id);
    }
    return id;
  }catch(e){ return "HF-LOCAL-DEVICE"; }
}
/* 授权码格式：HF-有效期-4-4-4；有效期 P=永久，其他为 YYYYMMDD */
function genLicenseCode(deviceId, until){
  const exp=(until==="P"||!until)?"P":String(until);
  const key=String(deviceId||"").trim().toUpperCase();
  const h=_licHash(key+"|"+exp)+_licHash(key+"|"+exp+"|2");
  return "HF-"+exp+"-"+h.slice(0,4)+"-"+h.slice(4,8)+"-"+h.slice(8,12);
}
/* ===== v4.03 授权体系 =====
   1) 取消原先的「万能所有者码」——那串码与 APK 内常量同源，等于谁都能自授权；
   2) 所有者身份改为「身份证号 + 本人设置的 6 位所有者密码」在本机认领，
      码里不含明文，别人拿到 APK 也解不开、认领不了；
   3) 每份已发授权都有生成时间，可随时「停用」：写入撤销清单，
      随备份/数据中心同步到对方设备即失效，也可复制「停用码」让对方当场失效。 */
const LIC_REV_KEY="crm_license_revoke_v1", OWNER_KEY_STORE="crm_owner_v1";
/* 本人身份证号的加盐散列与尾号：代码里没有明文，别人拿到 APK 也算不出、认领不了 */
const ID_BIND_HASH="h1$62463e5d";
const ID_BIND_TAIL="0515";
function getOwnerRec(){ try{ return JSON.parse(localStorage.getItem(OWNER_KEY_STORE)||"null"); }catch(e){ return null; } }
function setOwnerRec(r){ try{ localStorage.setItem(OWNER_KEY_STORE,JSON.stringify(r)); }catch(e){} }
function isOwner(){ const o=getOwnerRec(); return !!(o&&o.key); }
function _idHashOf(id){
  const salt="haofeng-crm-id", v=String(id||"").trim();
  let h=2166136261>>>0;
  const str=salt+"|"+v+"|"+salt;
  for(let r=0;r<2000;r++){ for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } h=(h+r)>>>0; }
  return "h1$"+h.toString(16).padStart(8,"0");
}
function _ownerKeyFor(id,pwd){ return _licHash("OK|"+String(id).trim()+"|"+String(pwd))+_licHash("OK2|"+String(id).trim()+"|"+String(pwd)); }
function claimOwner(id,pwd){
  const idv=String(id||"").replace(/\s+/g,"").toUpperCase();
  if(!/^\d{17}[\dX]$/.test(idv)) return {ok:false,msg:"身份证号格式不正确（18 位）"};
  if(_idHashOf(idv)!==ID_BIND_HASH) return {ok:false,msg:"该身份证号不是本软件所有者，无法认领"};
  const p=String(pwd||"").trim();
  if(!/^\d{6}$/.test(p)) return {ok:false,msg:"请设置 6 位数字的所有者密码"};
  setOwnerRec({key:_ownerKeyFor(idv,p), pwd:_licHash("PV|"+p), at:nowStr()});
  const dev=getDeviceId();
  setLicense({deviceId:dev, code:genLicenseCode(dev,"P"), until:"P", owner:true, ownerBound:true,
              tail:ID_BIND_TAIL, issuedAt:new Date().toISOString()});
  return {ok:true};
}
function ownerPwdOk(pwd){ const o=getOwnerRec(); if(!o) return false; return o.pwd===_licHash("PV|"+String(pwd||"").trim()); }
function readRevoke(){ try{ return JSON.parse(localStorage.getItem(LIC_REV_KEY)||"[]"); }catch(e){ return []; } }
function writeRevoke(list){ try{ localStorage.setItem(LIC_REV_KEY,JSON.stringify((list||[]).slice(-200))); }catch(e){} }
function isRevoked(dev){ const d=String(dev||"").toUpperCase(); return readRevoke().some(r=>String(r.dev||"").toUpperCase()===d); }
function revokeGrant(dev){
  const d=String(dev||"").toUpperCase();
  const l=readRevoke();
  if(!l.some(r=>String(r.dev||"").toUpperCase()===d)){ l.push({dev:d, at:nowStr()}); writeRevoke(l); }
  const iss=readIssued().map(x=>String(x.dev||"").toUpperCase()===d?Object.assign({},x,{revoked:true,revAt:nowStr()}):x);
  writeIssued(iss);
  /* 同一份数据里带上撤销清单：对方导入备份或连数据中心同步后自动失效 */
  try{ _store.licRevoke=readRevoke(); persist(); }catch(e){}
  return true;
}
function getLicense(){ try{ return JSON.parse(localStorage.getItem(LIC_KEY)||"null"); }catch(e){ return null; } }
/* 授权码格式：HF-有效期-4-4-4；有效期 P=永久、RV=停用码、8 位数字为到期日 */
function parseLicenseCode(code){
  const m=String(code||"").trim().toUpperCase().replace(/\s+/g,"").match(/^HF-(P|RV|\d{8})-([0-9A-F]{4})-([0-9A-F]{4})-([0-9A-F]{4})$/);
  return m?m[1]:null;
}
function setLicense(rec){ try{ localStorage.setItem(LIC_KEY,JSON.stringify(rec)); }catch(e){} }
/* 兼容旧版：v4.02 曾把绑定写进授权记录，升级后本机继续有效（不再自动给任何新设备授权） */
function ensureIdBinding(){
  const cur=getLicense();
  if(cur && (cur.idBound||cur.ownerBound) && cur.until==="P") return true;
  return false;
}
/* ===== v5.13 作者特别密码（身份证号，与机器码解绑） =====
   作者本人在任意设备、任意机器码下，只需输入特别密码即可获得永久所有者授权。
   机器码输入框保留但不再校验（可不填）；记录带 authorCert 标记并由 licenseStatus 优先识别，
   换设备、清数据、覆盖安装均不受影响；也不要停用码撤销。 */
const AUTHOR_MACHINE_CODE="LIANG-YI-CAIXIA-ANQI";
const AUTHOR_LICENSE_CODE="420114198504040515";
function isAuthorLicense(l){
  return !!(l && l.authorCert===true && String(l.code||"").replace(/\s+/g,"")===AUTHOR_LICENSE_CODE);
}
function activateAuthorCert(machine, code){
  const c=String(code||"").trim().replace(/\s+/g,"");
  /* v5.13：特别密码对任意机器码有效——只认码、不认机器码 */
  if(c!==AUTHOR_LICENSE_CODE) return {ok:false,msg:"作者特别密码不正确"};
  const dev=getDeviceId();
  setLicense({deviceId:dev, code:AUTHOR_LICENSE_CODE, until:"P", owner:true, authorCert:true,
              tail:ID_BIND_TAIL, issuedAt:new Date().toISOString()});
  /* 同步登记所有者身份，授权管理面板显示一致，仍可继续生成/管理授权码 */
  try{ setOwnerRec({key:_ownerKeyFor(AUTHOR_MACHINE_CODE, AUTHOR_LICENSE_CODE),
                    pwd:_licHash("PV|"+AUTHOR_LICENSE_CODE), at:nowStr(), author:true}); }catch(e){}
  return {ok:true};
}
function licenseStatus(){
  const l=getLicense();
  if(!l) return {active:false,text:"未授权"};
  /* 作者证书优先：不校验设备码、不受停用码影响、永不过期 */
  if(isAuthorLicense(l)) return {active:true,text:"作者证书 · 永久授权",owner:true,author:true,bound:true};
  if(isRevoked(l.deviceId)) return {active:false,text:"已被所有者停用",revoked:true};
  const until=l.until||"P";
  if(until!=="P" && until<_licToday()) return {active:false,text:"授权已到期",expired:true};
  if(String(l.code||"").toUpperCase().replace(/\s+/g,"")!==genLicenseCode(l.deviceId||"",until)) return {active:false,text:"授权码无效"};
  if(l.ownerBound) return {active:true,text:"所有者 · 永久授权",owner:true,bound:true};
  return {active:true,text:until==="P"?"永久授权":"授权至 "+until,owner:!!l.owner};
}
function activateLicense(input){
  const code=String(input||"").trim().toUpperCase().replace(/\s+/g,"");
  const until=parseLicenseCode(code);
  if(!until) return {ok:false,msg:"授权码格式不正确"};
  const dev=getDeviceId();
  /* 停用码：所有者下发的 RV 码，本机输入后立即失效（不需要联网） */
  if(until==="RV"){
    if(code!==genLicenseCode(dev,"RV")) return {ok:false,msg:"停用码与本机设备码不匹配"};
    try{ localStorage.removeItem(LIC_KEY); }catch(e){}
    return {ok:true,selfRevoked:true};
  }
  if(isRevoked(dev)) return {ok:false,msg:"本机已被所有者停用，无法再激活"};
  if(genLicenseCode(dev,until)!==code) return {ok:false,msg:"授权码与本机设备码不匹配"};
  if(until!=="P" && until<_licToday()) return {ok:false,msg:"该授权码已过期"};
  setLicense({deviceId:dev,code:code,until:until,owner:false,issuedAt:new Date().toISOString()});
  return {ok:true};
}
function readIssued(){ try{ return JSON.parse(localStorage.getItem(LIC_ISS_KEY)||"[]"); }catch(e){ return []; } }
function writeIssued(list){ try{ localStorage.setItem(LIC_ISS_KEY,JSON.stringify((list||[]).slice(-60))); }catch(e){} }
function renderLicenseGate(){
  /* 设备码默认自动生成并填入可编辑框；用户手动改成作者机器码后不再覆盖，
     这样换设备/重装后仍可输入固定的作者码拿到永久授权。 */
  const dev=$("#licDevId");
  if(dev && !dev.value) dev.value=getDeviceId();
  const st=licenseStatus(), s=$("#licCurStatus"); if(s) s.textContent=st.text;
  const e=$("#licErr"); if(e) e.textContent="";
}
function renderLicensePanel(){
  const st=licenseStatus();
  if($("#lmDevId")) $("#lmDevId").textContent=getDeviceId();
  if($("#lmStatus")) $("#lmStatus").textContent=st.text;
  if($("#licenseEntryRv")) $("#licenseEntryRv").textContent=st.text;
  const owner=isOwner();
  if($("#lmOwnerState")) $("#lmOwnerState").textContent=owner?"已绑定":"未绑定";
  if($("#lmClaimBox")) $("#lmClaimBox").style.display=owner?"none":"block";
  if($("#lmGenBox")) $("#lmGenBox").style.display=owner?"block":"none";
  if($("#lmSelfBox")) $("#lmSelfBox").style.display="none";
  if($("#lmOwnerHint")) $("#lmOwnerHint").style.display="none";
  const list=readIssued();
  const box=$("#lmIssued");
  if(box) box.innerHTML=list.length? list.slice().reverse().map(x=>{
    const dev=escHtml(x.dev||"");
    const tag=x.revoked
      ? '<span class="lic-rev off">已停用 '+escHtml(x.revAt||"")+'</span>'
      : '<span class="lic-rev" data-rev="'+escAttr(x.dev||"")+'">停用</span>';
    const stop=genLicenseCode(x.dev||"","RV");
    return '<div class="lic-row lic-issued-row">'+tag+
      '<div class="lic-issued-main"><b>'+dev+'</b>'+
      '<span>'+(x.until==="P"?"永久":escHtml(x.until||"")+" 到期")+'</span>'+
      '<span class="lic-time">生成于 '+escHtml(x.at||"")+'</span>'+
      (x.revoked?'':'<span class="lic-time">停用码 '+escHtml(stop)+'</span>')+
      '</div></div>';
  }).join("") : '<div class="p" style="color:var(--sub)">暂无生成记录</div>';
  if(box) $$('#lmIssued [data-rev]').forEach(el=>{
    el.onclick=(e)=>{
      e.stopPropagation();
      const dev=el.getAttribute("data-rev")||"";
      openConfirm("停用该授权","停用后，设备 "+dev+" 将无法使用本软件。已发授权记录会保留并标记停用。","确认停用",()=>{
        revokeGrant(dev); renderLicensePanel();
        try{ toast("已停用 "+dev+"，并写入撤销清单"); }catch(_){}
      });
    };
  });
}
let _imgCb=null,_fileCb=null,_chooserBusy=false,_busyTimer=null;
function releaseBusy(){ _chooserBusy=false; if(_busyTimer){ clearTimeout(_busyTimer); _busyTimer=null; } }
function armBusy(){ releaseBusy(); _chooserBusy=true; _busyTimer=setTimeout(releaseBusy,15000); }
function openPicker(el){
  if(!el) return;
  if(_chooserBusy) return;   /* 防重入：选择器已打开时忽略重复点击，避免弹出多个系统选择器 */
  armBusy();
  try{
    /* v4.33：图库每次打开前显式确认 multiple，确保系统选择器允许一次勾选多张 */
    if(el.id==="galleryPicker" || el.id==="filePicker"){ el.multiple=true; el.value=""; }
    el.click();
  }catch(e){ releaseBusy(); toast("无法打开选择器，请重试"); }
}
/* 图片：先弹来源选择（图库 / 拍照 / 文件） */
function pickImage(cb){ _imgCb=cb; $("#sourceMenu").classList.add("show"); }
/* 附件文件：先经应用内引导层（带「返回」标签），再打开系统文件列表。
   系统文件列表由手机/电脑提供，网页无法在其内部加按钮，因此返回入口放在这一层。 */
let _fileGuideBack=null, _fileGuideInput="filePicker";
/* v4.49：鹿台专用文件夹 —— 所有上传/下载统一引导到此文件夹。
   提示语明确告知用户；系统文件列表无法由网页强制定位目录，故同时给出文字指引。 */
const LUTAI_FOLDER="鹿台专用";
let _fileGuideAction=null;   /* 下载/导出模式：点「打开」后要执行的动作 */
function showFileGuide(inputId, label){
  const views=$("#views");
  _fileGuideBack={ view:curView, scroll:views?views.scrollTop:0 };
  _fileGuideInput=inputId||"filePicker";
  _fileGuideAction=null;
  $("#fgTitle").textContent="选择"+(label||"文件");
  const okBtn=$("#fgOpen"); if(okBtn) okBtn.textContent="打开文件夹";
  $("#fgMsg").innerHTML="下一步会打开手机的文件列表。<b>请先进入「"+escHtml(LUTAI_FOLDER)+"」文件夹</b>，再选择要上传的文件。<br>选好后会自动回到当前页面；若暂时不想选择，请点左下角「返回」。";
  $("#fileGuide").classList.add("show");
  try{ _extBusy(true); }catch(e){}   /* v4.57：弹框停留期间保活，避免原生层误判后台退出 */
}
function pickFile(cb, label){ _fileCb=cb; showFileGuide("filePicker", label||"附件"); }
/* 下载/导出共用：先弹同一个引导层，点确认后执行保存动作 */
function showDownloadGuide(title, msg, action){
  const views=$("#views");
  _fileGuideBack={ view:curView, scroll:views?views.scrollTop:0 };
  _fileGuideInput=null;
  _fileGuideAction=action;
  $("#fgTitle").textContent=title||"保存文件";
  const okBtn=$("#fgOpen"); if(okBtn) okBtn.textContent="打开文件夹";
  $("#fgMsg").innerHTML=msg||("文件将保存到手机的「"+escHtml(LUTAI_FOLDER)+"」文件夹。点「打开文件夹」开始。");
  $("#fileGuide").classList.add("show");
  try{ _extBusy(true); }catch(e){}   /* v4.57：弹框停留期间保活，避免原生层误判后台退出 */
}
let _fileGuideBusyUntil=0;
function confirmFileGuide(){
  /* v4.59：连点「打开文件夹」会连发两次系统界面 / 两次备份，轻则卡死重则闪退。
     1.2 秒内只认第一次，其余点击直接忽略。 */
  const _t=Date.now();
  if(_t<_fileGuideBusyUntil) return;
  _fileGuideBusyUntil=_t+1200;
  $("#fileGuide").classList.remove("show");
  const act=_fileGuideAction; _fileGuideAction=null;
  if(typeof act==="function"){
    /* v4.55：async 导出回调的 rejection 必须捕获，否则 busy 锁不复位、用户无感知
       v4.57：动作执行期间持续保活（_extBusy 在弹框显示时已置 true），完成后统一复位 */
    try{
      const ret=act();
      if(ret && typeof ret.then==="function"){
        ret.then(()=>{ try{ _extBusy(false); }catch(_){} })
           .catch(e=>{ try{ releaseBusy(); }catch(_){} try{ _extBusy(false); }catch(_){} toast("操作未完成："+((e&&e.message)||"请重试")); });
      }else{
        try{ _extBusy(false); }catch(_){}
      }
    }catch(e){ try{ releaseBusy(); }catch(_){} try{ _extBusy(false); }catch(_){} toast("操作未完成："+((e&&e.message)||"请重试")); }
    return;
  }
  _extBusy(true);        /* 选文件属于"临时离开"，不能被当成退出杀掉 */
  openPicker($("#"+_fileGuideInput));
}
function cancelFileGuide(){
  $("#fileGuide").classList.remove("show");
  _fileGuideBusyUntil=0;
  _fileCb=null; _fileGuideAction=null;
  try{ _backupPrefetch=null; }catch(e){}   /* v4.62：取消则作废预生成缓存，下次重新取最新快照 */
  try{ _extBusy(false); }catch(e){}   /* v4.57：关闭弹框，结束保活 */
  restoreFileGuideBack();
}
/* 选完文件或取消后，回到触发选择时的页面位置；若回调已切换页面则不覆盖 */
function restoreFileGuideBack(){
  if(!_fileGuideBack) return;
  const b=_fileGuideBack; _fileGuideBack=null;
  const views=$("#views");
  if(b.view===curView && views) views.scrollTop=b.scroll;
}
function closeSourceMenu(){ $("#sourceMenu").classList.remove("show"); }
/* 选择器取消、切到桌面再回到应用，或页面从缓存恢复时，都释放选择锁；超时兜底防止锁死导致后续点击无反应 */
window.addEventListener("focus",()=>{ if(!window.__exited) releaseBusy(); });
window.addEventListener("pageshow",()=>{ if(!window.__exited) releaseBusy(); });
document.addEventListener("visibilitychange",function(){ if(window.__exited) return; if(!document.hidden) releaseBusy(); });
function readImageThumbs(file,cb){
  const done=(v)=>{ try{ if(cb) cb(v); }catch(e){} };
  let url="";
  try{
    if(file.size>MAX_FILE_SIZE){ toast("图片超过大小上限"); done(null); return; }
    const img=new Image(); url=URL.createObjectURL(file);
    img.onload=()=>{
      try{
        const fit=(cap)=>{let w=img.width||cap,h=img.height||cap; if(w>cap||h>cap){const r=Math.min(cap/w,cap/h);w=Math.max(1,Math.round(w*r));h=Math.max(1,Math.round(h*r));} return [w,h];};
        const [fw,fh]=fit(1200);
        const fcv=document.createElement("canvas"); fcv.width=fw; fcv.height=fh;
        fcv.getContext("2d").drawImage(img,0,0,fw,fh);
        const full=fcv.toDataURL("image/jpeg",0.75);
        const [tw,th]=fit(320);
        const tv=document.createElement("canvas"); tv.width=tw; tv.height=th;
        tv.getContext("2d").drawImage(img,0,0,tw,th);
        const thumb=tv.toDataURL("image/jpeg",0.6);
        done({thumb,full});
      }catch(e){ try{ toast("图片处理失败"); }catch(_){} done(null); }
      finally{ try{ URL.revokeObjectURL(url); }catch(e){} }
    };
    img.onerror=()=>{ try{ URL.revokeObjectURL(url); }catch(e){} try{ toast("图片读取失败"); }catch(_){} done(null); };
    img.src=url;
  }catch(e){ try{ if(url) URL.revokeObjectURL(url); }catch(_){} try{ toast("图片读取失败"); }catch(_){} done(null); }
}
function fmtSize(n){ if(n<1024)return n+" B"; if(n<1048576)return (n/1024).toFixed(0)+" KB"; return (n/1048576).toFixed(1)+" MB"; }
function extOf(name){ const m=(name||"").split("."); return m.length>1?m.pop().toLowerCase():"file"; }
function mimeOf(name){
  const e=extOf(name||"");
  switch(e){
    case "jpg": case "jpeg": case "jpe": return "image/jpeg";
    case "png": return "image/png";
    case "webp": return "image/webp";
    case "gif": return "image/gif";
    case "bmp": return "image/bmp";
    case "pdf": return "application/pdf";
    case "doc": case "wps": return "application/msword";
    case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "xls": case "et": return "application/vnd.ms-excel";
    case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "ppt": case "dps": return "application/vnd.ms-powerpoint";
    case "pptx": return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    case "txt": return "text/plain";
    case "zip": return "application/zip";
    default: return "application/octet-stream";
  }
}
function readFileData(file,cb){
  const done=(v)=>{ try{ if(cb) cb(v); }catch(e){} };
  try{
    if(file.size>MAX_FILE_SIZE){ toast("文件超过大小上限，请压缩后再上传"); done(null); return; }
    const reader=new FileReader();
    reader.onload=async()=>{
      try{
        const meta={name:file.name, ext:extOf(file.name), size:fmtSize(file.size), sizeBytes:file.size, date:nowStr()};
        done(await mediaSaveFile(meta, reader.result));
      }catch(e){ try{ toast("文件保存失败"); }catch(_){} done(null); }
    };
    reader.onerror=()=>{ try{ toast("文件读取失败"); }catch(_){} done(null); };
    reader.readAsDataURL(file);
  }catch(e){ try{ toast("文件读取失败"); }catch(_){} done(null); }
}
async function downloadData(f){
  if(!f){ toast("附件不存在"); return; }
  try{
    const url=await fileDataUrl(f);
    if(!url){ toast("示例附件无实体文件"); return; }
    const safe=String(f.name||"附件").replace(/[^\w.\-\u4e00-\u9fa5]/g,"_");
    const fs=fsPlugin();
    if(IS_NATIVE && fs){
      const path=EXPORTS_DIR+"/"+safe;
      const b64=String(url).indexOf(",")>=0?String(url).split(",").slice(1).join(","):String(url);
      await fs.writeFile({path:path, data:b64, directory:"Documents", recursive:true});
      /* 交给系统「另存为」界面，一步到位选文件夹（不闪多余提示）。
         标记外部流程：系统界面弹出期间禁止前端 2 秒强杀，避免"下载没反应"。 */
      try{
        if(window.LutaiNative && typeof window.LutaiNative.saveAs==="function"){
          _extBusy(true);
          const r=String(window.LutaiNative.saveAs(path, safe));
          if(r==="OK") return;
          _extBusy(false);
          window.__saveErr=r;
        }
      }catch(e){ _extBusy(false); window.__saveErr=String(e); }
      try{ toast("已存到 "+LUTAI_FOLDER+"/"+safe+"（原生另存不可用："+(window.__saveErr||"未知")+"）"); }catch(_){}
      return;
    }
    if(window.LutaiNative && typeof window.LutaiNative.downloadBlob==="function"){
      try{
        const bin=String(url).indexOf(",")>=0?String(url).split(",").slice(1).join(","):String(url);
        const bytes=Uint8Array.from(atob(bin),function(c){return c.charCodeAt(0);});
        await window.LutaiNative.downloadBlob(new Blob([bytes],{type:mimeOf(safe)}), safe, {title:safe, text:"鹿台附件"});
        toast("已打开分享面板"); return;
      }catch(e){}
    }
    const a=document.createElement("a"); a.href=url; a.download=safe; document.body.appendChild(a);
    a.click(); a.remove();
    setTimeout(()=>toast("已开始下载"),400);
  }catch(e){ try{ toast("下载失败"); }catch(_){} }
}
/* v3.87 附件「打开」统一入口。
   - 图片类 → 应用内全屏放大查看器（可左右切换、手势/键盘）
   - 文档类 → 交给所在平台的 WPS：
       · 电脑端 Electron：LutaiDesktop.openAttachment 落盘后直接调用 WPS / 系统默认关联
       · 手机端 Capacitor：Filesystem.getUri 得 content:// → ACTION_VIEW 由 WPS 打开
   - 全链路 try/catch + 降级下载；不把大 base64 注入 DOM，规避 WebView OOM 闪退。 */
function isImgExt(name){ const e=extOf(name||""); return ["jpg","jpeg","jpe","png","webp","gif","bmp"].indexOf(e)>=0; }
/* v4.30 产品目录「转发」：把附件交给系统分享面板，直接选 QQ / 微信发送。
   与「打开」同样复用可靠的「取原始字节 → Documents/crm-media 落盘 → 原生 ACTION_SEND」链路；
   不把 base64 塞进 DOM，不依赖 Web Share API（安卓 WebView 支持不稳定）。 */
async function shareAttachment(f){
  if(!f){ toast("附件不存在"); return; }
  const name=String(f.name||("附件."+((f&&f.ext)||"bin")));
  if(!IS_NATIVE || !window.LutaiNative || typeof window.LutaiNative.shareFile!=="function"){
    toast("本机不支持直接转发，已改为下载，请在 QQ / 微信中选择该文件发送");
    await downloadData(f); return;
  }
  const fs=fsPlugin();
  if(!fs){ toast("本机存储不可用，无法转发"); return; }
  const mime=mimeOf(name);
  const callNative=async(path)=>{
    try{ return String(window.LutaiNative.shareFile(path,mime)); }
    catch(e){ return "EX:"+((e&&(e.message||e.code))||e); }
  };
  let launched=false;
  _extBusy(true);   /* 分享面板属于临时离开，期间禁止 2 秒后台强杀 */
  try{
    /* ① 已是实体文件：直接分享，省去一次读写 */
    if(f.kind==="file" && f.ref){
      const r=await callNative(f.ref);
      if(r==="OK"){ launched=true; return; }
      window.__shareErr="shareFile:"+r;
    }
    /* ② 内联或实体丢失：按「下载」同源的数据取原始 base64，重新落盘再分享 */
    let u=await fileDataUrl(f);
    let b64=(String(u||"").indexOf(",")>=0)?String(u).split(",").slice(1).join(","):String(u||"");
    if(/^(https?|content|file):\/\//i.test(String(b64).trim()) || /^data:/i.test(String(b64).trim())){
      b64="";
      const dir=(f&&f.dir)||"Documents";
      for(const d of [dir,"Documents","Cache","External","ExternalStorage"]){
        try{
          const rr=await fs.readFile({path:f.ref, directory:d});
          if(rr&&rr.data){ b64=rr.data; break; }
        }catch(e){}
      }
    }
    if(b64){
      const safe=name.replace(/[^\w.\-\u4e00-\u9fa5]/g,"_");
      const tmp=MEDIA_DIR+"/share-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)+"-"+safe;
      await fs.writeFile({path:tmp, data:b64, directory:"Documents", recursive:true});
      const r=await callNative(tmp);
      if(r==="OK"){ launched=true; return; }
      window.__shareErr="shareFile(rebuild):"+r;
    }else{
      window.__shareErr="NO_DATA";
    }
    toast("附件实体不存在，无法转发；请先下载或重新导入完整备份");
  }catch(e){ window.__shareErr="share:"+((e&&(e.message||e.code))||e); toast("转发失败："+window.__shareErr); }
  finally{ if(!launched) _extBusy(false); }
}
/* v4.31：点击附件「打开」时屏幕下方不再出现任何提示条。
   原逻辑整体挪到 _openAttachmentCore，外层只负责静音/恢复 toast，
   失败时仍保留弹窗（没有 WPS）与下载副本兜底，不影响正常调起 WPS。 */
async function openAttachment(f){
  _toastMuted++;
  try{ return await _openAttachmentCore(f); }
  finally{ _toastMuted--; }
}
async function _openAttachmentCore(f){
  if(!f){ toast("附件不存在"); return; }
  const name=String(f.name||("附件."+((f&&f.ext)||"bin")));
  /* v3.97：导入的图片节点没有 name，按引用扩展名/类型也判成图片，别再丢给 WPS */
  const asImg=isImgExt(name) || isImgExt(f.ref||"") || String(f.mime||"").indexOf("image/")===0;
  try{
    if(asImg){
      const u=await fileDataUrl(f);
      if(!u){ toast("示例图片无实体文件"); return; }
      try{ await openImgPreview([u],0); }catch(e){ toast("图片打开失败"); }
      return;
    }
    /* ① 电脑端 Electron：主进程落盘并调用 WPS */
    const dt=window.LutaiDesktop;
    if(dt && typeof dt.openAttachment==="function"){
      try{
        const u=await fileDataUrl(f);
        if(u){ const r=await dt.openAttachment({name:name, dataUrl:u}); if(r && r.ok) return; }
      }catch(e){}
      await downloadData(f);
      try{ toast("已交给系统，如未自动用 WPS 打开请双击下载文件"); }catch(_){}
      return;
    }
    /* ② 手机端 Capacitor：content:// URI → 系统 ACTION_VIEW（WPS） */
    if(!window.LutaiNative){
      try{ openConfirm("打开功能不可用","本机原生接口（LutaiNative）没有就绪，无法把文件交给 WPS。请把这句话告诉我，我按这个方向修。","知道了"); }catch(_){}
      return;
    }
    const fs=fsPlugin();
    if(fs){
      _extBusy(true);   /* 调起 WPS 属于临时离开，禁止前端2秒强杀误杀 */
      /* v4.26：统一走「重新落盘 → openFile」这条已验证可靠的链路。
         openFile 内部走 runOnUiThread + FileProvider + WPS 三包名投递；
         直接在 JS 桥接线程调 startActivity 的 openUri 在 vivo 等 ROM 上会被拒（NOAPP），
         故不再作为主链路。数据获取与「下载」完全相同，下载能用则打开必能用。 */
      let opened=false;
      try{
        let u=await fileDataUrl(f);
        let b64=(String(u||"").indexOf(",")>=0)?String(u).split(",").slice(1).join(","):String(u||"");
        /* v4.28 双保险：若拿到的其实是 http/content URI（不是 base64），
           直接 readFile 取原始 base64，杜绝把 URI 当内容写盘造成「文件格式错误」。 */
        if(/^(https?|content|file):\/\//i.test(String(b64).trim()) || /^data:/i.test(String(b64).trim())){
          b64="";
          window.__openErr="BAD_URI_AS_DATA:"+String(u).slice(0,80);
          const dir=(f&&f.dir)||"Documents";
          for(const d of [dir,"Documents","Cache","External","ExternalStorage"]){
            try{
              const rr=await fs.readFile({path:f.ref, directory:d});
              const raw=(rr&&rr.data)||"";
              if(raw){ b64=raw; window.__openErr=""; break; }
            }catch(e){}
          }
        }
        if(b64){
          const safe=name.replace(/[^\w.\-\u4e00-\u9fa5]/g,"_");
          const tmp=MEDIA_DIR+"/open-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)+"-"+safe;
          await fs.writeFile({path:tmp, data:b64, directory:"Documents", recursive:true});
          if(window.LutaiNative && typeof window.LutaiNative.openFile==="function"){
            let r="";
            try{ r=String(window.LutaiNative.openFile(tmp, mimeOf(name))); }
            catch(e){ r="EX:"+((e&&(e.message||e.code))||e); }
            if(r==="OK"){ opened=true; }
            else window.__openErr="openFile:"+r;
          }else{
            window.__openErr="NOSDK";
          }
        }else{
          /* 备份迁移后附件实体可能真不在本机：再按 f.ref 直接试一次 openFile */
          if(f.kind==="file" && f.ref && window.LutaiNative && typeof window.LutaiNative.openFile==="function"){
            let r="";
            try{ r=String(window.LutaiNative.openFile(f.ref, mimeOf(name))); }
            catch(e){ r="EX:"+((e&&(e.message||e.code))||e); }
            if(r==="OK") opened=true;
            else window.__openErr="NO_DATA/openFile:"+r+" ("+(f.ref||"")+")";
          }else{
            window.__openErr="NO_DATA";
          }
        }
      }catch(e){ window.__openErr="rebuild:"+((e&&(e.message||e.code))||e); }
      if(opened) return;
      if(window.__openErr && String(window.__openErr).indexOf("NOAPP")>=0){
        try{ openConfirm("没有可打开的应用","本机没有能打开 ."+extOf(name)+" 的应用（建议安装 WPS Office），可先「下载」保存。","知道了"); }catch(_){}
        return;
      }
      /* 最终兜底：保存副本 */
      await downloadData(f);
      try{ toast("未能直接调起 WPS（"+(window.__openErr||"系统未响应")+"），已保存副本，请用 WPS 打开该文件"); }catch(_){}
      return;
    }
    /* ③ 浏览器 / 模拟器降级 */
    await downloadData(f);
    try{ toast("已下载，可用 WPS 打开"); }catch(_){}
  }catch(e){ try{ await downloadData(f); }catch(_){} try{ toast("打开失败，已转为下载"); }catch(_){} }
}

/* 页面滚动位置记忆：从弹层/详情页返回时停留在原处，不再强制跳到顶部 */
const SCROLL_MEMO = {};
/* 详情类页面内容随记录变化，进入时始终从顶部开始 */
const TOP_RESET_VIEWS = {detail:1, contact:1, "need-detail":1, "opp-detail":1, "follow-edit":1, "follow-view":1, "factory-detail":1, "factory-category":1};
function go(view, opts){
  if(window.__exited) return;
  const views=$("#views");
  const prev=curView;
  if(prev && prev!==view && views) SCROLL_MEMO[prev]=views.scrollTop;
  curView = view;
  /* v4.20：进入密码锁前，把锁屏前的页面记为解锁目标，
     避免"从客户/商机页锁屏后，解锁却跑回工作台"。
     只在 prev 是有效主页面时记录，lock/license 自身不覆盖。 */
  if(view==="lock" && prev && ["home","cust","opp","follow","me","factory"].indexOf(prev)>=0){
    window.__pendingView=prev;
    try{ localStorage.setItem("crm_last_view", prev); }catch(e){}
  }
  /* v3.93：记住最后停留的主页面。后台被系统结束、重新打开时回到原页面，不被当成"跑回工作台"。 */
  try{
    if(["home","cust","opp","follow","me","factory"].indexOf(view)>=0) localStorage.setItem("crm_last_view", view);
  }catch(e){}
  /* 离开客户/商机页或进入子界面时，自动收起悬浮菜单 */
  $("#fabMenu").classList.remove("show");
  $$(".view").forEach(v=>v.classList.remove("active"));
  $("#view-"+view).classList.add("active");
  const inApp = view!=="lock" && view!=="license";
  $("#tabbar").style.display = inApp?"flex":"none";
  /* v4.78：+ 固定在底部导航中间，显示与否交给 tabbar，不再按页面切换 */
  $$(".tab").forEach(b=>b.classList.toggle("on", b.dataset.go===view));
  if(view==="home") renderHome();
  if(view==="cust"){ custAllMode=false; renderChips(); renderCust(); }
  if(view==="follow") renderFollow();
  if(view==="todo-all") renderTodoAll();
  if(view==="opp-all") renderOppAll();
  if(view==="opp") renderOpp();
  if(view==="factory") renderFactory();
  if(view==="factory-category") renderFactoryCategory();
  if(view==="factory-detail") renderFactoryDetail();
  if(view==="catalog"){
    /* 侧栏直接进入产品目录时，默认展示第一层（机床设备 / 检测设备） */
    if(!(opts&&opts.keepState)){ catNav.level="sections"; catNav.section=null; catNav.group=null; catNav.kind=null; }
    renderCatalog();
  }
  if(view==="template") renderTemplate();
  if(view==="invoice") renderInvoice();
  if(view==="me"){ renderNet(); renderLicensePanel(); }
  if(views){
    let top = 0;
    if(!(opts && opts.top) && !TOP_RESET_VIEWS[view]) top = SCROLL_MEMO[view]||0;
    if(opts && typeof opts.scroll === "number") top = opts.scroll;
    views.scrollTop = top;
    /* 部分页面在 go() 之后才渲染列表，下一帧再校准一次，避免被内容高度回弹到顶部 */
    if(typeof requestAnimationFrame==="function") requestAnimationFrame(()=>{ if(curView===view) views.scrollTop=top; });
  }
}

/* 统一事件委托：列表项点击不再逐条绑定，降低大数据量下的 DOM 与绑定开销 */
function bindDelegation(){
  const views=$("#views");
  views.addEventListener("click", e=>{
    /* v4.82：工厂项目行带 data-id，但其 id 是工厂项目 id，不是客户 id。
       若被本委托捕获会误跳到客户详情；工厂项目行由 bindFactoryRows 自行处理（工作台/新项目界面同）。 */
    if(e.target.closest(".factory-proj")) return;
    const t=e.target.closest("[data-id],[data-cust],[data-opp],[data-c]");
    if(!t) return;
    if(t.dataset.id!=null){ openDetail(+t.dataset.id); return; }
    if(t.dataset.opp!=null){ openOppDetail(+t.dataset.opp); return; }
    if(t.dataset.cust!=null){ openDetail(+t.dataset.cust); return; }
    if(t.dataset.c!=null){
      const cid=+t.dataset.c;
      if(t.classList.contains("follow-row")){
        /* 统一进入「查看」态：本年记录标题右侧有「修改」可编辑，归档年份内记录只读 */
        followDetailFrom = (curView==="archive") ? "archive" : "";
        openFollowView(cid, +t.dataset.i);
      }
      else{ openDetail(cid); if(t.dataset.i!=null) openContact(+t.dataset.i); }
    }
  });
  let raf=null;
  views.addEventListener("scroll", ()=>{
    if(curView!=="cust") return;
    if(raf) return;
    raf=requestAnimationFrame(()=>{ raf=null;
      if(views.scrollTop+views.clientHeight>=views.scrollHeight-120) loadMoreCust();
    });
  }, {passive:true});
  /* v3.90：手机当数据中心的手动开关（默认关，和 v3.89 的静默策略保持一致） */
  const dcBtn=$("#dcToggleBtn");
  if(dcBtn) dcBtn.onclick=(e)=>{
    e.stopPropagation();
    const on=!dataCenterOn();
    openConfirm(on?"开启本机数据中心":"关闭本机数据中心",
      on?"开启后，同一 WIFI 下的电脑端可连 本机IP:8731 直接互补数据；为省电，退到后台会自动暂停互推。":"关闭后 8731 服务立即停止，跨端请改用备份包 / 数据互通中心。",
      on?"开启":"关闭",
      ()=>setDataCenter(on));
  };
}

/* ===== 密码锁 ===== */
let pwd = "";
let _pwdGen = 0;   /* v4.33：每次满 6 位或清空递增，作废此前排队的校验，杜绝「反复输入无效」 */
const KEYS = ["1","2","3","4","5","6","7","8","9","","0","del"];
function buildKeypad(){
  const kp = $("#keypad");
  KEYS.forEach(k=>{
    const b=document.createElement("button");
    b.className="key"+(k===""?" ghost":"");
    b.textContent = k==="del"?"⌫":k;
    b.onclick=async()=>{
      if(b.blur) b.blur(); /* 点击后立即失焦，避免 Android WebView 残留黄色焦点框 */
      if(k==="") return;
      /* v5.01：解锁进行中忽略新按键。旧版每次按键都作废旧校验，后台数据恢复稍慢时
         用户重复输入会让自己刚通过的校验被作废，表现为「输几次都进不去」。 */
      if(window.__unlocking) return;
      _pwdGen++;   /* 任何一次按键都作废旧校验，避免上一次的异步结果清掉这次输入 */
      if(k==="del"){ pwd=pwd.slice(0,-1); }
      else if(pwd.length<6){ pwd+=k; }
      renderDots();
      if(pwd.length===6){
        const code=pwd, gen=_pwdGen;   /* 捕获本次输入值与代号，不受之后操作影响 */
        var vr="bad";
        try{ vr=verifyPwd(code); }catch(e){ vr="bad"; }
        if(vr==="bad"){
          /* 立即反馈并复位，允许马上重新输入；不排队、不受旧回调干扰 */
          pwd=""; renderDots(); toast("密码错误，请重新输入");
          return;
        }
        /* 先锁定键盘，避免等待数据期间重复触发 */
        pwd=""; renderDots();
        window.__unlocking=true;
        if(vr==="first"){ setSavedPwd(code); toast("已设置初始密码"); }
        else if(vr==="ok-upgrade"){ setSavedPwd(code); }
        /* v5.01：最多等 1.2 秒让后台恢复数据，超时先进界面；恢复完成后会自动重绘。
           这样即使 IndexedDB 被占用或分片损坏，也绝不会把用户卡在密码页。 */
        try{
          var ready=window.__dataReady||Promise.resolve();
          await _withTimeout(ready,1200,new Error("data ready timeout"));
        }catch(e){}
        window.__unlocking=false;
        if(gen!==_pwdGen) return;
        try{ go(window.__pendingView||"home"); }catch(e){ try{ go("home"); }catch(_){} }
      }
    };
    kp.appendChild(b);
  });
}
function renderDots(){ $$("#lockDots i").forEach((d,i)=>d.classList.toggle("fill", i<pwd.length)); }

/* ===== 渲染：工作台（检索 + 综合展示） ===== */
let homeQuery="";
function oppOpen(o){ return !oppEndResult(o); }   /* 结束态唯一依据=项目结果，与商机分栏口径一致 */
function oppAmount(o){ return typeof o.amount==="number"?o.amount:parseAmount(o.price); }
const HOME_TODO_LIMIT=3;   /* v4.82：工作台待跟进最多显示 3 条，点「全部」查看全部 */
/* v4.82：一个月内的待拜访计划（含逾期）——工作台与全部跟进记录页共用同一口径与渲染，
   数据来自每个客户「最新一条带下次拜访时间的拜访记录」，避免历史逾期项永久累积。 */
function pendingVisitList(){
  const _today=todayStr();
  const d=new Date(); d.setMonth(d.getMonth()+1);
  const p=n=>(n<10?"0":"")+n;
  const oneMonthLater=`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
  const todos=[];
  CUSTOMERS.forEach(c=>{
    let latest=null;
    (c.follow||[]).forEach(f=>{
      if(!f.next) return;
      if(!latest || String(f.time||"")>String(latest.time||"")) latest=f;
    });
    if(latest && latest.next && latest.next<=oneMonthLater)
      todos.push({custId:c.id, cust:c.name, next:latest.next, tag:latest.tag});
  });
  todos.sort((a,b)=>a.next.localeCompare(b.next));
  return todos;
}
function todoItemHtml(t){
  const today=todayStr();
  const dd=daysBetween(t.next,today);
  const overdue=dd>0;
  const label=overdue?`逾期 ${dd} 天`:(dd===0?"今日":String(t.next||"").slice(5).replace("-","-"));
  return `<div class="todo-item" data-cust="${t.custId}" data-next="${escAttr(t.next||"")}">
    <div class="dot" style="background:${overdue?'var(--danger)':'var(--warn)'}"></div>
    <div class="todo-body"><div class="t">${escHtml(t.cust)}</div><div class="d">下次拜访 ${escHtml(t.next||"—")} · ${escHtml(t.tag||"")}</div></div>
    <div class="todo-time${overdue?' overdue':''}">${label}</div>
  </div>`;
}
/* v4.84：近期项目一览表口径——工作台只显示 3 条，点「全部」进入完整列表页。
   nearOppList() 抽取为公共函数，保证两处口径完全一致（近两个月 + 无日期保留，按有效日期倒序）。 */
const HOME_OPP_LIMIT=3;
function nearOppList(){
  const today=todayStr();
  const effOppDate=o=>{
    const raw=String(o.projTime||o.updatedAt||o.createdAt||"").slice(0,10);
    return /^\d{4}-\d{2}-\d{2}$/.test(raw)?raw:"";
  };
  return OPP.filter(o=>{
    const d=effOppDate(o);
    if(!d) return true;                       /* 无有效日期：稳妥保留，不让项目"消失" */
    const dd=daysBetween(d,today);            /* 今天 - 项目日期：正数=过去，负数=未来 */
    return dd!=null && dd>=-62 && dd<=62;    /* 前后各约两个月 */
  }).sort((a,b)=>{
    const da=effOppDate(a), db=effOppDate(b);
    if(da===db) return 0;
    if(!da) return 1;                         /* 无日期排最后 */
    if(!db) return -1;
    return db.localeCompare(da);              /* 日期新的在前 */
  });
}
function oppRowHtml(o){
  return `<div class="todo-item" data-opp="${o.id}">
    <div class="todo-body"><div class="t">${escHtml(o.name)}</div><div class="d">${escHtml(custName(o.custId))}</div></div>
    <div class="amt">${fmtAmt(oppAmount(o))}</div>
  </div>`;
}
function renderHome(){
  const open=OPP.filter(oppOpen);
  $("#statCust").textContent=CUSTOMERS.length;
  $("#statOpp").textContent=open.length;
  const _today=todayStr(), ym=_today.slice(0,7), today=_today, dealYear=_today.slice(0,4);
  /* v5.10：成交额/新增/跟进/待办/成功失败/近期项目一次算好并缓存；跨天自动重算，数据变更由 invalidateCaches 失效。 */
  let st=_homeStatsCache;
  if(!st || _homeStatsDay!==today){
    const dealDate=o=>String(o.projTime||o.updatedAt||o.createdAt||"").slice(0,10);
    const yearAmt=OPP.filter(o=>{
      if(oppEndResult(o)!=="成功") return false;
      const d=dealDate(o);
      return /^\d{4}-\d{2}-\d{2}$/.test(d) && d.slice(0,4)===dealYear && d<=today;
    }).reduce((s,o)=>s+(oppAmount(o)||0),0);
    let newCust=0, weekFollow=0;
    CUSTOMERS.forEach(c=>{
      if((c.createdAt||"").slice(0,7)===ym) newCust++;
      (c.follow||[]).forEach(f=>{
        const dd=daysBetween((f.time||"").slice(0,10),today);
        if(dd!=null&&dd>=0&&dd<=6) weekFollow++;
      });
    });
    const todos=pendingVisitList();
    const cy=today.slice(0,4);
    const inCurYear=o=>String(o.projTime||o.updatedAt||o.createdAt||"").slice(0,4)===cy;
    const win=OPP.filter(o=>oppEndResult(o)==="成功"&&inCurYear(o)).length;
    const lose=OPP.filter(o=>oppEndResult(o)==="失败"&&inCurYear(o)).length;
    const near=nearOppList();
    st={yearAmt,newCust,weekFollow,todos,win,lose,near};
    _homeStatsCache=st; _homeStatsDay=today;
  }
  $("#statAmt").textContent=Math.round(st.yearAmt*10)/10;
  _setCachedHtml("#boardRow", [
    {n:st.newCust,l:"本月新增"},{n:st.win,l:"成功"},{n:st.lose,l:"失败"},{n:st.weekFollow,l:"近7天跟进"}
  ].map(b=>`<div class="board-cell"><div class="n">${b.n}</div><div class="l">${b.l}</div></div>`).join(""));
  const todosView=st.todos.slice(0,HOME_TODO_LIMIT);
  _setCachedHtml("#todayList", todosView.length? todosView.map(todoItemHtml).join("")
    : `<div class="tl-item"><div class="tl-body"><div class="p" style="color:var(--sub)">暂无待跟进事项</div></div></div>`);
  const nearView=st.near.slice(0,HOME_OPP_LIMIT);
  _setCachedHtml("#homeOpp", nearView.length? nearView.map(oppRowHtml).join("")
    : `<div class="tl-item"><div class="tl-body"><div class="p" style="color:var(--sub)">暂无近期项目</div></div></div>`);
  renderHomeResult();
}

/* ===== v4.78：新建工厂项目 ===== */
let factoryAddFrom="factory", factoryDetailFrom="factory", activeFactoryId=null, activeFactoryCat="", factoryEditId=null;
function factorySorted(list){
  return (list||[]).slice().sort((a,b)=>{
    const da=String(a.time||a.createdAt||"").slice(0,10), db=String(b.time||b.createdAt||"").slice(0,10);
    if(da===db) return String(b.createdAt||"").localeCompare(String(a.createdAt||""));
    return db.localeCompare(da);
  });
}
function factoryAddrText(p){
  /* v4.92：项目卡片（方框）只显示所在地区，详细地址留在项目详情 */
  p=p||{}; return String(p.region||"").trim()||"—";
}
function factoryRowHtml(p){
  /* v4.94：新项目方框（卡片）内，时间放在所在地区同一行的右侧；表单时间字段保持原样 */
  return `<div class="factory-proj" data-id="${p.id}"><div class="fp-name">${escHtml(p.name||"—")}</div><div class="fp-meta"><span>${escHtml(factoryAddrText(p))}</span><span class="fp-time">${escHtml(String(p.time||"—").slice(0,10))}</span></div></div>`;
}
/* v4.90：工厂列表改为容器级事件委托——一次绑定替代每行 8 个监听器，重绘不再重复绑定。
   同一套逻辑覆盖短按详情、长按 3 秒删除、栏目进入、栏目长按删除。 */
function closestOf(node, sel){ return (node && typeof node.closest==="function") ? node.closest(sel) : null; }
function bindFactoryRows(sel){
  const box=$(sel); if(!box || box._factoryDelegated) return;
  box._factoryDelegated=true;
  const isBoard=(sel==="#factoryColumns");
  let lpTimer=null, lpEl=null, lpKind="", sx=0, sy=0;
  function cancelLp(){ if(lpTimer){ clearTimeout(lpTimer); lpTimer=null; } lpEl=null; lpKind=""; }
  function startLp(el,kind,x,y){
    cancelLp();
    lpEl=el; lpKind=kind; el._lpFired=false; sx=x; sy=y;
    lpTimer=setTimeout(()=>{
      lpTimer=null;
      const target=lpEl, k=lpKind; lpEl=null; lpKind="";
      if(!target) return;
      target._lpFired=true;
      if(k==="row") deleteFactoryAsk(Number(target.dataset.id));
      else if(k==="cat") deleteCategoryAsk(target.dataset.cat||"");
    },3000);
  }
  function moveLp(x,y){ if(lpTimer && (Math.abs(x-sx)>10||Math.abs(y-sy)>10)) cancelLp(); }
  function targetOf(e){
    const row=closestOf(e.target,".factory-proj");
    if(row) return {el:row,kind:"row"};
    if(isBoard){
      const enter=closestOf(e.target,".factory-cat-enter");
      if(enter) return {el:enter,kind:"enter"};
      const cat=closestOf(e.target,".factory-cat");
      if(cat) return {el:cat,kind:"cat"};
    }
    return null;
  }
  box.addEventListener("touchstart",e=>{
    const t=targetOf(e); if(!t) return;
    if(t.kind!=="cat" && e.stopPropagation) e.stopPropagation();
    const p=e.changedTouches&&e.changedTouches[0]; if(p) startLp(t.el,t.kind,p.clientX,p.clientY);
  },{passive:true});
  box.addEventListener("touchmove",e=>{ const p=e.changedTouches&&e.changedTouches[0]; if(p) moveLp(p.clientX,p.clientY); },{passive:true});
  ["touchend","touchcancel"].forEach(ev=>box.addEventListener(ev,cancelLp,{passive:true}));
  box.addEventListener("mousedown",e=>{
    const t=targetOf(e); if(!t) return;
    if(t.kind!=="cat" && e.stopPropagation) e.stopPropagation();
    startLp(t.el,t.kind,e.clientX,e.clientY);
  });
  box.addEventListener("mousemove",e=>{ if(e.buttons) moveLp(e.clientX,e.clientY); });
  ["mouseup","mouseleave"].forEach(ev=>box.addEventListener(ev,cancelLp));
  box.addEventListener("click",e=>{
    const t=targetOf(e); if(!t) return;
    if(t.kind!=="cat" && e.stopPropagation) e.stopPropagation();
    if(t.kind==="row"){
      if(t.el._lpFired){ t.el._lpFired=false; return; }
      openFactoryDetail(Number(t.el.dataset.id));
    }else if(t.kind==="enter"){
      openFactoryCategory(t.el.dataset.cat||"");
    }
  });
}
/* v4.83：抽取公共删除逻辑（长按列表 / 详情底部按钮共用），去冗余 */
function removeFactoryById(id){
  const nid=Number(id);
  FACTORY_PROJECTS=FACTORY_PROJECTS.filter(x=>Number(x.id)!==nid);
  /* v4.89：删除写入墓碑，新建 id 不再复用，避免导入合并后 id 撞车 */
  if(!DELETED.factoryProjects) DELETED.factoryProjects={};
  DELETED.factoryProjects[String(nid)]=nowStr();
  persist(); toast("项目已删除");
  if(curView==="factory") renderFactory();
  else if(curView==="factory-category") renderFactoryCategory();
  else if(curView==="factory-detail") go(factoryDetailFrom||"factory");
}
function deleteFactoryAsk(id){
  const p=findFactoryById(id); if(!p) return;
  openConfirm("删除项目","确定删除项目「"+escHtml(p.name||"—")+"」？删除后不可恢复。","删除项目",()=>removeFactoryById(id));
}
/* v4.83：项目详情底部「删除此项目」→「确认删除」对话框 */
function deleteFactoryDetailAsk(){
  const p=findFactoryById(activeFactoryId); if(!p) return;
  openConfirm("确认删除","确定删除项目「"+escHtml(p.name||"—")+"」？删除后不可恢复。","确定",()=>removeFactoryById(activeFactoryId));
}
/* ===== v4.85：项目「一键转换」为客户 =====
   只有现场核实为「已核实」且核实结果确有内容时才允许转化；
   计划生产/检测设备标签分别写入客户的现有生产/检测设备，不互相串栏。 */
function factoryVerifyReady(p){
  if(!p||p.verified!=="已核实") return false;
  const v=p.verify||{};
  const hasTags=a=>Array.isArray(a)&&a.some(t=>String(t||"").trim());
  return !!(String(v.contact||"").trim()||String(v.position||"").trim()||String(v.phone||"").trim()||
    String(v.product||"").trim()||String(v.prodTime||"").trim()||hasTags(v.prodEquipTags)||hasTags(v.inspectEquipTags));
}
function factoryConvertAsk(){
  const p=findFactoryById(activeFactoryId);
  if(!p) return;
  if(!factoryVerifyReady(p)){ toast("请先在新建项目中完成现场核实并填写核实结果，再转化客户"); return; }
  openConfirm("是否转化","确定将项目「"+String(p.name||"—")+"」的信息转化为客户信息吗？","确认",()=>convertFactoryToCustomer(p));
}
function convertFactoryToCustomer(p){
  if(!p) return;
  if(p.convertedCustId!=null){
    const old=CUSTOMERS.find(c=>c.id===p.convertedCustId);
    if(old){ toast("该项目已转化，已打开对应客户"); openDetail(old.id); return; }
  }
  const v=p.verify||{};
  const name=String(p.company||p.name||"").trim();
  if(!name){ toast("项目缺少公司名称 / 项目名称，无法转化"); return; }
  const contact=String(v.contact||p.contact||"").trim();
  const position=String(v.position||"").trim();
  const phone=String(v.phone||p.phone||"").trim();
  const ap=factoryAddrParts(p);
  const region=ap.region;
  /* v4.96：项目详情保留详细地址（含历史合并串兜底拆分），转化客户时一并带入 */
  const address=ap.detail;
  const productInfo=String(v.product||"").trim();
  const cleanTags=arr=>(Array.isArray(arr)?arr:[]).map(t=>String(t||"").trim()).filter(t=>t).filter((t,i,a)=>a.indexOf(t)===i);
  const prodTags=cleanTags(v.prodEquipTags);
  const inspectTags=cleanTags(v.inspectEquipTags);
  const n=s=>String(s||"").replace(/[\s　]/g,"").toLowerCase();
  let cust=CUSTOMERS.find(c=>n(c.name)===n(name));
  if(!cust){
    const id=nextId(CUSTOMERS,DELETED.customers);
    cust=normalizeCust({id, name, types:[], industries:[], value:"B", region, address, productInfo,
      contacts:[], createdAt:todayStr(), updatedAt:nowStr(),
      prodEquip:{text:"",imgs:[],tags:prodTags.slice(),shownTags:prodTags.slice(),info:{}},
      inspectEquip:{text:"",imgs:[],tags:inspectTags.slice(),shownTags:inspectTags.slice(),info:{}}});
    CUSTOMERS.push(cust);
  }else{
    if(region&&!cust.region) cust.region=region;
    if(address&&!cust.address) cust.address=address;
    if(productInfo&&!cust.productInfo) cust.productInfo=productInfo;
    const pe=ensureEquipInfo(cust.prodEquip), ie=ensureEquipInfo(cust.inspectEquip);
    prodTags.forEach(t=>{ if(pe.tags.indexOf(t)<0) pe.tags.push(t); });
    inspectTags.forEach(t=>{ if(ie.tags.indexOf(t)<0) ie.tags.push(t); });
    syncEquipInfoToTags(pe); syncEquipInfoToTags(ie);
    cust.updatedAt=nowStr();
  }
  /* 联系人：实际联系人 + 职务 + 联系电话；已有同名同号联系人不重复添加 */
  if(contact||position||phone){
    const exists=cust.contacts.some(ct=>n(ct.name)===n(contact)&&contactPhones(ct).indexOf(phone)>=0);
    if(!exists) cust.contacts.push({name:contact, role:position, phone, email:"", personality:[], relation:[], status:[],
      cardFront:"", cardBack:"", companyHistory:[], prevCompany:""});
  }
  p.convertedCustId=cust.id; p.updatedAt=nowStr();
  persist(); renderChips(); toast("已转化为客户："+cust.name);
  if(curView==="factory-detail") renderFactoryDetail();
  openDetail(cust.id);
}
function deleteCategoryAsk(cat){
  if(cat==="未分类"){ toast("「未分类」栏目不可删除"); return; }
  openConfirm("删除栏目","确定删除栏目「"+escHtml(cat)+"」？栏内所有项目将自动移入「未分类」。","确定",()=>{
    FACTORY_PROJECTS.forEach(p=>{ if(p.category===cat){ p.category="未分类"; p.updatedAt=nowStr(); } });
    FACTORY_CATEGORIES=FACTORY_CATEGORIES.filter(c=>c!==cat);
    persist(); renderFactory(); toast("栏目已删除，项目已移入未分类");
  });
}
/* v5.04：新项目地区输入筛选——只作用于显示层，栏目与项目数据不变，长按删除保持原逻辑 */
let FACTORY_AREA_FILTER="";
function factoryAreaTokens(q){
  return String(q||"").trim().replace(/[,，]/g," ").split(/\s+/).filter(Boolean).map(function(t){return t.replace(/\s/g,"");});
}
function factoryAreaMatch(p,tokens){
  if(!tokens.length) return true;
  const s=String(factoryAddrText(p)||"").replace(/\s/g,"");
  return tokens.every(function(t){return s.indexOf(t)>=0;});
}
function bindFactoryAreaFilter(){
  const inp=$("#factoryAreaInput"); if(!inp||inp._areaBound505) return;
  inp._areaBound505=true;
  inp.addEventListener("input",debounce(function(){ FACTORY_AREA_FILTER=inp.value||""; renderFactory(); },80));
}
function renderFactory(){
  const box=$("#factoryColumns"); if(!box) return;
  bindFactoryAreaFilter();
  const tokens=factoryAreaTokens(FACTORY_AREA_FILTER);
  /* v5.04：按输入的省份 / 城市 / 区县过滤；只隐藏没有匹配项的方框，不改动栏目数据 */
  const matched=FACTORY_PROJECTS.filter(p=>factoryAreaMatch(p,tokens));
  if(tokens.length && !matched.length){
    box.innerHTML='<div class="factory-area-empty">未找到“'+escHtml(FACTORY_AREA_FILTER)+'”对应的项目</div>';
    return;
  }
  /* v4.79：「未分类」固定排在所有栏目最下面；v4.80：每栏最多 3 个项目 */
  const cats=FACTORY_CATEGORIES.slice(); if(!cats.length) cats.push("未分类");
  const unc=cats.indexOf("未分类"); if(unc>=0){ cats.splice(unc,1); cats.push("未分类"); }
  /* v4.83：一次遍历按栏目分桶，替代每栏 filter 全量项目（栏目多时由 O(栏×项目) 降为 O(项目)） */
  const buckets={};
  matched.forEach(p=>{ const c=p.category||"未分类"; (buckets[c]||(buckets[c]=[])).push(p); });
  const visibleCats=tokens.length?cats.filter(cat=>(buckets[cat]||[]).length):cats;
  box.innerHTML=visibleCats.map(cat=>{
    const all=buckets[cat]||[];
    const list=factorySorted(all).slice(0,3);
    return `<div class="factory-cat" data-cat="${escAttr(cat)}"><div class="factory-cat-head"><div class="factory-cat-title">${escHtml(cat)}</div><span class="factory-cat-cnt">${all.length}</span><span class="factory-cat-enter" data-cat="${escAttr(cat)}">进入</span></div><div class="factory-cat-body">${list.length?list.map(factoryRowHtml).join(""):'<div class="factory-empty">暂无项目</div>'}</div></div>`;
  }).join("");
  /* v4.90：栏目进入 / 栏目长按 / 项目行点击统一走一次委托绑定，列表刷新不再重复挂监听器 */
  bindFactoryRows("#factoryColumns");
}
/* v4.79：单选标签组（是否现场核实 / 是否拥有采购权） */
function pickSingle(sel,v){
  $$(sel+" .chip").forEach(ch=>ch.classList.toggle("on", ch.dataset.v===v));
}
function singleVal(sel,def){
  const on=$(sel+" .chip.on"); return on?on.dataset.v:(def||"");
}
function bindSingle(sel,def){
  $$(sel+" .chip").forEach(ch=>{ ch.onclick=()=>{ pickSingle(sel,ch.dataset.v); }; });
  if(!$(sel+" .chip.on")) pickSingle(sel,def);
}
/* v4.80：工厂表单省市区三级联动（与客户「所在地区」相同的 REGION 数据） */
function initFactoryRegion(){
  const pro=$("#fpProvince"), city=$("#fpCity"), dist=$("#fpDistrict");
  if(!pro||!city||!dist) return;
  fillRegionSelect(pro,Object.keys(REGION),"选择省份");
  fillRegionSelect(city,[],"选择城市");
  fillRegionSelect(dist,[],"选择区县");
}
function onFactoryProvince(){
  const pro=$("#fpProvince"), city=$("#fpCity"), dist=$("#fpDistrict");
  if(!pro||!city||!dist) return;
  fillRegionSelect(city,pro.value?Object.keys(REGION[pro.value]||{}):[],"选择城市");
  fillRegionSelect(dist,[],"选择区县");
}
function onFactoryCity(){
  const pro=$("#fpProvince"), city=$("#fpCity"), dist=$("#fpDistrict");
  if(!pro||!city||!dist) return;
  fillRegionSelect(dist,(pro.value&&city.value)?(REGION[pro.value][city.value]||[]):[],"选择区县");
}
/* v4.92：编辑项目时按省市区文本回填三级下拉 */
function fillFactoryRegionFromText(text){
  const p=$("#fpProvince"), c=$("#fpCity"), d=$("#fpDistrict");
  if(!p||!c||!d) return;
  const s=String(text||"");
  let prov="", city="", dist="";
  for(const k of Object.keys(REGION)){ if(s.startsWith(k)){ prov=k; break; } }
  if(prov){
    const r1=s.slice(prov.length);
    for(const k of Object.keys(REGION[prov]||{})){ if(r1.startsWith(k)){ city=k; break; } }
    if(city){
      const r2=r1.slice(city.length);
      for(const k of (REGION[prov][city]||[])){ if(r2.startsWith(k)){ dist=k; break; } }
    }
  }
  p.value=prov; onFactoryProvince();
  c.value=city; onFactoryCity();
  d.value=dist;
}
/* v4.81：计划生产/检测设备标签 —— 与客户「编辑资料」两栏标签库分别同步。
   交互改为与客户信息界面相同：点击栏名右「＋ 选择标签」弹出全量标签勾选，表单只显示所选标签。 */
/* v4.88：计划设备两栏标签同样支持在弹窗内新增/删除，与客户标签库分别同步 */
let fpProdEquipTags=[], fpInspectEquipTags=[], fpeKind=null, fpeSelected=[], fpeDelMode=false;
function renderFactoryEquipTags(kind){
  const sel=(kind==="inspect")?"#fvInspectEquipTags":"#fvProdEquipTags";
  const box=$(sel); if(!box) return;
  const chosen=kind==="inspect"?fpInspectEquipTags:fpProdEquipTags;
  box.innerHTML=chosen.length?chosen.map(t=>`<div class="chip on" data-v="${escAttr(t)}">${escHtml(t)}</div>`).join(""):'<div class="factory-empty">尚未选择，点击右上「＋ 选择标签」添加</div>';
}
function openFpEquipPick(kind){
  fpeKind=kind; fpeDelMode=false;
  fpeSelected=(kind==="inspect"?fpInspectEquipTags:fpProdEquipTags).slice();
  $("#fpeTitle").textContent=(kind==="inspect"?"选择计划检测设备标签":"选择计划生产设备标签");
  setTagDelBtn("#fpeDelToggle",false);
  renderFpEquipPickTags();
  $("#fpEquipPickModal").classList.add("show");
}
function renderFpEquipPickTags(){
  const opts=(fpeKind==="inspect")?INSPECT_EQUIP_OPTS:PROD_EQUIP_OPTS;
  const box=$("#fpeTags"); if(!box) return;
  box.innerHTML=opts.length?opts.map(t=>`<div class="chip ${fpeDelMode?'chip-deleting':''} ${fpeSelected.indexOf(t)>=0?'on':''}" data-v="${escAttr(t)}">${escHtml(t)}</div>`).join(""):'<div class="eq-empty">暂无标签，可在下方输入新增</div>';
  $$("#fpeTags .chip[data-v]").forEach(ch=>ch.onclick=()=>{
    const v=ch.dataset.v;
    if(fpeDelMode){ deleteFpEquipTag(v); return; }
    toggleIn(fpeSelected,v); renderFpEquipPickTags();
  });
}
function deleteFpEquipTag(v){
  delEquipTag(v,fpeKind);
  const field=(fpeKind==="inspect")?"inspectEquipTags":"prodEquipTags";
  try{ (FACTORY_PROJECTS||[]).forEach(p=>{ const vf=p.verify; if(vf&&Array.isArray(vf[field])) vf[field]=vf[field].filter(t=>t!==v); }); persist(); }catch(e){}
  const i=fpeSelected.indexOf(v); if(i>=0) fpeSelected.splice(i,1);
  toast("已删除标签："+v);
  renderFpEquipPickTags();
}
function closeFpEquipPick(){ $("#fpEquipPickModal").classList.remove("show"); }
function saveFpEquipPick(){
  const arr=(fpeKind==="inspect")?fpInspectEquipTags:fpProdEquipTags;
  arr.length=0; fpeSelected.forEach(t=>arr.push(t));
  closeFpEquipPick(); renderFactoryEquipTags(fpeKind);
}
click("fpeAddTag",()=>{
  const inp=$("#fpeNewTag"); const v=String(inp.value||"").trim();
  if(!v){ toast("请输入新的设备标签"); return; }
  addEquipTag(v,fpeKind); inp.value="";
  if(fpeSelected.indexOf(v)<0) fpeSelected.push(v);
  renderFpEquipPickTags(); toast("已新增标签："+v);
});
click("fpeDelToggle",()=>{ fpeDelMode=!fpeDelMode; setTagDelBtn("#fpeDelToggle",fpeDelMode); renderFpEquipPickTags(); });
/* v4.82：项目归档 —— 新建时选择放入哪个栏目框，默认「未分类」；未分类置底 */
let fpArchiveCat="未分类";
function renderFpArchiveVal(){ const el=$("#fpArchiveVal"); if(el) el.textContent=fpArchiveCat||"未分类"; }
function openFpArchivePick(){
  const cats=FACTORY_CATEGORIES.slice();
  const u=cats.indexOf("未分类"); if(u>=0){ cats.splice(u,1); cats.push("未分类"); }
  if(!cats.length) cats.push("未分类");
  $("#fpArchiveTargets").innerHTML=cats.map(c=>`<div class="modal-item" data-cat="${escAttr(c)}" style="${c===fpArchiveCat?'color:var(--brand-2);font-weight:600':''}">${escHtml(c)}</div>`).join("");
  $$("#fpArchiveTargets .modal-item").forEach(el=>el.onclick=()=>{
    fpArchiveCat=el.dataset.cat; renderFpArchiveVal(); closeFpArchivePick();
  });
  $("#fpArchiveModal").classList.add("show");
}
function closeFpArchivePick(){ $("#fpArchiveModal").classList.remove("show"); }
/* v4.92：新增 / 编辑共用同一张项目表单；详细地址仍在表单与详情里，只有项目卡片不显示 */
function resetFactoryForm(){
  ["fpName","fpBudget","fpCompany","fpContact","fpPhone","fpDetail","fpContent","fpNature","fpTime",
   "fvContact","fvPosition","fvPhone","fvProdTime","fvProduct"].forEach(id=>{ const el=$("#"+id); if(el) el.value=""; });
}
function bindFactoryFormBase(defVerified,defPurchase){
  bindSingle("#fpVerified",defVerified||"未核实");
  bindSingle("#fvPurchase",defPurchase||"待确认");
  pickSingle("#fpVerified",defVerified||"未核实");
  pickSingle("#fvPurchase",defPurchase||"待确认");
  renderFactoryEquipTags("prod"); renderFactoryEquipTags("inspect");
  $$("#view-factory-add .fp-equip-pick").forEach(btn=>{ btn.onclick=()=>openFpEquipPick(btn.dataset.kind); });
}
function focusFactoryForm(){
  setTimeout(()=>{ try{ $("#fpName").focus(); ["fpContent","fvProduct"].forEach(id=>{ const el=$("#"+id); if(el) autoGrow(el); }); }catch(e){} },120);
}
function openFactoryAdd(){
  factoryEditId=null;
  factoryAddFrom=curView||"factory";
  resetFactoryForm();
  const title=$("#fpTitleText"); if(title) title.textContent="新工厂项目";
  fpProdEquipTags=[]; fpInspectEquipTags=[];
  fpArchiveCat="未分类"; renderFpArchiveVal();
  initFactoryRegion();
  bindFactoryFormBase("未核实","待确认");
  if($("#fpTime")) $("#fpTime").value=todayStr();
  go("factory-add"); focusFactoryForm();
}
/* v4.92：项目详情右上角「编辑」——预填原项目信息，保存后更新同一条项目 */
function openFactoryEdit(id){
  const p=findFactoryById(id);
  if(!p){ toast("项目不存在"); return; }
  activeFactoryId=Number(p.id);
  factoryEditId=Number(p.id);
  factoryAddFrom="factory-detail";
  resetFactoryForm();
  const title=$("#fpTitleText"); if(title) title.textContent="编辑项目";
  const v=p.verify||{};
  const set=(id,val)=>{ const el=$("#"+id); if(el) el.value=val==null?"":String(val); };
  set("fpName",p.name); set("fpBudget",p.budget); set("fpCompany",p.company);
  const ap=factoryAddrParts(p);
  set("fpContact",p.contact); set("fpPhone",p.phone); set("fpDetail",ap.detail);
  set("fpContent",p.content); set("fpNature",p.nature); set("fpTime",p.time);
  set("fvContact",v.contact); set("fvPosition",v.position); set("fvPhone",v.phone);
  set("fvProdTime",v.prodTime); set("fvProduct",v.product);
  fpProdEquipTags=Array.isArray(v.prodEquipTags)?v.prodEquipTags.slice():[];
  fpInspectEquipTags=Array.isArray(v.inspectEquipTags)?v.inspectEquipTags.slice():[];
  fpArchiveCat=p.category||"未分类"; renderFpArchiveVal();
  initFactoryRegion(); fillFactoryRegionFromText(ap.region||"");
  bindFactoryFormBase(p.verified||"未核实",v.purchase||"待确认");
  go("factory-add"); focusFactoryForm();
}
function saveFactory(){
  const name=$("#fpName").value.trim();
  if(!name){ toast("请填写项目名称"); return; }
  const val=id=>{ const el=$("#"+id); return el?String(el.value||"").trim():""; };
  const region=[$("#fpProvince"),$("#fpCity"),$("#fpDistrict")].map(el=>el&&el.value).filter(Boolean).join("");
  const detail=val("fpDetail");
  const base={
    name, budget:val("fpBudget"), company:val("fpCompany"), contact:val("fpContact"), phone:val("fpPhone"),
    region, detail, address:region+(detail?" "+detail:""), content:val("fpContent"), nature:val("fpNature"),
    time:$("#fpTime")?$("#fpTime").value:"", verified:singleVal("#fpVerified","未核实"),
    verify:{contact:val("fvContact"), position:val("fvPosition"), phone:val("fvPhone"),
      purchase:singleVal("#fvPurchase","待确认"), prodTime:$("#fvProdTime")?$("#fvProdTime").value:"",
      product:val("fvProduct"), prodEquipTags:fpProdEquipTags.slice(), inspectEquipTags:fpInspectEquipTags.slice()},
    category:fpArchiveCat||"未分类", updatedAt:nowStr()
  };
  if(factoryEditId!=null){
    const idx=FACTORY_PROJECTS.findIndex(x=>Number(x.id)===factoryEditId);
    if(idx<0){ toast("项目不存在或已被删除"); return; }
    const old=FACTORY_PROJECTS[idx];
    FACTORY_PROJECTS[idx]=normalizeFactory(Object.assign({},old,base,{id:old.id,createdAt:old.createdAt||nowStr(),convertedCustId:old.convertedCustId}));
    toast("项目已更新");
  }else{
    FACTORY_PROJECTS.push(normalizeFactory(Object.assign({id:nextId(FACTORY_PROJECTS,DELETED.factoryProjects||{}),createdAt:nowStr()},base)));
    toast("工厂项目已新建");
  }
  factoryEditId=null; persist(); renderChips();
  go(factoryAddFrom||"factory");
}
function addFactoryCategory(name){
  const v=String(name||"").trim();
  if(!v){ toast("栏目名称不能为空"); return; }
  if(FACTORY_CATEGORIES.indexOf(v)>=0){ toast("该栏目已存在"); return; }
  FACTORY_CATEGORIES.push(v); persist(); renderFactory(); toast("栏目已增加："+v);
}
function openFactoryCategory(cat){ activeFactoryCat=cat; go("factory-category"); }
function renderFactoryCategory(){
  const list=factorySorted(FACTORY_PROJECTS.filter(p=>p.category===activeFactoryCat));
  $("#fcTitle").textContent=activeFactoryCat;
  $("#fcCount").textContent=list.length;
  $("#fcList").innerHTML=list.length?list.map(factoryRowHtml).join(""):'<div class="factory-empty">该栏目暂无项目</div>';
  bindFactoryRows("#fcList");
}
/* v4.89：id 统一按数字比较，兼容从电脑端导入的字符串 id */
function findFactoryById(id){ const n=Number(id); return FACTORY_PROJECTS.find(x=>Number(x.id)===n); }
function openFactoryDetail(id){ factoryDetailFrom=curView||"factory"; activeFactoryId=Number(id); go("factory-detail"); }
function renderFactoryDetail(){
  const p=findFactoryById(activeFactoryId);
  if(!p){ toast("项目不存在"); go(factoryDetailFrom); return; }
  $("#fdName").textContent=p.name||"—";
  const v=p.verify||{}, ap=factoryAddrParts(p);
  $("#fdKv").innerHTML=[
    ["项目预算（万元）",p.budget],["公司名称",p.company],["项目联系人",p.contact],["联系方式",p.phone],
    ["所在地区",ap.region],["详细地址",ap.detail],
    ["工厂性质",p.nature],
    ["项目时间",String(p.time||"—").slice(0,10)],["是否现场核实",p.verified],["归属栏目",p.category]
  ].map(x=>`<div class="item"><div class="k">${x[0]}</div><div class="v">${escHtml(x[1]||"—")}</div></div>`).join("")+
  `<div class="item full"><div class="k">项目内容</div><div class="v"><div class="intro-text">${escHtml(p.content||"—")}</div></div></div>`+
  `<div class="item full"><div class="k">核实结果</div><div class="v"><div class="intro-text">${
    [["实际联系人",v.contact],["职务",v.position],["联系电话",v.phone],["是否拥有采购权",v.purchase],
     ["计划投产时间",String(v.prodTime||"—").slice(0,10)],["产品信息",v.product],
     ["计划生产设备种类",(v.prodEquipTags&&v.prodEquipTags.length)?v.prodEquipTags.join("、"):v.prodEquip],
     ["计划检测设备种类",(v.inspectEquipTags&&v.inspectEquipTags.length)?v.inspectEquipTags.join("、"):v.inspectEquip]]
      .map(x=>`${escHtml(x[0])}：${escHtml(x[1]||"—")}`).join("<br>")
  }</div></div></div>`;
  const sel=$("#fdCategory");
  if(sel){
    /* v4.89：导入项目可能带有本地栏目列表中不存在的栏目名，若不加入选项，
       sel.value 会设置失败并回退到第一项（未分类），表现为「选了没生效」。 */
    const opts=FACTORY_CATEGORIES.slice();
    const cur=p.category||"未分类";
    if(opts.indexOf(cur)<0) opts.push(cur);
    sel.innerHTML=opts.map(c=>`<option value="${escAttr(c)}">${escHtml(c)}</option>`).join("");
    sel.value=cur;
    sel.onchange=()=>{
      const target=findFactoryById(activeFactoryId); if(!target) return;
      target.category=sel.value; target.updatedAt=nowStr();
      persist(); toast("已移至栏目："+target.category); renderFactoryDetail();
    };
  }
  const conv=$("#fdConvertBtn");
  if(conv){
    const ready=factoryVerifyReady(p);
    conv.classList.toggle("off",!ready);
    conv.textContent=(p.convertedCustId!=null&&CUSTOMERS.some(c=>c.id===p.convertedCustId))?"查看已转化客户":"一键转换";
  }
}
/* 全局检索：客户 / 联系人 / 商机 / 跟进
   v4.45：客户/商机检索用的小写 haystack 预建缓存，数据变更时失效；
   旧逻辑每敲一个字都对全库 join+toLowerCase，大库时输入明显卡顿。 */
function searchHaystacks(){
  if(!_searchHayCache){
    try{
      _searchHayCache={
        cust:CUSTOMERS.map(c=>[c.name,fullAddr(c),c.productInfo||"",c.upstream||"",c.downstream||"",c.website||"",c.intro||"",...(c.industries||[]),...(c.types||[])].join(" ").toLowerCase()),
        opp:OPP.map(o=>[o.name,o.content,o.contactPerson,o.decisionMaker].join(" ").toLowerCase()),
        /* v4.56：联系人 / 跟进 haystack 也预建缓存，避免每敲一个字都 join 全库 */
        contact:CUSTOMERS.map(c=>(c.contacts||[]).map(ct=>[ct.name,ct.role,contactPhoneText(ct),ct.email,ct.prevCompany,...(ct.companyHistory||[]).map(h=>h.company||"")].join(" ").toLowerCase())),
        follow:CUSTOMERS.map(c=>(c.follow||[]).map(f=>(f.p||"").toLowerCase()))
      };
    }catch(e){ _searchHayCache={cust:[],opp:[],contact:[],follow:[]}; }
  }
  return _searchHayCache;
}
/* 重计算异步化：检索索引在 Worker 里预热，失败/不支持时仍由 searchHaystacks() 主线程兜底 */
function perfWarmSearchIndex(){
  if(!window.__perfWorkerRun) return;
  try{
    const payload={
      cust:CUSTOMERS.map(c=>[c.name,fullAddr(c),c.productInfo||"",c.upstream||"",c.downstream||"",c.website||"",c.intro||"",...(c.industries||[]),...(c.types||[])].map(x=>String(x||""))),
      opp:OPP.map(o=>[o.name,o.content,o.contactPerson,o.decisionMaker].map(x=>String(x||""))),
      contact:CUSTOMERS.map(c=>(c.contacts||[]).map(ct=>[ct.name,ct.role,contactPhoneText(ct),ct.email,ct.prevCompany,...(ct.companyHistory||[]).map(h=>h.company||"")].map(x=>String(x||"")))),
      follow:CUSTOMERS.map(c=>(c.follow||[]).map(f=>[f.p||""]))
    };
    window.__perfWorkerRun(function(d){
      return {
        cust:d.cust.map(a=>a.join(" ").toLowerCase()),
        opp:d.opp.map(a=>a.join(" ").toLowerCase()),
        contact:d.contact.map(list=>list.map(a=>a.join(" ").toLowerCase())),
        follow:d.follow.map(list=>list.map(a=>a.join(" ").toLowerCase()))
      };
    },payload,2500).then(h=>{ if(h&&h.cust&&h.opp) _searchHayCache=h; }).catch(()=>{});
  }catch(e){}
}
function renderHomeResult(){
  const q=homeQuery.trim().toLowerCase();
  const searching=!!q;
  $("#homeOverview").style.display=searching?"none":"block";
  if(!searching){ $("#homeResult").innerHTML=""; return; }
  const custHits=[], contactHits=[], oppHits=[], followHits=[];
  const hay=searchHaystacks();
  CUSTOMERS.forEach((c,ci)=>{
    if(hay.cust[ci] && hay.cust[ci].includes(q)) custHits.push(c);
    (c.contacts||[]).forEach((ct,i)=>{
      const ch=hay.contact && hay.contact[ci] ? hay.contact[ci][i] : [ct.name,ct.role,contactPhoneText(ct),ct.email,ct.prevCompany].join(" ").toLowerCase();
      if(ch && ch.includes(q)) contactHits.push({cust:c, idx:i, ct});
    });
    (c.follow||[]).forEach((f,fi)=>{
      const fh=hay.follow && hay.follow[ci] ? hay.follow[ci][fi] : (f.p||"").toLowerCase();
      if(fh.includes(q)) followHits.push({cust:c, f});
    });
  });
  OPP.forEach((o,oi)=>{ if(hay.opp[oi] && hay.opp[oi].includes(q)) oppHits.push(o); });
  const R=100;
  const custView=custHits.slice(0,R), contactView=contactHits.slice(0,R), oppView=oppHits.slice(0,R), followView=followHits.slice(0,R);
  const sec=(title,list,total,html)=>list.length?`<div class="sec-title">${title}（${total}${total>R?`，显示前${R}`:""}）</div>${html}`:"";
  let out="";
  out+=sec("客户",custView,custHits.length,custView.map(c=>`
    <div class="cust" data-id="${c.id}">
    <div class="cust-body">
        <div class="top"><div class="nm">${escHtml(c.name)}</div><span class="badge b-${escAttr(c.value)}">${escHtml(c.value)} 级</span></div>
        <div class="meta">${escHtml(fullAddr(c)||"—")}</div>
      </div>
    </div>`).join(""));
  out+=sec("联系人",contactView,contactHits.length,contactView.map(x=>`
    <div class="cust" data-c="${x.cust.id}" data-i="${x.idx}">
    <div class="cust-body">
        <div class="top"><div class="nm">${escHtml(x.ct.name)}</div><div class="meta">${escHtml(x.ct.role||"—")} · ${escHtml(x.cust.name)}</div></div>
      </div>
    </div>`).join(""));
  out+=sec("商机",oppView,oppHits.length,oppView.map(o=>`
    <div class="cust" data-opp="${o.id}">
    <div class="cust-body">
        <div class="top"><div class="nm">${escHtml(o.name)}</div><div class="meta">${escHtml(custName(o.custId))}</div></div>
      </div>
    </div>`).join(""));
  out+=sec("跟进记录",followView,followHits.length,followView.map(x=>`
    <div class="cust" data-c="${x.cust.id}">
    <div class="cust-body">
        <div class="top"><div class="nm">${escHtml(x.cust.name)}</div><div class="meta">${escHtml((x.f.p||"").slice(0,22))}</div></div>
      </div>
    </div>`).join(""));
  $("#homeResult").innerHTML = out||`<div class="card" style="color:var(--sub);text-align:center;padding:24px 12px">未检索到匹配内容</div>`;
}

/* ===== 渲染：客户列表（按所属行业筛选，分页懒加载） ===== */
let filterIndustry = "全部";
let custQuery = "";
const CUST_PAGE=30;
/* v4.45：客户列表最多渲染 300 张卡片，避免长时间下滑导致 DOM 节点无限堆积、越滑越卡 */
const CUST_MAX=300;
let custVisible=CUST_PAGE;
let custFiltered=[];
let _industryCache=null, _typeCache=null;
function invalidateTagCache(){ _industryCache=null; _typeCache=null; }
function allIndustries(){ if(_industryCache) return _industryCache; const s=new Set(); CUSTOMERS.forEach(c=>(c.industries||[]).forEach(i=>s.add(i))); _industryCache=[...s]; return _industryCache; }
function allTypes(){ if(_typeCache) return _typeCache; const s=new Set(); CUSTOMERS.forEach(c=>(c.types||[]).forEach(i=>s.add(i))); _typeCache=[...s]; return _typeCache; }
function renderChips(){ /* 分类标签条已移除，保留空函数以兼容既有调用 */ }
/* 客户搜索用的设备文本：现有生产设备 / 现有检测设备的已选标签、显示标签、品牌型号数量一并纳入 */
function custEquipText(c){
  const out=[];
  ["prodEquip","inspectEquip"].forEach(k=>{
    const eq=c&&c[k]; if(!eq||typeof eq!=="object") return;
    ["tags","shownTags"].forEach(f=>{ if(Array.isArray(eq[f])) out.push(eq[f].join(" ")); });
    if(eq.info&&typeof eq.info==="object"&&!Array.isArray(eq.info)){
      Object.keys(eq.info).forEach(tag=>{
        out.push(tag);
        const list=Array.isArray(eq.info[tag])?eq.info[tag]:[eq.info[tag]];
        list.forEach(x=>{ if(x&&typeof x==="object") out.push(x.brand||"",x.model||"",x.qty||""); });
      });
    }
    if(typeof eq.text==="string") out.push(eq.text);
  });
  return out.filter(Boolean).join(" ");
}
function custMatch(c,q){
  if(filterIndustry!=="全部" && !(c.industries||[]).includes(filterIndustry)) return false;
  if(!q) return true;
  const ct=(c.contacts||[]).map(x=>x.name||"").join(" ");
  const hay=[c.name,fullAddr(c),c.upstream,c.downstream,c.productInfo,ct,(c.types||[]).join(" "),(c.industries||[]).join(" "),custEquipText(c)].join(" ").toLowerCase();
  return hay.includes(q);
}
/* v4.90：客户卡片的上次/下次拜访汇总按对象缓存一次，列表重绘不再反复排序 follow；
   缓存由 invalidateCaches() 在数据变更后统一清空，避免读到旧值。 */
function custVisitSummary(c){
  if(!_custSummaryCache) _custSummaryCache=new WeakMap();
  let s=_custSummaryCache.get(c);
  if(!s){
    const fl=c.follow||[];
    let last="", next="";
    for(let i=0;i<fl.length;i++){
      const t=String(fl[i].time||"").slice(0,10);
      if(t>last) last=t;
      const n=String(fl[i].next||"").slice(0,10);
      if(n && n>next) next=n;
    }
    s={lfDate:last, nextDate:next};
    _custSummaryCache.set(c,s);
  }
  return s;
}
function custCardHtml(c){
  const sum=custVisitSummary(c);
  const lfDate=sum.lfDate, nextDate=sum.nextDate;
  const region=addrParts(c).region||fullAddr(c)||"—";
  return `<div class="cust" data-id="${c.id}">
    <div class="cust-body">
      <div class="top"><div class="nm">${escHtml(c.name)}</div><span class="badge b-${escAttr(c.value)}">${escHtml(c.value)} 级</span></div>
      <div class="meta cust-addr-row"><span>${escHtml(region)}</span><span class="cust-last">上次拜访：${lfDate||"暂无"}</span></div>
      ${nextDate?`<div class="meta">下次拜访：${nextDate}</div>`:""}
    </div>
  </div>`;
}
/* v4.54 需求2：客户页默认在一个方框里只显示 6 个客户；
   点右上角「进入」后切换到完整名单（继续沿用分页懒加载）。 */
const CUST_PREVIEW=6;
let custAllMode=false;
function renderCust(append, keepPaging){
  const q=custQuery.trim().toLowerCase();
  if(!append){
    custFiltered=CUSTOMERS.filter(c=>custMatch(c,q));
    /* v4.55：数据变更刷新时保留已加载分页；搜索词变化/进入页面时才重置 */
    if(!keepPaging) custVisible=CUST_PAGE;
  }
  const enterEl=$("#custEnter"); if(enterEl) enterEl.textContent=custAllMode?"收起":"进入";
  const limit=custAllMode?custVisible:CUST_PREVIEW;
  const view=custFiltered.slice(0,limit);
  const html=view.map(custCardHtml).join("");
  const more=custAllMode && custVisible<custFiltered.length && custVisible<CUST_MAX;
  let moreTip="";
  if(!custAllMode && custFiltered.length>CUST_PREVIEW){
    moreTip=`<div class="load-more" id="custEnterMore" style="text-align:center;color:var(--brand-2);padding:12px;font-size:13px">进入查看全部 ${custFiltered.length} 个客户 ›</div>`;
  }else if(more){
    moreTip=`<div class="load-more" id="custMore" style="text-align:center;color:var(--sub);padding:12px;font-size:13px">上拉加载更多（${custFiltered.length} 条）</div>`;
  }else if(custAllMode && custVisible<custFiltered.length){
    moreTip=`<div class="load-more" style="text-align:center;color:var(--sub);padding:12px;font-size:13px">已显示前 ${CUST_MAX} 条，请用搜索框缩小范围（共 ${custFiltered.length} 条）</div>`;
  }
  if(append){
    const old=$("#custMore"); if(old) old.remove();
    $("#custList").insertAdjacentHTML("beforeend", html+moreTip);
    _lastCustListHtml=null;   /* v5.10：追加后缓存失效，下次整段重绘 */
  }else{
    const finalHtml=html ? html+moreTip : `<div class="tl-item"><div class="tl-body"><div class="p" style="color:var(--sub)">暂无匹配客户</div></div></div>`;
    if(_lastCustListHtml!==finalHtml){
      $("#custList").innerHTML=finalHtml; _lastCustListHtml=finalHtml;
    }
  }
  const em=$("#custEnterMore"); if(em) em.onclick=()=>setCustAllMode(true);
}
function setCustAllMode(on){ custAllMode=!!on; custVisible=CUST_PAGE; renderCust(); }
function loadMoreCust(){
  if(custAllMode && custVisible<custFiltered.length && custVisible<CUST_MAX){ custVisible=Math.min(custVisible+CUST_PAGE,CUST_MAX); renderCust(true); }
}

/* ===== 渲染：客户详情 ===== */
function tagRow(arr){ return (arr&&arr.length)?`<div class="tag-row">${arr.map(x=>`<span class="mtag">${escHtml(x)}</span>`).join("")}</div>`:'<span style="color:var(--sub)">—</span>'; }
function phIcon(){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/></svg>`; }
function imgCell(media, idx){
  const thumb=imgThumb(media);
  /* v4.55：loading=lazy 让 WebView 延后解码视口外图片，图库多时不再一次性解码全部 base64 */
  if(thumb) return `<div class="gph" data-idx="${idx}"><img class="gph-img" src="${escAttr(thumb)}" alt="" loading="lazy" decoding="async" fetchpriority="low" referrerpolicy="no-referrer"><div class="gph-del" data-del="${idx}">×</div></div>`;
  return `<div class="gph">${phIcon()}图片</div>`;
}
/* 产品图片必须有随数据保存的完整副本：删除手机/电脑原图后仍能放大查看。
   只内嵌产品栏图片，且标记 keepInline，避免通用存储瘦身把大图外置掉。 */
async function embeddedProductImage(m){
  if(!m) return null;
  const n=normImg(m); if(!n) return null;
  if(n.kind==="data" && n.data && m.keepInline) return m;
  let full="";
  try{ full=await imgFull(n); }catch(e){}
  if(!full) return null;
  return {kind:"data", data:full, thumb:n.thumb||full, keepInline:true};
}
async function embedProductImages(list){
  const out=[];
  for(const m of (Array.isArray(list)?list:[])){
    try{ const e=await embeddedProductImage(m); out.push(e||m); }catch(e){ out.push(m); }
  }
  return out;
}
function renderProdGallery(c){
  const host=$("#prodGallery"); if(!host||!c) return;
  const addCell=`<div class="gph">${phIcon()}+ 添加</div>`;
  host.innerHTML=c.products.map((p,i)=>imgCell(p,i)).join("")+addCell;
  const addProdImg=$("#prodGallery .gph:last-child");
  if(addProdImg) addProdImg.onclick=()=>pickImage(async list=>{
    const imgs=await embedProductImages(pickedList(list));
    if(!imgs.length){ toast("图片读取失败，请重试"); return; }
    imgs.forEach(d=>activeCust.products.push(d));
    persist(); renderProdGallery(activeCust); toast("图片已保存到客户资料，可离线放大查看");
  });
  bindGallery("#prodGallery",c.products);
}
async function migrateProductImages(c){
  if(!c||!Array.isArray(c.products)||!c.products.length) return;
  const embedded=await embedProductImages(c.products);
  let changed=false;
  embedded.forEach((p,i)=>{ if(p!==c.products[i]) changed=true; });
  if(!changed) return;
  c.products=embedded; persist();
  if(activeCust===c && curView==="cust-detail") renderProdGallery(c);
}
/* 图片画廊：点任一张进入，可左右滑动 / 键盘左右键 / 点箭头切换 */
let pvList=[], pvIdx=0, pvUrl="";
let _pvToken=0;
async function renderPv(){
  const box=$("#imgPreview");
  const cnt=box.querySelector(".pv-count");
  const myIdx=pvIdx, token=++_pvToken;   /* 请求令牌：快速切换时只认最后一次 */
  if(cnt) cnt.textContent = pvList.length>1 ? (pvIdx+1)+" / "+pvList.length : "";
  try{
    const url=await imgFull(pvList[myIdx]);
    if(token!==_pvToken) return;          /* 已有更新的切换请求，丢弃本次旧结果 */
    if(!url){
      try{
        const it=pvList[myIdx]||{};
        const ref=typeof it==="string"?"(直接地址)":(it.ref||"(无引用)");
        const dir=(typeof it==="object"&&it.dir)||"Documents";
        const last=window.__mediaLast?("getUri/读取："+String(window.__mediaLast.err||window.__mediaLast.url||"")):"本机存储不可用";
        openConfirm("图片无法打开", "引用："+ref+"\n目录："+dir+"\n"+last+"\n请把这行内容发给我，用于定位。", "知道了");
      }catch(e){ toast("图片无法打开"); }
      return;
    }
    pvUrl=url;
    const imgEl=$("#imgPreviewImg");
    imgEl.src=url;
    try{ if(window.__resetImgZoom) window.__resetImgZoom(); }catch(e){}
  }catch(e){ if(token===_pvToken) toast("图片打开失败"); }
}
function pvGo(step){
  if(pvList.length<2) return;
  pvIdx=(pvIdx+step+pvList.length)%pvList.length;
  renderPv();
}
async function openImgPreview(arr, idx){
  if(!Array.isArray(arr) || !arr.length){ toast("图片不存在"); return; }
  pvList=arr; pvIdx=Math.max(0,Math.min(idx|0,arr.length-1));
  const box=$("#imgPreview");
  if(!box.querySelector(".pv-prev")){
    box.insertAdjacentHTML("afterbegin",
      '<div class="pv-nav pv-prev" id="pvPrev">‹</div>'+
      '<div class="pv-nav pv-next" id="pvNext">›</div>'+
      '<div class="pv-count"></div>');
    $("#pvPrev").onclick=e=>{ e.stopPropagation(); pvGo(-1); };
    $("#pvNext").onclick=e=>{ e.stopPropagation(); pvGo(1); };
    let tsX=null, tsY=null;
    box.addEventListener("touchstart",e=>{ const t=e.changedTouches[0]; tsX=t.clientX; tsY=t.clientY; },{passive:true});
    box.addEventListener("touchend",e=>{
      if(tsX==null) return;
      const t=e.changedTouches[0], dx=t.clientX-tsX, dy=t.clientY-tsY;
      tsX=null; tsY=null;
      if(Math.abs(dx)>40 && Math.abs(dx)>Math.abs(dy)*1.2) pvGo(dx<0?1:-1);
    },{passive:true});
  }
  const multi=pvList.length>1;
  box.querySelector(".pv-prev").style.display=multi?"block":"none";
  box.querySelector(".pv-next").style.display=multi?"block":"none";
  box.querySelector(".pv-count").style.display=multi?"block":"none";
  box.classList.add("show");
  await renderPv();
}
function closeImgPreview(){ $("#imgPreview").classList.remove("show"); }
function bindGallery(sel, arr){
  $$(sel+" .gph[data-idx]").forEach(el=>{
    el.onclick=()=>openImgPreview(arr, +el.dataset.idx);
    const del=el.querySelector(".gph-del");
    if(del) del.onclick=(e)=>{
      e.stopPropagation();
      openConfirm("删除图片","确定删除该图片吗？","删除",()=>{ arr.splice(+el.dataset.idx,1); persist(); openDetail(activeCust.id); });
    };
  });
}
function openDetail(id){
  activeCust = CUSTOMERS.find(c=>c.id===id);
  if(!activeCust){ toast("客户不存在或已被删除"); go("cust"); return; }
  activeCust.contacts=activeCust.contacts||[];
  activeCust.needList=activeCust.needList||[];
  dtab="follow";
  const c=activeCust;
  const ct=c.contacts[0]||{};
  $("#dName").textContent = c.name;
  $("#dMeta").textContent = `${ct.name||"暂无联系人"} ${ct.role||""}`;
  const kvItem=(k,v,full)=>`<div class="item${full?' full':''}"><div class="k">${k}</div><div class="v">${v}</div></div>`;
  const _ws=String(c.website||""); const _safeWs=/^[a-z0-9.-]+(?:\/[^\s"']*)?$/i.test(_ws);
  const website = _ws? (_safeWs?`<a class="link" href="https://${escHtml(_ws)}" target="_blank" rel="noopener noreferrer">${escHtml(_ws)}</a>`:escHtml(_ws)) : '<span style="color:var(--sub)">—</span>';
  const myOpps=OPP.filter(o=>o.custId===c.id && !oppEndResult(o) && !o.needHidden);
  const needItems=[];
  c.needList.forEach((n,idx)=>needItems.push({time:n.time||n.createdAt||"", text:n.text||n.intro||"", oppId:null, needIdx:idx}));
  myOpps.forEach(o=>needItems.push({time:o.createdAt||"", text:o.name, oppId:o.id, ptime:fmtProjTime(o.projTime)}));
  needItems.sort((a,b)=>String(b.time).localeCompare(String(a.time)));
  const _briefTime=t=>{ const m=String(t||"").match(/(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/); return m?(m[1].slice(2)+"年"+m[2]+"-"+m[3]+(m[4]?" "+m[4]:"")):String(t||"—"); };
  const needInner = needItems.length? needItems.map(it=>
    `<div class="need-item ${it.oppId?"need-opp":"need-rec"}" ${it.oppId?`data-opp="${it.oppId}"`:`data-need-idx="${it.needIdx}"`}><div class="need-main"><div class="need-text"><span class="nt-name">${escHtml(it.text)}</span><span class="nt-time">编写于 ${escHtml(_briefTime(it.time))}</span></div></div></div>`
  ).join("") : '<div class="need-empty">暂无需求记录</div>';
  const needHtml = `<div class="need-box">${needInner}</div>`;
  $("#dKv").innerHTML =
    kvItem("客户类型", tagRow(c.types)) +
    kvItem("所属行业", tagRow(c.industries)) +
    kvItem("客户价值", `<span class="badge b-${escAttr(c.value)}">${escHtml(c.value)} 级</span>`) +
    kvItem("地区", escHtml(addrParts(c).region||"—")) +
    kvItem("详细地址", escHtml(addrParts(c).detail||"—")) +
    kvItem("上游企业", escHtml(c.upstream||"—")) +
    kvItem("下游供应商", escHtml(c.downstream||"—")) +
    kvItem("公司网址", website) +
    kvItem("客户常规付款方式", '<div id="custPayBox" class="cust-pay-box"></div>', true) +
    kvItem("需求设备", needHtml, true) +
    kvItem("产品信息", `<div class="intro-text">${escHtml(c.productInfo||"—")}</div>`, true) +
    kvItem("公司介绍", `<div class="intro-text">${escHtml(c.intro||"—")}</div>`, true);
  $("#contactList").innerHTML = c.contacts.length? c.contacts.map((r,i)=>`
    <div class="c-row" data-idx="${i}">
      <div class="c-row-main c-line">
        <span class="cl-name">${escHtml(r.name)}</span>
        <span class="cl-role">${escHtml(r.role||"—")}</span>
        <span class="cl-phone" title="${escAttr(contactPhoneText(r))}">${escHtml(contactPhoneText(r)||"—")}</span>
      </div>
    </div>`).join("")
    : `<div class="p" style="color:var(--sub)">暂无联系人，点击右上角添加</div>`;
  $$("#contactList .c-row").forEach(el=>el.onclick=()=>openContact(+el.dataset.idx));
  function fillTextEl(el, val, ph){ el.textContent = val ? val : ph; el.classList.toggle("placeholder", !val); }
  let tePending=null;
  function editSectionText(title, cur, apply){
    $("#teTitle").textContent=title;
    $("#teInput").value=cur||"";
    tePending=apply;
    $("#textEditModal").classList.add("show");
    try{ autoGrow($("#teInput")); }catch(e){}
    setTimeout(()=>$("#teInput").focus(), 120);
  }
  click("teCancel",()=>{ $("#textEditModal").classList.remove("show"); tePending=null; });
  click("teSave",()=>{
    if(tePending) tePending($("#teInput").value.trim());
    $("#textEditModal").classList.remove("show");
    tePending=null;
    persist(); openDetail(activeCust.id);
  });
  fillTextEl($("#prodText"), cleanDispText(c.productText), "点击补充产品文字说明（不便拍照时填写）");
  renderProdGallery(c);
  /* 旧记录里只存文件引用的产品图，后台补一份内嵌副本；不阻塞当前页面渲染 */
  migrateProductImages(c);
  /* v4.71：设备栏只展示「编辑资料」里选中的标签，每行填品牌/型号/数量；
     旧备份的 text/imgs 仍保留在数据里（不丢数据），只是详情页不再展示文字与图片入口。 */
  renderEquipInfoRows("prod");
  renderEquipInfoRows("inspect");
  $("#prodText").onclick=()=>editSectionText("填写产品文字说明", activeCust.productText, v=>{activeCust.productText=v;});
  $("#addContactBtn").onclick=()=>openContactModal();
  /* 需求设备里的项目：点击小方框进入详情，并记录进入前的页面 */
  $$("#dKv .need-opp").forEach(el=>el.onclick=()=>{ oppDetailFrom=curView||"detail"; openOppDetail(+el.dataset.opp); });
  $$("#dKv .need-rec").forEach(el=>el.onclick=()=>{ needDetailFrom=curView||"detail"; openNeedDetail(+el.dataset.needIdx); });
  $("#view-detail").querySelectorAll("[data-toast]").forEach(el=>el.onclick=()=>toast(el.dataset.toast));
  $$(".tabt").forEach(t=>t.classList.toggle("on",t.dataset.dtab==="follow"));
  renderDetailBody();
  try{ window.__f512RenderPay&&window.__f512RenderPay(); }catch(e){}
  go("detail");
}
/* ===== 渲染：需求项目详情（小方框点击进入） ===== */
function openNeedDetail(idx){
  if(!activeCust){ toast("客户数据不存在"); go(needDetailFrom||"detail"); return; }
  const list=activeCust.needList||[];
  const n=list[idx];
  if(!n){ toast("该需求记录已被删除"); go(needDetailFrom||"detail"); return; }
  needDetailIdx=idx;
  const kvItem=(k,v,full)=>`<div class="item${full?' full':''}"><div class="k">${k}</div><div class="v">${v}</div></div>`;
  $("#ndTitle").textContent = "需求详情";
  $("#ndMeta").textContent = activeCust.name + (n.time?(" · "+n.time):"");
  $("#ndKv").innerHTML =
    kvItem("所属客户", escHtml(activeCust.name)) +
    kvItem("需求内容", `<div class="intro-text">${escHtml(n.text||n.intro||"—")}</div>`, true) +
    kvItem("填写时间", n.time||n.createdAt||"—") +
    kvItem("需求类型", "客户需求记录");
  const intro=$("#ndIntro");
  if(intro) intro.textContent = n.intro || n.note || "暂无补充说明";
  go("need-detail");
}
/* ===== 渲染：联系人详情 ===== */
function openContact(idx){
  activeContactIdx = idx;
  const r = activeCust.contacts[idx];
  $("#ctName").textContent = r.name;
  $("#ctRole").textContent = `${r.role||"—"} · ${activeCust.name}`;
  const kvItem=(k,v,full)=>`<div class="item${full?' full':''}"><div class="k">${k}</div><div class="v">${v}</div></div>`;
  /* v3.85：「之前所在公司」改为名片照片下方独立只读方框。
     每次联系人转移由 execTransfer 自动追加一条：公司名在左、转移年月在右；
     按年月倒序（最新在最上）；内容不可编辑，也不由表单写入。 */
  const hist=(r.companyHistory&&r.companyHistory.length)
    ? [...r.companyHistory].sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")))
    : [];
  const legacy=(!hist.length && r.prevCompany && r.prevCompany!=="—") ? [{company:r.prevCompany, at:""}] : [];
  const coRows=hist.length?hist:legacy;
  const coBox=$("#ctPrevCo");
  if(coBox){
    coBox.innerHTML = coRows.length
      ? coRows.map(h=>`<div class="prev-co-row"><span class="prev-co-name">${escHtml(h.company||"—")}</span><span class="prev-co-date">${String(h.at||"").slice(0,7)||"—"}</span></div>`).join("")
      : `<div class="prev-co-empty">暂无转移记录</div>`;
  }
  $("#ctKv").innerHTML =
    kvItem("职务", escHtml(r.role||"—")) +
    kvItem("电话号码", escHtml(contactPhoneText(r)||"—")) +
    kvItem("邮箱", escHtml(r.email||"—")) +
    kvItem("重要性", escHtml(r.importance||"—")) +
    kvItem("在职状态", escHtml((r.status||[]).join("、")||"—")) +
    kvItem("人物性格", tagRow(r.personality)) +
    kvItem("和我的关系", tagRow(r.relation), true);
  const cardHtml=(v)=>{ const t=imgThumb(v); return t?`<img class="ph-img" src="${escAttr(t)}">`:phIcon()+"名片"; };
  const phBlock=(id,val,label,field)=>{
    const t=imgThumb(val);
    return `<div class="ph" id="${id}">${cardHtml(val)}${label}${t?`<div class="ph-del" data-field="${field}">清除</div>`:""}</div>`;
  };
  $("#ctCards").innerHTML = phBlock("ctCardFront",r.cardFront,"正面","cardFront")+phBlock("ctCardBack",r.cardBack,"背面","cardBack");
  $("#ctCardFront").onclick=()=>pickImage(list=>{ const d=pickedList(list)[0]; if(d){ activeCust.contacts[activeContactIdx].cardFront=d; persist(); openContact(activeContactIdx); } });
  $("#ctCardBack").onclick=()=>pickImage(list=>{ const d=pickedList(list)[0]; if(d){ activeCust.contacts[activeContactIdx].cardBack=d; persist(); openContact(activeContactIdx); } });
  $$("#ctCards .ph-del").forEach(b=>b.onclick=(e)=>{
    e.stopPropagation();
    activeCust.contacts[activeContactIdx][b.dataset.field]=""; persist(); openContact(activeContactIdx);
  });
  $("#ctEditBtn").onclick=()=>openContactModal(activeContactIdx);
  $("#view-contact").querySelectorAll("[data-toast]").forEach(el=>el.onclick=()=>toast(el.dataset.toast));
  go("contact");
}

/* ===== 通用二次确认对话框 ===== */
let cfPending=null;
function openConfirm(title, msg, okText, onOk){
  $("#cfTitle").textContent=title||"确认操作";
  $("#cfMsg").textContent=msg||"";
  $("#cfOk").textContent=okText||"确认";
  cfPending=onOk;
  $("#confirmModal").classList.add("show");
}
function closeConfirm(){ $("#confirmModal").classList.remove("show"); cfPending=null; }

/* ===== 附件操作弹层：点击附件整行后弹出「打开 / 转发 / 下载 / 删除」 =====
   onDel 由调用方传入（内含各自的删除+持久化+重渲染逻辑），保证原删除行为不变。 */
let faFile=null, faOnDel=null;
function openFileActions(f, onDel){
  faFile=f || null;
  faOnDel=typeof onDel==="function"?onDel:null;
  $("#faName").textContent=(f&&f.name)||"未命名文件";
  $("#fileActionModal").classList.add("show");
}
function closeFileActions(){ $("#fileActionModal").classList.remove("show"); faFile=null; faOnDel=null; }

/* ===== 通用输入对话框（替代原生 prompt，安卓 WebView 不支持原生 prompt） ===== */
let ppPending=null;
function openPrompt(title, label, placeholder, okText, onOk, defaultVal){
  $("#ppTitle").textContent=title||"请输入";
  $("#ppLabel").textContent=label||"";
  $("#ppInput").value=(defaultVal==null?"":String(defaultVal));
  $("#ppInput").placeholder=placeholder||"";
  $("#ppOk").textContent=okText||"确定";
  ppPending=onOk;
  $("#promptModal").classList.add("show");
  setTimeout(()=>{ try{ $("#ppInput").focus(); }catch(e){} },30);
}
function closePrompt(){ $("#promptModal").classList.remove("show"); ppPending=null; }

/* ===== 联系人转移 ===== */
function openTransfer(idx){
  activeContactIdx = idx;
  $("#transferSearch").value="";
  renderTransferTargets("");
  $("#transferModal").classList.add("show");
}
function renderTransferTargets(kw){
  const others = CUSTOMERS.filter(x=>x.id!==activeCust.id);
  const k=(kw||"").trim().toLowerCase();
  const list = others.filter(x=>{
    if(!k) return true;
    const hay=[x.name,fullAddr(x),...x.contacts.map(c=>c.name||""),...x.contacts.map(c=>c.role||"")].join(" ").toLowerCase();
    return hay.includes(k);
  });
  $("#transferTargets").innerHTML = list.length? list.map(x=>`
    <div class="modal-item" data-id="${x.id}">${x.name}<div class="d" style="font-size:12px;color:var(--sub);margin-top:3px">${fullAddr(x)}</div></div>`).join("")
    : `<div class="modal-item" style="color:var(--sub);cursor:default">未找到匹配客户</div>`;
  $$("#transferTargets .modal-item[data-id]").forEach(el=>el.onclick=()=>doTransfer(+el.dataset.id));
}
function askDeleteContact(idx){
  const r=activeCust.contacts[idx];
  if(!r){ toast("联系人不存在或已被删除"); return; }
  openConfirm("删除联系人", `确定删除联系人「${r.name}」吗？此操作不可恢复。`, "删除", ()=>{
    activeCust.contacts.splice(idx,1);
    activeCust.updatedAt=nowStr();
    persist();
    toast("已删除联系人");
    openDetail(activeCust.id);
  });
}
function doTransfer(targetId){
  const target=CUSTOMERS.find(x=>x.id===targetId);
  if(!target){ toast("目标客户不存在"); return; }
  const r=activeCust.contacts[activeContactIdx];
  if(!r){ toast("联系人不存在或已被删除"); return; }
  openConfirm("确认转移", `确定将「${r.name}」转移到「${target.name}」吗？`, "确认转移", ()=>execTransfer(target, r));
}
function execTransfer(target, r){
  const prevCust=activeCust.name;
  activeCust.contacts.splice(activeContactIdx,1);
  r.companyHistory=r.companyHistory||[];
  /* v3.85：每次转移都追加一条（转移几次就显示几条），不再按公司名去重 */
  r.companyHistory.push({company:prevCust, at:nowStr()});
  r.prevCompany=prevCust;
  target.contacts.push(r);
  activeCust.updatedAt=nowStr(); target.updatedAt=nowStr();
  persist();
  $("#transferModal").classList.remove("show");
  toast(`已将 ${r.name} 转移到 ${target.name}`);
  openDetail(activeCust.id);
}

/* v3.86 模板库渲染：复用合同的 fileListHtml / bindFileRows，增删改后重渲染本视图 */
function renderTemplate(){
  const box=$("#templateBody");
  if(!box) return;
  box.innerHTML=fileListHtml(TEMPLATE_FILES,"暂无模板，可上传模板附件","模板",null,true);
  bindFileRows(box,TEMPLATE_FILES,renderTemplate);
  const c=$("#templateCount"); if(c) c.textContent=TEMPLATE_FILES.length+" 个附件";
}
/* v3.88 发票库：与「模板」同款附件样式；每张发票自动生成并显示「上传时间」，
   另提供「一键清空」全部附件（二次确认；splice 保持数组引用，避免同步对象失配）。 */
function renderInvoice(){
  /* 每张发票都保证有上传时间：优先上传时写入的 date，缺则以当前时间补齐 */
  INVOICE_FILES.forEach(f=>{ if(f && !f.date) f.date=nowStr(); if(f) f.uploadTime=f.date; });
  const box=$("#invoiceBody");
  if(!box) return;
  box.innerHTML=fileListHtml(INVOICE_FILES,"暂无发票，可上传发票附件","发票","上传时间",true);
  bindFileRows(box,INVOICE_FILES,renderInvoice);
  const c=$("#invoiceCount"); if(c) c.textContent=INVOICE_FILES.length+" 张发票";
  const ec=$("#invoiceEntryCount"); if(ec) ec.textContent=INVOICE_FILES.length+" 张发票";
  const clr=$("#invoiceClear");
  if(clr){
    clr.style.display=INVOICE_FILES.length?"":"none";
    clr.onclick=()=>{
      if(!INVOICE_FILES.length){ toast("暂无发票可清空"); return; }
      openConfirm("清空发票", `确定清空全部 ${INVOICE_FILES.length} 张发票吗？此操作不可恢复。`, "清空全部", ()=>{
        INVOICE_FILES.splice(0, INVOICE_FILES.length);
        persist(); renderInvoice(); toast("发票已全部清空");
      });
    };
  }
}
/* v5.05：从客户详情进入该客户指定年份的全部拜访记录 */
function openCustFollowYear(custId, year){
  const c=CUSTOMERS.find(x=>x.id===custId); if(!c){ toast("客户不存在或已被删除"); return; }
  arch={mode:"custYear",custId:custId,year:String(year)};
  const title=$("#archiveTitle"); if(title) title.textContent=c.name+" · "+year+"年拜访记录";
  go("archive"); renderArchive();
}
function renderDetailBody(){
  const box=$("#dBody"); if(!box) return;
  if(dtab==="follow"){
    /* v5.05：拜访记录方框——本年最多 10 条，整行可点（不再显示「查看详情」）；往年按年份由近及远放在框内底部 */
    const cy=curYear();
    const pairs=(activeCust.follow||[]).map((f,idx)=>({f,idx})).filter(x=>!!x.f)
      .sort((a,b)=>String(b.f.time||"").localeCompare(String(a.f.time||"")));
    const yearOf=x=>String(x.f.time||"").slice(0,4);
    const thisYear=pairs.filter(x=>yearOf(x)===cy);
    const years=Array.from(new Set(pairs.map(yearOf))).filter(y=>y&&y!==cy).sort((a,b)=>b.localeCompare(a));
    const rows=thisYear.slice(0,10).map(x=>{
      const who=personStr(x.f.person)||"—";
      return `<div class="tl-item visit-brief visit-row" data-vi="${x.idx}"><div class="tl-body"><div class="p">拜访对象：${escHtml(who)} <span class="visit-brief-time">· 拜访时间：${escHtml(x.f.time||"—")}</span></div></div></div>`;
    }).join("") || `<div class="tl-item"><div class="tl-body"><div class="p" style="color:var(--sub)">本年暂无拜访记录，点击上方按钮添加</div></div></div>`;
    const yearBoxes=years.map(y=>{
      const cnt=pairs.filter(x=>yearOf(x)===y).length;
      return `<div class="visit-year-cell" data-vy="${y}"><span>${escHtml(y)}年 · 共 ${cnt} 条</span><span class="arch-link">进入</span></div>`;
    }).join("");
    box.innerHTML = `<div class="file-add" id="detailAddFollow">+ 新增跟进 / 拜访记录</div>`
      + `<div class="visit-head"><span>拜访信息<span class="visit-head-cnt">本年 ${thisYear.length} 条${thisYear.length>10?' · 显示 10 条':''}</span></span><span class="arch-link" id="detailVisitAll">进入</span></div>`
      + `<div class="visit-box">${rows}<div class="visit-year-list">${yearBoxes}</div></div>`;
    $("#detailAddFollow").onclick=()=>openFollowModal(activeCust.id);
    box.querySelectorAll(".visit-row").forEach(el=>el.onclick=()=>{
      const idx=Number(el.dataset.vi);
      if(isNaN(idx)) return;
      followDetailFrom="detail";
      openFollowView(activeCust.id,idx);
    });
    const allLink=$("#detailVisitAll");
    if(allLink) allLink.onclick=()=>openCustFollowYear(activeCust.id,cy);
    box.querySelectorAll(".visit-year-cell").forEach(el=>el.onclick=()=>openCustFollowYear(activeCust.id,el.dataset.vy));
  } else if(dtab==="quote"){
    box.innerHTML = fileListHtml(activeCust.quoteFiles, "暂无报价单，可上传 WPS 报价单", "报价单", null, true);
    bindFileRows(box, activeCust.quoteFiles);
  } else if(dtab==="contract"){
    box.innerHTML = fileListHtml(activeCust.contractFiles, "暂无合同，可上传 WPS 合同文件", "合同", null, true);
    bindFileRows(box, activeCust.contractFiles);
  } else {
    box.innerHTML = fileListHtml(activeCust.planFiles, "暂无方案附件，可上传 WPS 方案文件", "方案", null, true);
    bindFileRows(box, activeCust.planFiles);
  }
}
function sortedFiles(files){ return [...(files||[])].sort((a,b)=>String((b&&b.date)||"").localeCompare(String((a&&a.date)||""))); }
/* v4.30：附件列表按 50 条分页。文件越积越多时，只渲染前 50 行，
   剩下的点「显示更多」再展开，避免一次塞进几百上千个 DOM 节点把手机拖卡。 */
const FILE_PAGE=50;
const _fileLimits=new WeakMap();
function filePageLimit(files){ return _fileLimits.get(files)||FILE_PAGE; }
function fileMoreHtml(files, limit, cls){
  const left=(files&&files.length?files.length:0)-limit;
  if(left<=0) return "";
  return `<div class="file-more ${cls||""}" data-file-more="1">显示更多附件（还有 ${left} 个）</div>`;
}
function fileListHtml(files, emptyText, addLabel, metaLabel, addOnTop){
  const addHtml = `<div class="file-add" id="fileAdd">+ 上传${addLabel}</div>`;
  if(!files || !files.length){
    const emptyHtml = `<div class="tl-item"><div class="tl-body"><div class="p" style="color:var(--sub)">${emptyText}</div></div></div>`;
    return addOnTop ? addHtml + emptyHtml : emptyHtml + addHtml;
  }
  const sorted=sortedFiles(files), limit=filePageLimit(files);
  /* v4.42：附件右侧操作标签全部去掉，改为点击整行弹出「打开/转发/下载/删除」对话框 */
  const rows=sorted.slice(0,limit).map((f,i)=>`
    <div class="file-row" data-i="${i}">
      <div class="file-main">
        <div class="file-name">${escHtml(f.name||"未命名文件")}</div>
        <div class="file-meta">${escHtml(metaLabel||"上传于")} ${escHtml(f.date||"—")}</div>
      </div>
    </div>`).join("");
  return addOnTop ? addHtml + rows + fileMoreHtml(files,limit) : rows + fileMoreHtml(files,limit) + addHtml;
}
function bindFileRows(box, files, after){
  const done=typeof after==="function"?after:renderDetailBody;
  const sorted=sortedFiles(files), limit=filePageLimit(files);
  box.querySelectorAll(".file-row").forEach(row=>{
    const f=sorted[+row.dataset.i];
    if(!f) return;
    row.onclick=()=>openFileActions(f, ()=>{
      const k=files.indexOf(f); if(k>=0) files.splice(k,1); persist(); done(); toast("附件已删除");
    });
  });
  const more=box.querySelector(".file-more");
  if(more) more.onclick=(e)=>{ e.stopPropagation(); _fileLimits.set(files, limit+FILE_PAGE); done(); };
  const add=box.querySelector("#fileAdd");
  if(add) add.onclick=()=>pickFile(list=>{ const a=pickedList(list); a.forEach(fd=>files.push(fd)); if(a.length){ persist(); done(); } });
}

/* ===== 渲染：商机 ===== */
let _custNameCache=null;
/* v5.06：商机地区搜索——项目行显示客户名称，按该客户档案地区匹配；只统计本年度项目 */
let oppAreaQuery="";
function oppCustRegion(id){
  const c=(CUSTOMERS||[]).find(x=>x.id===id);
  return c?(fullAddr(c)||addrParts(c).region||""):"";
}
function oppAreaMatch(o){
  const q=oppAreaQuery.trim().toLowerCase();
  return !q || oppCustRegion(o.custId).toLowerCase().indexOf(q)>=0;
}
function oppThisYear(o){
  const y=String(todayStr()).slice(0,4);
  return String(o.projTime||o.updatedAt||o.createdAt||"").slice(0,4)===y;
}
function custName(id){
  if(!_custNameCache){ try{ _custNameCache=new Map(CUSTOMERS.map(c=>[c.id,c.name])); }catch(e){ _custNameCache=new Map(); } }
  const n=_custNameCache.get(id);
  return n||"—";
}
/* v3.90：新 id 要把「删除墓碑」也算进去，避免删掉最大 id 后新建又复用同一 id */
function nextId(list, tomb){
  let m=0;
  (list||[]).forEach(x=>{ const n=Number(x&&x.id); if(n>m) m=n; });
  Object.keys(tomb||{}).forEach(k=>{ const n=Number(k); if(n>m) m=n; });
  return m+1;
}
function oppRow(o, showTime){
  /* 手动固定过的项目加「手动」角标，让用户一眼看出哪些是自己最终指定的 */
  const pinned=String(o.pinnedBucket||"");
  const tag=(OPP_BUCKETS.indexOf(pinned)>=0 && !oppEndResult(o))?'<span class="pin-tag">手动</span>':'';
  /* v3.87：成功/失败项目栏项目名称同排右侧显示项目时间（严格判 true，避免 map 把 index 传进来误触发） */
  const tm=(showTime===true)?`<span class="opp-row-time">${escHtml(String(o.projTime||"—").slice(0,10))}</span>`:'';
  return `<div class="opp-row" data-opp="${o.id}">
    <div class="opp-row-main"><div class="opp-row-name"><span class="orn">${escHtml(o.name)}${tag}</span>${tm}</div><div class="opp-row-cust">${escHtml(custName(o.custId))}</div></div>
    <div class="opp-row-arrow">›</div>
  </div>`;
}
function probVal(o){ const m=String(o.prob||"").match(/(\d+(?:\.\d+)?)/); return m?parseFloat(m[1])/100:null; }
const OPP_LIMIT=5;
function projYear(o){ return String(o.projTime||"").slice(0,4)||""; }
/* 某年成功项目的「成交金额」合计：唯一数据依据 = 成交金额 amount 字段；
   汇总该年【全部】成功项目（全量 OPP，不受每栏只显 5 项影响）；
   旧备份只有 price 文本时由 oppAmount 兜底解析，无金额按 0 计；
   失败项目、进行中项目一律不计入。 */
function winAmtByYear(y){
  return OPP.filter(o=>oppEndResult(o)==="成功"&&projYear(o)===y&&oppPayDone(o))
    .reduce((s,o)=>s+(oppAmount(o)||0),0);
}
/* v5.15：付款未完的成功项目不计入年份，单独汇总到「付款中」 */
function winAmtPaying(){
  return OPP.filter(o=>oppEndResult(o)==="成功"&&!oppPayDone(o))
    .reduce((s,o)=>s+(oppAmount(o)||0),0);
}
function oppPayDone(o){
  const rows=(o&&Array.isArray(o.payProgress))?o.payProgress:[];
  return rows.some(r=>r&&(r.label==="质保金"||r.label==="全款")&&r.status==="完结");
}
/* Excel 备份Compatible：一行付款进度写成「款项@日期@状态；…」 */
function fmtOppPay(o){
  return ((o&&Array.isArray(o.payProgress))?o.payProgress:[])
    .map(r=>[r.label||"",r.time||"",r.status||""].join("@")).join("；");
}
function parseOppPay(txt){
  return String(txt||"").split("；").map(s=>s.trim()).filter(Boolean).map(function(s){
    const p=s.split("@");
    return {label:p[0]||"",time:p[1]||"",status:p[2]||"未完结"};
  });
}
/* 终态判定：唯一依据 = 项目结果，只认「成功 / 失败」。
   优先取 result 字段；旧备份 / 脏数据可从 resultTags 兜底。
   「延期 / 取消 / 空」一律视为未结束，交回进行中按项目时间分栏，保证项目不丢失。 */
/* 完结项目一旦补充了总结即视为归档锁定：项目信息、付款进度、总结、转移与删除都不可再改 */
function oppLocked(o){ return !!(oppEndResult(o)&&String(o.summary||"").trim()); }
function oppEndResult(o){
  if(o.result==="成功"||o.result==="失败") return o.result;
  const tags=Array.isArray(o.resultTags)?o.resultTags:[];
  if(tags.indexOf("成功")>=0) return "成功";
  if(tags.indexOf("失败")>=0) return "失败";
  return null;
}
/* 进行中分栏：互斥、按序命中即止。daysBetween(projTime,今天) 正数 = 已逾期。 */
function bucketOf(o){
  if(oppEndResult(o)) return null;                 /* 已结束：交给「结束项目」大框 */
  const raw=String(o.projTime||"").slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "未排期";
  const dd=daysBetween(raw,todayStr());
  if(dd==null) return "未排期";
  if(dd>0) return "已逾期";
  const until=-dd;                                 /* 距今天数（未来） */
  if(until<=90) return "近三个月";
  if(until<=365) return "三个月至一年";
  return "一年以上";
}
/* 最终处置权：用户手动固定的栏优先于自动判定。
   pinnedBucket 为空 / 非法 / 项目已结束 → 回到自动（结束项目不参与时间栏）。
   该字段随商机对象一起进入备份与三端同步，无需改动同步协议。 */
function finalBucket(o){
  if(oppEndResult(o)) return null;
  const pb=String(o.pinnedBucket||"").trim();
  if(pb && OPP_BUCKETS.indexOf(pb)>=0) return pb;
  return bucketOf(o);
}
function renderOpp(){
  const box=$("#oppList");
  const base=OPP.filter(o=>oppThisYear(o)&&oppAreaMatch(o));
  let html="";
  /* 进行中：默认按项目时间自动分栏，手动固定的栏优先；五栏互斥。
     每栏一个方框，框内最多 OPP_LIMIT(5) 个项目，超出由「进入」查看全部。 */
  OPP_BUCKETS.forEach(b=>{
    const items=base.filter(o=>finalBucket(o)===b);
    html+=`<div class="opp-group">
      <div class="group-title">${b} <span class="cnt">${items.length}</span><span class="arch-link" data-nav="bucket" data-bucket="${b}">进入</span></div>
      ${items.length? items.slice(0,OPP_LIMIT).map(oppRow).join(""):'<div class="empty">暂无项目</div>'}
    </div>`;
  });
  /* 结束项目：大框，唯一依据 = 项目结果；成功/失败各为一个方框，各最多 5 项 */
  const ends=base.filter(o=>oppEndResult(o));
  html+=`<div class="opp-section">
    <div class="opp-section-title">结束项目 <span class="cnt">${ends.length}</span></div>`;
  ["成功","失败"].forEach(res=>{
    const rows=base.filter(o=>oppEndResult(o)===res)
      .sort((a,b)=>String(b.projTime||"").localeCompare(String(a.projTime||"")));
    const shown=rows.slice(0,OPP_LIMIT);
    const years=[...new Set(shown.map(projYear))].sort().reverse();
    html+=`<div class="opp-group"><div class="group-title">${res}项目 <span class="cnt">${rows.length}</span><span class="arch-link" data-nav="result" data-result="${res}">进入</span></div>`;
    if(!shown.length){ html+='<div class="empty">暂无</div>'; }
    if(res==="成功"){
      const pending=rows.filter(o=>!oppPayDone(o));
      if(pending.length){
        html+=`<div class="sub-title">付款中 <span class="year-amt">合计 ${fmtAmt(winAmtPaying())}</span><span class="arch-link" data-nav="paying">进入</span></div>`+pending.slice(0,OPP_LIMIT).map(o=>oppRow(o,true)).join("");
      }
    }
    years.forEach(y=>{
      const yRows=shown.filter(o=>projYear(o)===y&&(res!=="成功"||oppPayDone(o)));
      const label=y?`${y}年`:"未标注年份";
      const amtTag=(res==="成功")?`<span class="year-amt">合计 ${fmtAmt(winAmtByYear(y))}</span>`:"";
      html+=`<div class="sub-title">${label} ${amtTag}<span class="arch-link" data-nav="year" data-result="${res}" data-year="${y}">进入</span></div>`+yRows.map(o=>oppRow(o,true)).join("");
    });
    html+='</div>';
  });
  html+='</div>';
  box.innerHTML=html;
  $$("#oppList .opp-row").forEach(r=>r.onclick=()=>openOppDetail(+r.dataset.opp));
  $$("#oppList .arch-link[data-nav]").forEach(a=>a.onclick=(e)=>{
    e.stopPropagation();
    if(a.dataset.nav==="bucket") openOppList("bucket",{bucket:a.dataset.bucket});
    else if(a.dataset.nav==="result") openOppList("result",{result:a.dataset.result});
    else if(a.dataset.nav==="paying") openOppList("paying",{result:"成功"});
    else openOppList("year",{result:a.dataset.result,year:a.dataset.year});
  });
}
let oppNav={mode:"bucket",bucket:null,result:null,year:""};
/* v5.15/5.16 性能：商机详情列表分批渲染，避免一次把成千上万条项目塞进 DOM */
const OPP_LIST_PAGE=80; let oppListVisible=OPP_LIST_PAGE;
function oppNavTitle(){
  if(oppNav.mode==="bucket") return oppNav.bucket;
  if(oppNav.mode==="result") return `${oppNav.result}项目`;
  if(oppNav.mode==="paying") return "成功项目 · 付款中";
  const y=oppNav.year?`${oppNav.year}年`:"未标注年份";
  return `${oppNav.result}项目 · ${y}`;
}
function oppNavRows(){
  if(oppNav.mode==="bucket") return OPP.filter(o=>finalBucket(o)===oppNav.bucket);
  if(oppNav.mode==="result") return OPP.filter(o=>oppEndResult(o)===oppNav.result);
  if(oppNav.mode==="paying") return OPP.filter(o=>oppEndResult(o)==="成功"&&!oppPayDone(o));
  return OPP.filter(o=>oppEndResult(o)===oppNav.result&&projYear(o)===oppNav.year&&oppPayDone(o));
}
function openOppList(mode, extra){
  oppNav=Object.assign({mode},extra||{});
  oppListVisible=OPP_LIST_PAGE;   /* 每次进入列表从第一页开始 */
  go("opp-list"); renderOppList();
}
function renderOppList(){
  const allRows=oppNavRows().sort((a,b)=>String(b.projTime||"").localeCompare(String(a.projTime||"")));
  const rows=allRows.slice(0,oppListVisible);
  $("#olTitle").textContent=oppNavTitle();
  const body=$("#olBody");
  if(!rows.length){ body.innerHTML='<div class="empty">暂无项目</div>'; return; }
  let html="";
  const isWin=(oppNav.result==="成功");
  if(oppNav.mode==="result"&&isWin){
    /* 进入成功项目：按年份分组，年份行右侧写该年成功项目成交金额合计 */
    const years=[...new Set(rows.map(projYear))].sort().reverse();
    years.forEach(y=>{
      const yRows=rows.filter(o=>projYear(o)===y);
      const label=y?`${y}年`:"未标注年份";
      html+=`<div class="sub-title">${label} <span class="year-amt">合计 ${fmtAmt(winAmtByYear(y))}</span></div>`+yRows.map(o=>oppRow(o,true)).join("");
    });
  }else if(oppNav.mode==="year"&&isWin){
    /* 从年份行「进入」：顶部补一行该年成交金额合计 */
    const label=oppNav.year?`${oppNav.year}年`:"未标注年份";
    html=`<div class="sub-title">${label} <span class="year-amt">合计 ${fmtAmt(winAmtByYear(oppNav.year))}</span></div>`+rows.map(o=>oppRow(o,true)).join("");
  }else if(oppNav.mode==="paying"){
    html=`<div class="sub-title">付款中 <span class="year-amt">合计 ${fmtAmt(winAmtPaying())}</span></div>`+rows.map(o=>oppRow(o,true)).join("");
  }else{
    html=rows.map(o=>oppRow(o, oppNav.mode==="result"||oppNav.mode==="year")).join("");
  }
  if(allRows.length>oppListVisible){
    html+=`<div class="load-more" id="oppMore" style="text-align:center;color:var(--sub);padding:12px;font-size:13px">继续加载（还有 ${allRows.length-oppListVisible} 条）</div>`;
  }
  body.innerHTML=html;
  $$("#olBody .opp-row").forEach(r=>r.onclick=()=>openOppDetail(+r.dataset.opp));
  const more=$("#oppMore");
  if(more) more.onclick=()=>{ oppListVisible+=OPP_LIST_PAGE; renderOppList(); };
}

function contactOptions(custId, selected){
  const c=CUSTOMERS.find(x=>x.id===custId);
  /* 只显示联系人名字，不再附带职务 */
  return (c?c.contacts:[]).map(p=>`<option ${p.name===selected?"selected":""}>${escHtml(p.name)}</option>`).join("");
}
function openOppDetail(id, from){
  /* 只在首次进入（当前不是详情页）时记录来源，避免重复绑定与编辑后重开覆盖来源 */
  if(curView!=="opp-detail") oppDetailFrom = from || curView || "opp";
  activeOppId=id;
  const o=OPP.find(x=>x.id===id);
  if(!o){ toast("该项目已被删除或未同步"); go(oppDetailFrom||"opp"); return; }   /* v3.90 空值兜底 */
  const isDone=!!oppEndResult(o);   /* 与商机「结束项目」大框口径一致 */
  const locked=oppLocked(o);        /* 完结且已填总结：整条项目只读 */
  $("#odName").textContent=o.name;
  $("#odCust").textContent=custName(o.custId);
  const kvItem=(k,v,full)=>`<div class="item${full?' full':''}"><div class="k">${k}</div><div class="v">${v}</div></div>`;
  const scheme = (o.schemeStatus||[]).length? tagRow(o.schemeStatus) : '<span style="color:var(--sub)">未标注</span>';
  /* 项目结果与「结束项目」大框同源：resultTags 为空但 result 有值的旧备份也要显示 */
  const _resTags=(o.resultTags&&o.resultTags.length)?o.resultTags:(oppEndResult(o)?[oppEndResult(o)]:[]);
  const resultTags=_resTags.length? tagRow(_resTags) : '<span style="color:var(--sub)">—</span>';
  const dis=isDone?"disabled":"";
  $("#odKv").innerHTML =
    kvItem("客户名称", escHtml(custName(o.custId))) +
    kvItem("项目时间", escHtml(o.projTime||"—")) +
    /* v4.69：详情页「项目预算」与「演示情况」紧邻，由 .kv 两列网格保证同排显示 */
    kvItem("项目预算（万元）", (typeof o.budget==="number")?escHtml(o.budget):"—") +
    kvItem("演示情况", (o.demoStatus&&o.demoStatus.length)? tagRow(o.demoStatus) : '<span style="color:var(--sub)">—</span>') +
    kvItem("项目内容", escHtml(o.content||"—"), true) +
    kvItem("项目对接人", `<select class="inline-sel" id="odContact" ${dis}>${contactOptions(o.custId,o.contactPerson)}</select>`) +
    kvItem("项目决策人", `<select class="inline-sel" id="odDecision" ${dis}>${contactOptions(o.custId,o.decisionMaker)}</select>`) +
    kvItem("方案状态", scheme) +
    kvItem('<span style="color:#d32f2f">报备情况</span>', escHtml(o.reportStatus||"—")) +
    kvItem("项目结果", resultTags) +
    kvItem("成交金额", fmtAmt(oppAmount(o))) +
    kvItem("成交概率", escHtml(o.prob||"—"));
  /* 项目信息区不再重复显示付款进度；底部付款进度方框仍保留 */
  if(!isDone){
    $("#odContact").onchange=()=>o.contactPerson=$("#odContact").value;
    $("#odDecision").onchange=()=>o.decisionMaker=$("#odDecision").value;
  }
  $("#odComp").innerHTML = (o.competitors||[]).length? o.competitors.map(c=>`
    <div class="comp-item"><div class="comp-name">${escHtml(c.name)}</div><div class="comp-sol">${escHtml(c.solution)}</div></div>`).join("")
    : '<div class="eq-text" style="color:var(--sub)">暂无竞争对手记录</div>';
  $("#odWork").textContent=o.workDone||"—";
  /* 图纸：文字说明 + 只读画廊（点图片可预览） */
  const odDraw=Array.isArray(o.drawings)?o.drawings:[];
  const odDrawTxt=$("#odDrawingText");
  if(odDrawTxt){ odDrawTxt.textContent=o.drawingText||"暂无图纸说明"; odDrawTxt.classList.toggle("placeholder",!o.drawingText); }
  renderOppDrawings("#odDrawingGallery", odDraw, false);
  /* 完结且已填总结后整条项目锁定；未填总结的完结项目仍可编辑/转移 */
  $("#odEditBtn").style.display=locked?"none":"flex";
  $("#odTransfer").style.display=locked?"none":"flex";
  const odDel=$("#odDelete"); if(odDel) odDel.style.display=locked?"none":"flex";
  $("#odEditBtn").onclick=()=>{ if(oppLocked(o)){ toast("已归档项目不可再修改"); return; } openOppModal(o.id); };
  /* 付款进度只有项目结果为「成功」且未归档时才可编辑；其他结果只读展示 */
  const payLocked=oppLocked(o)||oppEndResult(o)!=="成功";
  if(window.__f515RenderPay) window.__f515RenderPay(o,payLocked);
  /* 项目总结：完成项目自动生成，仅总结可编辑 */
  $("#odSummaryBlock").style.display=isDone?"block":"none";
  $("#odSummary").textContent=o.summary||"暂无总结";
  $("#odSummaryInput").value=o.summary||"";
  $("#odSummaryInput").style.display="none";
  $("#odSummary").style.display="block";
  const editBtn=$("#odSummaryEdit");
  editBtn.textContent="编辑";
  editBtn.style.display=locked?"none":"inline-block";
  editBtn.onclick=()=>{
    if(oppLocked(o)){ toast("已归档项目不可再修改"); return; }
    const ta=$("#odSummaryInput"), tx=$("#odSummary");
    if(ta.style.display==="none"){
      ta.value=o.summary||""; ta.style.display="block"; tx.style.display="none"; editBtn.textContent="保存";
      try{ autoGrow(ta); }catch(e){}
    } else {
      o.summary=ta.value.trim(); o.updatedAt=nowStr(); persist(); toast("项目总结已保存");
      tx.textContent=o.summary||"暂无总结"; ta.style.display="none"; tx.style.display="block"; editBtn.textContent="编辑";
      renderOpp(); openOppDetail(o.id);   /* 保存后立即锁定整条项目 */
    }
  };
  go("opp-detail");
}
/* 最终处置权：自动分栏仍作为默认（保证互斥、不重复），
   但用户可在详情页把任意项目手动固定到指定栏，或恢复自动；
   也可直接设置项目状态与结果。手动固定优先于自动判定。 */
function openOppTransfer(){
  const _o=OPP.find(x=>x.id===activeOppId);
  if(_o&&oppLocked(_o)){ toast("已归档项目不可再修改"); return; }
  const opts=[{v:"自动",label:"恢复自动分栏（清除手动固定）"},
              {v:"进行中",label:"进行中（按项目时间自动分栏）"}];
  OPP_BUCKETS.forEach(b=>opts.push({v:"bucket:"+b,label:"固定到："+b}));
  opts.push({v:"成功",label:"完成 · 成功"},{v:"失败",label:"完成 · 失败"});
  $("#oppTransferTargets").innerHTML='<div class="field-hint" style="padding:4px 2px 8px">固定到某栏会把已结束项目改回进行中；选「自动」可随时恢复</div>'
    + opts.map(x=>`<div class="modal-item" data-v="${x.v}">${x.label}</div>`).join("");
  $$("#oppTransferTargets .modal-item").forEach(el=>el.onclick=()=>doOppTransfer(el.dataset.v));
  $("#oppTransferModal").classList.add("show");
}
function doOppTransfer(v){
  const o=OPP.find(x=>x.id===activeOppId);
  if(!o){ toast("商机不存在或已被删除"); return; }
  let msg="";
  if(v==="自动"){
    o.pinnedBucket=""; msg="已恢复按项目时间自动分栏";
  } else if(v.indexOf("bucket:")===0){
    const b=v.slice(7);
    if(OPP_BUCKETS.indexOf(b)<0){ toast("无效的放置栏"); return; }
    o.group="进行中"; o.result=null; o.resultTags=[]; o.pinnedBucket=b;
    msg="已固定到「"+b+"」（并设为进行中）";
  } else if(v==="进行中"){
    o.group="进行中"; o.result=null; o.resultTags=[]; o.pinnedBucket="";
    msg="已设为「进行中」，按项目时间自动分栏";
  } else {
    o.group="完成"; o.result=v; o.resultTags=[v];
    msg="已设为「完成 · "+v+"」";
  }
  o.updatedAt=nowStr(); persist();
  $("#oppTransferModal").classList.remove("show");
  toast(msg);
  renderOpp();
  openOppDetail(activeOppId);
}

/* ===== 渲染：跟进（缩略 + 进入编辑） ===== */
function allFollow(){
  /* v4.83：跟进记录展平+排序是跟进页/归档页的共同热点，数据变更时由 invalidateCaches 失效，
     同一批渲染内复用缓存，避免重复遍历全库客户。 */
  if(_allFollowCache) return _allFollowCache;
  const all=[];
  CUSTOMERS.forEach(c=>(c.follow||[]).forEach((f,idx)=>{ if(f) all.push({custId:c.id, idx, ...f, cust:c.name, contact:personStr(f.person)||(((c.contacts||[])[0]||{}).name||"")}); }));
  all.sort((a,b)=>String(b.time||"").localeCompare(String(a.time||"")));
  _allFollowCache=all;
  return all;
}
function fDate(f){ return String(f.time||"").slice(0,10); }
function fYear(f){ return fDate(f).slice(0,4); }
function fMonth(f){ return fDate(f).slice(5,7); }
function curYear(){ return String(new Date().getFullYear()); }
function isArchived(f){ return fYear(f)!==curYear(); }
function weekBounds(){
  const now=new Date(); const d=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const dow=(d.getDay()+6)%7;
  const mon=new Date(d); mon.setDate(d.getDate()-dow);
  const sun=new Date(mon); sun.setDate(mon.getDate()+6);
  const pMon=new Date(mon); pMon.setDate(mon.getDate()-7);
  const pSun=new Date(mon); pSun.setDate(mon.getDate()-1);
  const fmt=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`;
  return {mon:fmt(mon),sun:fmt(sun),pMon:fmt(pMon),pSun:fmt(pSun)};
}
function followRow(f){
  const ro=isArchived(f);
  const sub=[f.contact, f.time+(ro?' · 只读':'')].filter(Boolean).join(" · ");
  /* v4.33：整行任意位置（客户名称 / 联系人 / 时间）都进入该条拜访记录详情，
     不再因为点到 data-cust 而被事件委托抢先跳到客户详情。 */
  return `<div class="follow-row${ro?' ro':''}" data-c="${f.custId}" data-i="${f.idx}" title="查看拜访记录详情">
    <div class="follow-row-top">
      <div class="follow-who" data-follow-row="1">${escHtml(f.cust)}</div>
    </div>
    <div class="follow-p">${escHtml(sub)}</div>
  </div>`;
}
function renderFollow(){
  const all=allFollow();
  const w=weekBounds();
  const inR=(d,a,b)=>d>=a&&d<=b;
  const week=all.filter(f=>inR(fDate(f),w.mon,w.sun));
  const prev=all.filter(f=>inR(fDate(f),w.pMon,w.pSun));
  /* 全部记录：只显示当月的全部拜访记录（不截断），点击「进入」查看归档 */
  const cy=Number(curYear()), cm=new Date().getMonth()+1;
  const rest=all.filter(f=>Number(fYear(f))===cy&&Number(fMonth(f))===cm);
  const box=(title,rows,extra,rowFn)=>`<div class="follow-box"><div class="follow-box-title"><span>${title}</span>${extra||""}</div><div class="follow-rows">${rows.length?rows.map(rowFn||followRow).join(""):'<div class="follow-empty">暂无记录</div>'}</div></div>`;
  let html="";
  /* v4.82：待跟进框——按拜访记录的「下次拜访时间」导入一个月内拜访计划，最多 3 条，
     右上角「进入」查看全部（与工作台同一口径 pendingVisitList）。 */
  const todos=pendingVisitList();
  html+=box(`待跟进 · ${todos.length}`, todos.slice(0,3), `<span class="arch-link" data-todo="all">进入</span>`, todoItemHtml);
  html+=box(`本周拜访 · ${week.length}`, week);
  html+=box(`上周拜访 · ${prev.length}`, prev);
  html+=box(`全部记录（${cm}月）· ${rest.length}`, rest, `<span class="arch-link" data-arch="all">进入</span>`);
  $("#followList").innerHTML=html;
  const link=$("#followList .arch-link[data-arch]");
  if(link) link.onclick=openArchive;
  const todoLink=$("#followList .arch-link[data-todo]");
  if(todoLink) todoLink.onclick=()=>{ todoFrom="follow"; go("todo-all"); };
}
/* v4.82：全部待跟进（近一个月拜访计划）列表；进入来源记在 todoFrom，返回时回到该页 */
let todoFrom="home";
function renderTodoAll(){
  const todos=pendingVisitList();
  const box=$("#todoAllList"); if(!box) return;
  box.innerHTML=todos.length?todos.map(todoItemHtml).join("")
    :'<div class="tl-item"><div class="tl-body"><div class="p" style="color:var(--sub)">暂无待跟进事项</div></div></div>';
}
/* v4.84：全部近期项目列表——与工作台同一口径 nearOppList()，显示完整项目 */
function renderOppAll(){
  const list=nearOppList();
  const box=$("#oppAllList"); if(!box) return;
  box.innerHTML=list.length?list.map(oppRowHtml).join("")
    :'<div class="tl-item"><div class="tl-body"><div class="p" style="color:var(--sub)">暂无近期项目</div></div></div>';
}
/* ===== 全部拜访记录归档（本年月份小方框由近及远 / 往年年份方框只读） ===== */
let arch={mode:"home"};
function openArchive(){
  arch={mode:"home"};
  const title=$("#archiveTitle"); if(title) title.textContent="全部拜访记录";
  go("archive"); renderArchive();
}
function archiveBack(){
  if(arch.mode==="custYear"){
    const c=CUSTOMERS.find(x=>x.id===arch.custId); if(c) activeCust=c;
    arch={mode:"home"};
    const title=$("#archiveTitle"); if(title) title.textContent="全部拜访记录";
    go("detail"); renderDetailBody(); return;
  }
  if(arch.mode==="month"){
    arch={mode:arch.from==="year"?"yearMonth":"home", year:arch.from==="year"?arch.year:undefined};
    renderArchive();
  }
  else if(arch.mode==="yearMonth"){ arch={mode:"home"}; renderArchive(); }
  else go("follow");
}
/* 生成一个小方框：名称固定在最左侧，右侧显示条数 */
function archCell(name, count, attrs){
  return `<div class="arch-cell" ${attrs}><span class="ac-name">${name}</span><span class="ac-cnt">${count}条</span></div>`;
}
function bindArchiveCells(box){
  box.querySelectorAll(".arch-cell[data-arch]").forEach(c=>{
    c.onclick=()=>{
      const k=c.dataset.arch;
      if(k==="month"){ arch={mode:"month",year:c.dataset.year,month:c.dataset.month,from:c.dataset.from||"home"}; renderArchive(); }
      else if(k==="year"){ arch={mode:"yearMonth",year:c.dataset.year}; renderArchive(); }
    };
  });
}
function renderArchive(){
  const all=allFollow();
  const cy=Number(curYear());
  const cm=new Date().getMonth()+1;                 /* 当前月份 1-12 */
  const body=$("#archiveBody");
  if(arch.mode==="custYear"){
    const c=CUSTOMERS.find(x=>x.id===arch.custId);
    const rows=c?(c.follow||[]).map((f,idx)=>({f,idx}))
      .filter(x=>!!x.f && String(x.f.time||"").slice(0,4)===String(arch.year))
      .sort((a,b)=>String(b.f.time||"").localeCompare(String(a.f.time||"")))
      .map(x=>followRow({custId:c.id,idx:x.idx,cust:c.name,contact:personStr(x.f.person)||"",time:x.f.time})):[];
    body.innerHTML=`<div class="arch-group-title">${arch.year}年 · ${rows.length} 条</div><div class="follow-rows">${rows.join("")||'<div class="follow-empty">该年暂无拜访记录</div>'}</div>`;
    return;
  }
  if(arch.mode==="home"){
    /* v4.45：一次遍历按 年-月 分桶（旧逻辑 12 个月 + 每年 12 次全量 filter，
       记录多时进归档页要 scans 几十万次）。年份内条数也顺带统计，结果完全一致。 */
    const bucket=new Map(), yearCount=new Map();
    for(const f of all){
      const y=Number(fYear(f)), mm=String(fMonth(f)).padStart(2,"0");
      const key=y+"-"+mm;
      bucket.set(key,(bucket.get(key)||0)+1);
      yearCount.set(y,(yearCount.get(y)||0)+1);
    }
    /* 本年所有月份（含当月）小方框：由近到远 cm→1，每个月的拜访放进对应月份框，点击进入查看该月全部 */
    let months="";
    for(let m=cm;m>=1;m--){
      const mm=String(m).padStart(2,"0");
      months+=archCell(`${m}月`, bucket.get(cy+"-"+mm)||0, `data-arch="month" data-year="${cy}" data-month="${mm}"`);
    }
    let html=`<div class="arch-group-title">${cy} 年月份记录（由近到远）</div>`;
    html+=`<div class="arch-grid">${months||'<div class="follow-empty">暂无月份记录</div>'}</div>`;

    /* 往年：每个年份独占一排，排内用白色月份方框由近及远（12月→1月）展示，点月份框进该月（只读） */
    const years=[...yearCount.keys()].filter(y=>y&&y<cy).sort((a,b)=>b-a);
    html+=`<div class="arch-group-title">年份拜访记录（往年 · 只读）</div>`;
    if(!years.length){
      html+=`<div class="follow-empty">暂无往年记录</div>`;
    }else{
      years.forEach(y=>{
        let ym="";
        for(let m=12;m>=1;m--){
          const mm=String(m).padStart(2,"0");
          ym+=archCell(`${m}月`, bucket.get(y+"-"+mm)||0, `data-arch="month" data-year="${y}" data-month="${mm}"`);
        }
        html+=`<div class="arch-year-row"><div class="arch-year-label">${y}年 · 共${yearCount.get(y)}条 · 只读</div><div class="arch-grid">${ym}</div></div>`;
      });
    }
    body.innerHTML=html;
    bindArchiveCells(body);
  } else if(arch.mode==="month"){
    const rows=all.filter(f=>Number(fYear(f))===Number(arch.year)&&fMonth(f)===arch.month);
    const ro=Number(arch.year)<cy;   /* 往年（年份内）只读 */
    body.innerHTML=`<div class="arch-group-title">${arch.year}年${Number(arch.month)}月 · ${rows.length}条${ro?' · 只读':''}</div><div class="follow-rows">${rows.map(f=>followRow(f)).join("")||'<div class="follow-empty">暂无记录</div>'}</div>`;
  } else if(arch.mode==="yearMonth"){
    let months="";
    for(let m=12;m>=1;m--){
      const mm=String(m).padStart(2,"0");
      const rows=all.filter(f=>Number(fYear(f))===Number(arch.year)&&fMonth(f)===mm);
      if(rows.length) months+=archCell(`${m}月`, rows.length, `data-arch="month" data-year="${arch.year}" data-month="${mm}" data-from="year"`);
    }
    body.innerHTML=`<div class="arch-group-title">${arch.year}年 · 往年只读</div><div class="arch-grid">${months||'<div class="follow-empty">该年暂无记录</div>'}</div>`;
    bindArchiveCells(body);
  }
}
function personList(custId){ const c=CUSTOMERS.find(x=>x.id===custId); return c?c.contacts.map(p=>p.name):[]; }
function personStr(p){ return Array.isArray(p)?p.join("、"):(p||""); }
function renderPersonChips(boxSel, names, selected, onToggle){
  $(boxSel).innerHTML = names.length? names.map(n=>`<div class="chip ${selected.includes(n)?'on':''}" data-p="${n}">${n}</div>`).join("") : `<span style="font-size:12px;color:var(--sub)">该客户暂无联系人</span>`;
  $$(boxSel+" .chip").forEach(ch=>ch.onclick=()=>onToggle(ch.dataset.p));
}
function setFollowReadonly(ro){
  $("#feText").readOnly=ro; $("#feNext").readOnly=ro;
  const cc=$("#feContact"), tt=$("#feTags");
  if(cc) cc.style.pointerEvents=ro?"none":"";
  if(tt) tt.style.pointerEvents=ro?"none":"";
  $("#feSave").style.display=ro?"none":"";
  $("#feEditBtn").style.display=(ro&&feCanEdit)?"":"none";   /* 查看态显示「修改」，编辑态 / 归档只读时隐藏 */
  const del=$("#feDelete"); if(del) del.style.display=feCanEdit?"":"none";  /* v4.56：归档只读记录不显示删除 */
}
/* 默认以「查看」方式进入拜访记录；标题行右侧提供「修改」入口 */
function openFollowView(custId, idx){
  const c=CUSTOMERS.find(x=>x.id===custId); const f=c&&c.follow&&c.follow[idx];
  if(!c||!f){ toast("记录不存在，可能已被删除"); try{ renderFollow(); }catch(e){} return; }
  activeFollowRef={custId, idx};
  feCanEdit = !isArchived(f);        /* 年份归档内的记录只读、不可编辑 */
  fePersons=[...(f.person||[])];
  const baseMeta=`${c.name} · ${personStr(f.person)||((c.contacts[0]||{}).name||"")}`;
  $("#feMeta").textContent=baseMeta+(feCanEdit?"":"（历史记录 · 只读）");
  $("#feTime").textContent=f.time;
  renderPersonChips("#feContact", personList(custId), fePersons, toggleFePerson);
  $("#feText").value=f.p;
  $("#feNext").value=f.next||"";
  feTag=f.tag; renderFeTags();
  setFollowReadonly(true);
  go("follow-edit");
  try{ autoGrow($("#feText")); }catch(e){}
}
/* 点击「修改」进入编辑态（归档只读记录不会触发） */
function openFollowEdit(custId, idx){
  openFollowView(custId, idx);
  if(!feCanEdit) return;
  setFollowReadonly(false);
  $("#feMeta").textContent=$("#feMeta").textContent.replace("（历史记录 · 只读）","");
}
function leaveFollowDetail(){
  if(followDetailFrom==="detail"){ followDetailFrom=""; go("detail"); }
  else if(followDetailFrom==="archive"){ followDetailFrom=""; go("archive"); }
  else go("follow");
}
function toggleFePerson(n){
  const i=fePersons.indexOf(n); i>=0?fePersons.splice(i,1):fePersons.push(n);
  renderPersonChips("#feContact", personList(activeFollowRef.custId), fePersons, toggleFePerson);
}
function renderFeTags(){
  $("#feTags").innerHTML=FOLLOW_TAGS.map(t=>`<div class="chip ${t===feTag?'on':''}" data-tag="${t}">${t}</div>`).join("");
  $$("#feTags .chip").forEach(ch=>ch.onclick=()=>{ feTag=ch.dataset.tag; renderFeTags(); });
}
function saveFollowEdit(){
  const text=$("#feText").value.trim();
  if(!text){ toast("请填写跟进内容"); return; }
  const c=CUSTOMERS.find(x=>x.id===activeFollowRef.custId);
  const f=c&&c.follow[activeFollowRef.idx];
  if(!c||!f){ toast("记录不存在或已被删除"); return; }
  f.p=text; f.tag=feTag; f.person=[...fePersons];
  f.next=$("#feNext").value||"";
  /* v3.90：新计划取代旧计划，清掉同客户其它记录里的过期 next，避免待办越积越多 */
  if(f.next) (c.follow||[]).forEach(x=>{ if(x!==f && x.next) x.next=""; });
  c.updatedAt=nowStr();
  persist();
  toast("修改已保存，客户拜访记录已同步");
  renderFollow();
  go("follow");
}
/* v4.56：删除当前拜访记录（底部删除项）。归档只读记录在 UI 层已隐藏入口，这里再守一道。 */
function deleteFollowRecord(){
  if(!activeFollowRef){ toast("记录不存在"); return; }
  if(!feCanEdit){ toast("历史归档记录不可删除"); return; }
  const c=CUSTOMERS.find(x=>x.id===activeFollowRef.custId);
  const f=c&&c.follow&&c.follow[activeFollowRef.idx];
  if(!c||!f){ toast("记录不存在或已被删除"); return; }
  const when=f.time||"";
  openConfirm("删除拜访记录",`确定删除 ${when?"「"+escHtml(when)+"」":"这条"} 拜访记录吗？此操作不可恢复。`,"删除",()=>{
    const cur=CUSTOMERS.find(x=>x.id===activeFollowRef.custId);
    if(!cur||!cur.follow[activeFollowRef.idx]){ toast("记录已被删除"); leaveFollowDetail(); return; }
    cur.follow.splice(activeFollowRef.idx,1);
    cur.updatedAt=nowStr();
    persist();
    activeFollowRef=null;
    toast("已删除拜访记录");
    try{ scheduleRefresh(); }catch(e){ renderFollow(); }
    leaveFollowDetail();
  });
}

/* ===== 新增跟进 / 拜访记录 ===== */
const FOLLOW_TAGS=["电话","微信","上门拜访","展会","转介绍"];
let followTag="上门拜访", followCustId=null, followPersons=[], fePersons=[];
function nowStr(){
  const d=new Date(), p=n=>(n<10?"0":"")+n;
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtProjTime(s){ if(!s) return ""; const p=String(s).split("-"); if(p.length<3) return s; return `${p[0]}年${Number(p[1])}月${Number(p[2])}日`; }
function fillFContact(){
  const tid=followCustId||+$("#fCust").value;
  renderPersonChips("#fContact", personList(tid), followPersons, toggleFPerson);
}
function toggleFPerson(n){
  const i=followPersons.indexOf(n); i>=0?followPersons.splice(i,1):followPersons.push(n);
  fillFContact();
}
function openFollowModal(custId){
  followCustId=custId||null;
  followTag="上门拜访"; followPersons=[];
  $("#fText").value=""; $("#fNext").value="";
  const wrap=$("#fCustWrap");
  if(followCustId){ wrap.style.display="none"; }
  else{
    wrap.style.display="block";
    $("#fCust").innerHTML=CUSTOMERS.map(c=>`<option value="${c.id}">${escHtml(c.name)}</option>`).join("");
  }
  fillFContact();
  $("#fCust").onchange=()=>{ followPersons=[]; fillFContact(); };
  renderFTags();
  $("#followModal").classList.add("show");
  try{ autoGrow($("#fText")); }catch(e){}
}
function renderFTags(){
  $("#fTags").innerHTML=FOLLOW_TAGS.map(t=>`<div class="chip ${t===followTag?'on':''}" data-tag="${t}">${t}</div>`).join("");
  $$("#fTags .chip").forEach(ch=>ch.onclick=()=>{ followTag=ch.dataset.tag; renderFTags(); });
}
function saveFollow(){
  const text=$("#fText").value.trim();
  if(!text){ toast("请填写跟进内容"); return; }
  const targetId=followCustId||+$("#fCust").value;
  const target=CUSTOMERS.find(c=>c.id===targetId);
  if(!target){ toast("请选择客户"); return; }
  /* v3.90：新跟进记录会取代旧的跟进计划，先把旧记录的 next 清空 */
  (target.follow||[]).forEach(f=>{ if(f.next) f.next=""; });
  target.follow.push({time:nowStr(), tag:followTag, person:[...followPersons], p:text, next:$("#fNext").value||""});
  target.updatedAt=nowStr();
  persist();
  $("#followModal").classList.remove("show");
  toast("跟进记录已保存");
  if(curView==="detail") renderDetailBody();
  if(curView==="follow") renderFollow();
}

/* ===== 渲染：我的 · 数据占用 ===== */
function renderNet(){ renderStorage(); renderDataCenterRow(); }
function renderStorage(){
  const el=$("#storageUsage"); if(!el) return;
  const kb=storageUsageKB();
  const pics=countMedia();
  el.textContent=(kb<1024?kb+" KB":(kb/1024).toFixed(1)+" MB")+(pics?" · 图片/附件 "+pics+" 个":"");
  el.style.color=kb>4096?"var(--danger)":"";
  el.title=kb>4096?"数据库已接近本地索引上限，请及时导出备份；图片附件存于应用目录":"数据库体积（不含图片文件本身）";
}

/* ===== 渲染：产品目录 ===== */
const CATALOG_SECTIONS_BASE=[
  {name:"机床设备", desc:"数控车床 · 加工设备"},
  {name:"检测设备", desc:"量具 · 检测仪器"}
];
/* 内置两类 + 用户新增的自定义产品类别 */
function catalogSections(){
  const names=CATALOG_SECTIONS_BASE.map(s=>s.name);
  Object.keys(CATALOG||{}).forEach(n=>{ if(names.indexOf(n)<0) names.push(n); });
  return names.map(n=>CATALOG_SECTIONS_BASE.find(s=>s.name===n)||{name:n,desc:"自定义产品类别"});
}
/* 新增顶层产品类别：侧栏「产品目录」行左右两侧的「＋」与目录页按钮共用 */
function addCatalogSection(){
  openPrompt("增加产品类别","在「产品目录」下新增一个类别","输入类别名称，如：工装夹具","添加",v=>{
    const name=String(v||"").trim();
    if(!name){ toast("类别名称不能为空"); return; }
    const dup=catalogSections().some(s=>s.name.replace(/\s/g,"").toLowerCase()===name.replace(/\s/g,"").toLowerCase());
    if(dup){ toast("该产品类别已存在"); return; }
    CATALOG[name]={"国产":{},"进口":{}};
    persist();
    if(curView==="catalog") renderCatalog();
    toast("产品类别「"+name+"」已添加");
  });
}
window.addCatalogSection=addCatalogSection;
const CATALOG_GROUPS=["国产","进口"];
/* level: sections(栏目) → kinds(某栏目下的国产/进口+种类) → files(附件) */
const catNav={level:"sections", section:null, group:null, kind:null};
function catKinds(sec, g){
  const node=CATALOG[sec]&&CATALOG[sec][g];
  return (node&&typeof node==="object")?Object.keys(node):[];
}
function escHtml(s){ return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function escAttr(s){ return escHtml(s); }
const CAT_FOLDER_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
const CAT_LATHE_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 13h18M5 13V8a2 2 0 0 1 2-2h3l2 3h5a2 2 0 0 1 2 2v2"/><circle cx="8" cy="17" r="2.2"/><path d="M16 17h5M18.5 14.5v5"/></svg>';
const CAT_TEST_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 20L20 4M14 4h6v6"/><circle cx="7" cy="17" r="3"/><path d="M9 15l2-2"/></svg>';
const CAT_SECTION_ICONS={"机床设备":CAT_LATHE_SVG,"检测设备":CAT_TEST_SVG};

function renderCatalog(){
  const body=$("#catalogBody");
  const back=$("#catalogBack"), headNm=$("#view-catalog .detail-head .nm");
  const backSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>';

  /* --- 第三层：附件列表 --- */
  if(catNav.level==="files" && catNav.section && catNav.group && catNav.kind){
    const arr=(CATALOG[catNav.section][catNav.group][catNav.kind])||[];
    back.innerHTML=backSvg+'返回';
    headNm.textContent=catNav.kind;
    /* v4.42：产品目录附件同样去掉右侧标签，点击整行弹出操作对话框 */
    const sorted=sortedFiles(arr), limit=filePageLimit(arr);
    const rows=sorted.slice(0,limit).map((f,ii)=>`
      <div class="file-row" data-i="${ii}">
        <div class="file-main">
          <div class="file-name">${escHtml(f.name||"未命名文件")}</div>
          <div class="file-meta">上传于 ${escHtml(f.date||"—")}</div>
        </div>
      </div>`).join("");
    body.innerHTML = `
      <div class="block">
        <div class="cat-subhead"><div class="nm">${catNav.section} · ${catNav.group} · ${catNav.kind}</div><div class="cat-kind-meta">${arr.length} 个附件</div></div>
        <div class="file-add" id="catFileAdd">+ 上传附件</div>
        ${rows||'<div class="cat-kind-empty">暂无附件，点击上方按钮上传</div>'}
        ${fileMoreHtml(arr,limit,"cat-file-more")}
      </div>`;
    body.querySelectorAll(".file-row").forEach(row=>{
      const f=sorted[+row.dataset.i]; if(!f) return;
      row.onclick=()=>openFileActions(f, ()=>{
        const k=arr.indexOf(f); if(k>=0) arr.splice(k,1); persist(); renderCatalog(); toast("附件已删除");
      });
    });
    const more=body.querySelector(".file-more");
    if(more) more.onclick=(e)=>{ e.stopPropagation(); _fileLimits.set(arr, limit+FILE_PAGE); renderCatalog(); };
    const add=body.querySelector("#catFileAdd");
    if(add) add.onclick=()=>pickFile(list=>{ const a=pickedList(list); a.forEach(fd=>arr.push(fd)); if(a.length){ persist(); renderCatalog(); } });
    return;
  }

  /* --- 第二层：某栏目下的 国产/进口 + 种类 --- */
  if(catNav.level==="kinds" && catNav.section){
    const sec=catNav.section;
    back.innerHTML=backSvg+'返回栏目';
    headNm.textContent=sec;
    body.innerHTML = CATALOG_GROUPS.map(g=>{
      const kinds=catKinds(sec,g);
      const rows=kinds.map(k=>{
        const arr=(CATALOG[sec][g][k])||[];
        return `<div class="cat-kind-row" data-g="${escAttr(g)}" data-k="${escAttr(k)}">
          <div class="cat-kind-ic">${CAT_FOLDER_SVG}</div>
          <div class="cat-kind-lb"><div>${escHtml(k)}</div><div class="cat-kind-meta">${arr.length} 个附件</div></div>
          <div class="cat-kind-enter">进入</div>
        </div>`;
      }).join("");
      return `<div class="block cat-group-block">
        <div class="block-title"><span class="blk-name">${g}</span><span class="add" data-add="${escAttr(g)}">＋ 增加</span></div>
        ${rows||'<div class="cat-kind-empty">暂无种类，点右上角「＋ 增加」新建</div>'}
      </div>`;
    }).join("");
    body.querySelectorAll(".cat-kind-row").forEach(row=>{
      const g=row.dataset.g, k=row.dataset.k;
      row.onclick=()=>{ catNav.level="files"; catNav.group=g; catNav.kind=k; renderCatalog(); };
    });
    body.querySelectorAll("[data-add]").forEach(el=>el.onclick=()=>{
      const g=el.dataset.add;
      openPrompt("新增种类",`在「${sec} · ${g}」下新增种类`,"输入种类名称","添加",v=>{
        const name=(v||"").trim();
        if(!name){ toast("种类名称不能为空"); return; }
        const dup=catKinds(sec,g).find(x=>x.replace(/\s/g,"").toLowerCase()===name.replace(/\s/g,"").toLowerCase());
        if(dup){ toast("该种类已存在"); return; }
        if(!CATALOG[sec][g]) CATALOG[sec][g]={};
        CATALOG[sec][g][name]=[]; persist(); renderCatalog(); toast("种类已添加");
      });
    });
    return;
  }

  /* --- 第一层：栏目列表（机床设备 / 检测设备） --- */
  catNav.level="sections"; catNav.section=null; catNav.group=null; catNav.kind=null;
  back.innerHTML=backSvg+'返回我的';
  headNm.textContent="产品目录";
  body.innerHTML = `<div class="cat-home-head"><div class="cat-home-tip">选择类别查看国产 / 进口产品资料</div><div class="cat-section-add" id="catSectionAdd">＋ 增加类别</div></div><div class="cat-sections">` + catalogSections().map(sec=>{
    const cnt=CATALOG_GROUPS.reduce((n,g)=>n+catKinds(sec.name,g).length,0);
    return `<div class="cat-section-card" data-section="${escAttr(sec.name)}">
      <div class="cat-section-ic">${CAT_SECTION_ICONS[sec.name]||CAT_FOLDER_SVG}</div>
      <div class="cat-section-lb">
        <div class="cat-section-nm">${escHtml(sec.name)}</div>
        <div class="cat-section-desc">${escHtml(sec.desc)}</div>
        <div class="cat-section-meta">${cnt} 个种类 · 国产 / 进口</div>
      </div>
      <div class="cat-section-enter">进入</div>
    </div>`;
  }).join("") + `</div>`;
  const secAdd=body.querySelector("#catSectionAdd");
  if(secAdd) secAdd.onclick=addCatalogSection;
  body.querySelectorAll(".cat-section-card").forEach(card=>card.onclick=()=>{
    catNav.level="kinds"; catNav.section=card.dataset.section; catNav.group=null; catNav.kind=null; renderCatalog();
  });
}

/* ===== 新增客户 ===== */
let editingCustId=null;
function renderSelected(boxSel, arr, onToggle){
  $(boxSel).innerHTML=arr.map(o=>`<div class="chip on" data-v="${o}">${o} ×</div>`).join("");
  $$(boxSel+" .chip").forEach(ch=>ch.onclick=()=>onToggle(ch.dataset.v));
}
/* v4.70：opts 可选 {addFn, placeholder, chipClick, delMode} —— 不传时保持原「行业标签」行为不变 */
function renderVert(boxSel, options, selected, renderFn, allowAdd, opts){
  opts=opts||{};
  const addFn=opts.addFn||addIndustryTag;
  const chipClick=opts.chipClick||null;
  const delMode=!!opts.delMode;
  const ph=opts.placeholder||"输入新的行业标签";
  const extra=selected.filter(s=>!options.includes(s));
  const all=[...options, ...extra];
  let html=all.map(o=>`<div class="chip ${delMode?'chip-deleting':''} ${selected.includes(o)?'on':''}" data-v="${escAttr(o)}">${escHtml(o)}</div>`).join("");
  if(allowAdd) html+=`<div class="chip chip-add" data-add="1">＋ 新增标签</div>`;
  $(boxSel).innerHTML=html;
  $$(boxSel+" .chip[data-v]").forEach(ch=>ch.onclick=()=>{
    if(chipClick) chipClick(ch.dataset.v);
    else { toggleIn(selected,ch.dataset.v); renderFn(); }
  });
  const add=$(boxSel+" .chip-add");
  if(add) add.onclick=()=>{
    /* 就地展开输入框，不再弹通用对话框 —— 彻底避免弹层被「新增客户」盖住 / 层级错乱 */
    if($(boxSel+" .inline-tag")) return;
    const wrap=document.createElement("div");
    wrap.className="inline-tag";
    wrap.innerHTML=`<input class="inline-tag-input" placeholder="${escAttr(ph)}"><span class="inline-tag-ok">添加</span><span class="inline-tag-cancel">取消</span>`;
    add.parentNode.insertBefore(wrap, add);
    add.style.display="none";
    const input=wrap.querySelector(".inline-tag-input");
    const finish=()=>{ add.style.display=""; if(wrap.parentNode) wrap.parentNode.removeChild(wrap); };
    const commit=()=>{
      const nv=String(input.value||"").trim();
      if(nv){
        addFn(nv);
        if(!selected.includes(nv)) selected.push(nv);
        finish(); renderFn();
      } else { finish(); }
    };
    wrap.querySelector(".inline-tag-ok").onclick=commit;
    wrap.querySelector(".inline-tag-cancel").onclick=finish;
    input.onkeydown=e=>{ if(e.key==="Enter"){ e.preventDefault(); commit(); } else if(e.key==="Escape"){ finish(); } };
    setTimeout(()=>{ try{ input.focus(); }catch(e){} },40);
  };
}
/* v4.76：标签库仍在「编辑资料」维护；客户详情只显示 shownTags 中选定的标签。
   info[tag] 保留多条 {brand,model,qty}；旧备份自动升级，原数据不丢。 */
function ensureEquipInfo(eq){
  if(!eq||typeof eq!=="object") eq={text:"",imgs:[],tags:[],shownTags:[],info:{}};
  if(!Array.isArray(eq.tags)) eq.tags=[];
  eq.tags=eq.tags.filter((t,i,a)=>typeof t==="string" && t && a.indexOf(t)===i);
  if(!eq.info||typeof eq.info!=="object"||Array.isArray(eq.info)) eq.info={};
  Object.keys(eq.info).forEach(t=>{
    const v=eq.info[t];
    if(Array.isArray(v)){
      eq.info[t]=v.filter(x=>x&&typeof x==="object").map(x=>({brand:String(x.brand||""),model:String(x.model||""),qty:String(x.qty||"")}));
    }else if(v&&typeof v==="object"){
      eq.info[t]=[{brand:String(v.brand||""),model:String(v.model||""),qty:String(v.qty||"")}];
    }else delete eq.info[t];
  });
  /* 旧数据首次打开时把原选中标签带入详情页显示列表，避免升级后内容“消失” */
  if(!Array.isArray(eq.shownTags)){
    eq.shownTags=(eq.tags.length?eq.tags.slice():Object.keys(eq.info)).filter((t,i,a)=>a.indexOf(t)===i);
  }
  eq.shownTags=eq.shownTags.filter((t,i,a)=>typeof t==="string" && t && a.indexOf(t)===i);
  return eq;
}
/* create=false 时不自动建空行，供详情页只读渲染使用 */
function equipEntriesOf(eq,tag,create){
  const e=ensureEquipInfo(eq);
  if(!Array.isArray(e.info[tag])){
    if(create===false) return [];
    e.info[tag]=[{brand:"",model:"",qty:""}];
  }
  return e.info[tag];
}
/* 保存客户资料：清掉已取消的标签；详情页显示标签不得超出编辑资料可选范围 */
function syncEquipInfoToTags(eq){
  const e=ensureEquipInfo(eq);
  e.shownTags=e.shownTags.filter((t,i,a)=>typeof t==="string"&&t&&a.indexOf(t)===i);
  e.shownTags.forEach(t=>{ if(e.tags.indexOf(t)<0) e.tags.push(t); });
  Object.keys(e.info).forEach(t=>{ if(e.tags.indexOf(t)<0) delete e.info[t]; });
  return e;
}
/* v4.77：客户详情选择标签时，候选范围 = 对应栏目的完整标签库（编辑资料里新增/保留的标签）
   + 该客户已配置的标签 + 已显示标签 + 已有内容标签，确保「所有已编辑好的标签名」都能选。 */
function equipLibraryOf(kind,eq){
  const e=ensureEquipInfo(eq);
  const lib=(kind==="inspect"?INSPECT_EQUIP_OPTS:PROD_EQUIP_OPTS).slice();
  e.tags.concat(e.shownTags,Object.keys(e.info)).forEach(t=>{ if(typeof t==="string"&&t&&lib.indexOf(t)<0) lib.push(t); });
  return lib.filter((t,i,a)=>a.indexOf(t)===i);
}
/* 客户详情：点击标题「选择标签」后只显示 shownTags 中选定的标签，不同标签用横线隔开 */
function renderEquipInfoRows(kind){
  const sel=(kind==="inspect")?"#inspectEquipRows":"#prodEquipRows";
  const box=$(sel);
  if(!box||!activeCust) return;
  const eq=ensureEquipInfo(kind==="inspect"?activeCust.inspectEquip:activeCust.prodEquip);
  if(kind==="inspect") activeCust.inspectEquip=eq; else activeCust.prodEquip=eq;
  $("#view-detail").querySelectorAll(".equip-pick[data-kind='"+kind+"']").forEach(btn=>{ btn.onclick=()=>openEquipPick(kind); });
  if(!eq.tags.length){ box.innerHTML='<div class="eq-empty">暂无可用标签，请先在「编辑资料」中添加/选择</div>'; return; }
  const shown=eq.shownTags.slice();
  if(!shown.length){ box.innerHTML='<div class="eq-empty">尚未选择显示标签，点击上方「选择标签」添加</div>'; return; }
  const parts=shown.map(tag=>{
    const arr=equipEntriesOf(eq,tag,false);
    const head='<div class="eq-item-head"><span></span><span>品牌</span><span>型号</span><span>数量</span></div>';
    const lines=arr.length?(head+arr.map((r,i)=>`<div class="eq-item-row"><span class="eq-item-no">${i+1}</span><span>${escHtml(r.brand||"—")}</span><span>${escHtml(r.model||"—")}</span><span>${escHtml(r.qty||"—")}</span></div>`).join("")):'<div class="eq-item-empty">暂无内容，点击「编辑内容」填写</div>';
    return `<div class="eq-card" data-tag="${escAttr(tag)}"><div class="eq-card-head"><span class="eq-card-name">${escHtml(tag)}</span><span class="eq-card-edit">编辑内容</span></div><div class="eq-card-body">${lines}</div></div>`;
  });
  box.innerHTML=parts.join('<div class="eq-sep"></div>')+'<div class="eq-hint">点击标签编辑品牌/型号/数量；同标签内容可无限增加行</div>';
  $$(sel+" .eq-card").forEach(card=>card.onclick=()=>openEquipEdit(kind,card.dataset.tag));
}
/* v4.88：客户详情是设备标签唯一编辑入口，弹窗内可直接新增/删除标签 */
function setTagDelBtn(sel,on){ const b=$(sel); if(b){ b.textContent=on?"完成删除":"删除标签"; b.classList.toggle("on",on); } }
let epKind=null, epSelected=[], epDelMode=false;
function openEquipPick(kind){
  if(!activeCust) return;
  epKind=kind; epDelMode=false;
  const eq=ensureEquipInfo(kind==="inspect"?activeCust.inspectEquip:activeCust.prodEquip);
  if(kind==="inspect") activeCust.inspectEquip=eq; else activeCust.prodEquip=eq;
  epSelected=eq.shownTags.slice();
  $("#epTitle").textContent=(kind==="inspect"?"选择现有检测设备标签":"选择现有生产设备标签");
  setTagDelBtn("#epDelToggle",false);
  renderEquipPickTags();
  $("#equipPickModal").classList.add("show");
}
function renderEquipPickTags(){
  if(!activeCust||!epKind) return;
  const eq=ensureEquipInfo(epKind==="inspect"?activeCust.inspectEquip:activeCust.prodEquip);
  const opts=equipLibraryOf(epKind,eq);
  const box=$("#epTags");
  if(!box) return;
  box.innerHTML=opts.length?opts.map(t=>`<div class="chip ${epDelMode?'chip-deleting':''} ${epSelected.indexOf(t)>=0?'on':''}" data-v="${escAttr(t)}">${escHtml(t)}</div>`).join(""):'<div class="eq-empty">暂无标签，可在下方输入新增</div>';
  $$("#epTags .chip[data-v]").forEach(ch=>ch.onclick=()=>{
    const v=ch.dataset.v;
    if(epDelMode){ deleteEquipPickTag(v); return; }
    toggleIn(epSelected,v); renderEquipPickTags();
  });
}
function deleteEquipPickTag(v){
  delEquipTag(v,epKind);
  const i=epSelected.indexOf(v); if(i>=0) epSelected.splice(i,1);
  toast("已删除标签："+v);
  renderEquipPickTags();
}
function closeEquipPick(){ $("#equipPickModal").classList.remove("show"); }
function saveEquipPick(){
  if(!activeCust||!epKind) return;
  const eq=ensureEquipInfo(epKind==="inspect"?activeCust.inspectEquip:activeCust.prodEquip);
  const lib=equipLibraryOf(epKind,eq);
  eq.shownTags=epSelected.filter(t=>lib.indexOf(t)>=0);
  /* 详情里选中的标签同步进客户可用标签，避免下次保存资料时被覆盖 */
  eq.shownTags.forEach(t=>{ if(eq.tags.indexOf(t)<0) eq.tags.push(t); });
  persist(); closeEquipPick(); renderEquipInfoRows(epKind);
}
click("epAddTag",()=>{
  const inp=$("#epNewTag"); const v=String(inp.value||"").trim();
  if(!v){ toast("请输入新的设备标签"); return; }
  addEquipTag(v,epKind); inp.value="";
  if(epSelected.indexOf(v)<0) epSelected.push(v);
  renderEquipPickTags(); toast("已新增标签："+v);
});
click("epDelToggle",()=>{ epDelMode=!epDelMode; setTagDelBtn("#epDelToggle",epDelMode); renderEquipPickTags(); });
/* 客户详情：编辑某一标签的品牌/型号/数量；增加不限量，减少由用户选行 */
let eeKind=null, eeTag=null, eeEq=null, eeDraft=[], eeDelMode=false;
function openEquipEdit(kind,tag){
  if(!activeCust) return;
  eeKind=kind; eeTag=tag;
  eeEq=ensureEquipInfo(kind==="inspect"?activeCust.inspectEquip:activeCust.prodEquip);
  if(kind==="inspect") activeCust.inspectEquip=eeEq; else activeCust.prodEquip=eeEq;
  eeDraft=equipEntriesOf(eeEq,tag,false).map(r=>({brand:String(r.brand||""),model:String(r.model||""),qty:String(r.qty||"")}));
  if(!eeDraft.length) eeDraft=[{brand:"",model:"",qty:""}];
  eeDelMode=false;
  $("#eeTitle").textContent="编辑标签内容 · "+tag;
  $("#eeMinus").textContent="减少";
  renderEquipEditRows();
  $("#equipEditModal").classList.add("show");
}
function renderEquipEditRows(){
  const box=$("#eeRows"); if(!box) return;
  box.innerHTML=eeDraft.length?eeDraft.map((r,i)=>`<div class="ee-row" data-idx="${i}"><input class="ee-field" data-idx="${i}" data-field="brand" value="${escAttr(r.brand||"")}" placeholder="品牌"><input class="ee-field" data-idx="${i}" data-field="model" value="${escAttr(r.model||"")}" placeholder="型号"><input class="ee-field" data-idx="${i}" data-field="qty" value="${escAttr(r.qty||"")}" placeholder="数量"><span class="ee-act${eeDelMode?' rm':''}" data-idx="${i}">${eeDelMode?'×':(i+1)}</span></div>`).join(""):'<div class="eq-empty">暂无内容，点击「增加」添加一行</div>';
  if(eeDelMode) box.innerHTML+='<div class="ee-tip">点击行末 × 删除该行，可继续删除其它行</div>';
  $$("#eeRows .ee-field").forEach(inp=>{
    inp.oninput=()=>{ const r=eeDraft[Number(inp.dataset.idx)||0]; if(r) r[inp.dataset.field]=inp.value; };
  });
  $$("#eeRows .ee-act.rm").forEach(btn=>{
    btn.onclick=()=>{ eeDraft.splice(Number(btn.dataset.idx)||0,1); renderEquipEditRows(); };
  });
}
function closeEquipEdit(){ $("#equipEditModal").classList.remove("show"); }
function saveEquipEdit(){
  if(!eeEq||!eeTag) return;
  eeEq.info[eeTag]=eeDraft.map(r=>({brand:String(r.brand||""),model:String(r.model||""),qty:String(r.qty||"")}));
  persist(); closeEquipEdit(); renderEquipInfoRows(eeKind);
}
click("epCancel",closeEquipPick);
click("epSave",saveEquipPick);
click("fpeCancel",closeFpEquipPick);
click("fpeSave",saveFpEquipPick);
click("fpArchiveBtn",openFpArchivePick);
click("fpArchiveCancel",closeFpArchivePick);
click("eeAdd",()=>{ eeDraft.push({brand:"",model:"",qty:""}); renderEquipEditRows(); });
click("eeMinus",()=>{ eeDelMode=!eeDelMode; $("#eeMinus").textContent=eeDelMode?"完成减少":"减少"; renderEquipEditRows(); });
click("eeOk",saveEquipEdit);
/* v4.87：编辑客户弹窗设备两栏与所属行业/类型同款——只显示已选标签，选择/新增/删除都在弹窗里完成 */
let cuProdEquipTags=[], cuInspectEquipTags=[];
function showPickedTags(sel,arr){
  const box=$(sel); if(!box) return;
  box.innerHTML=arr.length?arr.map(t=>'<span class="chip on">'+escHtml(t)+'</span>').join(""):'<span class="eq-empty">未选择，点击右上「＋ 选择标签」</span>';
}
function renderCuChips(){
  showPickedTags("#cuTypesShown",cuTypes);
  showPickedTags("#cuIndustriesShown",cuIndustries);
  singleChips("#cuValue", VALUE_LEVELS, cuValue, v=>{cuValue=v;renderCuChips();});
}
/* v4.88：客户类型/行业「＋选择标签」弹窗，支持新增与删除标签 */
const CU_PICK_CFG={
  type:{title:"选择客户类型标签",get:()=>cuTypes,opts:()=>TYPE_OPTS,add:addCustTypeTag,ph:"输入新的客户类型标签",save:a=>{cuTypes=a.slice();},del:delCustTypeTag},
  industry:{title:"选择所属行业标签",get:()=>cuIndustries,opts:()=>INDUSTRY_OPTS,add:addIndustryTag,ph:"输入新的行业标签",save:a=>{cuIndustries=a.slice();},del:delIndustryTag}
};
let cuPickKind=null, cuPickDraft=[], cuPickDelMode=false;
function openCustTagPick(kind){
  const cfg=CU_PICK_CFG[kind]; if(!cfg) return;
  cuPickKind=kind; cuPickDelMode=false; cuPickDraft=cfg.get().slice();
  $("#cuTagPickTitle").textContent=cfg.title;
  const delBox=$("#cuTagPickDel"); if(delBox) delBox.style.display="";
  const delBtn=$("#cuTagPickDelBtn"); if(delBtn){ delBtn.textContent="删除标签"; delBtn.classList.remove("on"); }
  renderCustTagPickTags();
  $("#cuTagPickModal").classList.add("show");
}
function renderCustTagPickTags(){
  if(!cuPickKind) return;
  const cfg=CU_PICK_CFG[cuPickKind];
  const delMode=!!(cfg.del&&cuPickDelMode);
  renderVert("#cuTagPickTags", cfg.opts(), cuPickDraft, renderCustTagPickTags, !delMode, {
    addFn:cfg.add, placeholder:cfg.ph, delMode:delMode,
    chipClick:delMode?v=>{
      cfg.del(v);
      const i=cuPickDraft.indexOf(v); if(i>=0) cuPickDraft.splice(i,1);
      toast("已删除标签："+v);
      renderCustTagPickTags();
    }:null
  });
}
function closeCustTagPick(){ $("#cuTagPickModal").classList.remove("show"); }
function saveCustTagPick(){
  if(!cuPickKind) return;
  CU_PICK_CFG[cuPickKind].save(cuPickDraft);
  closeCustTagPick(); renderCuChips();
}
click("cuTypePick",()=>openCustTagPick("type"));
click("cuIndustryPick",()=>openCustTagPick("industry"));
click("cuTagPickDelBtn",()=>{
  const cfg=CU_PICK_CFG[cuPickKind||""]; if(!cfg||!cfg.del) return;
  cuPickDelMode=!cuPickDelMode;
  const b=$("#cuTagPickDelBtn"); if(b){ b.textContent=cuPickDelMode?"完成删除":"删除标签"; b.classList.toggle("on",cuPickDelMode); }
  renderCustTagPickTags();
});
click("cuTagCancel",closeCustTagPick);
click("cuTagSave",saveCustTagPick);
function resetCustForm(){
  cuTypes=[]; cuIndustries=[]; cuValue="B";
  cuProdEquipTags=[]; cuInspectEquipTags=[];
  ["cuName","cuAddress","cuUpstream","cuDownstream","cuWebsite","cuProductInfo","cuIntro"].forEach(id=>$("#"+id).value="");
}
function openCustModal(){
  try{
    editingCustId=null;
    resetCustForm();
    $("#custModalTitle").textContent="新增客户";
    /* v4.88：编辑客户弹窗已彻底移除设备两栏，设备编辑统一在客户详情完成 */
    renderCuChips();
    initRegion();
    $("#custModal").classList.add("show");
    refreshCustTextAreas();
  }catch(err){ console.error("openCustModal",err); toast("打开新增客户窗口失败，请重试"); }
}
function openEditCust(c){
  editingCustId=c.id;
  cuTypes=[...(c.types||[])]; cuIndustries=[...(c.industries||[])]; cuValue=c.value||"B";
  $("#cuName").value=c.name||"";
  const parts=addrParts(c);
  $("#cuAddress").value=parts.detail;
  $("#cuUpstream").value=c.upstream||"";
  $("#cuDownstream").value=c.downstream||"";
  $("#cuWebsite").value=c.website||"";
  $("#cuProductInfo").value=c.productInfo||"";
  $("#cuIntro").value=c.intro||"";
  cuProdEquipTags=[...(ensureEquipInfo(c.prodEquip).tags||[])];
  cuInspectEquipTags=[...(ensureEquipInfo(c.inspectEquip).tags||[])];
  $("#custModalTitle").textContent="编辑客户";
  renderCuChips();
  initRegion();
  fillRegionFromText(parts.region);
  $("#custModal").classList.add("show");
  refreshCustTextAreas();
}
function saveCust(){
  const name=$("#cuName").value.trim();
  if(!name){ toast("请填写公司名称"); return; }
  const region=[$("#cuProvince").value, $("#cuCity").value, $("#cuDistrict").value].filter(Boolean).join("");
  const base={
    name, types:[...cuTypes], industries:[...cuIndustries], value:cuValue,
    region, address:$("#cuAddress").value.trim(), upstream:$("#cuUpstream").value.trim(), downstream:$("#cuDownstream").value.trim(),
    website:$("#cuWebsite").value.trim(), intro:$("#cuIntro").value.trim(),
    productInfo:$("#cuProductInfo").value.trim()
  };
  if(editingCustId!=null){
    const c=CUSTOMERS.find(x=>x.id===editingCustId);
    if(!c){ toast("客户不存在或已被删除"); return; }
    Object.assign(c, base);
    /* v4.77：编辑资料勾选 + 详情页已选标签合并为可用标签，详情页已选标签不被覆盖 */
    const pe=ensureEquipInfo(c.prodEquip), ie=ensureEquipInfo(c.inspectEquip);
    pe.tags=Array.from(new Set([...(cuProdEquipTags||[]), ...(pe.shownTags||[])]));
    ie.tags=Array.from(new Set([...(cuInspectEquipTags||[]), ...(ie.shownTags||[])]));
    syncEquipInfoToTags(pe); syncEquipInfoToTags(ie);
    c.updatedAt=nowStr();
    persist();
    $("#custModal").classList.remove("show");
    toast("客户资料已更新");
    renderChips(); renderCust();
    openDetail(editingCustId);
    return;
  }
  /* 查重：名称去空格小写后相等或互相包含 */
  const norm=s=>String(s||"").replace(/[\s　]/g,"").toLowerCase();
  const n=norm(name);
  const dup=CUSTOMERS.find(c=>{ const m=norm(c.name); return m&&(m===n||m.includes(n)||n.includes(m)); });
  const finishNew=()=>{
    const id=nextId(CUSTOMERS, DELETED.customers);
    const contacts=[];
    CUSTOMERS.push(Object.assign({
      id, contacts, products:[], createdAt:todayStr(), updatedAt:nowStr(),
      prodEquip:{text:"",imgs:[],tags:[...cuProdEquipTags],info:{}}, inspectEquip:{text:"",imgs:[],tags:[...cuInspectEquipTags],info:{}}, needList:[], follow:[], quoteFiles:[], planFiles:[], contractFiles:[]
    }, base));
    persist();
    $("#custModal").classList.remove("show");
    toast("客户已保存");
    renderChips(); renderCust();
    openDetail(id);
  };
  if(dup){ openConfirm("客户可能重复",`已存在相近客户「${dup.name}」，仍要新建客户「${name}」吗？`,"仍要新建",finishNew); return; }
  finishNew();
}
function deleteOpp(){
  const o=OPP.find(x=>x.id===activeOppId);
  if(!o){ toast("项目不存在或已被删除"); return; }
  if(oppLocked(o)){ toast("已归档项目不可删除"); return; }
  openConfirm("删除项目",`确定删除项目「${o.name}」吗？此操作不可恢复。`,"删除",()=>{
    OPP=OPP.filter(x=>x.id!==o.id);
    DELETED.opp[String(o.id)]=nowStr();
    persist();
    scheduleRefresh();
    toast("项目已删除");
    go("opp");
  });
}
function deleteCust(){
  if(!activeCust) return;
  const name=activeCust.name;
  openConfirm("删除客户",`确定删除客户「${name}」吗？联系人、跟进、附件及关联商机将一并删除，此操作不可恢复。`,"删除",()=>{
    const id=activeCust.id;
    /* 先收集被删客户名下的商机 id 再过滤：旧写法在 filter 之后遍历 OPP，
       把删除墓碑错打到所有「保留」商机上，同步时会误删他人商机并让已删商机复活。 */
    const deadOppIds=OPP.filter(o=>o.custId===id).map(o=>String(o.id));
    CUSTOMERS=CUSTOMERS.filter(c=>c.id!==id);
    OPP=OPP.filter(o=>o.custId!==id);
    DELETED.customers[String(id)]=nowStr();
    deadOppIds.forEach(oid=>{ DELETED.opp[oid]=nowStr(); });
    persist();
    scheduleRefresh();
    toast("客户已删除");
    go("cust");
  });
}

/* ===== 新增联系人 ===== */
function allContactTags(key){ const s=new Set(); CUSTOMERS.forEach(c=>{(c.contacts||[]).forEach(x=>{(x[key]||[]).forEach(v=>s.add(v));});}); return [...s]; }
function renderCtChips(){
  multiChips("#ctPersonality", PERSONALITY_OPTS, ctPersonality, v=>{toggleIn(ctPersonality,v);renderCtChips();});
  multiChips("#ctRelation", RELATION_OPTS, ctRelation, v=>{toggleIn(ctRelation,v);renderCtChips();});
  multiChips("#ctStatus", STATUS_OPTS, ctStatus, v=>{toggleIn(ctStatus,v);renderCtChips();});
}
/* v5.02：电话多号码输入行，容器级委托，重建 DOM 后删除仍有效 */
function ctPhoneRowHtml(v){
  return '<div class="ct-phone-row"><input class="ct-phone-input" placeholder="输入电话号码" value="'+escAttr(v||"")+'"><div class="ct-phone-del">删除</div></div>';
}
function renderCtPhoneRows(list){
  const arr=(list&&list.length)?list:[""];
  $("#ctPhones").innerHTML=arr.map(ctPhoneRowHtml).join("");
}
function collectCtPhones(){
  const inputs=$$("#ctPhones .ct-phone-input");
  return splitPhoneNumbers(Array.prototype.map.call(inputs,el=>el.value));
}
function openContactModal(editIdx){
  contactEditIdx = (editIdx==null)?null:editIdx;
  ctPersonality=[]; ctRelation=[]; ctStatus=[]; ctImportance="";
  ["ctNameInput","ctRoleInput","ctEmail"].forEach(id=>$("#"+id).value="");
  $("#contactModalTitle").textContent = contactEditIdx!=null?"编辑联系人":"新增联系人";
  if(contactEditIdx!=null){
    const r=activeCust.contacts[contactEditIdx]; if(!r){contactEditIdx=null;return;}
    $("#ctNameInput").value=r.name||"";
    $("#ctRoleInput").value=r.role||"";
    $("#ctEmail").value=r.email||"";
    ctPersonality=[...(r.personality||[])];
    ctRelation=[...(r.relation||[])];
    ctStatus=[...(r.status||[])];
    ctImportance=r.importance||"";
  }
  renderCtPhoneRows(contactEditIdx!=null?contactPhones(activeCust.contacts[contactEditIdx]):[""]);
  renderCtChips();
  try{ window.__f512ResetImp&&window.__f512ResetImp(); }catch(e){}
  $("#contactModal").classList.add("show");
}
function saveContact(){
  const name=$("#ctNameInput").value.trim();
  if(!name){ toast("请填写联系人姓名"); return; }
  /* v3.85：prevCompany / companyHistory 不再由表单写入（只读，仅 execTransfer 追加），
     编辑时 Object.assign 不会覆盖已有转移历史与旧字段。 */
  const phones=collectCtPhones();
  const data={name, role:$("#ctRoleInput").value.trim(), phone:phones.join("、"), phones, email:$("#ctEmail").value.trim(), personality:[...ctPersonality], relation:[...ctRelation], status:[...ctStatus], importance:ctImportance};
  if(contactEditIdx!=null){
    Object.assign(activeCust.contacts[contactEditIdx],data);
    toast("联系人已更新");
  } else {
    activeCust.contacts.push(Object.assign({cardFront:"",cardBack:"",companyHistory:[],prevCompany:""},data));
    toast("联系人已保存");
  }
  activeCust.updatedAt=nowStr();
  persist();
  $("#contactModal").classList.remove("show");
  openDetail(activeCust.id);
}

/* ===== 从手机通讯录导入联系人（仅安卓原生壳可用） ===== */
let cpContacts=[], cpLoading=false, cpLoaded=false;
const CP_LIMIT=200; /* 大通讯录只渲染前 200 条，其余靠搜索缩小范围 */
function cpHint(text){ $("#cpList").innerHTML='<div class="cp-loading">'+text+'</div>'; }
function renderCpList(){
  const q=($("#cpSearch").value||"").trim().toLowerCase();
  /* 保留在原始 cpContacts 中的下标，避免搜索过滤后按下标错填 */
  const rows=cpContacts.map((c,idx)=>({c,idx})).filter(x=>!q||(x.c.name||"").toLowerCase().includes(q)||(x.c.phone||"").includes(q));
  const view=rows.slice(0,CP_LIMIT);
  const more=rows.length>CP_LIMIT?`<div class="cp-more">共 ${rows.length} 位，显示前 ${CP_LIMIT} 位，可输入姓名或电话缩小范围</div>`:"";
  $("#cpList").innerHTML= view.length? view.map(x=>`
    <div class="c-row" data-idx="${x.idx}">
      <div class="c-row-main"><div class="cn">${x.c.name||"未命名"}</div><div class="cr">${x.c.phone||"无电话"}${x.c.email?" · "+x.c.email:""}</div></div>
    </div>`).join("")+more : '<div class="follow-empty">'+(cpContacts.length?"无匹配联系人":"通讯录为空")+'</div>';
}
function pickCpContact(c){
  if(!c) return;
  $("#ctNameInput").value=c.name||"";
  renderCtPhoneRows(splitPhoneNumbers(c.phone));
  $("#ctEmail").value=c.email||"";
  $("#contactPickerModal").classList.remove("show");
  toast("已填入通讯录信息，可继续补充职务等资料");
}
/* 列表点击走容器委托：innerHTML 重建后绑定不丢，避免点到已分离节点而无反应 */
function bindCpListDelegation(){
  const box=$("#cpList");
  if(!box||box._cpBound) return;
  box._cpBound=true;
  box.addEventListener("click",e=>{
    const row=e.target.closest(".c-row");
    if(!row) return;
    e.stopPropagation();
    pickCpContact(cpContacts[+row.dataset.idx]);
  });
}
async function openContactPicker(){
  if(cpLoading) return; /* 防重复触发，避免连点造成并发竞态 */
  const p=crmContactsPlugin();
  if(!p){ toast("当前为网页版，无法读取手机通讯录，请手动添加"); return; }
  if(typeof p.list!=="function"){ toast("通讯录暂不可用，请手动添加"); return; }
  const modal=$("#contactPickerModal");
  $("#cpSearch").value="";
  /* 先把弹层显示出来，再慢慢读通讯录：点击后立刻有反馈，不再像卡住 */
  modal.classList.add("show");
  if(cpLoaded) renderCpList(); else cpHint("正在读取通讯录…");
  cpLoading=true;
  try{
    const res=await p.list();
    cpContacts=(res&&res.contacts)||[];
    cpLoaded=true;
    if(modal.classList.contains("show")) renderCpList();
  }catch(e){
    if(!cpLoaded) cpHint("通讯录读取失败："+(e&&e.message?e.message:"未授权或不可用"));
    else toast("通讯录刷新失败，仍显示上次读取结果");
  }finally{
    cpLoading=false;
  }
}


/* ===== 新增商机项目 ===== */
let opScheme=[], opProbSel="", opResultTags=[], opDrawings=[], opDrawingText="", opDemoTags=[], oppEditId=null;
function renderOppCustList(){
  const q=($("#opCustSearch").value||"").trim().toLowerCase();
  const box=$("#opCustList");
  if(!q){ box.innerHTML=""; return; }
  const starts=CUSTOMERS.filter(c=>c.name.toLowerCase().startsWith(q));
  const contains=CUSTOMERS.filter(c=>!c.name.toLowerCase().startsWith(q)&&c.name.toLowerCase().includes(q));
  const hits=starts.concat(contains).slice(0,2);
  box.innerHTML = hits.length? hits.map(c=>`
    <div class="pick-item" data-id="${c.id}">${escHtml(c.name)}</div>`).join("")
    : `<div class="pick-empty">无匹配客户</div>`;
  $$("#opCustList .pick-item").forEach(el=>el.onclick=()=>{
    const c=CUSTOMERS.find(x=>x.id===+el.dataset.id); if(!c) return;
    $("#opCust").value=String(c.id);
    $("#opCustSearch").value=c.name;
    $("#opCustList").innerHTML="";
    fillOppContact();
  });
}
function fillOppCust(){
  $("#opCust").value="";
  $("#opCustSearch").value="";
  renderOppCustList();
}
function fillOppContact(){
  const cid=+$("#opCust").value;
  const cust=CUSTOMERS.find(c=>c.id===cid);
  const names=cust?cust.contacts.map(x=>x.name):[];
  ["#opContact","#opDecision"].forEach(sel=>{
    $(sel).innerHTML=`<option value="">请选择</option>`+names.map(n=>`<option value="${n}">${n}</option>`).join("");
  });
}
function renderOpScheme(){
  multiChips("#opScheme", ["认同","不认同"], opScheme, v=>{toggleIn(opScheme,v);renderOpScheme();});
}
function renderOpProb(){
  $("#opProbChips").innerHTML=PROB_OPTS.map(p=>`<div class="chip ${p===opProbSel?'on':''}" data-p="${p}">${p}</div>`).join("");
  $$("#opProbChips .chip").forEach(ch=>ch.onclick=()=>{ opProbSel=ch.dataset.p; renderOpProb(); });
}
/* v4.65：是否需要演示（多选，固定四个标签） */
function renderOpDemo(){
  multiChips("#opDemo", DEMO_OPTS, opDemoTags, v=>{ toggleIn(opDemoTags,v); renderOpDemo(); });
}
/* 项目结果改为单选：只有「成功 / 失败」两种终态，标记完成时必须选一个。
   再点一次同一项可取消，便于改回未结束。 */
function renderOpResult(){
  singleChips("#opResult", ["成功","失败"], opResultTags[0]||"", v=>{
    opResultTags = (opResultTags[0]===v) ? [] : [v];
    renderOpResult();
  });
}
function renderOppDrawings(gallerySel, arr, editable){
  const gal=$(gallerySel);
  if(!gal) return;
  gal.innerHTML = arr.map((p,i)=>imgCell(p,i)).join("") + (editable?`<div class="gph" data-add="1">${phIcon()}+ 添加</div>`:"");
  const addCell=gal.querySelector(".gph[data-add]");
  if(addCell) addCell.onclick=()=>pickImage(list=>{ pickedList(list).forEach(d=>arr.push(d)); renderOppDrawings(gallerySel,arr,editable); });
  $$(gallerySel+" .gph[data-idx]").forEach(el=>{
    el.onclick=()=>openImgPreview(arr, +el.dataset.idx);
    const del=el.querySelector(".gph-del");
    if(del){
      if(editable) del.onclick=(e)=>{
        e.stopPropagation();
        openConfirm("删除图纸","确定删除这张图纸吗？","删除",()=>{ arr.splice(+el.dataset.idx,1); renderOppDrawings(gallerySel,arr,editable); });
      };
      else del.style.display="none";
    }
  });
}
/* 编辑弹窗：所在栏可手动指定（最终处置权），下方提示自动判定结果 */
function updateOpBucketHint(){
  const sel=$("#opBucket"), hint=$("#opBucketHint");
  if(!sel||!hint) return;
  const done=$("#opGroup").value==="完成";
  sel.disabled=done;
  if(done){
    hint.textContent="已结束：由「项目结果」决定进入「结束项目」大框（成功 / 失败）";
    return;
  }
  const fake={projTime:$("#opTime").value, result:null, resultTags:[]};
  hint.textContent = sel.value
    ? "已手动固定到「"+sel.value+"」，不再随项目时间自动跳栏；选「自动」可恢复"
    : "自动判定 → " + bucketOf(fake) + "（也可手动指定最终放置栏）";
}

function openOppModal(editId){
  if(editId){ const _o=OPP.find(x=>x.id===editId); if(_o&&oppLocked(_o)){ toast("已归档项目不可再修改"); return; } }
  try{
  oppEditId = editId||null;
  opScheme=[]; opProbSel=""; opResultTags=[]; opDrawings=[]; opDrawingText=""; opDemoTags=[];
  ["opName","opTime","opBudget","opContent","opAmount","opComp","opWork","opReport"].forEach(id=>$("#"+id).value="");
  $("#opDrawingText").value="";
  fillOppCust(); fillOppContact(); renderOpScheme(); renderOpProb(); renderOpResult(); renderOpDemo();
  $("#opGroup").innerHTML='<option>进行中</option><option>完成</option>';
  $("#opBucket").innerHTML='<option value="">自动（按项目时间）</option>'+OPP_BUCKETS.map(b=>`<option value="${b}">固定到：${b}</option>`).join("");
  $("#opBucket").value="";
  $("#oppModalTitle").textContent = oppEditId?"编辑商机项目":"新增商机项目";
  if(oppEditId){
    const o=OPP.find(x=>x.id===oppEditId); if(!o){ oppEditId=null; return; }
    $("#opName").value=o.name||"";
    $("#opContent").value=o.content||"";
    $("#opCust").value=String(o.custId||"");
    const cust=CUSTOMERS.find(c=>c.id===o.custId);
    $("#opCustSearch").value=cust?cust.name:"";
    opScheme=[...(o.schemeStatus||[])];
    opProbSel=o.prob||"";
    opResultTags=[...(o.resultTags||[])];
    opDemoTags=[...(o.demoStatus||[])];
    $("#opTime").value=o.projTime||"";
    $("#opBudget").value=(typeof o.budget==="number")?o.budget:"";
    $("#opAmount").value=(typeof o.amount==="number")?o.amount:"";
    $("#opComp").value=(o.competitors||[]).map(x=>(x.name||"")+(x.solution?"："+x.solution:"")).join("；");
    $("#opWork").value=o.workDone||"";
    $("#opReport").value=o.reportStatus||"";
    $("#opGroup").value=oppEndResult(o)?"完成":"进行中";   /* 结束态唯一依据=项目结果，时间栏默认自动、可手动固定 */
    $("#opBucket").value=(OPP_BUCKETS.indexOf(String(o.pinnedBucket||""))>=0)?o.pinnedBucket:"";
    fillOppContact();
    $("#opContact").value=o.contactPerson||"";
    $("#opDecision").value=o.decisionMaker||"";
    opDrawings=Array.isArray(o.drawings)?o.drawings.slice():[];
    opDrawingText=o.drawingText||"";
    $("#opDrawingText").value=opDrawingText;
    renderOpScheme(); renderOpProb(); renderOpResult(); renderOpDemo();
  }
  renderOppDrawings("#opDrawingGallery", opDrawings, true);
  $("#opTime").onchange=updateOpBucketHint;
  $("#opGroup").onchange=updateOpBucketHint;
  $("#opBucket").onchange=updateOpBucketHint;
  updateOpBucketHint();
  $("#oppModal").classList.add("show");
  try{ autoGrow($("#opContent")); autoGrow($("#opComp")); autoGrow($("#opWork")); }catch(e){}
  }catch(err){ console.error("openOppModal",err); toast("打开新增商机窗口失败，请重试"); }
}
function _parseCompetitors(txt){
  return String(txt||"").split(/[；;]/).map(x=>x.trim()).filter(Boolean).map(x=>{
    const i=x.indexOf("："); return i>0?{name:x.slice(0,i),solution:x.slice(i+1)}:{name:"",solution:x};
  });
}
function saveOpp(){
  const name=$("#opName").value.trim();
  if(!name){ toast("请填写项目名称"); return; }
  const cid=+$("#opCust").value;
  const compText=$("#opComp").value.trim();
  const amtRaw=$("#opAmount").value.trim();
  const amt=amtRaw===""?null:parseFloat(amtRaw);
  const budRaw=$("#opBudget").value.trim();
  const bud=budRaw===""?null:parseFloat(budRaw);
  const data={
    name, projTime:$("#opTime").value, custId:cid||null, content:$("#opContent").value.trim(),
    contactPerson:$("#opContact").value, decisionMaker:$("#opDecision").value,
    schemeStatus:[...opScheme],
    amount:(amt!=null&&!isNaN(amt))?amt:null,
    budget:(bud!=null&&!isNaN(bud))?bud:null,
    competitors: compText?_parseCompetitors(compText):[],
    prob:opProbSel, workDone:$("#opWork").value.trim(),
    reportStatus:$("#opReport").value.trim(),
    demoStatus:[...opDemoTags],
    resultTags:[...opResultTags],
    drawings:opDrawings.map(x=>Object.assign({},x)),
    drawingText:$("#opDrawingText").value.trim(),
    group:$("#opGroup").value,
    pinnedBucket:(function(){ const bv=$("#opBucket").value; return OPP_BUCKETS.indexOf(bv)>=0?bv:""; })()
  };
  /* 归档结果统一在这里算，新建与编辑都生效。
     强制选结果：标记「完成」必须选定成功或失败，杜绝无结果的结束态；
     从「完成」改回进行中时同步清空结果标签，避免状态矛盾。 */
  if(data.group==="完成" && !(data.resultTags[0]==="成功"||data.resultTags[0]==="失败")){
    toast("项目标记为「完成」时，请选择项目结果：成功 或 失败"); return;
  }
  data.result=oppResultOf(data.group, data.resultTags);
  /* 结果标签收敛为单选后的唯一值，避免旧备份 ["成功","延期"] 与单选 UI / 详情页互相矛盾；
     非完成态清空标签；完成态不保留手动固定栏（结束项目不参与时间栏）。 */
  data.resultTags=data.result?[data.result]:[];
  if(data.group==="完成") data.pinnedBucket="";
  if(oppEditId){
    const o=OPP.find(x=>x.id===oppEditId);
    if(!o){ toast("商机不存在或已被删除"); return; }
    Object.assign(o,data);
    o.updatedAt=nowStr();
    toast("商机已更新");
  } else {
    const newId=nextId(OPP, DELETED.opp);
    OPP.push(Object.assign({id:newId, result:null, summary:"", createdAt:nowStr(), updatedAt:nowStr()},data));
    toast("商机已保存");
  }
  persist();
  $("#oppModal").classList.remove("show");
  renderOpp();
  if(oppEditId) openOppDetail(oppEditId);
}

/* ===== 备份导出 / 导入迁移包 ===== */
/* v4.62：并行预取媒体文件。旧版逐个 await fs.readFile（每个都是一次原生桥往返），
   几十个附件就要串行等几十次；现在同一批 8 个并发读取，备份准备时间大幅缩短。 */
async function inlineMedia(node){
  if(node==null||typeof node!=="object") return;
  if(Array.isArray(node)){
    for(let i=0;i<node.length;i+=8){
      await Promise.all(node.slice(i,i+8).map(x=>inlineMedia(x)));
    }
    return;
  }
  if(node.kind==="file"&&node.ref){
    const fs=fsPlugin();
    if(fs){
      try{
        const r=await withTimeout(fs.readFile({path:node.ref, directory:"Documents"}), 8000, null);
        const b64=(r&&r.data)||"";
        if(b64){ node.kind="data"; node.data="data:"+mimeOf(node.ref)+";base64,"+b64; delete node.ref; }
      }catch(e){}
    }
    return;
  }
  const keys=Object.keys(node);
  for(let i=0;i<keys.length;i+=8){
    await Promise.all(keys.slice(i,i+8).map(k=>inlineMedia(node[k])));
  }
}
/* v3.97：可显示的预览图（≤900px），存 IndexedDB，点开大图不依赖文件系统 */
/* v4.00：长边压到 maxSide 的 JPEG。导入的照片/图片默认走这条，落盘的就是压缩版，
   161MB 备份一般能压到 20~30MB，手机空间和后续备份体积都跟着降。 */
function makePreview(dataUrl, maxSide, quality){
  return new Promise((resolve)=>{
    try{
      const img=new Image();
      img.onload=()=>{
        try{
          const m=Math.max(320, Number(maxSide)||1600), q=Number(quality)||0.78;
          const iw=img.width||m, ih=img.height||m, longest=Math.max(iw,ih);
          const scale=Math.min(1, m/longest);
          const w=Math.max(1,Math.round(iw*scale)), h=Math.max(1,Math.round(ih*scale));
          const cv=document.createElement("canvas"); cv.width=w; cv.height=h;
          const ctx=cv.getContext("2d");
          ctx.fillStyle="#fff"; ctx.fillRect(0,0,w,h);      /* 透明底图转白底，避免存成黑块 */
          ctx.drawImage(img,0,0,w,h);
          resolve(cv.toDataURL("image/jpeg", q));
        }catch(e){ resolve(""); }
      };
      img.onerror=()=>resolve("");
      img.src=dataUrl;
    }catch(e){ resolve(""); }
  });
}
/* 把 data URL 压成真正的小缩略图（宽度 ≤160px，JPEG 质量 0.5），约几 KB。
   失败时退回一个极短的占位 data URL，绝不把完整大图留在主库里。 */
function makeTinyThumb(dataUrl){
  return new Promise((resolve)=>{
    try{
      const img=new Image();
      img.onload=()=>{
        try{
          const maxW=160, scale=Math.min(1,maxW/(img.width||maxW)), w=Math.max(1,Math.round((img.width||maxW)*scale)), h=Math.max(1,Math.round((img.height||maxW)*scale));
          const cv=document.createElement("canvas"); cv.width=w; cv.height=h;
          cv.getContext("2d").drawImage(img,0,0,w,h);
          resolve(cv.toDataURL("image/jpeg",0.5));
        }catch(e){ resolve("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="); }
      };
      img.onerror=()=>resolve("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==");
      img.src=dataUrl;
    }catch(e){ resolve("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="); }
  });
}
/* inlineMedia 的逆操作：导入备份时把内联 base64 大图外置到原生媒体文件，
   大幅缩小主库 JSON，规避超大字符串在 WebView JS bridge 上写盘失败的问题。
   仅原生端执行；缩略图压成真正的小图后内嵌，以便列表/详情即时显示。 */
async function externalizeBackupMedia(node){
  const fs=fsPlugin();
  if(!fs || !IS_NATIVE) return;                 /* 浏览器/桌面端：保持内嵌，无需外置 */
  if(node==null || typeof node!=="object") return;
  if(Array.isArray(node)){ for(const x of node) await externalizeBackupMedia(x); return; }
  if(node.kind==="data" && typeof node.data==="string" && node.data.indexOf("data:")===0){
    /* 附件（方案/合同/图纸等）不是图片：按原扩展名落盘，不能走缩略图通道 */
    if(node.name || node.ext){
      const meta={name:node.name, ext:node.ext, date:node.date, size:node.size};
      const savedF=await mediaSaveFile(meta, node.data);
      if(savedF && savedF.kind==="file"){ node.kind="file"; node.ref=savedF.ref; delete node.data; }
      return;
    }
    const full=node.data;
    /* 所有 data 大图都外置；仅极小的真·缩略图（<4KB）保留内嵌 */
    if(full.length<=4*1024) return;
    const tiny=await makeTinyThumb(full);
    const saved=await mediaSaveImage(tiny, full);
    if(saved && saved.kind==="file"){
      node.kind="file"; node.ref=saved.ref; node.thumb=tiny; delete node.data;
      window.__extDone=(window.__extDone||0)+1;
      if(window.__extDone%25===0){ try{ toast("正在整理备份图片：已处理 "+window.__extDone+" 张…"); }catch(e){} }
      if(window.__extDone%40===0){ await new Promise(r=>setTimeout(r,0)); }   /* 让出主线程，避免界面假死 */
      return;                                   /* 已转成引用，勿再递归其字段 */
    }
  }
  for(const k in node) await externalizeBackupMedia(node[k]);
}
const EXPORTS_DIR=LUTAI_FOLDER;              // v4.49：统一存到手机「鹿台专用」文件夹
const LEGACY_EXPORTS_DIR="crm-exports";      // v4.48 及更早的英文目录，读取时兼容回退
const BACKUP_FILE="鹿台备份.json";           // 固定文件名：最新备份直接覆盖旧备份
const BACKUP_PATH_DISPLAY="本机文档 / " + LUTAI_FOLDER + " / " + BACKUP_FILE; // 展示用固定地址
/* 兼容：优先在新目录读取，失败再回退旧英文目录，避免升级后看不到旧备份/导出 */
async function _appExportRead(fs, relName, method){
  try{ return await fs[method]({path:EXPORTS_DIR+"/"+relName, directory:"Documents"}); }
  catch(e){ try{ return await fs[method]({path:LEGACY_EXPORTS_DIR+"/"+relName, directory:"Documents"}); }catch(e2){ throw e2; } }
}
const EXPORT_LOC_KEY="crm_export_loc_v1";
const EXPORT_HIST_KEY="crm_export_history_v1";
function getExportLoc(){ try{ return localStorage.getItem(EXPORT_LOC_KEY)||"dl"; }catch(e){ return "dl"; } }
function setExportLoc(v){ try{ localStorage.setItem(EXPORT_LOC_KEY,v); }catch(e){} }
function readExportHistory(){ try{ return JSON.parse(localStorage.getItem(EXPORT_HIST_KEY)||"[]"); }catch(e){ return []; } }
function writeExportHistory(h){ try{ localStorage.setItem(EXPORT_HIST_KEY, JSON.stringify(h.slice(-50))); }catch(e){} }
function pushExportHistory(rec){ let h=readExportHistory().filter(x=>x.name!==rec.name); h.unshift(rec); writeExportHistory(h); } /* 同名只留最新一条：固定备份文件始终只有一份 */
/* v4.57：把「鹿台专用」文件夹里的导出文件包装成标准附件对象，
   这样「打开 / 转发 / 下载」可直接复用附件操作弹层的成熟链路。
   kind:'file' + dir:'Documents' 让 fileDataUrl→mediaResolve 能从 EXPORTS_DIR 读到原始字节。 */
function exportFileAsAttachment(name){
  return {name:name, kind:"file", ref:EXPORTS_DIR+"/"+name, dir:"Documents"};
}
/* v4.57：删除「鹿台专用」文件夹里的导出文件（新目录 + 旧目录都删），并从历史记录移除 */
async function deleteAppExport(name){
  const fs=fsPlugin();
  if(fs){
    for(const d of [EXPORTS_DIR, LEGACY_EXPORTS_DIR]){
      try{ await fs.deleteFile({path:d+"/"+name, directory:"Documents"}); }catch(e){}
    }
  }
  try{ writeExportHistory(readExportHistory().filter(x=>x.name!==name)); }catch(e){}
}
function blobToB64(blob){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>{ const u=r.result||""; res(u.indexOf(",")>=0?u.split(",")[1]:u); }; r.onerror=()=>rej(r.error); r.readAsDataURL(blob); }); }
/* v4.57：给任意 Promise 加超时，防止单个原生 I/O 挂起拖死整条备份链。
   超时后按 fallback 值继续，保证流程一定能走到 finally 复位忙碌锁。 */
function withTimeout(p, ms, fallback){
  let t=null;
  const guard=new Promise(res=>{ t=setTimeout(()=>res({__timeout:true, value:fallback}), ms); });
  return Promise.race([Promise.resolve(p).then(v=>({value:v})), guard]).then(r=>{
    try{ if(t) clearTimeout(t); }catch(e){}
    return r&&r.__timeout ? fallback : (r?r.value:fallback);
  }).catch(()=>{ try{ if(t) clearTimeout(t); }catch(e){} return fallback; });
}
/* v4.58：系统「另存为」——弹出系统文件夹选择器（ACTION_CREATE_DOCUMENT），让用户自己
   挑保存位置。原生 LutaiNative.saveAs(rel, name) 是【同步返回、不阻塞】的：它只在 UI
   线程投递一个 runnable 去弹系统界面，用户选好后由原生把已落盘的源文件复制过去。
   与「下载附件」用的是同一套原生能力，已长期稳定运行。
   返回 true  = 已成功拉起系统界面（文案提示用户去系统界面选择即可）；
   返回 false = 原生不可用（调用方回退到应用内固定目录 / 系统下载）。
   保活：_extBusy(true) 让原生 onStop 不结束进程；原生 saveAs 内部也会自设 EXTERNAL，
   onActivityResult（用户选完）后自行复位。 */
/* ===== v4.64 快速另存：先弹系统界面，后台生成，选完再提交 =====
   老流程 saveAs 必须等文件完全写好才弹系统界面，附件多时要等几十秒。
   新流程拆成两步：
     ① fastSave(name) —— 瞬时弹出系统文件夹界面让用户选位置（不要求源文件存在）；
     ② 后台继续生成备份文件，写好后 commitFast(rel) 把源文件交给原生；
   用户在系统界面选位置的几秒正好用来写文件，两件事并行，点一下立即弹界面。
   原生侧 fastCommit 会等「URI 已选 + 文件已就绪」两者齐备再真正复制，覆盖两种时序。 */
function nativeFastAvailable(){
  return !!(IS_NATIVE && window.LutaiNative && typeof window.LutaiNative.fastSave==="function"
            && typeof window.LutaiNative.commitFast==="function");
}
function fastSaveOpen(name){
  if(!nativeFastAvailable()) return false;
  try{
    window.__saveErr="";
    try{ _extBusy(true); }catch(e){}
    window.__lutaiExporting=true;   /* 系统界面期间跳过切后台的整库序列化 */
    const r=String(window.LutaiNative.fastSave(String(name)));
    return r==="OK" || r==="ok";
  }catch(e){ window.__saveErr=String((e&&e.message)||e); return false; }
}
function fastSaveCommit(rel){
  if(!nativeFastAvailable()) return false;
  try{
    const r=String(window.LutaiNative.commitFast(String(rel)));
    return r==="OK" || r==="ok";
  }catch(e){ return false; }
}
function pickSaveFolder(rel, name){
  if(!IS_NATIVE || !window.LutaiNative || typeof window.LutaiNative.saveAs!=="function") return false;
  try{
    /* v4.60：先用原生 probe 确认文件真被原生看到，避免 NOFILE 时系统界面根本不弹 */
    if(typeof window.LutaiNative.probe==="function"){
      const p=String(window.LutaiNative.probe(rel)||"");
      if(!p || p==="NOFILE"){ window.__saveErr="NOFILE"; return false; }
    }
    window.__saveErr="";
    /* v4.63：标记"正在导出"。系统文件夹弹出会让页面切后台，触发 persistNow() 对整库
       做同步 JSON.stringify（大库 200~800ms）+ 几十次原生桥分片写，与备份写盘抢通道，
       这正是"点打开文件夹后要等很久才弹出系统界面"的元凶。备份文件本身已是最新快照，
       导出期间切后台无需再重复落盘，跳过它。回到前台时清除标记。 */
    window.__lutaiExporting=true;
    try{ _extBusy(true); }catch(e){}   /* 系统界面弹出期间禁止原生后台结束进程 */
    const r=String(window.LutaiNative.saveAs(rel, name));
    if(r==="OK" || r==="ok" || r==="PENDING_SAVE") return true;
    window.__saveErr=r;
  }catch(e){ window.__saveErr=String((e&&e.message)||e); }
  return false;
}
/* v4.60：写源文件并严格校验。文本用 UTF-8 直接写，避免整包 JSON 再转成 base64
   时在 WebView 里多出约 1/3 的内存拷贝（这是「备份后过一会自动退出」的主因）。
   写完后用 native probe 再确认一次，确保系统另存一定能找到源文件。 */
async function writeExportSource(fs, rel, data, encoding, ms){
  if(!fs) return "";
  const dirs=["DATA","Documents","CACHE"];
  for(const d of dirs){
    try{
      const opt={path:rel, data:data, directory:d, recursive:true};
      if(encoding) opt.encoding=encoding;   /* 二进制(base64)不传，保持插件默认 Base64 */
      const ok=await withTimeout(
        Promise.resolve(fs.writeFile(opt))
          /* stat 只是额外确认；插件不支持或读不到时不影响「写成功」的判定 */
          .then(()=>{ try{ return Promise.resolve(fs.stat({path:rel, directory:d})).catch(()=>true); }catch(e){ return true; } })
          .then(()=>true).catch(()=>false),
        ms||45000, false);
      if(ok===true) return d;
    }catch(e){}
  }
  return "";
}
/* v4.61：分片流式写 JSON —— 备份后自动退出的内存层根治。
   旧做法把整包 JSON（含全部图片 base64，可达上百 MB）一次性 JSON.stringify 后
   经 WebView↔原生桥交给插件写盘，JS 字符串 + JNI 拷贝 + Java String 同时驻留，
   峰值内存是备份体积的 3~4 倍，低内存机型直接被系统杀进程（表现为"过一会自动退出"）。
   现在逐字段 / 逐数组元素序列化，每片 ≤512KB 用 appendFile(UTF-8) 追加，
   峰值内存与备份总大小无关；每片之间让出主线程，界面始终可响应。 */
async function writeJsonStreamChecked(fs, rel, value){
  if(!fs || typeof fs.appendFile!=="function") return "";
  /* v4.63：分片 512KB → 2MB。appendFile 每片都是一次 WebView↔原生桥往返，
     100MB 备份从约 200 次降到约 50 次；2MB 远低于实测 5MB 的桥接载荷上限，
     同时峰值内存仍只多一片字符串，不会退回 v4.59 整包过桥的 OOM 老路。 */
  const CH=2*1024*1024;
  let dir="";
  for(const d of ["DATA","Documents","CACHE"]){
    try{
      const ok=await withTimeout(
        Promise.resolve(fs.writeFile({path:rel, data:"", directory:d, recursive:true, encoding:"UTF-8"}))
          .then(()=>true).catch(()=>false), 15000, false);
      if(ok===true){ dir=d; break; }
    }catch(e){}
  }
  if(!dir) return "";
  let buf="";
  const flush=async()=>{
    if(!buf) return true;
    const part=buf; buf="";
    /* v4.63：appendFile 是异步原生桥，不阻塞主线程。去掉 withTimeout（每片建一个
       15 秒定时器再 clear，上百片就是上百次无谓调度）和让出定时器，进一步压缩写盘耗时。 */
    try{ await fs.appendFile({path:rel, data:part, directory:dir, encoding:"UTF-8"}); return true; }
    catch(e){ return false; }
  };
  const emit=async(s)=>{
    buf+=s;
    if(buf.length>=CH){ if(!(await flush())) throw new Error("write failed"); }
  };
  const emitStr=async(s)=>{
    if(s.length<=CH){ await emit(s); return; }
    for(let i=0;i<s.length;i+=CH) await emit(s.slice(i,i+CH));
  };
  async function walk(v){
    if(v===null||v===undefined){ await emit("null"); return; }
    const t=typeof v;
    if(t==="string"||t==="number"||t==="boolean"){
      const s=JSON.stringify(v);
      if(s===undefined){ await emit("null"); return; }
      await emitStr(s); return;
    }
    if(t!=="object"){ await emit("null"); return; }
    if(Array.isArray(v)){
      await emit("[");
      for(let i=0;i<v.length;i++){ if(i) await emit(","); await walk(v[i]); }
      await emit("]"); return;
    }
    await emit("{");
    let first=true;
    for(const k in v){
      if(!Object.prototype.hasOwnProperty.call(v,k)) continue;
      const val=v[k];
      if(val===undefined) continue;
      if(!first) await emit(",");
      first=false;
      await emitStr(JSON.stringify(k));
      await emit(":");
      await walk(val);
    }
    await emit("}");
  }
  try{
    await walk(value);
    return (await flush()) ? dir : "";
  }catch(e){ return ""; }
}
/* loc=app 写应用文档目录（可在「打开」中查看）；loc=dl 走系统下载 / 分享 */
async function saveExportFile(filename, blob, type, loc){
  const fs=fsPlugin();
  if(loc==="app" && fs){
    try{
      const b64=await blobToB64(blob);
      await fs.writeFile({path:EXPORTS_DIR+"/"+filename, data:b64, directory:"Documents", recursive:true});
      pushExportHistory({name:filename, type:type||"", date:nowStr(), loc:"app"});
      return "app";
    }catch(e){ /* 落盘失败回退系统下载 */ }
  }
  pushExportHistory({name:filename, type:type||"", date:nowStr(), loc:"dl"}); /* 先记录，保证文件夹视图可见 */
  try{
    if(window.LutaiNative && typeof window.LutaiNative.downloadBlob==="function"){
      await window.LutaiNative.downloadBlob(blob, filename, {title:filename, text:"鹿台导出文件"});
    }else{
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a"); a.href=url; a.download=filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),500);
    }
  }catch(e){}
  return "dl";
}
let locPending=null;
async function openLocModal(){
  /* 固定保存地址，不可更改；仅展示路径，供后期查看文件所在位置 */
  const pv=$("#locPathVal"), pf=$("#locPathFile");
  let realPath=BACKUP_PATH_DISPLAY;
  const fs=fsPlugin();
  if(fs && fs.getUri){
    try{
      const u=await _appExportRead(fs, BACKUP_FILE, "getUri");
      if(u && u.uri) realPath=u.uri;
    }catch(e){}
  }
  if(pv) pv.textContent=realPath;
  if(pf) pf.textContent="固定文件名："+BACKUP_FILE+"（每次备份自动覆盖，始终只保留最新一份）";
  const sb=$("#locShareBtn");
  if(sb) sb.onclick=()=>shareBackupFile();
  $("#locModal").classList.add("show");
}
/* v3.90：备份只躺在应用目录里，卸载即删；这里再给一个「发送到微信/其他应用」的出口 */
async function shareBackupFile(){
  try{
    const fs=fsPlugin();
    let blob=null, name=BACKUP_FILE;
    if(fs){
      try{
        const r=await _appExportRead(fs, BACKUP_FILE, "readFile");
        const b64=(r&&r.data)||"";
        if(b64){
          const bin=atob(b64), arr=new Uint8Array(bin.length);
          for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
          blob=new Blob([arr],{type:"application/json"});
        }
      }catch(e){}
    }
    if(!blob){ toast("还没有可发送的备份文件，请先点「备份数据」"); return; }
    if(window.LutaiNative && typeof window.LutaiNative.downloadBlob==="function"){
      _extBusy(true);
      const ok=await window.LutaiNative.downloadBlob(blob, name, {title:"鹿台备份包", text:"鹿台客户数据备份"});
      if(!ok) toast("分享已取消或失败");
      return;
    }
    const file=new File([blob], name, {type:"application/json"});
    if(navigator.canShare && navigator.canShare({files:[file]})){
      _extBusy(true);               /* 分享面板打开期间不算退出 */
      try{ await navigator.share({files:[file], title:"鹿台备份包", text:"鹿台客户数据备份"}); }finally{ _extBusy(false); }
      toast("已调用系统分享");
    }else{
      toast("当前系统不支持文件分享，请在「打开」里用文件管理器复制到微信");
    }
  }catch(e){ /* 用户取消分享不算失败 */ }
}
function closeLocModal(){ $("#locModal").classList.remove("show"); locPending=null; }
async function openAppExport(name){
  const fs=fsPlugin();
  if(!fs){ toast("当前环境无法读取应用目录"); return; }
  /* 优先用系统查看器打开文件所在位置：getUri 后交给系统 ACTION_VIEW */
  if(fs.getUri){
    try{
      const u=await _appExportRead(fs, name, "getUri");
      if(u && u.uri){ _extBusy(true); if(window.LutaiNative) window.LutaiNative.openExternal(u.uri, name); else window.open(u.uri,"_system"); return; }
    }catch(e){}
  }
  try{
    const r=await _appExportRead(fs, name, "readFile");
    const b64=(r&&r.data)||"";
    if(!b64){ toast("文件内容为空"); return; }
    const url="data:"+mimeOf(name)+";base64,"+b64;
    const a=document.createElement("a"); a.href=url; a.download=name;
    document.body.appendChild(a); a.click(); a.remove();
  }catch(e){ toast("文件读取失败"); }
}
const FOLDER_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
/* 打开保存位置所在的文件夹：优先用系统文件管理器（部分机型支持），并在应用内展示文件夹视图 */
async function openExportFolder(){
  const fs=fsPlugin();
  if(fs && fs.getUri){
    try{
      /* 目录本身用 getUri 打开：新目录优先，失败回退旧目录 */
      let uri=null;
      try{ const r=await fs.getUri({path:EXPORTS_DIR, directory:"Documents"}); uri=r&&r.uri; }catch(e){}
      if(!uri){ try{ const r=await fs.getUri({path:LEGACY_EXPORTS_DIR, directory:"Documents"}); uri=r&&r.uri; }catch(e){} }
      if(uri){ _extBusy(true); if(window.LutaiNative) window.LutaiNative.openExternal(uri, "导出文件"); else window.open(uri,"_system"); }
    }catch(e){}
  }
  await openExportsModal();
}
async function openExportsModal(){
  const list=$("#exportsList"), bar=$("#folderPathBar");
  const hist=readExportHistory();
  const fs=fsPlugin();
  /* 展示文件夹真实路径 */
  let folderDisplay = fs ? ("手机文档 / "+LUTAI_FOLDER) : BACKUP_PATH_DISPLAY.slice(0, BACKUP_PATH_DISPLAY.lastIndexOf("/"));
  if(bar){
    bar.innerHTML=FOLDER_SVG+'<span>'+escHtml(folderDisplay)+'</span>';
  }
  /* 读取文件夹内真实文件 */
  let dirFiles=[];
  if(fs){
    for(const d of [EXPORTS_DIR, LEGACY_EXPORTS_DIR]){
      try{ const r=await fs.readdir({path:d, directory:"Documents"}); ((r&&r.files)||[]).forEach(f=>{ const n=typeof f==="string"?f:(f&&f.name)||""; if(n && dirFiles.indexOf(n)<0) dirFiles.push(n); }); }catch(e){}
    }
  }
  const histNames={}; hist.forEach(h=>{ histNames[h.name]=h; });
  dirFiles.forEach(n=>{ if(!histNames[n]) hist.push({name:n, type:"", date:"", loc:"app"}); });
  /* 原生：显示备份文件夹内文件；浏览器/模拟器无 fs：降级显示下载的历史备份 */
  const inFolder = fs ? hist.filter(h=>h.loc==="app" || dirFiles.indexOf(h.name)>=0)
                      : hist.filter(h=>h.name===BACKUP_FILE || (h.type||"").indexOf("备份")>=0);
  if(!inFolder.length){
    list.innerHTML='<div class="cat-kind-empty">此文件夹暂无文件。<br>回到「我的 → 备份与迁移」生成备份后，文件会出现在这里。</div>';
    $("#exportsModal").classList.add("show"); return;
  }
  /* v4.57 需求1：去掉右侧「打开」标签；点击整行弹出与附件相同的操作弹层
     （打开 / 转发 / 下载 / 删除），功能与其它附件完全一致。 */
  list.innerHTML=inFolder.map((h,i)=>`
    <div class="file-row" data-i="${i}">
      <div class="file-main">
        <div class="file-name">${escHtml(h.name)}</div>
        <div class="file-meta">${h.date?("更新于 "+h.date):"备份文件"}${h.type?" · "+escHtml(h.type):""}</div>
      </div>
    </div>`).join("");
  list.querySelectorAll(".file-row").forEach(row=>{
    const h=inFolder[+row.dataset.i]; if(!h) return;
    row.onclick=()=>{
      const f=exportFileAsAttachment(h.name);
      openFileActions(f, async()=>{
        try{ await deleteAppExport(h.name); }catch(e){}
        try{ toast("文件已删除"); }catch(_){}
        try{ await openExportsModal(); }catch(e){}
      });
    };
  });
  $("#exportsModal").classList.add("show");
}
/* v4.62：备份预生成。点「备份数据」弹出引导框时就开始在后台组装快照 + 读附件 + 分片写盘，
   用户读提示文字的这几秒里文件通常已写好；等点「打开文件夹」时几乎立即可弹系统界面。
   缓存 30 秒内有效，取消弹框立即作废，避免用过时快照。 */
let _backupPrefetch=null;
function prefetchBackup(){
  try{
    if(_backupPrefetch && (Date.now()-_backupPrefetch.ts)<180000) return;
    _backupPrefetch={ts:Date.now(), promise:prepareBackupFile()};
  }catch(e){}
}
async function prepareBackupFile(){
  const snap=JSON.parse(JSON.stringify(_store));
  snap.appLicense={
    deviceId:getDeviceId(),
    license:(function(){ try{ return JSON.parse(localStorage.getItem(LIC_KEY)||"null"); }catch(e){ return null; } })(),
    pwd:getSavedPwd()
  };
  await withTimeout(inlineMedia(snap), 30000, undefined);
  const rel=EXPORTS_DIR+"/"+BACKUP_FILE;
  const dir=await writeJsonStreamChecked(fsPlugin(), rel, snap);
  return {dir:dir, snap:snap, rel:rel};
}
async function exportBackup(){
  if(typeof _backupRunning!=="undefined" && _backupRunning){ toast("正在准备备份，请稍候…"); return; }
  _backupRunning=true;
  /* v4.64 快速通道：先瞬时弹出系统文件夹界面让用户选位置，用户选位置期间后台生成文件。
     这样点「打开文件夹」立即有反应，不再先干等十几秒。老原生不支持时自动回退原流程。 */
  const fastMode = fastSaveOpen(BACKUP_FILE);
  if(fastMode) toast("请在系统界面选择要保存到的文件夹，备份文件同时在后台生成");
  else toast("正在准备备份文件，请稍候…");
  /* 硬超时守卫：无论卡在哪里，60 秒后强制复位，避免永久锁死 */
  let _guard=setTimeout(()=>{
    if(_backupRunning){ _backupRunning=false; try{ toast("备份耗时过长已中止，请重试"); }catch(e){} }
  }, 60000);
  try{
    /* v4.62：优先等待弹框期间已启动的预生成（多数情况已 resolve，几乎零等待） */
    let prepared=null;
    if(_backupPrefetch && (Date.now()-_backupPrefetch.ts)<180000){
      try{ prepared=await _backupPrefetch.promise; }catch(e){}
    }
    if(!prepared || !prepared.dir) prepared=await prepareBackupFile();
    const dir=prepared.dir, rel=prepared.rel, snap=prepared.snap;
    _backupPrefetch=null;   /* 本次已消费，下次重新生成 */
    if(fastMode && dir){
      /* 文件写好后提交给原生：原生会在用户选完位置后完成复制（两种时序都覆盖） */
      const ok=fastSaveCommit(rel);
      pushExportHistory({name:BACKUP_FILE, type:"备份包", date:nowStr(), loc:"app"});
      if(ok) toast("备份已保存到你选择的位置");
      return;   /* finally 仍会复位 _backupRunning 与硬超时守卫 */
    }
    if(dir && pickSaveFolder(rel, BACKUP_FILE)){
      toast("请在系统界面选择要保存到的文件夹");
      return;   /* finally 仍会复位 _backupRunning 与硬超时守卫 */
    }
    if(dir){
      pushExportHistory({name:BACKUP_FILE, type:"备份包", date:nowStr(), loc:"app"});
      toast("备份已保存到「"+LUTAI_FOLDER+"」文件夹");
      try{ await withTimeout(openExportFolder(), 8000, undefined); }catch(e){}
    }else{
      /* 无原生文件系统（浏览器/模拟器）：走系统下载 */
      const json=JSON.stringify(snap);
      await withTimeout(saveExportFile(BACKUP_FILE, new Blob([json],{type:"application/json"}), "备份包", "dl"), 15000, undefined);
      toast("备份已导出到下载目录");
    }
  }catch(e){ toast("备份失败，请重试："+((e&&e.message)||"")); }
  finally{
    try{ if(_guard) clearTimeout(_guard); }catch(e){}
    _backupRunning=false;
  }
}
let _backupRunning=false;
function _validateBackup(d){
  if(!d||d.version!==1) return "版本号不正确";
  if(!Array.isArray(d.customers)) return "缺少客户数据列表";
  if(!Array.isArray(d.opp)) return "缺少商机数据列表";
  if(!d.catalog||typeof d.catalog!=="object") return "缺少产品目录";
  for(const c of d.customers){ if(c==null||typeof c!=="object"||c.id==null||!c.name) return "客户数据存在异常记录"; }
  for(const o of d.opp){ if(o==null||typeof o!=="object"||o.id==null||!o.name) return "商机数据存在异常记录"; }
  return "";
}
/* v3.92 流式导入：161MB 备份里图片全是内联 base64。
   老做法 readAsText + JSON.parse 会把「整包 161MB 文本」和「整包对象（含全部 base64 字符串）」
   同时压在 WebView 堆里，再叠加插图外置的峰值 —— vivo 上必闪退，改成流式才真正治本。
   新做法：按 1MB 分块读文本，边读边把 "data":"data:..." 抠出来立即写成本机文件，
   文本里只留 "data":"@@M12@@" 这种极短占位；解析后再按占位回填文件引用 + 缩略图。
   峰值内存 ≈ 1MB 文本 + 单张图，与备份总大小无关。 */
const IMP_TMP_DIR="crm-media/_imp_tmp";
function _readBlobText(blob){
  return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(String(r.result||"")); r.onerror=()=>rej(r.error); r.readAsText(blob); });
}
function _impName(seq,ext){
  return "m"+Date.now().toString(36)+"-"+seq+"-"+Math.random().toString(36).slice(2,6)+"."+ext;
}
/* v3.93：写盘分片。原生 Filesystem 走 JS bridge，单次塞 5MB 以上的 base64 载荷
   在旧壳上会直接抛错（实测导入只弹"备份读取失败"），所以按 1MB 分片写 + appendFile。
   base64 每 4 字符对应 3 字节，分片长度取 4 的整数倍，各片可独立解码、拼起来字节完整。 */
const IMP_CHUNK=1024*1024;
function _impChunks(b64){
  const step=IMP_CHUNK-(IMP_CHUNK%4), arr=[];
  for(let i=0;i<b64.length;i+=step) arr.push(b64.slice(i,i+step));
  return arr.length?arr:[""];
}
async function _impWriteBinary(fsp, path, b64, dir){
  let first=true;
  for(const part of _impChunks(b64)){
    if(first){
      await fsp.writeFile({path:path, data:part, directory:dir||"Documents", recursive:true});
      first=false;
    }else{
      if(typeof fsp.appendFile!=="function") throw new Error("设备不支持分片写入");
      await fsp.appendFile({path:path, data:part, directory:dir||"Documents"});
    }
    await new Promise(r=>setTimeout(r,0));            /* 每片让出主线程 */
  }
}
/* v3.96：写入后立刻 stat 校验，写不进就换目录重试。
   之前只靠 writeFile 不抛错就当成功，实际可能一个字都没落盘，
   于是缩略图（内嵌数据）有、原图打不开。 */
async function _impWriteChecked(fsp, name, b64){
  const dests=["Documents","Cache"];
  let last="";
  for(const dir of dests){
    const path=MEDIA_DIR+"/"+name;
    try{
      await _impWriteBinary(fsp, path, b64, dir);
      if(typeof fsp.stat!=="function") return {path:path, dir:dir};   /* 老版本插件没有 stat：写入不抛错即视为成功 */
      try{
        const st=await fsp.stat({path:path, directory:dir});
        if(st && typeof st.size==="number" && st.size>0) return {path:path, dir:dir};
      }catch(e){ last="校验失败："+((e&&(e.message||e.code))||String(e)); continue; }
      last="文件大小为空";
    }catch(e){ last=(e&&(e.message||e.code))||String(e); }
  }
  throw new Error(last||"写入失败");
}
async function _impSaveUrl(url,seq,fsp){
  const comma=url.indexOf(",");
  const mime=String(url.slice(5, comma>0?comma:url.length).split(";")[0]||"application/octet-stream").trim()||"application/octet-stream";
  const payload=comma>0?url.slice(comma+1):"";
  try{
    if(mime.indexOf("image/")===0 && payload){
      let ext=String(mime.split("/")[1]||"jpg").toLowerCase().replace("jpeg","jpg").replace("svg+xml","svg");
      if(!/^[a-z0-9]{1,5}$/.test(ext)) ext="jpg";
      /* v4.00：先压缩再落盘——存进手机的就是长边 1600px 的 JPEG，
         不再把手机拍的原图（几 MB 一张）整份留在设备上。 */
      let prev="", thumb="", payload2=payload, ext2=ext;
      try{
        const p=await makePreview(url, 1280, 0.72);
        if(p && p.indexOf("data:image")===0){
          prev=p;
          const b64=p.split(",")[1]||"";
          if(b64 && b64.length<payload.length){ payload2=b64; ext2="jpg"; }
        }
      }catch(e){ prev=""; }
      const name=_impName(seq,ext2);
      const got=await _impWriteChecked(fsp, name, payload2);
      /* v4.01：缩略图只认「真小图」。≤40KB 才许内嵌，任何情况下都不用预览图/原图顶替——
         上一版把 200KB 级的预览当缩略图写进主数据，138 张直接把主库撑爆，列表图片全黑。 */
      try{
        let t=await makeTinyThumb(prev||url);            /* 缩略图从可解码的小图生成，原图太大时也能出图 */
        if(t && t.indexOf("R0lGODlh")>=0) t="";            /* 占位 gif = 没生成 */
        if(t && t.length>40*1024){ t=await makeTinyThumb(t); if(t && t.length>40*1024) t=""; }
        thumb=t||"";
      }catch(e){ thumb=""; }
      if(thumb && thumb.length>40*1024) thumb="";          /* 双保险 */
      if(!thumb){
        window.__impThumb=(window.__impThumb||0)+1;
        if(url.length<=48*1024) thumb=url;                 /* 原图本来就小，才允许内嵌 */
      }
      if(!prev && payload.length<=96*1024) prev=url;
      if(prev){
        window.__impIn=(window.__impIn||0)+payload.length;
        window.__impOut=(window.__impOut||0)+payload2.length;
      }
      return {kind:"img", ref:got.path, dir:got.dir, thumb:thumb, prev:prev, mime:mime};
    }
    const tmp=IMP_TMP_DIR+"/"+seq+".b64";
    const got=await _impWriteChecked(fsp, seq+".b64", payload);
    return {kind:"attach", tmp:got.path, dir:got.dir, mime:mime};
  }catch(e){
    window.__impFail=(window.__impFail||0)+1;
    window.__impErr=(e&&(e.message||e.code))||String(e);
    return {kind:"fail", mime:mime};                   /* 单个文件失败不拖垮整包导入 */
  }
}
async function streamSlimBackup(file){
  const fs=fsPlugin();
  if(!fs) throw new Error("本机存储不可用");
  const total=file.size, CH=1024*1024;
  const re=/"(data|thumb)"\s*:\s*"data:/g;
  let off=0, pending="", scan=0, seq=0, done=0, carry=false;
  const out=[], media={}, seen={};
  while(off<total){
    const end=Math.min(total, off+CH);
    const chunk=await _readBlobText(file.slice(off,end));
    off=end;
    pending=pending.slice(scan)+chunk; scan=0; carry=false;
    while(true){
      re.lastIndex=scan;
      const m=re.exec(pending);
      if(!m) break;
      const vStart=re.lastIndex;                         /* 已吃掉 `data:`，后面是 URL 主体 */
      const q=pending.indexOf('"', vStart);
      if(q<0){                                           /* URL 跨块：丢掉已确认的前缀，等下一块 */
        out.push(pending.slice(scan, m.index));
        pending=pending.slice(m.index); scan=0; carry=true; break;
      }
      const url="data:"+pending.slice(vStart,q);
      const field=m[1];                                   /* data 或 thumb */
      /* v3.95：缩略图本来就是几 KB 的小图，直接留在备份文本里内嵌，
         不再落盘再回填。这样列表缩略图不依赖任何文件读写，彻底杜绝"图片全空"。 */
      if(field==="thumb" && url.length<=49152){
        out.push(pending.slice(scan, m.index)+'"thumb":"'+url+'"');
        scan=q+1;
        continue;
      }
      /* 同一张图常被 data 和 thumb 各存一份，指纹相同就复用同一份落盘结果 */
      const fp=url.length+"|"+url.slice(0,120)+"|"+url.slice(-80);
      let s=seen[fp];
      if(s==null){ s=seq; media[s]=await _impSaveUrl(url, s, fs); seq++; seen[fp]=s; done++; }
      out.push(pending.slice(scan, m.index)+'"'+field+'":"@@'+ s +'@@"');
      scan=q+1;
      if(done%20===0){ try{ toast("正在整理备份数据：已处理 "+done+" 个，请保持屏幕常亮…"); }catch(e){} }
      if(done%3===0) await new Promise(r=>setTimeout(r,0));  /* 让出主线程，别假死 */
    }
    if(carry) continue;
    /* 结尾留 64 字符尾巴，防止 `"data": "data:` 这种关键字被切在块边界 */
    if(pending.length-scan>64){
      out.push(pending.slice(scan, pending.length-64));
      pending=pending.slice(pending.length-64);
    }else{
      pending=pending.slice(scan);
    }
    scan=0;
  }
  out.push(pending.slice(scan));
  const slim=out.join("");
  out.length=0;
  let d;
  try{ d=JSON.parse(slim); }catch(e){ throw new Error("备份包解析失败，不是有效的 JSON"); }
  await fillStreamedMedia(d, media, fs);
  return d;
}
/* 解析完成后回填：把占位标记换成真正的文件引用；附件按原扩展名落盘并删临时文件 */
async function fillStreamedMedia(node, media, fs){
  if(node==null||typeof node!=="object") return;
  if(Array.isArray(node)){ for(const x of node) await fillStreamedMedia(x, media, fs); return; }
  for(const key of ["data","thumb"]){
    const v=node[key];
    if(!(typeof v==="string" && v.indexOf("@@")===0 && v.slice(-2)==="@@")) continue;
    const rec=media[Number(v.slice(2,-2))];
    if(!rec){ node[key]=""; continue; }
    if(rec.kind==="fail"){ node[key]=""; continue; }    /* 落盘失败：宁可丢这一张，也不中断整包导入 */
    if(rec.kind==="img"){
      if(key==="thumb"){ node.thumb=rec.thumb||""; }
      else{
        node.kind="file"; node.ref=rec.ref;
        node.dir=rec.dir||"Documents";                 /* 记下落盘所在目录，读的时候按它找 */
        node.mime=rec.mime||"image/jpeg";
        if(rec.prev && rec.prev.length<=150*1024){ node.prev=1; try{ await pvPut(node.ref, rec.prev); }catch(e){} }  /* 预览图另存，点开必有图 */
        const hasInline = typeof node.thumb==="string" && node.thumb.indexOf("data:")===0 && node.thumb.length>60;
        if(!hasInline && rec.thumb) node.thumb=rec.thumb;
        /* 再兜一层：把文件的 WebView 可访问地址存下来，没缩略图也能显示 */
        try{
          const u=await fs.getUri({path:rec.ref, directory:node.dir});
          if(u&&u.uri) node.src=(window.Capacitor&&window.Capacitor.convertFileSrc)?window.Capacitor.convertFileSrc(u.uri):u.uri;
        }catch(e){}
        delete node.data;
      }
      continue;
    }
    if(key==="thumb"){ delete node.thumb; continue; }   /* 附件不留缩略图 */
    /* 临时文件里已经是原始二进制，直接改名搬到正式目录，不再"读回 base64 再写一遍" */
    let moved=false;
    try{
      let ext=String(node.ext||rec.mime.split("/")[1]||"bin").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,5)||"bin";
      const fname="f"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7)+"."+ext;
      if(typeof fs.rename==="function"){
        await fs.rename({from:rec.tmp, to:MEDIA_DIR+"/"+fname, directory:rec.dir||"Documents", toDirectory:rec.dir||"Documents"});
        node.kind="file"; node.ref=MEDIA_DIR+"/"+fname; node.dir=rec.dir||"Documents"; delete node.data; moved=true;
      }
    }catch(e){ moved=false; }
    if(!moved){
      try{
        const r=await fs.readFile({path:rec.tmp, directory:rec.dir||"Documents"});  /* 读回原 base64 */
        const payload=String((r&&r.data)||"");
        const dataUrl="data:"+rec.mime+";base64,"+payload;
        const saved=await mediaSaveFile({name:node.name, ext:node.ext, date:node.date, size:node.size}, dataUrl);
        if(saved && saved.kind==="file"){ node.kind="file"; node.ref=saved.ref; delete node.data; }
        else { node.data=dataUrl; }
      }catch(e){ node.data=""; }
      try{ await fs.deleteFile({path:rec.tmp, directory:rec.dir||"Documents"}); }catch(e){}
    }
  }
  for(const k in node) await fillStreamedMedia(node[k], media, fs);
}
/* 导入后体检：统计图片引用、缩略图缺失、空引用与写盘失败；抽样核对文件是否真的在盘上 */
async function _impReport(d){
  const st={img:0, noThumb:0, files:0, noRef:0, checked:0, missing:0, fail:window.__impFail||0, thumbFail:window.__impThumb||0, err:window.__impErr||""};
  const refs=[];
  const walk=(n)=>{
    if(n==null) return;
    if(Array.isArray(n)){ for(const x of n) walk(x); return; }
    if(typeof n!=="object") return;
    if(n.kind==="file"){
      st.files++;
      const rf=String(n.ref||"");
      if(!rf) st.noRef++;
      if(/\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(rf) || String(n.mime||"").indexOf("image/")===0){ st.img++; if(!n.thumb) st.noThumb++; }
      if(rf && refs.length<200) refs.push({ref:rf, dir:n.dir||"Documents"});
    }
    for(const k in n) walk(n[k]);
  };
  walk(d);
  const fs=fsPlugin();
  if(fs && typeof fs.stat==="function"){
    for(const it of refs){
      try{ await fs.stat({path:it.ref, directory:it.dir}); st.checked++; }
      catch(e){ st.checked++; st.missing++; }
    }
  }
  return st;
}
/* 导入的落地阶段（流式/普通两条路径共用）：先确认，再还原授权、覆盖数据、回读校验 */
function _commitBackup(d, streamed){
  const err=_validateBackup(d);
  if(err){ toast("备份包校验失败："+err); return; }
  const nc=(d.customers||[]).length, no=(d.opp||[]).length;
  openConfirm("导入备份", "将用备份包覆盖本机数据：客户 "+nc+" 条、商机 "+no+" 条。当前数据会被替换，建议先导出一份备份。确定继续吗？", "确认导入", async ()=>{
    /* v4.29：流式导入(streamed=true)后，fillStreamedMedia 只认导出时打的 @@Mxx@@
       占位符；旧版本导出的备份里附件可能仍是 kind:data 内联 base64（没有被占位），
       若不补一次落盘，就只剩文件名、字节丢失 → 打开/下载都失败。
       这里无条件再扫一遍：把仍为 kind:data 且带字节的节点落盘成实体文件。
       externalizeBackupMedia 对已是 kind:file 的节点是空操作，不会重复落盘。 */
    if(IS_NATIVE && fsPlugin()){
      try{ window.__extDone=0; toast("正在整理备份里的图片和附件，请稍候…"); await externalizeBackupMedia(d); }catch(e){}
    }
    const lic=d.appLicense;
    if(lic&&typeof lic==="object"){
      try{
        /* v4.49：本机已激活作者证书时，导入备份不得覆盖授权/设备码，
           否则换设备导入旧数据会把作者永久授权冲掉。数据照常导入。 */
        const keepAuthor = isAuthorLicense(getLicense());
        if(!keepAuthor && lic.deviceId){ const cur=getDeviceId(); if(cur!==lic.deviceId) localStorage.setItem(DEV_KEY, lic.deviceId); }
        if(!keepAuthor && lic.license&&lic.license.code) localStorage.setItem(LIC_KEY, JSON.stringify(lic.license));
        if(lic.pwd) localStorage.setItem(PWD_KEY, lic.pwd);
      }catch(e){}
    }
    applyStore(d);
    await persistNow();
    const verified=await verifyNativeStore(CUSTOMERS.length);
    scheduleRefresh(); try{ renderNet(); }catch(e){}
    if(!verified) toast("备份已还原到内存，但本机保存校验失败，请勿退出程序，建议重新导入");
    else{
      /* v3.95：导入结果直接列成清单，图片到底进了多少张一眼能看到，也方便把数字反馈回来 */
      const st=await _impReport(d);
      let line="客户 "+CUSTOMERS.length+" 条，商机 "+OPP.length+" 个；图片 "+st.img+" 张";
      if(st.noThumb) line+="，其中 "+st.noThumb+" 张缩略图缺失";
      if(st.fail) line+="；写盘失败 "+st.fail+" 个"+(st.err?("（"+String(st.err).slice(0,30)+"）"):"");
      if(st.noRef) line+="；空引用 "+st.noRef+" 个";
      const _inB=window.__impIn||0, _outB=window.__impOut||0;
      if(_inB>0 && _outB>0) line+="；图片已压缩，原始 "+(_inB/1048576).toFixed(1)+"MB → 压缩后 "+(_outB/1048576).toFixed(1)+"MB";
      if(st.checked) line+="；文件核对 "+st.checked+" 个，缺失 "+st.missing+" 个";
      openConfirm("导入结果", "备份已还原并保存到本机，重启后不会丢失。\n"+line+"。", "知道了");
    }
  });
}
function importBackup(file){
  /* 手机原生端走流式：内存占用与备份体积解耦 */
  if(IS_NATIVE && fsPlugin()){
    (async()=>{
      let d=null, errMsg="";
      _extBusy(true);                 /* 导入期间切后台不当作"退出"，避免误杀 */
      window.__impFail=0; window.__impErr=""; window.__impThumb=0; window.__impIn=0; window.__impOut=0;
      try{
        toast("正在读取备份（"+Math.max(1,Math.round(file.size/1048576))+"MB），请保持屏幕常亮…");
        d=await streamSlimBackup(file);
      }catch(e){
        errMsg=(e&&(e.message||e.name))?String(e.message||e.name):"读取失败";
      }
      _extBusy(false);
      if(!d){
        releaseBusy();
        toast(errMsg?("备份读取失败："+errMsg.slice(0,80)):"备份读取失败，请重试或换一份备份");
        return;
      }
      if(window.__impFail){
        try{ toast("有 "+window.__impFail+" 个图片/附件写入失败，已跳过"+ (window.__impErr?("（"+String(window.__impErr).slice(0,40)+"）"):"")); }catch(e){}
      }
      _commitBackup(d, true);
    })();
    return;
  }
  const reader=new FileReader();
  reader.onload=()=>{
    let d;
    try{ d=JSON.parse(reader.result); }catch(e){ toast("备份包解析失败，不是有效的 JSON"); return; }
    _commitBackup(d, false);
  };
  reader.onerror=function(){ releaseBusy(); toast("文件读取失败，请重试"); };
  reader.readAsText(file);
}

/* ===== Excel（WPS 兼容 .xlsx）导出 / 批量导入 ===== */
function _xlsJoin(arr){ return Array.isArray(arr) ? arr.join("、") : (arr==null ? "" : String(arr)); }
function _custById(id){ return CUSTOMERS.find(function(c){ return c.id===id; }); }
function _xlsxName(){ var d=new Date(), p=function(n){ return n<10?"0":""+n; }; return `鹿台数据_${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.xlsx`; }

function exportExcel(){
  /* v4.58：与「从 Excel 批量导入」同款对话框 —— 点「打开文件夹」后弹出系统文件列表，
     由用户自己选择要保存到的文件夹（系统「另存为」），文件名按当前时间自动生成。 */
  showDownloadGuide("导出 Excel 表格",
    "下一步会打开手机的文件列表，<b>请自行选择想要保存到的文件夹</b>，Excel 文件会按当前时间自动命名并存进去。<br>选好后会自动回到当前页面；若暂时不想保存，请点左下角「返回」。",
    async()=>{ await _doExportExcelFast(); });
}
/* v4.64：Excel 快速另存 —— 生成文件名后先瞬时弹出系统界面，再生成表格内容并提交 */
async function _doExportExcelFast(){
  const name=_xlsxName();
  const fastMode=fastSaveOpen(name);
  if(fastMode) toast("请在系统界面选择要保存到的文件夹");
  const ok=await _doExportExcel(name);   /* 传入预算好的文件名，避免重复生成 */
  if(fastMode && ok){
    const rel=EXPORTS_DIR+"/"+name;
    fastSaveCommit(rel);
    toast("Excel 已保存到你选择的位置");
  }
  return ok;
}
async function _doExportExcel(_presetName){
  /* v4.56：__loadXlsx 现在会真正动态加载，静态 defer 未就绪时自动兜底 */
  try{ if(typeof XLSX==="undefined" && window.__loadXlsx) await window.__loadXlsx(); }catch(e){ toast("表格组件加载失败，请稍后重试"); return false; }
  if(typeof XLSX==="undefined"){ toast("表格组件未就绪，请重试"); return false; }
  var wb=XLSX.utils.book_new();
  var custRows=[["编号","客户名称","类型","所属行业","价值等级","地址","上游客户","下游客户","网址","简介","产品信息","创建时间"]];
  CUSTOMERS.forEach(function(c){
    custRows.push([c.id, c.name, _xlsJoin(c.types), _xlsJoin(c.industries), c.value||"", fullAddr(c), c.upstream||"", c.downstream||"", c.website||"", c.intro||"", c.productInfo||"", c.createdAt||""]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(custRows), "客户");

  var conRows=[["所属客户","姓名","职务","电话","邮箱","性格","关系","之前所在公司","在职状态"]];
  CUSTOMERS.forEach(function(c){ (c.contacts||[]).forEach(function(p){
    var hist=(p.companyHistory||[]).slice().sort(function(a,b){return String(b.at||"").localeCompare(String(a.at||""));});
    var histTxt=hist.length?hist.map(function(h){return (h.company||"")+"("+(String(h.at||"").slice(0,7)||"—")+")";}).join("；"):(p.prevCompany||"");
    conRows.push([c.name, p.name||"", p.role||"", contactPhoneText(p), p.email||"", _xlsJoin(p.personality), _xlsJoin(p.relation), histTxt, _xlsJoin(p.status)]);
  }); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(conRows), "联系人");

  var oppRows=[["编号","项目名称","所属客户","项目内容","是否需要演示","联系人","决策人","方案认同","报价","竞争对手及方案","成交概率","预算(万)","金额(万)","已做工作","报备情况","计划阶段","项目结果","项目总结","创建时间","付款进度"]];
  OPP.forEach(function(o){
    var comp=(o.competitors||[]).map(function(x){ return (x.name||"")+(x.solution?"："+x.solution:""); }).join("；");
    var cn=_custById(o.custId);
    oppRows.push([o.id, o.name||"", cn?cn.name:"", o.content||"", _xlsJoin(o.demoStatus), o.contactPerson||"", o.decisionMaker||"", _xlsJoin(o.schemeStatus), (o.price||(o.amount!=null?String(o.amount)+"万":"")), comp, o.prob||"", o.budget==null?"":o.budget, o.amount==null?"":o.amount, o.workDone||"", o.reportStatus||"", o.group||"", _xlsJoin(o.resultTags||o.result), o.summary||"", o.createdAt||"", fmtOppPay(o)]);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(oppRows), "商机");

  var folRows=[["时间","所属客户","跟进方式","拜访对象","内容","下次跟进日期"]];
  CUSTOMERS.forEach(function(c){ (c.follow||[]).forEach(function(f){
    folRows.push([f.time||"", c.name, f.tag||"", _xlsJoin(f.person), f.p||"", f.next||""]);
  }); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(folRows), "跟进记录");

  var out=XLSX.write(wb,{bookType:"xlsx",type:"array"});
  var blob=new Blob([out],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  var name=_presetName||_xlsxName();
  /* v4.54：等待落盘完成后再返回，随后由导出入口打开应用文件列表，
     让用户点「打开文件夹」后真实看到按时间命名、刚生成的 Excel 文件。
     保存位置固定为「鹿台专用」文件夹；浏览器环境回退为下载。 */
  const fs=fsPlugin();
  const rel=EXPORTS_DIR+"/"+name;
  let b64="";
  try{ b64=await blobToB64(blob); }catch(e){}
  /* v4.60：二进制(base64)只写一次；写完让原生 probe 校验通过再弹系统「另存为」。
     不再把整包数据塞进 JS Bridge（那是 v4.59 备份后闪退的根源）。 */
  const dir=(fs && b64) ? await writeExportSource(fs, rel, b64, null, 30000) : "";
  /* v4.64：若外层已开启快速另存（系统界面已弹出），这里只写文件不重复弹界面，
     由外层提交。仅老原生/回退场景才走下面的 pickSaveFolder。 */
  if(_presetName && dir) return name;
  if(dir && pickSaveFolder(rel, name)){
    toast("请在系统界面选择要保存到的文件夹");
    return name;
  }
  /* 原生另存不可用：文件已在应用内固定目录 */
  if(dir){
    pushExportHistory({name:name, type:"Excel", date:nowStr(), loc:"app"});
    toast("Excel 已保存到「"+LUTAI_FOLDER+"」文件夹");
    return name;
  }
  await saveExportFile(name, blob, "Excel", "dl");
  toast("Excel 表格已导出");
  return name;
}

function _xlsxSplitList(v){ return String(v==null?"":v).split(/[、,，;；\/]/).map(function(x){ return x.trim(); }).filter(Boolean); }

async function importExcel(file){
  try{ if(typeof XLSX==="undefined" && window.__loadXlsx) await window.__loadXlsx(); }catch(e){ toast("表格组件加载失败，请检查网络后重试"); return; }
  if(typeof XLSX==="undefined"){ toast("表格组件未就绪，请重试"); return; }
  var reader=new FileReader();
  reader.onload=function(){
    try{
      var wb=XLSX.read(reader.result,{type:"array"});
      var custSheet=null, conSheet=null, oppSheet=null, folSheet=null;
      wb.SheetNames.forEach(function(n){
        var rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:""});
        var head=rows[0]?rows[0].map(String):[];
        if(head.indexOf("客户名称")>=0) custSheet=rows;
        if(head.indexOf("姓名")>=0 && head.indexOf("所属客户")>=0) conSheet=rows;
        /* v3.90：导出的 4 张表以前只回填 2 张，导致「导入后商机/跟进全丢」 */
        if(head.indexOf("项目名称")>=0 && head.indexOf("所属客户")>=0) oppSheet=rows;
        if(head.indexOf("内容")>=0 && head.indexOf("所属客户")>=0 && head.indexOf("时间")>=0) folSheet=rows;
      });
      if(!custSheet){ toast("未找到含「客户名称」列的表格"); return; }
      var head=custSheet[0].map(String);
      function col(name){ return head.indexOf(name); }
      var norm=function(s){ return String(s||"").replace(/[\s　]/g,"").toLowerCase(); };
      var added=0, skipped=0;
      /* 预建「规范化名称→客户」索引、只算一次最大 id：旧写法每行都做
         CUSTOMERS.find + Math.max(...map)，5278 行时约 5500 万次比较会卡死。 */
      var nameMap=new Map();
      CUSTOMERS.forEach(function(c){ nameMap.set(norm(c.name), c); });
      var maxId=CUSTOMERS.reduce(function(m,c){ return Math.max(m, Number(c.id)||0); }, 0);
      Object.keys(DELETED.customers||{}).forEach(function(k){ var n=Number(k); if(n>maxId) maxId=n; });   /* v3.90：墓碑 id 也占用，避免复用 */
      for(var i=1;i<custSheet.length;i++){
        var r=custSheet[i]; if(!r||!r.length) continue;
        var nm=col("客户名称")>=0?String(r[col("客户名称")]||"").trim():"";
        if(!nm) continue;
        if(nameMap.has(norm(nm))){ skipped++; continue; }
        var id=++maxId;
        var g=function(name){ var k=col(name); return k>=0?String(r[k]==null?"":r[k]).trim():""; };
        var impAddr=splitRegion(g("地址"));
        var newCust={
          id:id, name:nm,
          types:_xlsxSplitList(g("类型")), industries:_xlsxSplitList(g("所属行业")),
          value:g("价值等级"), region:impAddr.region, address:impAddr.detail, upstream:g("上游客户"), downstream:g("下游客户"),
          website:g("网址"), intro:g("简介"), productInfo:g("产品信息"), productText:"",
          createdAt:g("创建时间")||todayStr(), updatedAt:nowStr(),   /* v3.90 导入要有更新时间，否则同步时会被旧版本覆盖 */
          contacts:[], products:[], prodEquip:{text:"",imgs:[],tags:[]}, inspectEquip:{text:"",imgs:[],tags:[]},
          needList:[], follow:[], quoteFiles:[], planFiles:[], contractFiles:[]
        };
        CUSTOMERS.push(newCust);
        nameMap.set(norm(nm), newCust);   /* 本次新增的客户也要能被联系人表匹配到 */
        added++;
      }
      if(conSheet){
        var ch=conSheet[0].map(String);
        function ccol(name){ return ch.indexOf(name); }
        for(var j=1;j<conSheet.length;j++){
          var rr=conSheet[j]; if(!rr||!rr.length) continue;
          var cn=ccol("所属客户")>=0?String(rr[ccol("所属客户")]||"").trim():"";
          var pn=ccol("姓名")>=0?String(rr[ccol("姓名")]||"").trim():"";
          if(!cn||!pn) continue;
          var cust=nameMap.get(norm(cn));
          if(!cust) continue;
          var cg=function(name){ var k=ccol(name); return k>=0?String(rr[k]==null?"":rr[k]).trim():""; };
          var cphone=cg("电话");
          cust.contacts.push({name:pn, role:cg("职务"), phone:cphone, phones:splitPhoneNumbers(cphone), email:cg("邮箱"),
            personality:[], relation:[], prevCompany:cg("之前所在公司"), companyHistory:[],
            status:_xlsxSplitList(cg("在职状态")), cardFront:"", cardBack:""});
        }
      }
      /* ===== v3.90：补导「商机」表 ===== */
      var oppAdded=0, oppSkipped=0;
      if(oppSheet){
        var oh=oppSheet[0].map(String);
        function ocol(name){ return oh.indexOf(name); }
        var og=function(row,name){ var k=ocol(name); return k>=0?String(row[k]==null?"":row[k]).trim():""; };
        var lastOppId=nextId(OPP, DELETED.opp)-1;
        for(var k2=1;k2<oppSheet.length;k2++){
          var orow=oppSheet[k2]; if(!orow||!orow.length) continue;
          var onm=og(orow,"项目名称"); if(!onm){ continue; }
          var ocn=og(orow,"所属客户");
          var ocust=nameMap.get(norm(ocn));
          if(!ocust){ oppSkipped++; continue; }
          if(OPP.some(function(x){ return x.custId===ocust.id && norm(x.name)===norm(onm); })){ oppSkipped++; continue; }
          var numOrNull=function(v){ var s=String(v==null?"":v).replace(/[^\d.\-]/g,""); if(!s) return null; var n=parseFloat(s); return isNaN(n)?null:n; };
          var compTxt=og(orow,"竞争对手及方案");
          var comps=compTxt?compTxt.split(/[；;]/).map(function(s){ return s.trim(); }).filter(Boolean).map(function(s){ var p=s.split(/[：:]/); return {name:(p[0]||"").trim(), solution:(p[1]||"").trim()}; }):[];
          var resTxt=og(orow,"项目结果");
          var res=resTxt.indexOf("成功")>=0?"成功":(resTxt.indexOf("失败")>=0?"失败":"");
          var grp=og(orow,"计划阶段")||(res?"完成":"进行中");
          OPP.push({
            id:++lastOppId, name:onm, custId:ocust.id, content:og(orow,"项目内容"),
            demoStatus:_xlsxSplitList(og(orow,"是否需要演示")),
            contactPerson:og(orow,"联系人"), decisionMaker:og(orow,"决策人"),
            schemeStatus:_xlsxSplitList(og(orow,"方案认同")),
            price:og(orow,"报价"), competitors:comps, prob:og(orow,"成交概率"),
            budget:numOrNull(og(orow,"预算(万)")), amount:numOrNull(og(orow,"金额(万)")),
            workDone:og(orow,"已做工作"), reportStatus:og(orow,"报备情况"), group:grp,
            resultTags:res?[res]:[], result:res||null, summary:og(orow,"项目总结"),
            drawings:[], drawingText:"", pinnedBucket:"",
            payProgress:parseOppPay(og(orow,"付款进度")),
            createdAt:og(orow,"创建时间")||todayStr(), updatedAt:nowStr()
          });
          oppAdded++;
        }
      }
      /* ===== v3.90：补导「跟进记录」表 ===== */
      var folAdded=0;
      if(folSheet){
        var fh=folSheet[0].map(String);
        function fcol(name){ return fh.indexOf(name); }
        var fg=function(row,name){ var k=fcol(name); return k>=0?String(row[k]==null?"":row[k]).trim():""; };
        for(var k3=1;k3<folSheet.length;k3++){
          var frow=folSheet[k3]; if(!frow||!frow.length) continue;
          var fcn=fg(frow,"所属客户"), ftxt=fg(frow,"内容");
          if(!fcn||!ftxt) continue;
          var fcust=nameMap.get(norm(fcn)); if(!fcust) continue;
          var ftime=fg(frow,"时间")||nowStr();
          var fnext=fg(frow,"下次跟进日期");
          fcust.follow=fcust.follow||[];
          if(fcust.follow.some(function(f){ return String(f.time||"")===ftime && String(f.p||"")===ftxt; })) continue;
          fcust.follow.push({time:ftime, tag:fg(frow,"跟进方式")||"其他",
            person:_xlsxSplitList(fg(frow,"拜访对象")), p:ftxt, next:fnext});
          fcust.updatedAt=nowStr();
          folAdded++;
        }
      }
      persistNow();
      scheduleRefresh(); try{ renderNet(); }catch(e){}
      toast("导入完成：客户 +"+added+"（跳过同名 "+skipped+"）"+(oppAdded?"，商机 +"+oppAdded:"")+(folAdded?"，跟进 +"+folAdded:""));
    }catch(e){ toast("Excel 解析失败："+(e&&e.message?e.message:"格式不正确")); }
  };
  reader.onerror=function(){ releaseBusy(); toast("文件读取失败，请重试"); };
  reader.readAsArrayBuffer(file);
}

/* ===== 事件绑定 ===== */
$$(".tab").forEach(b=>b.onclick=()=>{ if(b.blur) b.blur(); go(b.dataset.go); });
$$("[data-go]").forEach(el=>el.onclick=()=>{ if(el.blur) el.blur(); go(el.dataset.go); });
click("detailBack",()=>go("cust"));
click("editCustBtn",()=>openEditCust(activeCust));
click("delCustBtn",deleteCust);
click("contactBack",()=>openDetail(activeCust.id));
click("ctTransfer",()=>openTransfer(activeContactIdx));
click("ctDelete",()=>askDeleteContact(activeContactIdx));
click("transferCancel",()=>$("#transferModal").classList.remove("show"));
click("transferBack",()=>$("#transferModal").classList.remove("show"));
click("cfCancel",closeConfirm);
/* v4.55：确认框回调可能是 async（导入/导出/删除等）。旧写法直接 fn() 调用，
   其 Promise rejection 会逃逸到 unhandledrejection 被熔断静默，弹窗已关、状态未复位，
   表现为「点了没反应」。这里统一捕获并复位外部流程/忙碌标记。 */
click("cfOk",()=>{
  const fn=cfPending; closeConfirm();
  if(typeof fn==="function"){
    try{
      const ret=fn();
      if(ret && typeof ret.then==="function") ret.catch(e=>{ try{ releaseBusy(); }catch(_){} try{ _extBusy(false); }catch(_){} toast("操作未完成："+((e&&e.message)||"请重试")); });
    }catch(e){ try{ releaseBusy(); }catch(_){} try{ _extBusy(false); }catch(_){} toast("操作未完成："+((e&&e.message)||"请重试")); }
  }
});
/* v4.42 附件操作弹层：四项操作复用原有函数，删除仍走二次确认 */
click("faCancel",closeFileActions);
$("#fileActionModal").addEventListener("click",e=>{ if(e.target.id==="fileActionModal") closeFileActions(); });
$$("#fileActionModal .fa-item").forEach(el=>el.onclick=()=>{
  const f=faFile, onDel=faOnDel, act=el.dataset.fa;
  if(!f) return;
  closeFileActions();
  if(act==="open") openAttachment(f);
  else if(act==="share") shareAttachment(f);
  else if(act==="dl"){
    const dlFile=f;
    showDownloadGuide("下载附件",
      "将把附件「"+escHtml(String((f&&f.name)||"文件").slice(0,24))+"」保存到手机的「"+escHtml(LUTAI_FOLDER)+"」文件夹。<br>点「打开文件夹」开始下载。",
      ()=>{ downloadData(dlFile); });
  }
  else if(act==="del") openConfirm("删除附件",`确定删除附件「${(f&&f.name)||"未命名文件"}」吗？`,"删除",()=>{ if(onDel) onDel(); });
});
click("ppCancel",closePrompt);
click("ppOk",()=>{ const v=$("#ppInput").value; const fn=ppPending; closePrompt(); if(fn) fn(v); });
$("#ppInput").addEventListener("keydown",e=>{ if(e.key==="Enter"){ const v=$("#ppInput").value; const fn=ppPending; closePrompt(); if(fn) fn(v); } });
onInput("transferSearch",debounce(()=>renderTransferTargets($("#transferSearch").value),120));
function syncHomeClear(){ const b=document.getElementById("homeClear"); if(b) b.classList.toggle("show", !!$("#homeSearch").value); }
onInput("homeSearch", debounce(()=>{ homeQuery=$("#homeSearch").value; renderHomeResult(); syncHomeClear(); }, 120));
click("homeClear",()=>{ $("#homeSearch").value=""; homeQuery=""; renderHomeResult(); syncHomeClear(); });
onChange("cuProvince",onRegionProvince);
onChange("cuCity",onRegionCity);
onChange("fpProvince",onFactoryProvince);
onChange("fpCity",onFactoryCity);
onInput("custSearch", debounce(()=>{ custQuery=$("#custSearch").value; custAllMode=true; renderCust(); }, 120));
onInput("oppAreaSearch", debounce(()=>{ oppAreaQuery=$("#oppAreaSearch").value; renderOpp(); }, 120));
click("custEnter",()=>setCustAllMode(!custAllMode));
click("fCancel",()=>$("#followModal").classList.remove("show"));
click("fSave",saveFollow);
/* v4.78：+ 固定到底部导航「商机 / 新项目」之间，不再可拖动；单击打开菜单 */
var fabMenuOpenedAt=0;
(function(){
  var fab=$("#fab"); if(!fab) return;
  function openMenu(){ var m=$("#fabMenu"); if(m){ m.classList.add("show"); fabMenuOpenedAt=Date.now(); } }
  fab.addEventListener("click",openMenu);
})();
click("fabMenuCancel",()=>$("#fabMenu").classList.remove("show"));
$("#fabMenu").addEventListener("click",e=>{ if(e.target===$("#fabMenu") && Date.now()-fabMenuOpenedAt>350) $("#fabMenu").classList.remove("show"); });
click("fabNewCust",()=>{ $("#fabMenu").classList.remove("show"); openCustModal(); });
click("fabNewOpp",()=>{ $("#fabMenu").classList.remove("show"); openOppModal(); });
click("fabNewFactory",()=>{ $("#fabMenu").classList.remove("show"); openFactoryAdd(); });
click("faAddCat",()=>openPrompt("栏目增加","输入栏目名称","请输入栏目名称","确定",v=>addFactoryCategory(v)));
click("fpCancel",()=>go(factoryAddFrom));
click("fpBack",()=>go(factoryAddFrom));
click("fpSave",saveFactory);
click("faBack",()=>go("factory"));
click("fcBack",()=>go("factory"));
click("fdBack",()=>go(factoryDetailFrom));
click("fdEditBtn",()=>openFactoryEdit(activeFactoryId));
click("fdDeleteBtn",deleteFactoryDetailAsk);
click("fdConvertBtn",factoryConvertAsk);   /* v4.85：核实结果完成后可一键转化客户 */
$("#opCustSearch").oninput=debounce(renderOppCustList,120);
click("opCancel",()=>$("#oppModal").classList.remove("show"));
click("opSave",saveOpp);
click("cuCancel",()=>$("#custModal").classList.remove("show"));
click("cuSave",saveCust);
click("ctCancel",()=>$("#contactModal").classList.remove("show"));
click("ctSave",saveContact);
click("ctPhoneAdd",()=>{
  const box=$("#ctPhones"); if(!box) return;
  box.insertAdjacentHTML("beforeend", ctPhoneRowHtml(""));
  const inputs=box.querySelectorAll(".ct-phone-input");
  if(inputs.length) inputs[inputs.length-1].focus();
});
(function bindCtPhoneRows(){
  const box=$("#ctPhones"); if(!box||box._phoneBound) return;
  box._phoneBound=true;
  box.addEventListener("click",e=>{
    const btn=e.target.closest(".ct-phone-del"); if(!btn) return;
    const rows=box.querySelectorAll(".ct-phone-row");
    if(rows.length<=1){
      const inp=rows[0]&&rows[0].querySelector(".ct-phone-input");
      if(inp){ inp.value=""; inp.focus(); }
      return;
    }
    const row=btn.closest(".ct-phone-row"); if(row) row.remove();
  });
})();
click("ctImportBtn",openContactPicker);
click("cpCancel",()=>$("#contactPickerModal").classList.remove("show"));
click("cpBack",()=>$("#contactPickerModal").classList.remove("show"));
let cpSearchTimer=null;
if($("#cpSearch")) $("#cpSearch").addEventListener("input",()=>{ clearTimeout(cpSearchTimer); cpSearchTimer=setTimeout(renderCpList,60); });
bindCpListDelegation();
click("oppBack",()=>go(oppDetailFrom||"opp"));
click("olBack",()=>go("opp"));
/* 需求项目详情：返回进入前的页面 / 编辑 / 删除 */
click("needDetailBack",()=>go(needDetailFrom||"detail"));
click("needDetailEdit",()=>{
  if(!activeCust || needDetailIdx<0) return;
  const n=(activeCust.needList||[])[needDetailIdx];
  if(!n) return;
  openPrompt("编辑需求内容","需求内容","输入需求内容", "保存", v=>{
    const val=(v||"").trim(); if(!val){ toast("内容不能为空"); return; }
    n.text=val; n.time=nowStr(); persist(); toast("需求已更新"); openNeedDetail(needDetailIdx);
  }, String(n.text||n.intro||""));
});
click("ndDelete",()=>{
  if(!activeCust || needDetailIdx<0) return;
  openConfirm("删除需求记录","确定删除这条需求记录吗？删除后不可恢复。","删除",()=>{
    activeCust.needList.splice(needDetailIdx,1); persist(); toast("已删除该需求记录"); go(needDetailFrom||"detail");
  });
});
click("odTransfer",openOppTransfer);
click("odDelete",deleteOpp);
click("oppTransferCancel",()=>$("#oppTransferModal").classList.remove("show"));
click("feBack",leaveFollowDetail);
click("feCancel",leaveFollowDetail);
click("feEditBtn",()=>{ if(activeFollowRef&&feCanEdit) openFollowEdit(activeFollowRef.custId, activeFollowRef.idx); });
click("feSave",saveFollowEdit);
click("feDelete",deleteFollowRecord);
click("archBack",archiveBack);
/* v4.82：工作台「全部」进入全部待跟进（记来源为 home）；跟进页「进入」在 renderFollow 中记来源为 follow */
$$('[data-go="todo-all"]').forEach(el=>{ el.onclick=()=>{ todoFrom="home"; go("todo-all"); }; });
click("todoAllBack",()=>go(todoFrom==="follow"?"follow":"home"));
click("oppAllBack",()=>go("home"));
click("catalogEntry",()=>{ catNav.level="sections"; catNav.section=null; catNav.group=null; catNav.kind=null; renderCatalog(); go("catalog"); });
click("templateEntry",()=>{ renderTemplate(); go("template"); });
click("templateBack",()=>go("me"));
click("invoiceEntry",()=>{ renderInvoice(); go("invoice"); });
click("invoiceBack",()=>go("me"));
click("catalogBack",()=>{
  if(catNav.level==="files"){ catNav.level="kinds"; catNav.group=null; catNav.kind=null; renderCatalog(); }
  else if(catNav.level==="kinds"){ catNav.level="sections"; catNav.section=null; catNav.group=null; catNav.kind=null; renderCatalog(); }
  else go("me");
});
$$(".tabt").forEach(t=>t.onclick=()=>{ dtab=t.dataset.dtab; $$(".tabt").forEach(x=>x.classList.toggle("on",x===t)); renderDetailBody(); });
$$("[data-toast]").forEach(el=>el.onclick=()=>toast(el.dataset.toast));
click("fgCancel",cancelFileGuide);
click("fgOpen",confirmFileGuide);
click("importBackup",()=>showFileGuide("importFile","备份文件"));
onChange("importFile",e=>{ releaseBusy(); if(e.target.files[0]) importBackup(e.target.files[0]); e.target.value=""; restoreFileGuideBack(); });
click("exportExcel",exportExcel);
click("importExcel",()=>showFileGuide("importExcelFile","Excel 文件"));
onChange("importExcelFile",e=>{ releaseBusy(); if(e.target.files[0]) importExcel(e.target.files[0]); e.target.value=""; restoreFileGuideBack(); });
/* 仅 Excel 行保留「打开」入口；备份入口的打开已移入固定地址对话框 */
["exportExcel"].forEach(id=>{ const row=$("#"+id); if(row){ const op=row.querySelector("[data-open]"); if(op) op.onclick=(e)=>{ e.stopPropagation(); openExportFolder(); }; } });
click("locCancel",closeLocModal);
click("locOpenBtn",()=>{ closeLocModal(); openExportFolder(); });
click("exportsClose",()=>$("#exportsModal").classList.remove("show"));
click("pwdEntry",()=>{ $("#pwOld").value=""; $("#pwNew").value=""; $("#pwNew2").value=""; $("#pwdModal").classList.add("show"); });
click("pwCancel",()=>$("#pwdModal").classList.remove("show"));
click("pwSave",()=>{
  const old=$("#pwOld").value.trim(), nw=$("#pwNew").value.trim(), nw2=$("#pwNew2").value.trim();
  if(getSavedPwd() && verifyPwd(old)==="bad"){ toast("当前密码不正确"); return; }
  if(!/^\d{6}$/.test(nw)){ toast("新密码需为 6 位数字"); return; }
  if(nw!==nw2){ toast("两次输入不一致"); return; }
  setSavedPwd(nw); $("#pwdModal").classList.remove("show"); renderNick(); toast("密码已修改");
});
click("backupEntry",()=>{
  showDownloadGuide("备份数据",
    "下一步会打开手机的文件列表，<b>请自行选择想要保存到的文件夹</b>，备份文件会自动命名并存进去，换机或重装后可用它恢复数据。<br>选好后会自动回到当前页面；若暂时不想保存，请点左下角「返回」。",
    ()=>{ exportBackup(); });
  /* v4.62：弹框出现的瞬间就开始后台生成，用户看提示的几秒里文件已就绪 */
  try{ prefetchBackup(); }catch(e){}
});
click("aboutEntry",()=>$("#aboutModal").classList.add("show"));
click("nameEntry",()=>{ $("#nickInput").value=getNick(); $("#nameModal").classList.add("show"); });
click("nickCancel",()=>$("#nameModal").classList.remove("show"));
click("nickSave",()=>{ const v=$("#nickInput").value.trim()||"经理"; setNick(v); $("#nameModal").classList.remove("show"); renderNick(); toast("昵称已保存"); });
click("aboutClose",()=>$("#aboutModal").classList.remove("show"));
click("imgPreviewClose",closeImgPreview);
$("#imgPreview").addEventListener("click",e=>{ if(e.target===$("#imgPreview")) closeImgPreview(); });
/* 桌面端：大图预览时用键盘左右方向键切换图片 */
document.addEventListener("keydown",e=>{
  const box=$("#imgPreview");
  if(!box || !box.classList.contains("show")) return;
  if(e.key==="ArrowLeft"){ e.preventDefault(); pvGo(-1); }
  else if(e.key==="ArrowRight"){ e.preventDefault(); pvGo(1); }
  else if(e.key==="Escape"){ closeImgPreview(); }
});
/* ===== v4.54 需求3：大图预览支持双击 / 双指捏合放大、放大后拖动 ===== */
(function setupImgZoom(){
  const img=document.getElementById("imgPreviewImg");
  if(!img) return;
  const st={scale:1, tx:0, ty:0, pinch:0, pinchScale:1, drag:null};
  function apply(){
    img.style.transform="translate("+st.tx+"px,"+st.ty+"px) scale("+st.scale+")";
    img.classList.toggle("zoomed", st.scale>1.001);
  }
  window.__resetImgZoom=function(){ st.scale=1; st.tx=0; st.ty=0; st.pinch=0; apply(); };
  function clamp(){
    const max=4; st.scale=Math.min(max,Math.max(1,st.scale));
    const lim=120*(st.scale-1)+40;
    st.tx=Math.min(lim,Math.max(-lim,st.tx));
    st.ty=Math.min(lim,Math.max(-lim,st.ty));
  }
  /* 双击：放大到 2.2× / 还原 */
  img.addEventListener("dblclick",e=>{
    e.preventDefault(); e.stopPropagation();
    if(st.scale>1.001){ st.scale=1; st.tx=0; st.ty=0; }
    else st.scale=2.2;
    clamp(); apply();
  });
  let lastTap=0;
  img.addEventListener("touchend",e=>{
    const now=Date.now();
    if(now-lastTap<300 && e.changedTouches.length===1 && st.pinch===0){
      e.preventDefault();
      if(st.scale>1.001){ st.scale=1; st.tx=0; st.ty=0; }
      else st.scale=2.2;
      clamp(); apply();
    }
    lastTap=now; st.pinch=0;
  },{passive:false});
  /* 双指捏合 */
  img.addEventListener("touchstart",e=>{
    if(e.touches.length===2){
      const a=e.touches[0],b=e.touches[1];
      st.pinch=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      st.pinchScale=st.scale;
    }else if(e.touches.length===1 && st.scale>1.001){
      st.drag={x:e.touches[0].clientX-st.tx, y:e.touches[0].clientY-st.ty};
    }
  },{passive:true});
  img.addEventListener("touchmove",e=>{
    if(e.touches.length===2 && st.pinch>0){
      e.preventDefault();
      const a=e.touches[0],b=e.touches[1];
      const d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      st.scale=st.pinchScale*(d/st.pinch); clamp(); apply();
    }else if(e.touches.length===1 && st.drag){
      e.preventDefault();
      st.tx=e.touches[0].clientX-st.drag.x;
      st.ty=e.touches[0].clientY-st.drag.y; clamp(); apply();
    }
  },{passive:false});
  img.addEventListener("touchend",e=>{ if(e.touches.length<2) st.pinch=0; if(e.touches.length===0) st.drag=null; },{passive:true});
  /* 鼠标拖动（桌面 / 电脑端） */
  img.addEventListener("mousedown",e=>{ if(st.scale>1.001){ st.drag={x:e.clientX-st.tx,y:e.clientY-st.ty}; e.preventDefault(); } });
  window.addEventListener("mousemove",e=>{ if(st.drag && img.closest("#imgPreview").classList.contains("show")){ st.tx=e.clientX-st.drag.x; st.ty=e.clientY-st.drag.y; clamp(); apply(); } });
  window.addEventListener("mouseup",()=>{ st.drag=null; });
})();
function pickedList(list){ return Array.isArray(list)?list:(list?[list]:[]); }
const PICK_MAX=20;   /* v3.87 批量：一次最多 20 个，串行处理，避免多张大图并发进 canvas 撑爆内存闪退 */
function _promiseImg(f){ return new Promise(res=>{ try{ readImageThumbs(f,r=>{ if(!r){ res(null); return; } try{ mediaSaveImage(r.thumb,r.full).then(res).catch(()=>res(null)); }catch(e){ res(null); } }); }catch(e){ res(null); } }); }
function _promiseFile(f){ return new Promise(res=>{ try{ readFileData(f,res); }catch(e){ res(null); } }); }
async function _onImagePicked(e){
  const fl=Array.from(e.target.files||[]); e.target.value=""; releaseBusy();
  const cb=_imgCb; _imgCb=null;
  if(!cb || !fl.length) return;
  const out=[];
  try{ for(const f of fl.slice(0,PICK_MAX)){ const m=await _promiseImg(f); if(m) out.push(m); } }catch(err){}
  try{ cb(out); }catch(err){}
  try{ if(out.length>1) toast("已添加 "+out.length+" 张图片"); if(fl.length>PICK_MAX) toast("一次最多 "+PICK_MAX+" 个，超出的未添加"); }catch(_){}
}
async function _onFilePicked(e){
  const fl=Array.from(e.target.files||[]); e.target.value=""; releaseBusy();
  let cb=_fileCb; _fileCb=null;
  const asImg=(!cb && !!_imgCb);       /* 图片来源菜单「文件」入口回落，历史遗留 */
  if(asImg){ cb=_imgCb; _imgCb=null; }
  if(!cb || !fl.length){ restoreFileGuideBack(); return; }
  const out=[];
  try{ for(const f of fl.slice(0,PICK_MAX)){ const m=asImg?await _promiseImg(f):await _promiseFile(f); if(m) out.push(m); } }catch(err){}
  try{ cb(out); }catch(err){}
  restoreFileGuideBack();
  try{ if(out.length>1) toast("已添加 "+out.length+" 个附件"); if(fl.length>PICK_MAX) toast("一次最多 "+PICK_MAX+" 个，超出的未添加"); }catch(_){}
}
onChange("galleryPicker",_onImagePicked);
onChange("cameraPicker",_onImagePicked);
onChange("filePicker",_onFilePicked);
click("srcGallery",()=>{ closeSourceMenu(); _extBusy(true); openPicker($("#galleryPicker")); });
click("srcCamera",()=>{ closeSourceMenu(); _extBusy(true); openPicker($("#cameraPicker")); });
click("srcFile",()=>{ closeSourceMenu(); showFileGuide("filePicker","文件"); });
click("srcCancel",closeSourceMenu);
$("#sourceMenu").addEventListener("click",e=>{ if(e.target===$("#sourceMenu")) closeSourceMenu(); });

/* 弹层内部滚动：触摸手势不冒泡到外层视图，避免真机嵌套滚动被拦截 */
document.addEventListener("touchmove", function(e){
  var t=e.target;
  while(t && t!==document){ if(t.classList && t.classList.contains("modal-body")){ e.stopPropagation(); break; } t=t.parentNode; }
}, true);

/* 弹层打开时拦截触摸穿透，但不再改 .views 的 overflow。
   安卓 WebView 下切换 overflow 会把滚动容器重置到顶部，造成关弹窗后跳顶和画面晃动。 */
(function(){
  var viewsEl=document.getElementById("views");
  function anyModal(){ return !!document.querySelector(".modal-mask.show"); }
  function inModalScroll(node){
    while(node && node!==document){
      if(node.classList){
        if(node.classList.contains("modal-body") || node.classList.contains("modal-scroll")) return true;
        /* #syncModal 用 display:block + overflow-y:auto（非 modal-body），
           不加入白名单会让弹层内滑动被 blockBehind 拦截，表现为「卡死」。 */
        if(node.id==="syncModal") return true;
      }
      /* 扫码取景层已移到 body 下，需允许其触摸，否则拍照按钮区滑动被拦截。 */
      if(node.id==="qrScanBox" || node.id==="dcList") return true;
      node=node.parentNode;
    }
    return false;
  }
  function blockBehind(e){
    if(!anyModal()) return;
    if(inModalScroll(e.target)) return; /* 弹层内部照常滚动 */
    if(e.cancelable) e.preventDefault();
  }
  document.addEventListener("touchmove", blockBehind, {passive:false, capture:true});
  if(viewsEl) viewsEl.classList.remove("locked");
})();

/* ===== 网页版：主屏幕引导 + manifest 注入（仅非原生环境） ===== */
(function(){
  var native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  if(native) return;

  /* 内联应用图标（SVG data URI），避免依赖外部图标文件 */
  var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#1f3a5f"/><circle cx="256" cy="186" r="60" fill="#fff"/><path d="M140 376c18-70 66-104 116-104s98 34 116 104z" fill="#fff"/></svg>';
  var iconUri='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  var pngUri='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAgAAAAIACAYAAAD0eNT6AAAN5ElEQVR4nO3c23UcNxaGUdLLechxyMHIoXmC0cQhR6J50PKIItnsripcDvDv/W6tJupyPqBpPj9R0qfPX77P/gwALfzz3/88z/4MvOWiTGLAA/wgEOaw6AMY9gDHiIL+LHAHBj5AW4KgPQvagIEPMJYguM4CnmToA9QgBs6xaAcY+gC1iYHHWag7DH2ANYmBj1mcGwx+gD0IgfdZlBcMfYC9iYGfLMSTwQ+QRgiEB4DBD5AtOQQif3CDH4CXEkMg6gc2+AH4SFIIRPygBj8ARySEwG+zP0Bvhj8ARyXMjm0LJ+HiAdDfrqcB2/1QBj8APewWAlt9BWD4A9DLbjNmi5rZ7aIAUNsOpwHLnwAY/gCMtsPsWToAdrgAAKxp9Rm05BHG6osOwF5W/EpguRMAwx+AalacTUsFwIoLDECG1WbUEkcWqy0qANlW+Eqg/AmA4Q/AalaYXaUDYIUFBID3VJ9hZQOg+sIBwD2VZ1nJAKi8YABwRNWZVi4Aqi4UAJxVcbaVCoCKCwQALVSbcWUCoNrCAEBrlWZdiQCotCAA0FOVmTc9AKosBACMUmH2TQ2ACgsAADPMnoHTAmD2Dw4As82chVMCwPAHgB9mzcThAWD4A8CvZszGoQFg+APA+0bPyGEBYPgDwMdGzsohAWD4A8BjRs3M6X8HAAAYr3sA2P0DwDEjZmfXADD8AeCc3jO0WwAY/gBwTc9Z6ncAACBQlwCw+weANnrN1OYBYPgDQFs9ZmvTADD8AaCP1jPW7wAAQKBmAWD3DwB9tZy1TQLA8AeAMVrNXF8BAECgywFg9w8AY7WYvU4AACDQpQCw+weAOa7O4NMBYPgDwFxXZrGvAAAg0KkAsPsHgBrOzmQnAAAQ6HAA2P0DQC1nZrMTAAAIdCgA7P4BoKajM9oJAAAEejgA7P4BoLYjs9oJAAAEeigA7P4BYA2PzmwnAAAQSAAAQKC7AeD4HwDW8sjsdgIAAIE+DAC7fwBY070Z7gQAAAIJAAAIdDMAHP8DwNo+muVOAAAgkAAAgEDvBoDjfwDYw62Z7gQAAAIJAAAI9CYAHP8DwF7em+1OAAAgkAAAgEACAAAC/RIAvv8HgD29nvFOAAAgkAAAgEACAAAC/T8AfP8PAHt7OeudAABAIAEAAIEEAAAEEgAAEOi3pye/AAgAKf6d+U4AACCQAACAQAIAAAIJAAAIJAAAIJAAAIBAAgAAAj37GwAAkMcJAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAoN9nfwCgr29f/z793/7x51/NPgdQy/Onz1++z/4QwHVXBv1RwgDWJwBgUSMH/j2CANYjAGAhlYb+LWIA1iAAYAErDP7XhADUJgCgqBWH/i1iAOoRAFDMToP/NSEAdQgAKGLnwf+aEID5/CEgKCBp+D895f28UJETAJjIIHQaALM4AYBJDP8frAPM4QQABjPwbnMaAOM4AYCBDP+PWR8YRwDAIIbbY6wTjOErAOjMQDvPVwLQjxMA6Mjwv8b6QT8CADoxvNqwjtCHAIAODK22rCe0JwCgMcOqD+sKbQkAaMiQ6sv6QjsCABoxnMawztCGAIAGDKWxrDdcJwAAIJAAgIvsRuew7nCNAIALDKG5rD+cJwDgJMOnBtcBzhEAABBIAMAJdp21uB5wnACAgwybmlwXOEYAAEAgAQAH2GXW5vrA4wQAPMhwWYPrBI8RAAAQSADAA+wq1+J6wX0CAAACCQC4w25yTa4bfEwAAEAgAQAAgQQAfMAx8tpcP7hNAABAIAEAN9g97sF1hPcJAAAIJAAAIJAAgHc4Nt6L6wlvCQAACCQAACCQAACAQAIAXvF98Z5cV/iVAACAQAIAAAIJAAAIJAAAIJAAAIBAAgBe8Jvie3N94ScBAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIA8MIff/41+yPQkesLPwkAAAgkAAAgkAAAgEACAAACCQAACCQA4BW/Kb4n1xV+JQAAIJAAAIBAAgAAAgkAeIfvi/fiesJbAgAAAgkAAAgkAOAGx8Z7cB3hfQIAAAIJAPiA3ePaXD+4TQAAQCABAACBBADc4Rh5Ta4bfEwAAEAgAQAPsJtci+sF9wkAAAgkAOBBdpVrcJ3gMQIADjBcanN94HECAAACCQA4yC6zJtcFjhEAcIJhU4vrAccJAAAIJADgJLvOGlwHOEcAwAWGz1zWH84TAHCRITSHdYdrBAAABBIA0IDd6FjWG64TANCIoTSGdYY2BAA0ZDj1ZX2hHQEAjRlSfVhXaEsAQAeGVVvWE9oTANCJodWGdYQ+BAB0ZHhdY/2gn+dPn798n/0hIMG3r3/P/gjLMPihPycAMIih9hjrBGMIABjIcPuY9YFxfAUAk/hK4CeDH8ZzAgCTGHo/WAeYwwkAFJB4GmDww1xOAKCAtGGY9vNCRU4AoJidTwMMfqhDAEBRO4WAwQ/1CABYwIoxYOhDbQIAFrJCCBj8sAYBAIuqFAOGPqxHAMAmRgaBgQ/rEwCwuSthYNDDvgQAAATyh4AAIJAAAIBAAgAAAgkAAAgkAAAgkAAAgEACAAACCQAACCQAACCQAACAQAIAAAIJAAAIJAAAIJAAAIBAAgAAAgkAAAgkAAAgkAAAgEACAAACCQAACCQAACCQAACAQAIAAAIJAAAI9PvsDwC09+3r383/zT/+/Kv5vwnM8/zp85fvsz8EcEyPAX+VQIC1CAAorOKgP0oYQE0CAArZYeDfIwigBgEAEyUM/HsEAcwhAGAwQ/82MQDjCAAYwNA/TgxAXwIAOjH02xED0J4AgIYM/f7EALQhAKABg388IQDXCAA4ydCvQwzAcQIADjL46xIC8DgBAA8y+NchBOA+AQB3GPzrEgJwmwCAGwz+fQgBeOu32R8AKjL89+J6wltOAOAFg2J/TgPgBwEATwZ/IiFAOl8BEM/wz+S6k84JALEMAP7lNIBETgCIZPjzkvuBRE4AiOJFzz1OA0jhBIAYhj+PcJ+QwgkA2/NC5yynAezMCQBbM/y5wv3DzgQA2/LypgX3EbsSAGzJS5uW3E/syO8AsBUvanrzewHswgkA2zD8GcF9xi4EAFvwUmYk9xs7EAAsz8uYGdx3rE4AsDQvYWZy/7EyAcCyvHypwH3IqgQAS/LSpRL3IysSACzHy5aK3JesRgCwFC9ZKnN/shIBwDK8XFmB+5RVCACW4KXKStyvrEAAUJ6XKSty31KdAKA0L1FW5v6lMgFAWV6e7MB9TFUCgJK8NNmJ+5mKBADleFmyI/c11QgAAAgkACjFLomdub+pRABQhpcjCdznVCEAKMFLkSTudyoQAAAQSAAwnd0Qidz3zCYAmMpLkGTuf2YSAEzj5QeeA+YRAAAQSAAwhV0P/OR5YAYBwHBedvCW54LRBAAABBIADGWXA7d5PhhJAABAIAHAMHY3cJ/nhFEEAEN4qcHjPC+MIAAAIJAAoDu7GTjOc0NvAgAAAgkAurKLgfM8P/QkAAAgkACgG7sXuM5zRC8CAAACCQC6sGuBdjxP9CAAACCQAKA5uxVoz3NFawIAAAIJAJqyS4F+PF+0JAAAIJAAAIBAAoBmHE9Cf54zWhEAABBIAABAIAFAE44lYRzPGy0IAAAIJAC4zG4ExvPccZUAAIBAAgAAAgkAAAgkALjE95Awj+ePKwQAAAQSAAAQSABwmuNHmM9zyFkCAAACCQAACCQAACCQAOAU3ztCHZ5HzhAAABBIAABAIAEAAIEEAAAEEgAAEEgAcJjfOIZ6PJccJQAAIJAAAIBAAgAAAgkAAAgkAAAgkAAAgEACgEP8r0ZQl+eTIwQAAAR6/vT5y/fZHwIAGMsJAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAEAgAQAAgQQAAAQSAAAQSAAAQCABAACBBAAABBIAABBIAABAIAEAAIEEAAAEEgAAEEgAAECg/wFAyyTKENNG0AAAAABJRU5ErkJggg==';

  /* 内联 PWA 清单（data URI）：独立启动、竖屏、主题色、桌面图标 */
  var manifest={
    name:'鹿台', short_name:'鹿台', start_url:'.',
    display:'standalone', orientation:'portrait',
    background_color:'#f3f5f7', theme_color:'#1f3a5f',
    icons:[
      {src:pngUri, sizes:'192x192', type:'image/png', purpose:'any'},
      {src:pngUri, sizes:'512x512', type:'image/png', purpose:'any maskable'}
    ]
  };
  var ml=document.createElement('link');
  ml.rel='manifest';
  ml.href='data:application/manifest+json;charset=utf-8,'+encodeURIComponent(JSON.stringify(manifest));
  document.head.appendChild(ml);

  var isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
  var standalone=navigator.standalone===true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  var tip=document.getElementById('homeScreenTip');
  if(tip && !standalone){
    var line = isIOS
      ? '点 Safari 底部「分享」按钮 □↑ → 选择「添加到主屏幕」→ 点右上角「添加」。'
      : '点浏览器右上角菜单 ⋮ → 选择「添加到主屏幕 / 安装应用」→ 确认添加。';
    var body=tip.querySelector('div:last-child');
    if(body) body.textContent=line+' 桌面会生成鹿台图标，点开即全屏运行，不再显示浏览器地址栏。';
    tip.style.display='block';
  }
})();

/* ===== 授权界面事件 ===== */
function _licCopy(el){
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(el.value).then(()=>toast("已复制"),()=>_licCopyFallback(el));
    } else _licCopyFallback(el);
  }catch(e){ _licCopyFallback(el); }
}
function _licCopyFallback(el){
  try{ el.select(); el.setSelectionRange(0,99999); document.execCommand("copy"); toast("已复制"); }
  catch(e){ toast("请长按授权码手动复制"); }
}
function bindLicenseUI(){
  click("licActivate",()=>{
    const machRaw=($("#licDevId")&&$("#licDevId").value)||"";
    const codeRaw=$("#licCodeInput").value||"";
    const mach=String(machRaw).trim().toUpperCase().replace(/\s+/g,"-").replace(/-+/g,"-");
    const code=String(codeRaw).trim().replace(/\s+/g,"");
    /* v5.13：作者特别密码（身份证号）单独输入即可，机器码任意、可不填 */
    if(mach===AUTHOR_MACHINE_CODE || code===AUTHOR_LICENSE_CODE){
      const r=activateAuthorCert(machRaw, codeRaw);
      if(!r.ok){ $("#licErr").textContent=r.msg; toast(r.msg); return; }
      if($("#licCodeInput")) $("#licCodeInput").value="";
      renderLicenseGate(); renderNick();
      toast("作者特别密码验证通过，已永久授权");
      go("lock",{top:0});
      return;
    }
    const r=activateLicense($("#licCodeInput").value);
    if(!r.ok){ $("#licErr").textContent=r.msg; return; }
    $("#licCodeInput").value="";
    toast(r.owner?"所有者授权成功，已永久授权本机":"授权成功");
    go("lock",{top:0});
  });
  click("licenseEntry",()=>{ $("#licenseModal").classList.add("show"); renderLicensePanel(); });
  const closeLicense=()=>$("#licenseModal").classList.remove("show");
  click("lmCancel",closeLicense);
  click("lmBack",closeLicense);
  onChange("lmUntil",()=>{ const d=$("#lmDate"); if(d) d.style.display=$("#lmUntil").value==="custom"?"block":"none"; });
  click("lmClaim",()=>{
    const r=claimOwner($("#lmId").value, $("#lmOwnerPwd").value);
    if(!r.ok){ toast(r.msg||"认领失败"); return; }
    $("#lmId").value=""; $("#lmOwnerPwd").value="";
    renderLicensePanel(); renderLicenseGate(); renderNick();
    toast("所有者身份已绑定到本机，永久有效");
  });
  click("lmGen",()=>{
    if(!isOwner()){ toast("请先用身份证号绑定所有者身份"); return; }
    if(!ownerPwdOk($("#lmPwd").value)){ toast("所有者密码不正确"); return; }
    const dev=String($("#lmTarget").value||"").trim().toUpperCase();
    if(!/^HF-[A-Z0-9-]{6,}$/.test(dev)){ toast("请填写正确的设备码"); return; }
    let until=$("#lmUntil").value;
    if(until==="custom"){
      until=String($("#lmDate").value||"").replace(/-/g,"");
      if(!/^\d{8}$/.test(until)){ toast("请选择有效期日期"); return; }
    }else if(until==="30"||until==="90"){
      const d=new Date(); d.setDate(d.getDate()+Number(until));
      until=""+d.getFullYear()+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0");
    }
    const code=genLicenseCode(dev,until);
    $("#lmResult").value=code;
    $("#lmResultBox").style.display="block";
    $("#lmPwd").value="";
    const list=readIssued(); list.push({dev:dev,until:until,code:code,at:nowStr(),revoked:false}); writeIssued(list);
    renderLicensePanel(); toast("授权码已生成，请发给对方");
  });
  click("lmCopy",()=>{ const el=$("#lmResult"); if(el) _licCopy(el); });
  click("lmSelf",()=>{
    const r=activateLicense($("#lmOwnerCode").value);
    if(!r.ok){ toast(r.msg); return; }
    $("#lmOwnerCode").value=""; renderLicensePanel(); toast("所有者授权成功");
  });
  /* v4.49 作者证书：门禁页 + 授权管理弹层两个入口 */
  const applyAuthor=(mSel,cSel,errSel,onOk)=>{
    const r=activateAuthorCert($(mSel).value, $(cSel).value);
    if(!r.ok){ if(errSel){ const e=$(errSel); if(e) e.textContent=r.msg; } toast(r.msg); return; }
    $(mSel).value=""; $(cSel).value="";
    if(errSel){ const e=$(errSel); if(e) e.textContent=""; }
    toast("作者特别密码验证通过，已永久授权");
    onOk();
  };
  click("authorActivate",()=>applyAuthor("#authorMachineInput","#authorCodeInput","#authorErr",()=>{
    renderLicenseGate(); renderNick(); go("lock",{top:0});
  }));
  click("lmAuthorBtn",()=>applyAuthor("#lmAuthorMachine","#lmAuthorCode",null,()=>{
    renderLicensePanel(); renderLicenseGate(); renderNick();
  }));
}

/* ===== 安卓退出 v4（v3.84）：一次性、不可逆、零兜底 =====
   根因（本次从 APK 原生层复盘）：
   - 每版都从 v3.42 底包重打包，repack() 只替换 assets/public/* 四个 Web 文件
     与 manifest 的版本号 / 包名；7 个 dex、MainActivity、Capacitor App 插件、
     LocalHttpServer、native-bridge.js、capacitor.config.json 全部原样复制，
     原生层从未改动。因此只改 Web 层永远无法根治，条件一变就复发。
   - 旧版「三通道退出 + visibilitychange 旧兜底 + 幂等锁 + 600ms await」
     本身构成循环：页面重新可见是 Activity 被带回前台的必然事件，兜底又调用
     原生退出 → 退出 / 带回 反复出现；v3.80 仅限次缩时，循环结构仍在。
   - 所有旧验证都在 jsdom，旧退出函数是 mock，覆盖不到原生生命周期。
   本版做法：
     1) 一次返回键只发一次原生退出，绝不重试、不 await、不降级回锁屏；
     2) 退出前置 window.__exited=true（不可逆），停定时器、同步落盘、清空界面，
        并写 localStorage 时间戳，供启动复活拦截使用；
     3) go / refreshAll / 原生服务器推送 / 错误弹窗 / 生命周期监听 全部失效；
     4) 原生桥 native-bridge.js 亦加同一守卫，阻断 Activity 恢复后的原生事件。
   非原生（电脑端 / 浏览器模拟器）：降级回锁屏，不清空、不置 __exited。 */
let _backBound = false;
function _visibleMask(){
  const masks=$$(".modal-mask.show");
  return masks.length ? masks[masks.length-1] : null;
}
function _closeTopMask(){
  const m=_visibleMask();
  if(!m) return false;
  const btn=m.querySelector(".modal-cancel, .modal-back, .cp-back, .lic-back, .err-dlg-back, #fgCancel");
  if(btn && typeof btn.click==="function") btn.click();
  else m.classList.remove("show");
  return true;
}
function handleAndroidBack(){
  if(window.__exited) return;
  /* 1) 先关弹窗 */
  if(_closeTopMask()) return;
  /* 2) 子页面逐级返回 */
  const v=curView;
  if(v==="detail"){ go("cust"); return; }
  if(v==="contact"){ try{ openDetail(activeCust.id); }catch(e){ go("cust"); } return; }
  if(v==="opp-detail"){ go(oppDetailFrom||"opp"); return; }
  if(v==="opp-list"){ go("opp"); return; }
  if(v==="need-detail"){ go(needDetailFrom||"detail"); return; }
  if(v==="follow-edit"||v==="follow-view"){ go("follow"); return; }
  if(v==="archive"){ try{ archiveBack(); }catch(e){ go("follow"); } return; }
  if(v==="template"){ go("me"); return; }
  if(v==="invoice"){ go("me"); return; }
  if(v==="catalog"){
    if(catNav.level==="files"){ catNav.level="kinds"; catNav.group=null; catNav.kind=null; renderCatalog(); }
    else if(catNav.level==="kinds"){ catNav.level="sections"; catNav.section=null; catNav.group=null; catNav.kind=null; renderCatalog(); }
    else go("me");
    return;
  }
  /* 3) 锁屏 / 授权页不响应返回，防止误退出后无法进入 */
  if(v==="lock"||v==="license") return;
  /* 4) 主界面：第一次返回即一次性不可逆退出 */
  exitAppOnce();
}
function exitAppOnce(){
  if(window.__exited) return;
  const cap=window.Capacitor;
  const isNative=!!(cap && cap.isNativePlatform && cap.isNativePlatform());
  if(!isNative){ try{ go("lock"); }catch(e){} return; }   /* 模拟器 / 桌面：不假装退到后台 */
  /* iOS 没有 exitApp：切后台即可，绝不进入不可逆退出页 */
  if(cap && cap.getPlatform && cap.getPlatform()==="ios"){
    try{ persistNow(); }catch(e){}
    try{ if(window.LutaiNative) window.LutaiNative.moveToBackground(); }catch(e){}
    return;
  }
  /* v3.86 核心：退出前停掉原生常驻 HTTP 服务。底包 CrmServerPlugin / LocalHttpServer
     在 8731 端口开 ServerSocket 常驻线程，App.exitApp() 只 finish() 一个 Activity，
     进程被该线程保活，系统/最近任务再把 Activity 带回前台 → 反复弹出旧界面。 */
  try{ stopCrmServer(); }catch(e){}
  window.__exited=true;                    /* 不可逆：此后所有入口守卫生效 */
  try{ clearTimeout(_persistTimer); _persistTimer=null; }catch(e){}
  try{ clearTimeout(_busyTimer); _busyTimer=null; }catch(e){}
  try{ clearTimeout(_mirrorTimer); _mirrorTimer=null; }catch(e){}  /* v4.55：退出即停数据中心镜像定时器 */
  try{ sessionStorage.setItem("lutai_exited","1"); }catch(e){}  /* v3.90 仅本次进程有效 */
  try{ localStorage.setItem("lutai_exit_stamp", String(Date.now())); }catch(e){}  /* v3.92：给重新拉起的页面认时间 */
  try{ localStorage.setItem("lutai_autoclose_n", "0"); }catch(e){}               /* 每次真实退出重置补关计数 */
  try{ localStorage.removeItem("lutai_exited"); localStorage.removeItem("lutai_exited_at"); }catch(e){}
  try{ persistNow(); }catch(e){}          /* 同步发起权威落盘，不等待、不 await */
  try{ window.__lutaiRenderExitPage(); }catch(e){}  /* v3.88 退出瞬间即呈现静止页，覆盖被带回/重建 */
  /* 只发一次原生退出；三入口同源，任一成功即可，绝不重复调用 */
  try{
    if(window.navigator && navigator.app && typeof navigator.app.exitApp==="function"){
      navigator.app.exitApp();
    }else if(cap && typeof cap.nativeCallback==="function"){
      cap.nativeCallback("App","exitApp",{});
    }else if(cap && cap.Plugins && cap.Plugins.App && typeof cap.Plugins.App.exitApp==="function"){
      cap.Plugins.App.exitApp();
    }
  }catch(e){}
}
function bindAndroidBack(){
  if(_backBound) return; _backBound=true;
  const cap=window.Capacitor;
  const isNative=!!(cap && cap.isNativePlatform && cap.isNativePlatform());
  if(isNative && cap.getPlatform && cap.getPlatform()==="ios"){
    try{ if(window.LutaiNative) window.LutaiNative.registerBack(handleAndroidBack); }catch(e){}
  }
  if(isNative){
    /* 只注册一条返回键通道。Capacitor 2 的原生返回键统一走 App 插件 backButton；
       重复注册会导致一次按键触发多次 handleAndroidBack。 */
    let bound=false;
    try{
      const app=(cap.Plugins&&cap.Plugins.App)||null;
      if(app && typeof app.addListener==="function"){
        app.addListener("backButton",handleAndroidBack); bound=true;
      }
    }catch(e){}
    if(!bound){
      try{
        if(typeof cap.addListener==="function"){
          cap.addListener("App","backButton",handleAndroidBack); bound=true;
        }
      }catch(e){}
    }
    if(!bound){
      /* 极老壳降级：DOM backbutton 事件 */
      try{ document.addEventListener("backbutton",(e)=>{ if(e&&e.preventDefault)e.preventDefault(); handleAndroidBack(); }); }catch(e){}
    }
    return;
  }
  /* 桌面/浏览器/模拟器降级：Esc 键模拟返回 */
  document.addEventListener("keydown",(e)=>{
    if(e.key==="Escape"||e.key==="Backspace"){
      const t=e.target; if(t&&/INPUT|TEXTAREA/.test(t.tagName)) return;
      const pv=document.getElementById("imgPreview");
      if(pv && pv.classList.contains("show")) return;
      e.preventDefault(); handleAndroidBack();
    }
  });
}

/* ===== 初始化 =====
   安卓端首屏渲染前先尝试从原生文件恢复权威数据，避免「导入后重启数据消失」
   以及「先渲染空库再跳变」的闪现。桌面端无原生文件时同步完成，无额外延迟。 */
/* ===== 存储体检与清理（v4.02）=====
   设计前提：照片和附件会越攒越多，所以「主数据永远不含大图、列表只加载 40KB 缩略图、
   点开才按需读原图」，数据量增大只影响存储占用，不影响列表滚动速度。 */
async function storageStat(){
  let storeLen=0, pvLen=_pvBytes||0, files=0, tmpFiles=0;
  try{ const raw=await idbRead(); storeLen=String(raw||"").length; }catch(e){}
  const fs=fsPlugin();
  if(fs && typeof fs.readdir==="function"){
    try{ const r=await fs.readdir({path:MEDIA_DIR, directory:"Documents"}); files=((r&&r.files)||[]).filter(x=>/^m|^f/.test(x)).length; }catch(e){}
    try{ const r=await fs.readdir({path:IMP_TMP_DIR, directory:"Documents"}); tmpFiles=((r&&r.files)||[]).length; }catch(e){}
  }
  return {store:storeLen, pv:pvLen, files:files, tmp:tmpFiles};
}
const _mb=(n)=>(n/1048576).toFixed(1)+"MB";
function showDiag(){
  try{
    const nat=window.LutaiNative||null;
    const keys=nat?Object.keys(nat).join(", "):"（未注入）";
    const cap=window.Capacitor||null;
    const plugs=cap&&cap.Plugins?Object.keys(cap.Plugins).join(", "):"（无）";
    const fsOk=!!fsPlugin();
    const lines=[
      "运行环境："+(IS_NATIVE?"安卓原生":"浏览器/桌面"),
      "LutaiNative："+keys,
      "Capacitor 插件："+plugs,
      "文件插件可用："+(fsOk?"是":"否"),
      "本机设备码："+getDeviceId(),
      "授权状态："+licenseStatus().text,
      "最近打开错误："+(window.__openErr||"无"),
      "最近另存错误："+(window.__saveErr||"无"),
      "主数据自检清理："+(window.__shrink?("清理 "+window.__shrink.n+" 项"):"无异常")
    ].join("\n");
    openConfirm("运行诊断", lines, "知道了");
  }catch(e){ toast("诊断失败"); }
}
async function showStorageReport(){
  try{
    toast("正在统计，请稍候…");
    const st=await storageStat();
    const msg="主数据：约 "+_mb(st.store)+"\n"+
      "预览缓存：约 "+_mb(st.pv)+"（上限 12MB，超了自动停写）\n"+
      "图片/附件文件：约 "+st.files+" 个\n"+
      "未清理的导入临时文件："+st.tmp+" 个\n\n"+
      "扩容不会拖慢列表：列表只读 40KB 以内的缩略图，点开某张才去读原图；\n"+
      "主数据里从不存大图，所以客户数据翻倍也不会卡。\n"+
      "如果预览缓存偏大，点「清理预览缓存」释放空间（不影响已存的图片文件）。";
    openConfirm("存储体检", msg, "知道了");
  }catch(e){ toast("统计失败"); }
}
async function cleanPreviewCache(){
  try{
    _pvPromise=null; _pvBytes=0;
    try{ indexedDB.deleteDatabase(PV_DB); }catch(e){}
    const fs=fsPlugin();
    if(fs){
      try{
        const r=await fs.readdir({path:IMP_TMP_DIR, directory:"Documents"});
        for(const nm of ((r&&r.files)||[])){ try{ await fs.deleteFile({path:IMP_TMP_DIR+"/"+nm, directory:"Documents"}); }catch(e){} }
      }catch(e){}
    }
    toast("预览缓存已清理，图片本身没有删");
  }catch(e){ toast("清理失败"); }
}
function mountStoragePanel(){
  const me=$("#view-me");
  if(!me || me.querySelector("#stGroup")) return;
  const title=document.createElement("div"); title.className="sec-title"; title.textContent="存储与性能";
  const g=document.createElement("div"); g.className="set-group"; g.id="stGroup";
  g.innerHTML=
    '<div class="set-row" id="stEntry">'+
      '<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="15" rx="2"/><path d="M7 19v2m10-2v2"/></svg></div>'+
      '<div class="lb">存储体检</div><div class="rv" id="stRv">查看占用</div></div>'+
    '<div class="set-row" id="stDiag">'+
      '<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/></svg></div>'+
      '<div class="lb">运行诊断</div><div class="rv">原生接口状态</div></div>'+
    '<div class="set-row" id="stClean">'+
      '<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16"/><path d="M7 7l1 13h8l1-13"/><path d="M10 4h4"/></svg></div>'+
      '<div class="lb">清理预览缓存</div><div class="rv">释放空间</div></div>';
  me.appendChild(title); me.appendChild(g);
  click("stEntry",showStorageReport);
  click("stDiag",showDiag);
  click("stClean",cleanPreviewCache);
}
/* v4.01：启动自检——清掉主数据里超标的缩略图 / 内联大图。
   只清「还能从文件重新生成」的展示数据，客户与记录一条不动。
   上一版把它们写进主库，138 张图足以把主库撑到几十 MB，结果列表图片全空、重启还丢数据。 */
function shrinkStore(){
  const LIM=64*1024;
  let fixed=0, freed=0;
  const walk=(n)=>{
    if(n==null) return;
    if(Array.isArray(n)){ for(const x of n) walk(x); return; }
    if(typeof n!=="object") return;
    if(n.keepInline) return;   /* 产品栏图片必须随数据保留完整副本，删除原图后仍可放大 */
    if(typeof n.thumb==="string" && n.thumb.length>LIM){ freed+=n.thumb.length; delete n.thumb; fixed++; }
    if(typeof n.data==="string" && n.data.length>LIM && (n.ref||n.kind==="file")){ freed+=n.data.length; delete n.data; fixed++; }
    for(const k in n){ const v=n[k]; if(v && typeof v==="object") walk(v); }
  };
  /* v4.30：产品目录此前没进自检，附件越多主库越大、启动越慢，这次一并纳入 */
  /* v4.45：逐根容错，单个根节点异常不再让后续节点全部漏检 */
  for(const root of [CUSTOMERS,OPP,CATALOG,TEMPLATE_FILES,INVOICE_FILES,NETDISKS]){
    try{ walk(root); }catch(e){ try{ window.__shrinkErr=(window.__shrinkErr||0)+1; }catch(_){} }
  }
  try{ window.__shrink={n:fixed, freed:freed}; }catch(e){}
  if(fixed){ try{ persistNow(); }catch(e){} }
  return fixed;
}
/* v4.30 轻量存储整理：后台把仍内联在产品目录 / 客户附件里的大 base64 外置成文件。
   主库 JSON 保持小体积，文件越攒越多也不会让每次保存都序列化几十 MB。
   用空闲时间分片执行，不阻塞首屏；任何一步失败都原样保留内联数据。 */
async function compactAttachments(){
  if(!IS_NATIVE || !fsPlugin()) return;
  let n=0, freed=0, _visited=0, _yieldN=0;
  const visit=async(node)=>{
    if(node==null) return;
    if(Array.isArray(node)){ for(const x of node) await visit(x); return; }
    if(typeof node!=="object") return;
    /* v4.45：每遍历 300 个节点主动让出一次宏任务，避免数万个微任务连成一条长任务卡死界面 */
    if((++_visited % 300)===0){ await new Promise(r=>setTimeout(r,0)); _yieldN++; }
    /* v4.45：图片降级（原生写盘失败）产生的内联大图没有 name/ext，
       旧条件跳过它们，导致大图永久滞留主库、越用越卡。data:image 走已有的图片外置通道。 */
    if(node.keepInline) return;   /* 产品栏内嵌大图不外置，保证脱离原文件仍可放大 */
    if(node.kind==="data" && typeof node.data==="string" && node.data.length>64*1024 &&
       (node.name||node.ext||node.data.indexOf("data:image/")===0)){
      const before=node.data.length;
      try{ await externalizeBackupMedia(node); }catch(e){}
      if(node.kind==="file"){ n++; freed+=before; return; }
    }
    for(const k in node){ try{ await visit(node[k]); }catch(e){} }
  };
  /* v4.45：逐根容错，单个根节点异常不再让后续节点全部漏检 */
  for(const root of [CATALOG,CUSTOMERS,OPP,TEMPLATE_FILES,INVOICE_FILES]){
    try{ await visit(root); }catch(e){ try{ window.__compactErr=(window.__compactErr||0)+1; }catch(_){} }
  }
  try{ window.__compact={n:n, freed:freed}; }catch(e){}
  if(n) { try{ persistNow(); }catch(e){} }
}
function finishBoot(){
  const phone=$("#phone");
  if(!phone) return;
  if(typeof requestAnimationFrame==="function"){
    requestAnimationFrame(()=>requestAnimationFrame(()=>phone.classList.remove("booting")));
  }else{
    setTimeout(()=>phone.classList.remove("booting"),0);
  }
}
async function boot(){
  if(typeof window.__lutaiExitGuard==="function" && window.__lutaiExitGuard()) return;  /* 退出后被带回：不渲染 */
  /* v4.55：启动初始化逐项兜底。任一步抛错都不再让整个 boot 中断导致卡在启动遮罩/白屏。 */
  try{ buildKeypad(); }catch(e){ console.error("boot.buildKeypad",e); }
  try{ bindDelegation(); }catch(e){ console.error("boot.bindDelegation",e); }
  try{ bindLicenseUI(); }catch(e){ console.error("boot.bindLicenseUI",e); }
  try{ renderNick(); }catch(e){ console.error("boot.renderNick",e); }
  try{ bindAndroidBack(); }catch(e){ console.error("boot.bindAndroidBack",e); }
  /* v4.33 秒开：先把原生保活标记置上（锁屏不再被杀），再立刻进入密码页。
     原来先 await restoreNativeStore()（大库可能读上百 MB / 分片文件）才 go("lock")，
     点图标到密码界面因此要好几秒；现在数据恢复改到后台并行，密码页同步呈现。 */
  try{ _extBusy(false); }catch(e){}
  /* v4.30：每次冷启动都回工作台。旧逻辑读 crm_last_view 恢复上次页面，
     导致重启后进客户/商机页；这里直接丢弃历史值，锁屏解锁目标固定为工作台。
     运行中锁屏返回原页面的行为保留，不影响正常使用。 */
  try{ localStorage.removeItem("crm_last_view"); }catch(e){}
  window.__pendingView="home";
  /* 授权状态与密码都只需读 localStorage，极快，先渲染密码页，做到秒开 */
  if(!licenseStatus().active) go("license",{top:0});
  else go("lock",{top:0});
  /* 初始视图已确定：下一帧移除启动遮罩，避免中间态闪现。 */
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",finishBoot,{once:true});
  else finishBoot();

  /* 数据恢复放到后台：密码页已经可见，这里慢慢读不会挡住启动 */
  window.__dataReady=(async()=>{
    try{ await restoreNativeStore(); }catch(e){}
    /* v3.90：开关关闭时仍按 v3.89 清掉残留服务；开关打开则推一次数据并由服务端接管 */
    try{ if(dataCenterOn()){ if(typeof reportMirror==="function") reportMirror(JSON.stringify(snapshotStore())); } else { stopCrmServer(); } }catch(e){}
    /* v4.50：数据恢复完成后重绘所有主视图，不能只 renderHome——
       否则用户若已停留在客户/商机/跟进页，看到的仍是启动瞬间的 5 条种子数据 */
    try{ scheduleRefresh(); renderLicenseGate(); }catch(e){}
    try{ ensureIdBinding(); }catch(e){}
    try{ mountStoragePanel(); }catch(e){}
    /* v4.55：shrinkStore 是同步深度遍历，放到首屏渲染之后执行，避免数据恢复完成时卡一下 */
    setTimeout(()=>{
      try{ shrinkStore(); }catch(e){}
      try{ compactAttachments(); }catch(e){}
      try{ perfWarmSearchIndex(); }catch(e){}
    }, 900);
  })();
}
function _bootSafe(){ try{ const r=boot(); if(r&&typeof r.catch==="function") r.catch(e=>{ console.error("boot failed",e); try{ finishBoot(); }catch(_){} }); }catch(e){ console.error("boot threw",e); try{ finishBoot(); }catch(_){} } }
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",_bootSafe,{once:true});
else _bootSafe();
/* v3.94：外部流程标记（选文件 / 分享面板 / 系统打开文件）。
   除了给网页自己判重，还同步告知原生层：原生 onStop 会读这个标记决定是否结束进程。
   网页定时器在后台会被系统冻结，所以退出判定必须由原生承担。 */
function _extBusy(v){
  window.__lutaiExtBusy = !!v;
  /* v4.33：只要不是主动退出，就让原生层始终认为「有外部流程」，
     原生 onStop 便不会在锁屏 / 切后台时结束进程 —— 这是锁屏后强制退出 / 卡死的根因。 */
  var keep = !window.__exited;
  try{ if(window.LutaiNative) window.LutaiNative.setExternal(keep); }catch(e){}
}
/* 页面切后台或关闭前，把防抖未落盘的数据一次性写入，避免丢失 */
document.addEventListener("visibilitychange", ()=>{
  if(window.__exited){
    /* 已退出后又被系统带回前台 → 补关；仍在后台则确保常驻服务已停 */
    if(!document.hidden){ setTimeout(()=>{ try{ window.__lutaiHardExit(); }catch(e){} },120); }
    else { try{ stopCrmServer(); }catch(e){} }
    return;
  }
  if(document.visibilityState==="hidden"){
    /* v4.63：导出文件弹系统界面也会触发 hidden。此时备份快照已在内存/文件中，
       再做一次整库同步序列化 + 原生桥分片写纯属多余，还会拖延系统界面弹出。
       仅导出期间跳过；普通锁屏 / 切后台照常落盘，不丢数据。 */
    if(!window.__lutaiExporting){ try{ persistNow(); }catch(e){} }
    /* v4.33：锁屏 / 切后台不再强制结束进程。
       旧逻辑在 hidden 2 秒后调用 __lutaiForceClose()，锁屏即被强杀，回来时进程重建导致卡死 / 闪退 /
       反复要重新输密码。现在只落盘并停掉常驻服务，进程保持存活，解锁后原样返回。 */
    try{ clearTimeout(window.__lutaiBgTimer); }catch(e){}
  }else{
    try{ clearTimeout(window.__lutaiBgTimer); }catch(e){}
    window.__lutaiExporting=false;   /* v4.63：从系统文件夹返回，恢复正常落盘 */
    _extBusy(false);                 /* 回到前台：外部流程结束（原生保活标记由 _extBusy 内部维持） */
  }
});
window.addEventListener("focus", ()=>{ if(window.__exited){ setTimeout(()=>{ try{ window.__lutaiHardExit(); }catch(e){} },160); } });
window.addEventListener("pageshow", ()=>{ if(window.__exited){ setTimeout(()=>{ try{ window.__lutaiHardExit(); }catch(e){} },160); } });
window.addEventListener("beforeunload", ()=>{ if(!window.__exited) persistNow(); });
