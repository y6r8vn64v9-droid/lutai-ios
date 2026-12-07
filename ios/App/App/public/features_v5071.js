/* v5.07.1 增补功能：新增联系人「名片识别录入 OCR」 + 拜访记录「语音速记拜访」
 * 设计：不改动 app.js，只通过表单字段衔接原有 saveContact / saveFollow 流程。
 * OCR 引擎与中文语言包本地打包，离线可用；识别失败可手动粘贴名片文字解析。
 * 语音使用 Web Speech API，不支持时明确提示并降级为手动输入。
 */
(function(){
  "use strict";
  var V={busy:false,worker:null,loading:null,objUrl:null,rec:null,recBtn:null};
  function $(id){ return document.getElementById(id); }
  function toast(msg){
    var t=$("toast"); if(!t) return;
    t.textContent=msg; t.classList.add("show");
    clearTimeout(t._t); t._t=setTimeout(function(){t.classList.remove("show");},1800);
  }
  function status(msg){ var el=$("ocrTip"); if(el) el.textContent=msg; }
  function bind(id,fn){ var el=$(id); if(el) el.onclick=fn; }

  /* ---------- 名片文字智能解析 ---------- */
  function parseCardText(text){
    var lines=String(text||"").split(/[\r\n]+/).map(function(s){return s.trim();}).filter(Boolean);
    var res={name:"",role:"",phones:[],email:"",company:""};
    var full=lines.join(" ");
    var mob=full.match(/1[3-9]\d{9}/g); if(mob) res.phones=mob.slice();
    var tel=full.match(/0\d{2,3}[- ]?\d{7,8}/g); if(tel) res.phones=res.phones.concat(tel);
    var em=full.match(/[\w.\-]+@[\w.\-]+\.\w+/); if(em) res.email=em[0];
    var roleRe=/(经理|总监|主管|工程师|设计师|顾问|总裁|总经理|CEO|CTO|CFO|销售|市场|技术|专员|代表|董事长|老板)/i;
    var corpRe=/(公司|集团|厂|店|中心|研究院|事务所|工作室|银行|医院|学校|Inc|Ltd|Co\.)/i;
    var nameRe=/^[\u4e00-\u9fa5]{2,4}$/;
    lines.forEach(function(line){
      var clean=line.replace(/^(姓名|名字|手机|电话|邮箱|职务|公司|单位)[:：]?\s*/,"").trim();
      clean=clean.replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g,"$1");
      if(!clean) return;
      if(!res.name && nameRe.test(clean) && !corpRe.test(clean) && !roleRe.test(clean)){
        res.name=clean; return;
      }
      if(!res.company && corpRe.test(clean)){
        res.company=clean; return;
      }
      if(!res.role && roleRe.test(clean) && clean.length<=24){
        res.role=clean; return;
      }
    });
    return res;
  }
  function applyParsed(text){
    var r=parseCardText(text);
    if(r.name) $("ocrName").value=r.name;
    if(r.role) $("ocrRole").value=r.role;
    if(r.phones.length) $("ocrPhone").value=r.phones.join("、");
    if(r.email) $("ocrEmail").value=r.email;
    if(r.company) $("ocrCompany").value=r.company;
    return r;
  }

  /* ---------- OCR 引擎（本地优先，失败给手动入口） ---------- */
  function loadScript(src){
    return new Promise(function(res,rej){
      var s=document.createElement("script");
      s.src=src; s.onload=res; s.onerror=function(){rej(new Error("脚本加载失败"));};
      document.head.appendChild(s);
    });
  }
  function ocrBase(){
    return new URL("ocr/",location.href).href;
  }
  function ensureWorker(){
    if(V.worker) return Promise.resolve(V.worker);
    if(V.loading) return V.loading;
    V.loading=(async function(){
      if(!window.Tesseract) await loadScript(ocrBase()+"tesseract.min.js");
      if(!window.Tesseract) throw new Error("OCR 组件不可用");
      var base=ocrBase();
      var w=await window.Tesseract.createWorker("chi_sim",1,{
        workerPath:base+"worker.min.js",
        corePath:base+"tesseract-core-simd.wasm.js",
        langPath:base,
        cacheMethod:"none"
      });
      V.worker=w; return w;
    })().catch(function(e){ V.loading=null; throw e; });
    return V.loading;
  }
  async function recognizeFile(file){
    if(V.busy){ toast("正在识别中，请稍候"); return; }
    V.busy=true; status("正在识别，请稍候…");
    try{
      if(V.objUrl){ try{URL.revokeObjectURL(V.objUrl);}catch(e){} }
      V.objUrl=URL.createObjectURL(file);
      var pv=$("ocrPreview");
      if(pv) pv.innerHTML='<img src="'+V.objUrl+'" alt="名片预览">';
      var w=await ensureWorker();
      var ret=await w.recognize(file);
      var text=(ret&&ret.data&&ret.data.text)||"";
      $("ocrRaw").value=text;
      applyParsed(text);
      status("识别完成，请核对并修改下方字段");
      toast("名片识别完成");
    }catch(e){
      status("识别失败："+(e&&e.message||"未知错误")+"。可手动粘贴名片文字后点「解析文字」");
      toast("OCR 不可用，请手动录入");
    }finally{ V.busy=false; }
  }

  /* ---------- 名片 OCR 弹窗 ---------- */
  function openOcr(){
    var m=$("ocrModal"); if(!m) return;
    $("ocrRaw").value="";
    ["ocrName","ocrRole","ocrPhone","ocrEmail","ocrCompany"].forEach(function(id){ $(id).value=""; });
    var pv=$("ocrPreview"); if(pv) pv.innerHTML="";
    var f=$("ocrFile"); if(f) f.value="";
    status("请选择名片图片（手机可直接拍照），或手动粘贴名片文字");
    m.classList.add("show");
  }
  function fillContact(){
    var name=($("ocrName").value||"").trim();
    if(!name){ toast("请填写联系人姓名"); return; }
    var nameInput=$("ctNameInput"); if(!nameInput){ toast("联系人表单未就绪"); return; }
    nameInput.value=name;
    $("ctRoleInput").value=($("ocrRole").value||"").trim();
    $("ctEmail").value=($("ocrEmail").value||"").trim();
    var phones=typeof splitPhoneNumbers==="function"
      ? splitPhoneNumbers($("ocrPhone").value||"")
      : String($("ocrPhone").value||"").split(/[、,，;；]+/).filter(Boolean);
    if(typeof renderCtPhoneRows==="function") renderCtPhoneRows(phones.length?phones:[""]);
    $("ocrModal").classList.remove("show");
    toast("已填入联系人表单，请核对后保存");
  }

  /* ---------- 语音速记拜访 ---------- */
  function resetVoiceBtn(){
    var b=V.recBtn||$("fVoiceBtn");
    if(b){ b.textContent="语音速记拜访"; b.classList.remove("on"); }
    V.rec=null;
  }
  function voiceToggle(){
    var btn=$("fVoiceBtn"); if(!btn) return;
    V.recBtn=btn;
    if(V.rec){ try{V.rec.stop();}catch(e){} resetVoiceBtn(); toast("语音已停止"); return; }
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){
      btn.textContent="语音不可用"; btn.classList.add("off");
      toast("当前环境不支持语音识别，请手动输入拜访内容"); return;
    }
    try{
      var r=new SR();
      r.lang="zh-CN"; r.continuous=true; r.interimResults=false;
      r.onresult=function(e){
        var t="";
        for(var i=0;i<e.results.length;i++) t+=e.results[i][0].transcript;
        var ta=$("fText"); if(!ta) return;
        ta.value=(ta.value?ta.value.replace(/\s+$/,"")+" ":"")+t;
        if(typeof autoGrow==="function"){ try{autoGrow(ta);}catch(err){} }
        toast("语音已转为文字");
      };
      r.onerror=function(){ toast("语音识别失败，请手动输入"); resetVoiceBtn(); };
      r.onend=function(){ resetVoiceBtn(); };
      r.start(); V.rec=r;
      btn.textContent="停止语音"; btn.classList.add("on");
      toast("请开始说话…");
    }catch(e){ toast("无法启动语音，请手动输入"); resetVoiceBtn(); }
  }

  /* ---------- 绑定 ---------- */
  function init(){
    bind("ctOcrBtn",openOcr);
    bind("ocrCancel",function(){ $("ocrModal").classList.remove("show"); });
    bind("ocrFill",fillContact);
    bind("ocrParse",function(){
      var text=($("ocrRaw").value||"").trim();
      if(!text){ toast("请先粘贴名片文字"); return; }
      var r=applyParsed(text);
      status("已解析："+(r.name||"未识别姓名")+(r.phones.length?" / "+r.phones.join("、"):""));
      toast("解析完成，请核对字段");
    });
    bind("ocrAgain",function(){
      var f=$("ocrFile");
      if(f&&f.files&&f.files[0]) recognizeFile(f.files[0]);
      else toast("请先选择名片图片");
    });
    var of=$("ocrFile");
    if(of) of.onchange=function(){ if(of.files&&of.files[0]) recognizeFile(of.files[0]); };
    bind("fVoiceBtn",voiceToggle);
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init);
  else init();
})();
