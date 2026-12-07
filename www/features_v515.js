/* v5.15 / v5.16：成功项目「付款中」判定 + 项目详情「付款进度」编辑。
   选择先进草稿，点「确认」才写回 o.payProgress，点「取消」丢弃重选。
   双端逐字节一致。数据挂在商机的 o.payProgress 数组：{label,time,status}。 */
(function(){
  "use strict";
  var LABELS=["预付款","发货款","验收款","质保金","全款"];
  var STATUS=["完结","未完结"];
  var cur=null, open=false, picker=null, draft=[], locked=false;

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(m){
    return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[m];
  }); }
  function rows(o){
    if(!o) return [];
    if(!Array.isArray(o.payProgress)) o.payProgress=[];
    return o.payProgress;
  }
  function isDone(o){ return !!(window.oppPayDone && window.oppPayDone(o)); }
  function cloneRows(o){
    return rows(o).map(function(r){ return {label:r.label||"",time:r.time||"",status:r.status||"未完结"}; });
  }
  function draftRows(){
    if(!draft.length) draft.push({label:"",time:"",status:"未完结"});
    return draft;
  }
  function toast(msg){
    try{ if(typeof window.toast==="function") window.toast(msg); }catch(e){}
  }

  if(!$("uiPolish515")){
    document.head.insertAdjacentHTML("beforeend",
      '<style id="uiPolish515">'
      +'#odPayBox{border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:#fffdf7;cursor:pointer}'
      +'#odPayBox.locked{cursor:default}'
      +'.pr-mini{font-size:13px;color:var(--txt);line-height:1.6;padding:2px 0;white-space:normal;overflow:visible}'
      +'.pr-mini-row{padding:5px 2px;border-bottom:1px dashed var(--line);word-break:break-all}'
      +'.pr-mini-row:last-child{border-bottom:none}'
      +'.pr-panel{cursor:default;display:block;width:100%;max-height:none;overflow:visible}'
      +'.pr-row{display:grid;grid-template-columns:84px minmax(0,1fr) 74px 22px;gap:8px;align-items:center;'
      +'border-bottom:1px solid var(--line);padding:8px 0;width:100%;box-sizing:border-box}'
      +'.pr-row:last-of-type{border-bottom:none}'
      +'.pr-cell{position:relative;min-width:0;max-width:100%;height:34px;line-height:32px;text-align:center;font-size:13px;'
      +'border:1px solid var(--line);border-radius:7px;background:#fff;color:var(--txt);'
      +'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;box-sizing:border-box;padding:0 6px}'
      +'.pr-cell.has-picker{overflow:visible;z-index:10}'
      +'.pr-cell.pr-time{width:100%;font-size:12px;padding:0 3px;min-width:0;-webkit-appearance:none;appearance:none;cursor:text}'
      +'.pr-cell.pr-status.done{color:#2f7a45;font-weight:600}'
      +'.pr-del{border:none;background:transparent;color:#b06a4a;font-size:20px;line-height:1;cursor:pointer;padding:0;width:22px}'
      +'.pr-picker{position:absolute;top:calc(100% + 4px);left:0;z-index:20;display:flex;flex-wrap:wrap;gap:6px;'
      +'min-width:118px;padding:6px;border:1px solid #d9c894;border-radius:9px;background:#fffdf7;'
      +'box-shadow:0 4px 14px rgba(60,40,10,.16)}'
      +'.pr-picker.pr-picker-status{left:auto;right:0}'
      +'.pr-picker .chip{border:1px solid #d9c894;background:#fffdf6;color:var(--gold,#8a6514);'
      +'border-radius:14px;padding:3px 10px;font-size:12px;cursor:pointer}'
      +'.pr-picker .chip.on{background:#8a6514;color:#fff;border-color:#8a6514}'
      +'.pr-actions{display:flex;gap:10px;align-items:center;padding-top:9px;font-size:13px;flex-wrap:wrap}'
      +'.pr-add{color:var(--gold,#8a6514);font-weight:600;cursor:pointer}'
      +'.pr-actions button{border-radius:8px;padding:5px 14px;font-size:13px;cursor:pointer;'
      +'border:1px solid var(--line);background:#fff;color:var(--txt)}'
      +'.pr-actions .pr-ok{background:#8a6514;border-color:#8a6514;color:#fff;font-weight:600}'
      +'.pr-actions .pr-cancel{margin-left:auto;color:var(--sub)}'
      +'.od-pay-summary{font-size:13px;color:var(--txt);word-break:break-all;line-height:1.6}'
      +'.od-pay-summary.ph{color:var(--sub)}'
      +'@media (max-width:899px){.pr-row{grid-template-columns:76px minmax(0,1fr) 66px 20px;gap:6px}'
      +'.pr-cell{font-size:12px;padding:0 4px}.pr-cell.pr-time{font-size:11px}.pr-del{width:20px;font-size:18px}}'
      +'</style>');
  }

  function pickerHtml(i,kind){
    var r=draftRows()[i]||{}, opts=(kind==="label"?LABELS:STATUS), val=(kind==="label"?r.label:r.status)||"";
    return '<div class="pr-picker'+(kind==="status"?" pr-picker-status":"")+'">'+opts.map(function(v){
      return '<span class="chip'+(v===val?" on":"")+'" data-i="'+i+'" data-kind="'+kind+'" data-v="'+esc(v)+'">'+esc(v)+'</span>';
    }).join("")+'</div>';
  }
  function panelHtml(){
    var rs=draftRows(), h='<div class="pr-panel">';
    rs.forEach(function(r,i){
      var lp=(picker&&picker.i===i&&picker.kind==="label")?pickerHtml(i,"label"):"";
      var sp=(picker&&picker.i===i&&picker.kind==="status")?pickerHtml(i,"status"):"";
      h+='<div class="pr-row" data-i="'+i+'">'
        +'<div class="pr-cell pr-label'+(lp?" has-picker":"")+'" data-i="'+i+'" data-kind="label">'+(r.label?esc(r.label):"选款项")+lp+'</div>'
        +'<input class="pr-cell pr-time" type="date" data-i="'+i+'" value="'+esc(r.time||"")+'">'
        +'<div class="pr-cell pr-status'+(r.status==="完结"?" done":"")+(sp?" has-picker":"")+'" data-i="'+i+'" data-kind="status">'+(r.status?esc(r.status):"选状态")+sp+'</div>'
        +'<button type="button" class="pr-del" data-i="'+i+'" title="删除这一排">×</button>'
        +'</div>';
    });
    h+='<div class="pr-actions"><span class="pr-add" id="prAdd">＋ 增加</span>'
      +'<button type="button" class="pr-cancel" id="prCancel">取消</button>'
      +'<button type="button" class="pr-ok" id="prOk">确认</button></div></div>';
    return h;
  }
  function refreshList(){
    try{
      if(typeof renderOpp==="function") renderOpp();
      var lb=$("olBody"); if(lb&&typeof renderOppList==="function") renderOppList();
    }catch(e){}
  }
  function summaryText(o){
    var rs=rows(o);
    if(!rs.length) return "未填写";
    return rs.map(function(r){
      return [r.label||"未选款项",r.time||"未定时间",r.status||"未完结"].join(" · ");
    }).join("；");
  }
  function miniText(o){
    var s=summaryText(o);
    return s==="未填写"?"点击填写":s;
  }
  /* 收起态每条付款记录独立一行，不再挤成一行被省略 */
  function miniHtml(o){
    var rs=rows(o);
    if(!rs.length) return '<div class="pr-mini-row" style="color:var(--sub)">点击填写</div>';
    return rs.map(function(r){
      return '<div class="pr-mini-row">'+esc([r.label||"未选款项",r.time||"未定时间",r.status||"未完结"].join(" · "))+'</div>';
    }).join("");
  }
  function syncSummary(){
    var el=$("odPaySummary"); if(!el) return;
    var txt=summaryText(cur);
    el.textContent=txt;
    el.classList.toggle("ph",txt==="未填写");
  }
  function render(){
    var host=$("odPayBox");
    if(host&&cur){
      host.classList.toggle("locked",locked);
      host.innerHTML=(open&&!locked)?panelHtml():'<div class="pr-mini">'+miniHtml(cur)+'</div>';
    }
    syncSummary();
  }
  function confirmDraft(){
    if(!cur) return;
    cur.payProgress=draft.map(function(r){ return {label:r.label||"",time:r.time||"",status:r.status||"未完结"}; });
    cur.updatedAt=(typeof nowStr==="function")?nowStr():new Date().toISOString();
    try{ if(typeof persist==="function") persist(); }catch(e){}
    open=false; picker=null; draft=cloneRows(cur);
    refreshList(); render(); toast("付款进度已保存");
  }
  function cancelDraft(){
    if(!cur) return;
    open=false; picker=null; draft=cloneRows(cur);
    render(); toast("已取消，付款进度未修改，可重新选择");
  }
  function toggleOpen(){
    if(!cur||locked) return;
    if(!open){
      draft=cloneRows(cur); draftRows();
      open=true; picker=null; render();
    }else{ open=false; picker=null; draft=cloneRows(cur); render(); }
  }

  /* 事件委托：所有操作只改草稿；点确认才写回并刷新列表/摘要 */
  function bind(){
    var host=$("odPayBox"); if(!host||host._f515Bound) return;
    host._f515Bound=true;
    host.addEventListener("click",function(e){
      var t=e.target;
      var chip=t.closest?t.closest(".pr-picker .chip"):null;
      if(chip&&cur){
        var i=Number(chip.getAttribute("data-i")), kind=chip.getAttribute("data-kind"), v=chip.getAttribute("data-v");
        if(draftRows()[i]) draftRows()[i][kind]=v;
        picker=null; render(); return;
      }
      var del=t.closest?t.closest(".pr-del"):null;
      if(del&&cur){
        draft.splice(Number(del.getAttribute("data-i")),1);
        picker=null; render(); return;
      }
      if(t.id==="prAdd"&&cur){
        draft.push({label:"",time:"",status:"未完结"});
        picker=null; render(); return;
      }
      if(t.id==="prOk"){ confirmDraft(); return; }
      if(t.id==="prCancel"){ cancelDraft(); return; }
      var cell=t.closest?t.closest(".pr-cell[data-kind]"):null;
      if(cell&&cur){
        var ci=Number(cell.getAttribute("data-i")), ck=cell.getAttribute("data-kind");
        picker=(picker&&picker.i===ci&&picker.kind===ck)?null:{i:ci,kind:ck};
        render(); return;
      }
      if(t.id==="prMini"||(t.closest&&t.closest(".pr-mini"))||t.id==="odPayBox") toggleOpen();
    });
    host.addEventListener("change",function(e){
      var inp=e.target;
      if(cur&&inp.classList&&inp.classList.contains("pr-time")){
        var ri=Number(inp.getAttribute("data-i"));
        if(draftRows()[ri]) draftRows()[ri].time=inp.value||"";
      }
    });
  }
  bind();

  window.__f515RenderPay=function(o,lock){ cur=o||null; locked=!!lock; open=false; picker=null; draft=cloneRows(cur); render(); };
  window.__f515PayDone=function(o){ return isDone(o); };
  window.__f515PaySummary=function(o){ return summaryText(o); };
  window.__f515RefreshPaySummary=function(){ syncSummary(); };
})();
