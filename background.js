// Speech runs here via chrome.tts (works without user gesture, uses system + Chrome voices).
chrome.runtime.onMessage.addListener((m, _sender, send) => {
  if (m.type === 'speak') {
    if (m.interrupt) chrome.tts.stop();
    chrome.tts.speak(m.text, {
      rate: m.rate || 1,
      enqueue: !m.interrupt,
      onEvent: ev => {
        if (['end', 'interrupted', 'cancelled', 'error'].includes(ev.type)) {
          try { send({ status: ev.type }); } catch (e) {}
        }
      }
    });
    return true; // async response
  }
  if (m.type === 'stop') { chrome.tts.stop(); }
});

function toggle(tabId) {
  if (tabId) chrome.tabs.sendMessage(tabId, { type: 'toggle' }, () => void chrome.runtime.lastError);
}
chrome.action.onClicked.addListener(tab => toggle(tab.id));
chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== 'toggle-reader') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) toggle(tab.id);
});
