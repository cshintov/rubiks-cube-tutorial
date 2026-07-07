/* sidebar.js — always-available lesson menu. A fixed left column on wide screens; an off-canvas
 * drawer (toggled by the hamburger button, closed by the backdrop or Escape) on narrow ones.
 * Highlights the current lesson. Auto-injected; no dependencies. */
(function () {
  'use strict';

  function currentBase() {
    var p = location.pathname.split('/').pop() || 'jp-index.html';
    return p.replace(/\.html$/, '');
  }

  function init() {
    var sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    var toggle = document.getElementById('sidebarToggle');
    var backdrop = document.getElementById('sidebarBackdrop');
    var cur = currentBase();

    var links = sidebar.querySelectorAll('a[data-page]');
    for (var i = 0; i < links.length; i++) {
      if (cur.indexOf(links[i].getAttribute('data-page')) === 0) links[i].classList.add('current');
    }

    function open() {
      sidebar.classList.add('open');
      if (backdrop) backdrop.classList.add('open');
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
    }
    function close() {
      sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }
    function toggleOpen() {
      if (sidebar.classList.contains('open')) close(); else open();
    }

    if (toggle) toggle.addEventListener('click', toggleOpen);
    if (backdrop) backdrop.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
