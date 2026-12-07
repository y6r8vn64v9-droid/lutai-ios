/* v5.15 / v5.16 性能与稳定性保障层。
   1) 定时器、事件、fetch、ObjectURL 统一登记，页面退出时清理；
   2) 重计算提供 Worker 通道，失败自动回退主线程；
   3) 列表内容可见性与图片解码优化；
   4) 空闲任务调度，避免首屏抢主线程。
   双端逐字节一致；不改动业务数据格式。 */
(function(){
  "use strict";
  if(window.__perfReady) return;
  window.__perfReady=true;

  var timers=Object.create(null), intervals=Object.create(null);
  var listeners=[], objectUrls=Object.create(null), pendingFetches=[];
  var destroyed=false, seq=0;

  function safe(fn){
    return function(){ try{ return fn.apply(this,arguments); }catch(e){ return undefined; } };
  }

  /* ---------- 定时器登记 ---------- */
  var _setTimeout=window.setTimeout;
  window.setTimeout=function(fn,ms){
    var id=++seq;
    timers[id]=_setTimeout(function(){
      delete timers[id];
      return typeof fn==="function"?fn.apply(this,arguments):fn;
    },ms);
    return timers[id];
  };
  var _clearTimeout=window.clearTimeout;
  window.clearTimeout=function(id){ delete timers[id]; return _clearTimeout.call(window,id); };

  var _setInterval=window.setInterval;
  window.setInterval=function(fn,ms){
    var id=++seq;
    intervals[id]=_setInterval(fn,ms);
    return intervals[id];
  };
  var _clearInterval=window.clearInterval;
  window.clearInterval=function(id){ delete intervals[id]; return _clearInterval.call(window,id); };

  /* ---------- 事件登记 ---------- */
  if(typeof EventTarget!=="undefined" && EventTarget.prototype && EventTarget.prototype.addEventListener){
    var _add=EventTarget.prototype.addEventListener, _remove=EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener=function(type,fn,opt){
      if(typeof fn==="function" && !destroyed){
        try{ listeners.push([this,type,fn,(typeof opt==="boolean")?opt:!!(opt&&opt.capture)]); }catch(e){}
      }
      return _add.call(this,type,fn,opt);
    };
    EventTarget.prototype.removeEventListener=function(type,fn,opt){
      var cap=(typeof opt==="boolean")?opt:!!(opt&&opt.capture);
      for(var i=listeners.length-1;i>=0;i--){
        var x=listeners[i];
        if(x[0]===this && x[1]===type && x[2]===fn && x[3]===cap) listeners.splice(i,1);
      }
      return _remove.call(this,type,fn,opt);
    };
  }

  /* ---------- ObjectURL 登记 ---------- */
  if(typeof URL!=="undefined" && typeof URL.createObjectURL==="function"){
    var _createUrl=URL.createObjectURL, _revokeUrl=URL.revokeObjectURL;
    URL.createObjectURL=function(obj){
      var u=_createUrl.call(URL,obj); objectUrls[u]=1; return u;
    };
    URL.revokeObjectURL=function(u){ delete objectUrls[u]; return _revokeUrl.call(URL,u); };
  }

  /* ---------- fetch 登记（保留调用方 signal，额外挂统一 abort） ---------- */
  if(typeof window.fetch==="function" && typeof AbortController!=="undefined"){
    var _fetch=window.fetch;
    window.fetch=function(input,init){
      var opt=Object.assign({},init||{});
      var ctl=new AbortController(), external=opt.signal;
      if(external){
        if(external.aborted) ctl.abort();
        else external.addEventListener("abort",function(){ ctl.abort(); },{once:true});
      }
      opt.signal=ctl.signal;
      var rec={ctl:ctl,external:external};
      pendingFetches.push(rec);
      var p=_fetch.call(window,input,opt);
      var done=function(){
        var i=pendingFetches.indexOf(rec); if(i>=0) pendingFetches.splice(i,1);
      };
      try{ p.then(done,done); }catch(e){ done(); }
      return p;
    };
  }

  /* ---------- Worker 通道：重计算离开主线程，失败/不支持自动 reject 由调用方兜底 ---------- */
  window.__perfWorkerRun=function(fn,data,timeout){
    if(destroyed || typeof fn!=="function" || typeof Worker==="undefined" ||
       typeof Blob==="undefined" || typeof URL.createObjectURL!=="function"){
      return Promise.reject(new Error("Worker unavailable"));
    }
    var src="self.onmessage=function(e){try{var r=("+fn.toString()+")(e.data);"
          +"self.postMessage({ok:true,data:r});}catch(err){"
          +"self.postMessage({ok:false,error:String((err&&err.message)||err)});}};";
    var u="", w=null;
    try{
      u=URL.createObjectURL(new Blob([src],{type:"text/javascript"}));
      w=new Worker(u);
    }catch(e){
      if(u){ try{ URL.revokeObjectURL(u); }catch(_){} }
      return Promise.reject(e);
    }
    try{ URL.revokeObjectURL(u); }catch(e){}
    return new Promise(function(resolve,reject){
      var finished=false;
      var tm=_setTimeout(function(){ finish({ok:false,error:"Worker timeout"}); },timeout||3000);
      function finish(msg){
        if(finished) return; finished=true;
        _clearTimeout(tm);
        try{ w.terminate(); }catch(e){}
        if(msg && msg.ok) resolve(msg.data);
        else reject(new Error((msg&&msg.error)||"Worker failed"));
      }
      w.onmessage=function(e){ finish(e && e.data); };
      w.onerror=function(e){ finish({ok:false,error:(e&&e.message)||"Worker error"}); };
      try{ w.postMessage(data); }catch(e){ finish({ok:false,error:String(e)}); }
    });
  };

  /* ---------- 空闲调度 ---------- */
  window.__perfIdle=function(fn,timeout){
    if(typeof window.requestIdleCallback==="function") return window.requestIdleCallback(safe(fn),{timeout:timeout||1200});
    return _setTimeout(safe(fn),0);
  };

  /* ---------- 渲染优化：列表分行跳过不可见区域布局 ---------- */
  if(!document.getElementById("uiPolishPerf")){
    document.head.insertAdjacentHTML("beforeend",
      '<style id="uiPolishPerf">'
      +'.cust,.opp-row,.factory-proj,.contact-card,.tl-item{content-visibility:auto;contain-intrinsic-size:auto 112px}'
      +'.gph-img{will-change:transform;backface-visibility:hidden}'
      +'.load-more{-webkit-tap-highlight-color:transparent}'
      +'</style>');
  }

  /* ---------- 统一清理：页面真正离开时释放，不干扰锁屏后返回前台 ---------- */
  window.__perfLeakCleanup=function(){
    if(destroyed) return 0;
    destroyed=true;
    var n=0;
    Object.keys(timers).forEach(function(k){ _clearTimeout(timers[k]); n++; });
    Object.keys(intervals).forEach(function(k){ _clearInterval(intervals[k]); n++; });
    timers=Object.create(null); intervals=Object.create(null);
    listeners.forEach(function(x){
      try{ _remove.call(x[0],x[1],x[2],x[3]); n++; }catch(e){}
    });
    listeners=[];
    pendingFetches.forEach(function(rec){
      try{ rec.ctl.abort(); n++; }catch(e){}
    });
    pendingFetches=[];
    Object.keys(objectUrls).forEach(function(u){ try{ _revokeUrl.call(URL,u); n++; }catch(e){} });
    objectUrls=Object.create(null);
    return n;
  };
  window.addEventListener("pagehide",function(){ window.__perfLeakCleanup(); },{once:true});
})();
