/* 内容管理入口：点击后尝试唤起本地编辑台。
   逻辑：先探测本地服务(8123)是否已运行 → 跑着就直接开编辑台；
   没跑则尝试走已注册的 jadepage://edit 协议唤起启动器。 */
(function () {
  'use strict';

  var ADMIN_URL = 'http://127.0.0.1:8123/admin.html';

  function probe(callback) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', 'http://127.0.0.1:8123/api/status', true);
      xhr.timeout = 900;
      xhr.onload = function () { callback(xhr.status >= 200 && xhr.status < 500); };
      xhr.onerror = function () { callback(false); };
      xhr.ontimeout = function () { callback(false); };
      xhr.send();
    } catch (e) {
      callback(false);
    }
  }

  function bind() {
    var btn = document.getElementById('btn-admin');
    if (!btn) return;

    probe(function (up) {
      if (up) {
        btn.setAttribute('href', ADMIN_URL);
        btn.textContent = '打开编辑台';
        btn.title = '本地内容管理服务正在运行';
        return;
      }
      // 服务没起：走协议唤起启动器
      btn.setAttribute('href', 'jadepage://edit');
      btn.textContent = '启动编辑台';
      btn.title = '点击后会在新标签页/弹窗中启动本地服务';
    });

    btn.addEventListener('click', function (e) {
      if (btn.getAttribute('href') === ADMIN_URL) return; // 本地服务已开，正常跳转
      e.preventDefault();
      // 触发协议：Chrome/Edge 会询问是否允许打开外部应用
      var w = window.open('jadepage://edit', '_blank');
      var note = document.getElementById('admin-note');
      if (note) {
        note.innerHTML = '正在启动本地服务…如果浏览器弹出「打开外部应用」提示，请点「允许」。' +
          '若没有反应，请双击项目目录里的 <code>启动编辑台.bat</code>。';
      }
      // 兜底：3 秒后探测一次，起来了就提示
      setTimeout(function () {
        probe(function (up2) {
          if (up2 && note) {
            note.innerHTML = '本地服务已启动，正在打开编辑台…';
            window.open(ADMIN_URL, '_blank');
          } else if (note && !w) {
            note.innerHTML = '浏览器拦截了外部协议调用。请双击项目目录里的 <code>启动编辑台.bat</code>。';
          }
        });
      }, 3000);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();
