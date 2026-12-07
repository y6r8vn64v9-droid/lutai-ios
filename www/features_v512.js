/* v5.12 增补功能（双端逐字节一致）：
 * ① 新增联系人「添加」对话框：从通讯录添加 / 拍摄-选择名片识别（复用原有 openContactPicker / openOcr）
 * ② 联系人「重要性」单选标签（一般/重要/关键人），点方框展开、点选显示、长按已选可重选
 * ③ 客户详情「客户常规付款方式」：点击对应区域才展开标签；每个字段独立草稿标记，
 *    同时只显示一组标签，确认才写回客户资料，取消丢弃重选。
 *    自由比例 / 混合付款在点击标签的同时立即显示比例框 / 说明框，确认后结果跟在标签后面显示。
 * 设计：本文件只做 UI + 数据读写，通过全局函数与 app.js 衔接；不改动存储与同步核心。
 */
(function(){
  "use strict";
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){ return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]; }); }
  function toast(msg){
    var t=$("toast"); if(!t) return;
    t.textContent=msg; t.classList.add("show");
    clearTimeout(t._t); t._t=setTimeout(function(){ t.classList.remove("show"); },1800);
  }
  function bind(id,fn){ var el=$(id); if(el) el.onclick=fn; }

  /* ---------- ① 添加对话框 ---------- */
  function initAdd(){
    bind("ctAddBtn",function(){ var m=$("ctAddModal"); if(m) m.classList.add("show"); });
    bind("ctAddCancel",function(){ var m=$("ctAddModal"); if(m) m.classList.remove("show"); });
    bind("ctAddFromContact",function(){
      var m=$("ctAddModal"); if(m) m.classList.remove("show");
      if(typeof openContactPicker==="function") openContactPicker();
    });
    bind("ctAddFromOcr",function(){
      var m=$("ctAddModal"); if(m) m.classList.remove("show");
      /* 名片识别按钮由 features_v5071.js 绑定 openOcr，这里触发它 */
      var b=$("ctOcrBtn"); if(b) b.click();
    });
  }

  /* ---------- ② 重要性标签 ---------- */
  var IMP_OPTS=["一般","重要","关键人"];
  var impPicking=false; /* true=当前处于展开选择态 */
  function renderImp(){
    var box=$("ctImportanceBox"); if(!box) return;
    var cur=(typeof ctImportance!=="undefined")?ctImportance:"";
    var valEl=$("ctImportanceVal"), chipsEl=$("ctImportanceChips");
    if(valEl){ valEl.textContent=cur||"点击选择重要性"; valEl.classList.toggle("ph",!cur); }
    if(!chipsEl) return;
    if(!impPicking){
      chipsEl.style.display="none";
      chipsEl.innerHTML="";
      return;
    }
    chipsEl.style.display="flex";
    chipsEl.innerHTML=IMP_OPTS.map(function(o){
      return '<div class="chip'+(o===cur?' on':'')+'" data-v="'+esc(o)+'">'+esc(o)+'</div>';
    }).join("");
    Array.prototype.forEach.call(chipsEl.querySelectorAll(".chip"),function(ch){
      ch.onclick=function(){
        if(typeof ctImportance!=="undefined") ctImportance=ch.getAttribute("data-v");
        impPicking=false; renderImp(); toast("重要性已设为 "+ch.getAttribute("data-v"));
      };
    });
  }
  function initImp(){
    var box=$("ctImportanceBox");
    if(!box||box._v512Bound) return;
    box._v512Bound=true;
    if(box.addEventListener){
      box.addEventListener("click",function(e){
        /* 点方框（含占位文字）展开三个标签；点已选标签本身不改状态 */
        if(e.target && e.target.classList && e.target.classList.contains("chip")) return;
        impPicking=true; renderImp();
      },false);
      /* 长按已选标签再次展开三个标签 */
      var valEl=$("ctImportanceVal"), timer=null;
      function start(){
        if((typeof ctImportance!=="undefined") && !ctImportance) return;
        clearTimeout(timer);
        timer=setTimeout(function(){ impPicking=true; renderImp(); toast("可重新选择重要性"); },550);
      }
      function stop(){ clearTimeout(timer); }
      if(valEl){
        valEl.addEventListener("touchstart",start,{passive:true});
        valEl.addEventListener("mousedown",start,false);
        ["touchend","touchcancel","mouseup","mouseleave"].forEach(function(ev){ valEl.addEventListener(ev,stop,false); });
      }
    }
  }

  /* ---------- ③ 客户常规付款方式 ---------- */
  var PM_OPTS=["3331","361","自由比例","厂家分期"];
  var PF_OPTS=["现金","银行承兑","商业承兑","混合付款"];
  var ADJ_OPTS=["可以","不可"];
  var payEdit=null;       /* method / form / null：当前唯一展开的标签组 */
  var payDraft=null;      /* 草稿，确认前不写回客户资料 */
  var payDirty={method:false,form:false};   /* 有未确认改动，决定确认/取消是否出现 */
  var payChanged={method:false,form:false}; /* 仅当前编辑字段显示待确认描边，避免残影 */
  var payCustId=null;

  function initPayStyle(){
    if($("uiPolish516Pay")) return;
    document.head.insertAdjacentHTML("beforeend",
      '<style id="uiPolish516Pay">'
      +'.pay-two{display:block}'
      +'.pay-line{display:block;min-height:0;margin-bottom:6px}'
      +'.pay-lb{display:inline-block;vertical-align:top;width:92px;min-width:0}'
      +'.pay-val{display:inline-block;vertical-align:top;width:calc(100% - 96px);box-sizing:border-box}'
      +'.pay-chip-row{display:block;padding:2px 0 6px 92px;clear:both}'
      +'@media (max-width:899px){.pay-chip-row{padding-left:0}.pay-lb{width:88px}.pay-val{width:calc(100% - 92px)}}'
      +'.pay-extra{color:var(--gold,#8a6514);font-size:12px}'
      +'.pay-val.pending{color:var(--gold,#8a6514);border-bottom-style:solid}'
      +'.pay-actions{display:flex;gap:18px;justify-content:flex-end;padding-top:8px}'
      +'.pay-actions span{cursor:pointer;font-size:13px;padding:4px 6px}'
      +'.pay-actions .pay-ok{color:#8a6514;font-weight:600;border-bottom:1px solid #8a6514}'
      +'.pay-actions .pay-cancel{color:var(--sub)}'
      +'</style>');
  }
  function ensurePay(c){
    if(!c) return null;
    if(!c.payInfo || typeof c.payInfo!=="object") c.payInfo={method:"",ratio:["","",""],form:"",mix:"",adjust:""};
    if(!Array.isArray(c.payInfo.ratio) || c.payInfo.ratio.length<3) c.payInfo.ratio=["","",""];
    return c.payInfo;
  }
  function clonePay(p){
    var r=(p&&Array.isArray(p.ratio))?p.ratio:["","",""];
    return {method:(p&&p.method)||"",ratio:[r[0]||"",r[1]||"",r[2]||""],form:(p&&p.form)||"",mix:(p&&p.mix)||"",adjust:(p&&p.adjust)||""};
  }
  function resetDraft(p,cid){
    payDraft=clonePay(p); payEdit=null;
    payDirty={method:false,form:false,adjust:false}; payChanged={method:false,form:false,adjust:false}; payCustId=cid;
  }
  function methodHtml(d){
    if(!d.method) return "";
    if(d.method==="自由比例"){
      var r=(d.ratio||[]).filter(function(x){return x!==""&&x!=null;}).join(":");
      return esc(d.method)+(r?'　<span class="pay-extra">'+esc(r)+'</span>':'');
    }
    return esc(d.method);
  }
  function formHtml(d){
    if(!d.form) return "";
    if(d.form==="混合付款" && d.mix) return esc(d.form)+'（<span class="pay-extra">'+esc(d.mix)+'</span>）';
    return esc(d.form);
  }
  function payLine(kind,label,valHtml,editing,emptyText){
    var empty=!valHtml, changed=!!payChanged[kind];
    /* 编辑态值行只给提示，避免与下方标签重复成上下两层文字；未选且不编辑时可完全不显示 */
    var text=editing?"选择中…":(empty?(emptyText===undefined?"点击选择":emptyText):valHtml);
    return '<div class="pay-line"><span class="pay-lb">'+label+'</span>'
      +'<span class="pay-val'+((empty||editing)?" ph":"")+(changed?" pending":"")+'" data-kind="'+kind+'">'
      +text+'</span></div>';
  }
  function chipRow(kind,opts,val){
    return '<div class="pay-chip-row"><span class="chips wrap pay-chips" data-kind="'+kind+'">'
      +opts.map(function(o){ return '<span class="chip'+(o===val?' on':'')+'" data-v="'+esc(o)+'">'+esc(o)+'</span>'; }).join("")
      +'</span></div>';
  }

  /* 依据 activeCust 重绘付款方框：reset=true 时从已保存资料重建草稿 */
  function renderPayBox(reset){
    var host=$("custPayBox"); if(!host) return;
    /* 清掉任何残留的旧付款方框节点，避免不同脚本版本各渲染一层 */
    try{
      Array.prototype.forEach.call(document.querySelectorAll(".cust-pay-box"),function(el){ if(el!==host) el.remove(); });
    }catch(e){}
    var c=(typeof activeCust!=="undefined")?activeCust:null;
    var p=ensurePay(c);
    if(!p){ host.innerHTML=""; return; }
    if(reset||!payDraft||payCustId!==c.id) resetDraft(p,c.id);
    var d=payDraft, html='<div class="pay-two">';
    var editingMethod=payEdit==="method", editingForm=payEdit==="form";
    html+=payLine("method","一般付款方式",methodHtml(d),editingMethod);
    /* 标签组与输入框只属于编辑态；确认后一律收起 */
    if(editingMethod) html+=chipRow("method",PM_OPTS,d.method);
    /* 点击「自由比例」标签即出现三个比例输入框（草稿态） */
    if(editingMethod&&d.method==="自由比例"){
      html+='<div class="pay-ratio-row">'+[0,1,2].map(function(i){
        return '<input class="pay-ratio-input" data-i="'+i+'" inputmode="numeric" placeholder="数字" value="'+esc(d.ratio[i]||"")+'">';
      }).join("")+'</div>';
    }
    html+=payLine("form","付款形式",formHtml(d),editingForm);
    if(editingForm) html+=chipRow("form",PF_OPTS,d.form);
    /* 点击「混合付款」标签即出现说明输入框（草稿态） */
    if(editingForm&&d.form==="混合付款"){
      html+='<div class="pay-mix-row"><input class="pay-mix-input" placeholder="如：现金30% + 承兑70%" value="'+esc(d.mix||"")+'"></div>';
    }
    /* 付款是否可调整：单选，点击填写区才出标签，选中即自动写入；未选不显示任何值 */
    html+=payLine("adjust","付款是否可调整",d.adjust?esc(d.adjust):"",payEdit==="adjust","");
    if(payEdit==="adjust") html+=chipRow("adjust",ADJ_OPTS,d.adjust);
    var pending=payDirty.method||payDirty.form;
    if(pending){
      html+='<div class="pay-actions"><span class="pay-cancel" id="payCancel">取消</span>'
        +'<span class="pay-ok" id="payOk">确认</span></div>';
    }
    html+='</div>';
    /* 先物理清空再写入，杜绝异常 WebView 下旧节点残留造成的上下两层文字 */
    host.textContent=""; host.innerHTML=html;

    Array.prototype.forEach.call(host.querySelectorAll(".pay-val"),function(v){
      v.onclick=function(){
        var kind=v.getAttribute("data-kind");
        /* 点击哪一行就编辑哪一行；切换字段时清掉旧字段描边，避免残影 */
        payChanged={method:false,form:false,adjust:false};
        payChanged[kind]=payDirty[kind];
        payEdit=kind;
        renderPayBox(false);
      };
    });
    Array.prototype.forEach.call(host.querySelectorAll(".pay-chips .chip"),function(ch){
      ch.onclick=function(){
        var kind=ch.parentNode.getAttribute("data-kind"), v=ch.getAttribute("data-v");
        if(kind==="adjust"){
          /* 单选即时保存：不需要确认，选中后直接显示在对应位置 */
          p.adjust=v; payDraft.adjust=v; payEdit=null;
          try{ if(typeof persist==="function") persist(); }catch(e){}
          renderPayBox(false); toast("付款是否可调整已设为 "+v); return;
        }
        payDraft[kind]=v; payDirty[kind]=true; payChanged[kind]=true; payEdit=kind; renderPayBox(false);
      };
    });
    Array.prototype.forEach.call(host.querySelectorAll(".pay-ratio-input"),function(inp){
      inp.oninput=function(){
        payDraft.ratio[+inp.getAttribute("data-i")]=inp.value.trim();
        payDirty.method=true; payChanged.method=true;
      };
    });
    var mix=host.querySelector(".pay-mix-input");
    if(mix) mix.oninput=function(){ payDraft.mix=mix.value.trim(); payDirty.form=true; payChanged.form=true; };
    var ok=host.querySelector("#payOk"), cancel=host.querySelector("#payCancel");
    if(ok) ok.onclick=function(){
      p.method=payDraft.method; p.ratio=payDraft.ratio.slice(); p.form=payDraft.form; p.mix=payDraft.mix;
      try{ if(typeof persist==="function") persist(); }catch(e){}
      resetDraft(p,c.id); renderPayBox(false); toast("客户常规付款方式已保存");
    };
    if(cancel) cancel.onclick=function(){
      resetDraft(p,c.id); renderPayBox(false); toast("已取消，请重新选择标签并填写");
    };
  }

  /* ---------- 绑定 ---------- */
  function init(){
    initAdd();
    initImp();
    initPayStyle();
    renderImp();
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init);
  else init();

  /* 暴露给 app.js 在打开联系人弹窗 / 客户详情时调用 */
  window.__f512RenderImp=function(){ impPicking=false; renderImp(); };
  window.__f512ResetImp=function(){ impPicking=false; renderImp(); };
  window.__f512RenderPay=function(){ renderPayBox(true); };
})();
