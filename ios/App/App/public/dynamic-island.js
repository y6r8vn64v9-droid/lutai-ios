/* 鹿台灵动岛实时活动桥接。依赖 Capacitor 插件 LiveActivity。 */
(function (global) {
  'use strict';

  function plugin() {
    return global.Capacitor &&
      global.Capacitor.Plugins &&
      global.Capacitor.Plugins.LiveActivity;
  }

  var api = {
    isSupported: async function () {
      var p = plugin();
      if (!p || typeof p.isSupported !== 'function') return false;
      try {
        var r = await p.isSupported();
        return !!(r && r.supported);
      } catch (e) {
        return false;
      }
    },
    start: async function (title, body) {
      var p = plugin();
      if (!p) return false;
      try {
        await p.start({ title: title || '鹿台', body: body || '' });
        return true;
      } catch (e) {
        console.warn('[LutaiLiveActivity] start failed', e);
        return false;
      }
    },
    update: async function (body) {
      var p = plugin();
      if (!p) return false;
      try {
        await p.update({ body: body || '' });
        return true;
      } catch (e) {
        console.warn('[LutaiLiveActivity] update failed', e);
        return false;
      }
    },
    end: async function () {
      var p = plugin();
      if (!p) return false;
      try {
        await p.end();
        return true;
      } catch (e) {
        console.warn('[LutaiLiveActivity] end failed', e);
        return false;
      }
    }
  };

  global.LutaiLiveActivity = api;
})(window);
