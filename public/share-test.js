// Temporary test: does a reminder stay readable while the iPhone Share menu is open, and does that menu offer Add to Home Screen? Remove with share-test.html.
const $ = id => document.getElementById(id);
$('go').onclick = async () => {
  if (!navigator.share) { $('out').textContent = 'This browser can’t open a Share menu. Try Safari on an iPhone.'; return; }
  $('out').textContent = '';
  $('tip').hidden = false;
  try { await navigator.share({ title: 'Da Map', url: location.origin + '/' }); $('out').textContent = 'Menu closed after you picked something.'; }
  catch (e) { $('out').textContent = e.name === 'AbortError' ? 'Menu closed.' : 'The menu didn’t open (' + e.name + ').'; }
  finally { $('tip').hidden = true; }
};
