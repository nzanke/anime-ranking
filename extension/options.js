const $ = id => document.getElementById(id);
chrome.storage.local.get(['token', 'profile', 'history']).then(v => {
  $('token').value = v.token || ''; $('profile').value = v.profile || 'NETFLIX_PROFILE';
  $('hist').textContent = (v.history || []).join('\n\n') || 'まだありません';
});
$('save').onclick = async () => { await chrome.storage.local.set({ token: $('token').value.trim(), profile: $('profile').value.trim() || 'NETFLIX_PROFILE' }); $('msg').textContent = '　保存しました'; };
const go = dry => { $('out').textContent = '実行中…（別ウィンドウが開いて閉じるまで待ってください）';
  chrome.runtime.sendMessage({ type: 'run', dry }, r => { $('out').textContent = (r && r.log || ['応答なし']).join('\n');
    chrome.storage.local.get('history').then(v => $('hist').textContent = (v.history || []).join('\n\n')); }); };
$('dry').onclick = () => go(true); $('run').onclick = () => go(false);

$('kick').onclick = () => { $('out').textContent = '起動中…'; chrome.runtime.sendMessage({ type: 'kick' }, r => { $('out').textContent = (r && r.log || ['応答なし']).join('\n'); }); };
