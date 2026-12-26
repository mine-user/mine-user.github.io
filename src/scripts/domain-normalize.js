(function () {
  try {
    var host = (window.location.hostname || '').toLowerCase();
    var canonicalHost = 'www.zhang-wentao.tech';

    if (host === canonicalHost) return;

    // GitHub Pages 后台当前仍可能把 mine-user.github.io 301 到裸域。
    // 边缘跳转发生在 HTML 之前，这里只能兜底 DCDN 裸域与旧 GitHub 域名的
    // 客户端导航；真正的 301 仍需在 Pages 设置中把主域名改为 www。
    if (host !== 'zhang-wentao.tech' && host !== 'mine-user.github.io') return;

    var pathAndQuery =
      window.location.pathname + window.location.search + window.location.hash;
    window.location.replace('https://' + canonicalHost + pathAndQuery);
  } catch (e) {}
})();
