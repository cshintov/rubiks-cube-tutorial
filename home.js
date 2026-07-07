/* home.js — a fixed top-left corner "home" button (house icon) on every page, linking back to
 * this tutorial's own index. Kept OUT of the prev/next nav so those stay left/right symmetric.
 * Auto-injected; no dependencies. */
(function (global) {
  'use strict';
  if (global.__homeBtn) return;

  function init(){
    if (global.__homeBtn || !document.body) return;

    var st = document.createElement('style');
    st.textContent =
      '#home-btn{position:fixed;top:9px;left:10px;z-index:99999;width:38px;height:38px;display:flex;' +
        'align-items:center;justify-content:center;background:rgba(255,255,255,.82);border:1px solid #e0ddd6;' +
        'border-radius:10px;box-shadow:0 2px 8px rgba(0,0,0,.08);backdrop-filter:blur(4px);' +
        '-webkit-backdrop-filter:blur(4px);text-decoration:none;transition:background .12s,transform .12s,box-shadow .12s;}' +
      '#home-btn:hover{background:#fff;transform:translateY(-1px);box-shadow:0 4px 13px rgba(0,0,0,.13);}' +
      '#home-btn svg{display:block;}' +
      '@media print{#home-btn{display:none;}}';
    document.head.appendChild(st);

    var a = document.createElement('a');
    a.id = 'home-btn';
    a.href = 'jp-index.html';
    a.title = 'Back to the tutorial index';
    a.setAttribute('aria-label', 'Home — tutorial index');
    a.innerHTML =
      '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#b03a2e" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8"/>' +
      '<path d="M5 10v10h5v-6h4v6h5V10"/></svg>';
    document.body.appendChild(a);

    // give the FIRST nav bar room so the prev link doesn't sit under the button (top nav only;
    // querySelector returns the first nav in document order). Bottom nav is untouched.
    var topnav = document.querySelector('nav.lnav');
    if (topnav) topnav.style.paddingLeft = '3.4rem';

    global.__homeBtn = a;
  }

  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
