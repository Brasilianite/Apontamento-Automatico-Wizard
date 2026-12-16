// Roda no "mundo" da própria página (MAIN). Serve de ponte entre a extensão
// e o ASP.NET AJAX do Sponte: avisa quando um postback assíncrono termina
// e dispara postbacks a pedido do content script.
(() => {
  if (window.__apontamentoBridge) return;
  window.__apontamentoBridge = true;

  const send = (type, detail) =>
    window.dispatchEvent(new CustomEvent('apontamento:' + type, { detail: JSON.stringify(detail) }));

  let hooked = false;
  function hook() {
    if (hooked) return true;
    const prm = window.Sys && Sys.WebForms && Sys.WebForms.PageRequestManager &&
      Sys.WebForms.PageRequestManager.getInstance();
    if (!prm) return false;
    prm.add_endRequest((_sender, args) => {
      const err = args.get_error();
      send('end', { error: err ? err.message : null });
    });
    hooked = true;
    return true;
  }
  if (!hook()) window.addEventListener('load', hook);

  window.addEventListener('apontamento:cmd', (ev) => {
    const d = JSON.parse(ev.detail || '{}');
    if (d.cmd === 'postback' && typeof window.__doPostBack === 'function') {
      window.__doPostBack(d.target, d.arg || '');
    }
  });

  send('ready', {});
})();
