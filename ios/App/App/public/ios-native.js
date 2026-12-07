/* 鹿台 iOS 原生能力适配层。需在各业务脚本之前加载。 */
(function (global) {
  'use strict';

  var C = global.Capacitor || {};
  var P = C.Plugins || {};
  var isIOS = !!(C.getPlatform && C.getPlatform() === 'ios');
  var EXPORT_DIR = 'LutaiDownloads';

  function cap(name) { return P[name] || null; }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result || '');
        resolve(s.indexOf(',') >= 0 ? s.slice(s.indexOf(',') + 1) : s);
      };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  function safeName(name) {
    return String(name || 'file').replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');
  }

  function extBusy(v) {
    global.__lutaiExtBusy = !!v;
  }

  function shareUri(uri, opts) {
    opts = opts || {};
    var share = cap('Share');
    if (!share || !uri) return Promise.resolve(false);
    extBusy(true);
    return share.share({
      url: uri,
      title: opts.title || '鹿台',
      text: opts.text || '',
      dialogTitle: opts.dialogTitle || '保存到「文件」或分享'
    }).then(function () { return true; })
      .catch(function () { return false; })
      .then(function (ok) { extBusy(false); return ok; });
  }

  async function writeAndShare(blob, filename, opts) {
    var fs = cap('Filesystem');
    if (!fs || !blob) return false;
    try {
      var name = safeName(filename);
      var path = EXPORT_DIR + '/' + name;
      var b64 = await blobToBase64(blob);
      await fs.writeFile({ path: path, data: b64, directory: 'Documents', recursive: true });
      var r = await fs.getUri({ path: path, directory: 'Documents' });
      var ok = await shareUri(r && r.uri, {
        title: (opts && opts.title) || name,
        text: (opts && opts.text) || '鹿台导出文件'
      });
      if (ok) { native.haptic('notification'); }
      return ok;
    } catch (e) {
      return false;
    }
  }

  function openExternal(uri, name) {
    var u = String(uri || '');
    if (/^https?:\/\//i.test(u)) {
      var browser = cap('Browser');
      if (browser) {
        return browser.open({ url: u, presentationStyle: 'popover' }).catch(function () {});
      }
      global.open(u, '_blank');
      return Promise.resolve(true);
    }
    return shareUri(u, { title: name || '鹿台附件', dialogTitle: '用其他应用打开' });
  }

  var native = {
    isIOS: isIOS,

    setExternal: function (v) { extBusy(v); },

    haptic: function (style) {
      var h = cap('Haptics');
      if (!h) return;
      try {
        if (style === 'notification') h.notification({ type: 'success' });
        else if (style === 'warning') h.notification({ type: 'warning' });
        else if (style === 'error') h.notification({ type: 'error' });
        else h.impact({ style: 'light' });
      } catch (e) {}
    },

    openExternal: openExternal,

    shareUri: shareUri,

    downloadBlob: function (blob, filename, opts) {
      return writeAndShare(blob, filename, opts);
    },

    /* 供 app.js 中原有的 LutaiNative.saveAs(path, safe) 调用。
       异步分享启动后立即返回 OK，避免调用方把 Promise 当字符串。 */
    saveAs: function (path, filename) {
      var fs = cap('Filesystem');
      if (!fs || !path) return 'Filesystem 不可用';
      fs.getUri({ path: path, directory: 'Documents' }).then(function (r) {
        return shareUri(r && r.uri, { title: filename || '鹿台附件', dialogTitle: '保存到「文件」或分享' });
      }).catch(function () { extBusy(false); });
      return 'OK';
    },

    moveToBackground: function () {
      var app = cap('App');
      if (app && typeof app.moveToBackground === 'function') {
        try { app.moveToBackground(); } catch (e) {}
      }
    },

    registerBack: function (handler) {
      var back = cap('BackGesture');
      if (back && typeof back.addListener === 'function') {
        back.addListener('back', function () { handler(); });
        return true;
      }
      var app = cap('App');
      if (app && typeof app.addListener === 'function') {
        app.addListener('backButton', function () { handler(); });
        return true;
      }
      return false;
    },

    syncBase: function () {
      try {
        return global.LUTAI_SYNC_ORIGIN || localStorage.getItem('lutai_sync_origin') || '';
      } catch (e) {
        return global.LUTAI_SYNC_ORIGIN || '';
      }
    }
  };

  global.LutaiNative = native;
})(window);
