(() => {
  if (window.__webReader) return;
  window.__webReader = true;

  let on = false, cur = null, rate = 1, hl = null, token = 0, logEl, btn, host;

  const SEL = 'h1,h2,h3,h4,h5,h6,p,li,a[href],button,input:not([type=hidden]),select,textarea,img,table,header,nav,main,footer,aside,form,section[aria-label],[role]:not([role=presentation]):not([role=none]),[tabindex="0"]';
  const ROLE = {A:'link',BUTTON:'button',SELECT:'combo box',TEXTAREA:'edit text',IMG:'graphic',TABLE:'table',NAV:'navigation',MAIN:'main landmark',HEADER:'banner',FOOTER:'content info',ASIDE:'complementary',FORM:'form',LI:'list item'};
  const LAND = new Set(['NAV','MAIN','HEADER','FOOTER','ASIDE','FORM']);

  // ---------- helpers ----------
  const txt = el => (el.textContent || '').replace(/\s+/g, ' ').trim();
  function hidden(el) {
    if (host && host.contains(el)) return true;
    if (el.closest('[hidden],[aria-hidden="true"],[inert]')) return true;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return true;
    return el.offsetParent === null && cs.position !== 'fixed' && el.tagName !== 'BODY';
  }
  function name(el) {
    const a = el.getAttribute('aria-label'); if (a) return a;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) return lb.split(/\s+/).map(id => { const n = document.getElementById(id); return n ? txt(n) : ''; }).join(' ').trim();
    if (el.tagName === 'IMG') return el.alt || el.title || 'unlabeled';
    if (el.tagName === 'TABLE') { const c = el.querySelector('caption'); return c ? txt(c) : ''; }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      if (/^(button|submit|reset)$/.test(el.type)) return el.value || el.title || el.type;
      let l = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (!l) l = el.closest('label');
      if (l) { const c = l.cloneNode(true); c.querySelectorAll('input,select,textarea').forEach(x => x.remove()); const t = txt(c); if (t) return t; }
      return el.placeholder || el.title || 'unlabeled';
    }
    return txt(el) || el.title || '';
  }
  function role(el) {
    const r = el.getAttribute('role'); if (r) return r;
    if (/^H[1-6]$/.test(el.tagName)) return 'heading level ' + el.tagName[1];
    if (el.tagName === 'INPUT') {
      const t = el.type;
      if (t === 'checkbox') return 'check box';
      if (t === 'radio') return 'radio button';
      if (/^(button|submit|reset)$/.test(t)) return 'button';
      return 'edit ' + t;
    }
    return ROLE[el.tagName] || '';
  }
  function state(el) {
    const s = [];
    if (el.type === 'checkbox' || el.type === 'radio') s.push(el.checked ? 'checked' : 'not checked');
    if (el.getAttribute('aria-expanded')) s.push(el.getAttribute('aria-expanded') === 'true' ? 'expanded' : 'collapsed');
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') s.push('unavailable');
    if (el.required || el.getAttribute('aria-required') === 'true') s.push('required');
    if (el.getAttribute('aria-pressed')) s.push(el.getAttribute('aria-pressed') === 'true' ? 'pressed' : 'not pressed');
    if (el.getAttribute('aria-current') && el.getAttribute('aria-current') !== 'false') s.push('current');
    if (el.tagName === 'SELECT') s.push('value ' + (el.selectedOptions[0]?.text || 'none'));
    else if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && !/^(checkbox|radio|button|submit|reset)$/.test(el.type || '') && el.value) s.push('value ' + (el.type === 'password' ? 'hidden' : el.value));
    if (el.tagName === 'TABLE') s.push(`${el.rows.length} rows`);
    return s.join(', ');
  }
  const describe = el => [name(el), role(el), state(el)].filter(Boolean).join(', ');
  const items = () => [...document.querySelectorAll(SEL)].filter(e => !hidden(e) && (name(e) || /^(INPUT|SELECT|TEXTAREA|IMG)$/.test(e.tagName)));

  // ---------- speech (via background chrome.tts) ----------
  const speakBG = (text, interrupt) => new Promise(res => {
    try { chrome.runtime.sendMessage({ type: 'speak', text, rate, interrupt }, r => { void chrome.runtime.lastError; res(r || {}); }); }
    catch (e) { res({}); }
  });
  function say(t, interrupt = true) {
    if (interrupt) token++;
    if (logEl) logEl.textContent = t;
    return speakBG(t, interrupt);
  }
  function stopSpeech() { token++; try { chrome.runtime.sendMessage({ type: 'stop' }); } catch (e) {} }

  // ---------- navigation ----------
  function go(el, speak = true) {
    if (!el) return say('No more items');
    cur = el;
    if (hl) hl.classList.remove('wr-hl');
    hl = el; el.classList.add('wr-hl');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (speak) say(describe(el));
  }
  function step(dir, pred = () => true) {
    const l = items(); let i = cur ? l.indexOf(cur) : -1;
    if (i < 0 && cur) {
      i = l.findIndex(e => cur.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) - 1;
      if (dir < 0) i += 1;
    }
    for (let j = i + dir; j >= 0 && j < l.length; j += dir) if (pred(l[j])) return go(l[j]);
    say(dir > 0 ? 'No next' : 'No previous');
  }
  async function readAll() {
    const l = items(); let i = Math.max(0, cur ? l.indexOf(cur) : 0);
    stopSpeech(); const my = token;
    while (on && i < l.length && my === token) {
      const el = l[i++]; go(el, false);
      const r = await speakBG(describe(el), false);
      if (r.status === 'interrupted' || r.status === 'cancelled') break;
    }
  }
  const isH = e => /^H[1-6]$/.test(e.tagName) || e.getAttribute('role') === 'heading';
  const QUICK = {
    h: isH,
    k: e => e.tagName === 'A',
    b: e => e.tagName === 'BUTTON' || e.getAttribute('role') === 'button' || /^(button|submit|reset)$/.test(e.type),
    f: e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/^(button|submit|reset)$/.test(e.type),
    d: e => LAND.has(e.tagName) || /banner|navigation|main|contentinfo|complementary|form|region|search/.test(e.getAttribute('role') || ''),
    t: e => e.tagName === 'TABLE',
    g: e => e.tagName === 'IMG'
  };

  // ---------- keyboard ----------
  function onKey(e) {
    if (!on) return;
    const t = e.target;
    const typing = (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|radio|button|submit|reset)$/.test(t.type || '')) || t.isContentEditable;
    if (e.key === 'Escape') { stopSpeech(); if (typing) t.blur(); return; }
    if (e.key === 'Control') { stopSpeech(); return; }
    if (typing || e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key.toLowerCase(), dir = e.shiftKey ? -1 : 1;
    let handled = true;
    if (k === 'arrowdown') step(1);
    else if (k === 'arrowup') step(-1);
    else if (QUICK[k]) step(dir, QUICK[k]);
    else if (/^[1-6]$/.test(k)) step(dir, el => el.tagName === 'H' + k || (el.getAttribute('role') === 'heading' && el.getAttribute('aria-level') === k));
    else if (k === 'r') readAll();
    else if (k === 'i') say(cur ? describe(cur) : document.title);
    else if (k === '+' || k === '=') { rate = Math.min(3, rate + .25); save(); say('Speed ' + rate); }
    else if (k === '-') { rate = Math.max(.5, rate - .25); save(); say('Speed ' + rate); }
    else if ((k === 'enter' || k === ' ') && cur && (t === document.body || t === cur)) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(cur.tagName) && !/^(checkbox|radio|button|submit|reset)$/.test(cur.type || '')) cur.focus();
      else cur.click();
      setTimeout(() => { if (cur.isConnected && (/^(INPUT|SELECT|TEXTAREA)$/.test(cur.tagName) || cur.hasAttribute('aria-expanded'))) say(describe(cur), false); }, 80);
    } else handled = false;
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  document.addEventListener('keydown', onKey, true);

  document.addEventListener('focusin', e => {
    if (!on || e.target === document.body || (host && host.contains(e.target))) return;
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName) || e.target.hasAttribute('tabindex') || e.target.isContentEditable) go(e.target);
  });

  // live regions
  new MutationObserver(ms => {
    if (!on) return;
    for (const m of ms) {
      const n = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      const r = n && n.closest('[aria-live]:not([aria-live=off]),[role=alert],[role=status]');
      if (r && !(host && host.contains(r))) {
        const urgent = r.getAttribute('aria-live') === 'assertive' || r.getAttribute('role') === 'alert';
        const s = txt(r); if (s) say(s, urgent); return;
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // ---------- UI (shadow DOM so site CSS can't touch it) ----------
  function buildUI() {
    const st = document.createElement('style');
    st.textContent = '.wr-hl{outline:3px solid #ffb300!important;outline-offset:3px!important;background-color:rgba(255,179,0,.15)!important}';
    document.documentElement.appendChild(st);
    host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;right:12px;bottom:12px;z-index:2147483647';
    const sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>
      .p{font:14px system-ui,sans-serif;background:#fff;color:#111;border:1px solid #bbb;border-radius:12px;padding:8px 10px;box-shadow:0 4px 18px rgba(0,0,0,.3);max-width:240px}
      @media(prefers-color-scheme:dark){.p{background:#222;color:#eee;border-color:#555}}
      button{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid #888;background:transparent;color:inherit;cursor:pointer}
      input{width:70px;vertical-align:middle}.l{font-size:12px;opacity:.8;margin-top:4px;min-height:2.2em}
    </style>
    <div class="p" role="region" aria-label="WebReader controls">
      <button id="b" aria-pressed="false">Start reader</button>
      <label>Speed <input id="r" type="range" min=".5" max="3" step=".25" value="1"></label>
      <div class="l" id="l" aria-hidden="true"></div>
    </div>`;
    document.documentElement.appendChild(host);
    btn = sh.getElementById('b'); logEl = sh.getElementById('l');
    btn.onclick = toggle;
    const rng = sh.getElementById('r'); rng.value = rate;
    rng.oninput = () => { rate = +rng.value; save(); };
  }

  function save() { try { chrome.storage.local.set({ wrRate: rate, wrOn: on }); } catch (e) {} }
  function setOn(v, announce = true) {
    on = v;
    btn.textContent = on ? 'Stop reader' : 'Start reader'; btn.setAttribute('aria-pressed', on);
    save();
    if (on) { if (announce) say('Web reader on. ' + document.title); const first = items()[0]; if (first) go(first, false); }
    else { stopSpeech(); if (announce) say('Web reader off'); if (hl) hl.classList.remove('wr-hl'); }
  }
  function toggle() { setOn(!on); }

  chrome.runtime.onMessage.addListener(m => { if (m.type === 'toggle') toggle(); });

  buildUI();
  try {
    chrome.storage.local.get(['wrRate', 'wrOn'], v => {
      if (v.wrRate) { rate = v.wrRate; }
      if (v.wrOn) setOn(true);
    });
  } catch (e) {}
})();
