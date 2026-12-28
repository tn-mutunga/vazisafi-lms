// Safi — main app
// Loaded last as <script type="text/babel" src="app.jsx">
const { useState: useAppState, useEffect: useAppEffect } = React;


// Roll printing: make each printed page exactly as long as its content (no blank paper).
// Measures the receipt / job card / delivery note at the 76mm print width just before
// printing and sets the page length to fit, plus a small tear-off margin.
(function () {
  if (window.__safiRollFit) return; window.__safiRollFit = true;
  const MM = 25.4 / 96;
  // Measure with the same box the print CSS uses (76mm wide, print padding),
  // otherwise the screen padding wraps more lines and overstates the height.
  function measure(el, pad, width = '76mm') {
    // Measure a copy in an empty off-screen box 76mm wide, so the screen layout
    // (flex rows, tall neighbours, the preview frame) can't stretch the result.
    try {
      const box = document.createElement('div');
      box.className = (el.parentElement && el.parentElement.className) || '';
      box.style.cssText = 'position:absolute;left:-30000px;top:0;display:block;width:76mm;height:auto;min-height:0;padding:0;margin:0;visibility:hidden;overflow:visible';
      const c = el.cloneNode(true);
      const cs = c.style;
      cs.width = '76mm'; cs.maxWidth = '76mm'; cs.boxSizing = 'border-box'; cs.height = 'auto'; cs.minHeight = '0';
      cs.margin = '0'; cs.position = 'static'; cs.flex = 'none'; cs.alignSelf = 'auto'; cs.transform = 'none';
      if (pad) cs.padding = pad;
      box.appendChild(c); document.body.appendChild(box);
      const h = c.getBoundingClientRect().height;
      box.remove();
      if (h > 40) { const hp = el.getBoundingClientRect().height; return Math.ceil(Math.max(h, hp) * MM) + 8; }
    } catch (e) {}
    // Fallback: measure in place.
    // On screen the receipt sits in a flex row and is stretched to the row's height,
    // so measure it un-stretched (auto height, top-aligned) and read its real content height.
    const s = el.style, keep = [s.width, s.maxWidth, s.padding, s.boxSizing, s.height, s.minHeight, s.alignSelf];
    if (width) { s.width = width; s.maxWidth = width; s.boxSizing = 'border-box'; }
    if (pad) s.padding = pad;
    s.height = 'auto'; s.minHeight = '0'; s.alignSelf = 'flex-start';
    const h = el.getBoundingClientRect().height;
    [s.width, s.maxWidth, s.padding, s.boxSizing, s.height, s.minHeight, s.alignSelf] = keep;
    return Math.ceil(h * MM) + 6;
  }
  // Copy every @media print rule into a temporary stylesheet so the receipt is measured
  // with its PRINT sizes (fonts, padding, widths), not its screen sizes.
  function printRulesText() {
    let out = '';
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules || []) {
        if (r.type === 4 && /print/.test(r.media.mediaText)) {
          for (const c of r.cssRules) if (c.type !== 6 && !/^@page/.test(c.cssText)) out += c.cssText + '\n';
        }
      }
    }
    return out;
  }
  // Returns the roll length in mm (0 = not a roll print) and applies the matching @page.
  function fit() {
    const tmp = document.createElement('style'); tmp.id = 'safi-roll-measure'; tmp.textContent = printRulesText();
    document.head.appendChild(tmp);
    let h = 0;
    const sheet = document.querySelector('.safi-jcsheet--roll');
    const rec = document.querySelector('.safi-receipt-wrap #safi-print-area, #safi-print-area.safi-receipt');
    if (sheet) {
      // Job card + delivery note print as ONE strip, one after the other, no gap between them.
      const parts = [...sheet.querySelectorAll('.safi-jc, .safi-dn')];
      h = parts.reduce((s, el) => s + measure(el, '', ''), 0) - Math.max(0, parts.length - 1) * 6;
    } else if (rec && !document.querySelector('.safi-jcsheet:not(.safi-jcsheet--roll)')) {
      h = measure(rec, '', '');
    }
    let st = document.getElementById('safi-roll-fit');
    if (!st) { st = document.createElement('style'); st.id = 'safi-roll-fit'; document.head.appendChild(st); }
    st.textContent = h ? `@page{size:80mm ${h}mm;margin:0}.safi-jcsheet--roll .safi-jc,.safi-jcsheet--roll .safi-dn{break-before:auto!important;break-after:auto!important;page-break-before:auto!important;page-break-after:auto!important;page:auto!important}` : '';
    tmp.remove();
    return h;
  }
  window.__safiRollFit = fit;
  window.addEventListener('beforeprint', fit);
  // Desktop app: print only the receipt / job card, from its own small window, exactly
  // like the hardware test receipt. The roll then stops right after the last line.
  if (window.lms && window.lms.printHtml && !window.__safiPrintPatched) {
    window.__safiPrintPatched = true;
    const nativePrint = window.print.bind(window);
    const collectCss = () => [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join('\n'); } catch (e) { return ''; } }).join('\n');
    const cloneFor = (el) => {
      const c = el.cloneNode(true);
      // <image-slot> keeps its picture in a shadow root that doesn't copy: swap in a plain <img>.
      const src = [...el.querySelectorAll('image-slot')];
      [...c.querySelectorAll('image-slot')].forEach((s, k) => {
        const o = src[k]; const img = document.createElement('img');
        const inner = o && o.shadowRoot && o.shadowRoot.querySelector('img');
        img.src = (inner && inner.src) || s.getAttribute('src') || '';
        img.setAttribute('style', (s.getAttribute('style') || '') + ';display:block;object-fit:contain;margin:0 auto');
        s.replaceWith(img);
      });
      return c.outerHTML;
    };
    window.print = () => {
      const sheet = document.querySelector('.safi-jcsheet--roll');
      const rec = document.querySelector('.safi-receipt-wrap #safi-print-area, #safi-print-area.safi-receipt');
      let body = '';
      if (sheet) body = cloneFor(sheet);
      else if (rec && !document.querySelector('.safi-jcsheet:not(.safi-jcsheet--roll)')) body = '<div class="safi-receipt-wrap">' + cloneFor(rec) + '</div>';
      if (!body) return nativePrint();
      const attrs = [...document.documentElement.attributes].map(x => `${x.name}="${String(x.value).replace(/"/g, '&quot;')}"`).join(' ');
      const css = collectCss() + '\n@page{size:80mm auto;margin:0}html,body{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;min-height:0!important;overflow:visible!important}';
      const doc = `<!doctype html><html ${attrs}><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;
      window.lms.printHtml(doc).then(r => { if (!r || !r.ok) { if (!r || !/cancel/i.test(String(r.reason || ''))) nativePrint(); } }).catch(() => nativePrint());
    };
  }
  window.addEventListener('afterprint', () => { const st = document.getElementById('safi-roll-fit'); if (st) st.textContent = ''; });
})();

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "direction": "navy",
  "density": "regular",
  "lang": "en",
  "currency": "KES 1,500",
  "shopName": "Vazi Safi Laundry",
  "shopTagline": "We do laundry. You do life.",
  "shopAddress": "Nairobi, Kenya · +254 700 000 000",
  "shopKRA": "P.O. Box 0000-00100 · KRA PIN P000000000A",
  "shopWeb": "vazisafi.co.ke",
  "shopMpesaTill": "Lipa na M-Pesa Till: 000000",
  "shopBank": "Bank: Equity 0000-0000-0000 · Vazi Safi Ltd",
  "shopFooterMsg": "ASANTE — KARIBU TENA",
  "shopTerms": "Any concerns about your order must be raised within 7 days of collection/delivery. Claims made after 7 days will not be accepted. Items uncollected after 30 days are donated. Keep this receipt - required for collection. **T&Cs apply.**",
  "ownerPin": "123456"
}/*EDITMODE-END*/;

// Chimes (offline, generated). Volume 0–100 from Settings → Sounds.
function safiSound(kind) {
  try {
    const st = window.SAFI_STORE.get().settings || {};
    const vol = Math.max(0, Math.min(100, st.chimeVolume == null ? 70 : Number(st.chimeVolume))) / 100;
    if (!vol) return;
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const ctx = safiSound.ctx = safiSound.ctx || new Ctx();
    if (ctx.state === 'suspended') ctx.resume();
    const notes = kind === 'request' ? [784, 988, 1175, 988, 1175] : [988, 784, 1175];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.2;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45 * vol + 0.0001, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch (e) {}
}
window.safiSound = safiSound;

// Management: chime when a new request for approval arrives (and every 2 minutes while any is waiting).
function ApprovalChime({ role }) {
  const D = useStore();
  const st = D.settings || {};
  const pending = (D.approvals || []).filter(a => a.status === 'pending').map(a => a.id);
  const key = pending.join(',');
  const prev = React.useRef(null);
  // Plays in Management, and on any laptop where "this laptop" was ticked in Settings → Sounds.
  const here = role === 'owner' || localStorage.getItem('safi_request_chime_here') === '1';
  useAppEffect(() => {
    if (prev.current === null) { prev.current = pending; return; }
    const isNew = pending.some(id => !prev.current.includes(id));
    prev.current = pending;
    if (isNew && st.approvalChime !== false && here) safiSound('request');
  }, [key]);
  useAppEffect(() => {
    if (!pending.length || st.approvalChime === false || !here) return;
    const t = setInterval(() => safiSound('request'), 120000);
    return () => clearInterval(t);
  }, [key, here, st.approvalChime]);
  return null;
}

// Closing check: from 30 min before closing (default 20:00), any order still in Washing or
// Drying makes a reminder pop up (with chime) until each is moved to Holding / Final Hold /
// Ready. Snooze hides it for 10 minutes. Times are set in Management → Settings → Operations.
function ClosingCheck() {
  const D = useStore();
  const st = D.settings || {};
  const [now, setNow] = useAppState(Date.now());
  const [snooze, setSnooze] = useAppState(0);
  useAppEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const enabled = st.closingCheck !== false;
  // Sundays close earlier (default 17:00), every other day 20:00.
  const isSun = new Date(now).getDay() === 0;
  const close = isSun ? String(st.closingTimeSun || '17:00') : String(st.closingTime || '20:00');
  const lead = Number(st.closingLeadMin == null ? 25 : st.closingLeadMin);
  const d = new Date(now);
  const [ch, cm] = close.split(':').map(Number);
  const closeAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), ch || 20, cm || 0).getTime();
  const stuck = (D.orders || []).filter(o => o.status === 'washing' || o.status === 'drying');
  // Sent with a rider but not yet marked delivered: must be settled before closing too.
  const outs = (D.orders || []).filter(o => o.status === 'ready' && o.handover && o.handover.how === 'rider' && !o.handover.deliveredAt);
  // Orders left in Washing/Drying from an earlier day keep the window up the next morning too,
  // until the attendant moves them on.
  const todayKey = SAFI_TIME.day(new Date(now));
  const leftOver = stuck.some(o => { const t = (window.SAFI_STORE.stageTimes(o.id) || {})[o.status] || o.in; return String(t || '').slice(0, 10) < todayKey; })
    || outs.some(o => String(o.handover.at || '').slice(0, 10) < todayKey);
  const late = now >= closeAt - lead * 60e3 || d.getHours() < 6 || leftOver;
  const key = [...stuck, ...outs].map(o => o.id).join(',');
  useAppEffect(() => { if (enabled && late && (stuck.length + outs.length) && now > snooze && window.safiSound) window.safiSound('request'); }, [enabled, late, key, snooze > now]);
  // While the window is open: chime every 5 minutes, but stay quiet after 22:00.
  const showing = enabled && late && (stuck.length + outs.length) > 0 && now >= snooze;
  useAppEffect(() => {
    if (!showing) return;
    const every = Math.max(1, Number(st.closingChimeMin) || 5) * 60e3;
    const quiet = String(st.closingQuietAt || '22:00');
    const t = setInterval(() => { const d = new Date(); const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); if ((hm < quiet || d.getHours() < 6) && window.safiSound) window.safiSound('request'); }, every);
    return () => clearInterval(t);
  }, [showing, st.closingChimeMin, st.closingQuietAt]);

  if (!enabled || !late || !(stuck.length + outs.length) || now < snooze) return null;
  const rname = (id) => ((D.staff || []).find(s => s.id === id) || {}).name || '—';
  const cname = (o) => ((D.customers || []).find(c => c.id === o.customer) || {}).name || orderNo(o.id);
  const S = window.SAFI_STORE;
  return (
    <div className="safi-modal">
      <div className="safi-modal__sheet safi-closewin" style={{ width: 560 }}>
        <header className="safi-modal__hd"><h3>Before closing: {stuck.length ? `${stuck.length} order${stuck.length === 1 ? '' : 's'} still in the machines` : ''}{stuck.length && outs.length ? ' · ' : ''}{outs.length ? `${outs.length} delivery${outs.length === 1 ? '' : ' orders'} not confirmed` : ''}</h3></header>
        <div className="safi-modal__body">
          <p className="safi-cell-sub" style={{ marginTop: 0 }}>{leftOver && !(now >= closeAt - lead * 60e3) ? <b>These were left in the machines overnight. </b> : null}We close at {close}. Orders must not stay in Washing or Drying overnight. Move each one to where it really is. Final Hold stage is allowed overnight.</p>
          <div className="safi-closecheck">
            {stuck.map(o => (
              <div key={o.id} className="safi-closecheck__row">
                <div><b>{cname(o)}</b><span className="safi-cell-sub"> · {orderNo(o.id)}</span><div><StatusBadge status={o.status}/></div></div>
                <div className="safi-closecheck__acts">
                  {o.status === 'washing' && <button className="safi-btn safi-btn--sm safi-cc safi-cc--h" onClick={() => { S.holdOrder ? S.holdOrder(o.id) : S.setStatus(o.id, 'holding'); toast(`${orderNo(o.id)} → Holding`, 'success'); }}>Holding</button>}
                  {o.status === 'washing' && <button className="safi-btn safi-btn--sm safi-cc safi-cc--d" onClick={() => { S.setStatus(o.id, 'drying'); }}>Drying</button>}
                  {o.status === 'drying' && <button className="safi-btn safi-btn--sm safi-cc safi-cc--fh" onClick={() => { S.finalHoldOrder ? S.finalHoldOrder(o.id) : S.setStatus(o.id, 'finalhold'); toast(`${orderNo(o.id)} → Final Hold`, 'success'); }}>Final Hold</button>}
                  {o.status === 'drying' && <button className="safi-btn safi-btn--sm safi-cc safi-cc--r" onClick={() => { S.setStatus(o.id, 'ready'); toast(`${orderNo(o.id)} → Ready`, 'success'); }}>Ready</button>}
                </div>
              </div>
            ))}
            {outs.length > 0 && <p className="safi-cell-sub" style={{ margin: '10px 0 4px' }}>Out with a rider and not marked delivered. Confirm each one: delivered, or back in the shop.</p>}
            {outs.map(o => { const bal = Math.max(0, (o.total || 0) - (o.paid || 0)); return (
              <div key={o.id} className="safi-closecheck__row">
                <div><b>{cname(o)}</b><span className="safi-cell-sub"> · {orderNo(o.id)}</span><div className="safi-cell-sub">With {rname(o.handover.by)} since {String(o.handover.at || '').slice(11, 16)}{String(o.handover.at || '').slice(0, 10) < todayKey ? ` (${String(o.handover.at).slice(8, 10)}-${String(o.handover.at).slice(5, 7)})` : ''}{bal > 0 ? ` · KES ${bal.toLocaleString('en-KE')} to collect` : ''}</div></div>
                <div className="safi-closecheck__acts">
                  <button className="safi-btn safi-btn--sm safi-cc safi-cc--r" onClick={() => { if (bal > 0) { toast(`Open ${orderNo(o.id)} → Collect balance, enter the rider's payment and choose Delivered by a rider`, 'error'); return; } if (S.markDelivered(o.id)) { S.logRelease({ orderId: o.id, tag: o.tag || '', releasedTo: cname(o), balanceAtRelease: 0 }); toast(`${orderNo(o.id)} delivered`, 'success'); } }}>Delivered</button>
                  <button className="safi-btn safi-btn--sm safi-cc" onClick={() => { S.failedDelivery ? S.failedDelivery(o.id, 'Back in shop at closing') : S.updateOrder(o.id, { handover: null }); toast(`${orderNo(o.id)} back in the shop (Ready)`, 'success'); }}>Back in shop</button>
                </div>
              </div>); })}
          </div>
        </div>
        <footer className="safi-modal__ft" style={{ justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}><span className="safi-cell-sub">Remind me in</span><div className="safi-seg">{[Number(st.closingSnoozeA) || 10, Number(st.closingSnoozeB) || 15].map(m => <button key={m} className="safi-seg__btn" onClick={() => setSnooze(Date.now() + m * 60e3)}>{m} min</button>)}</div></footer>
      </div>
    </div>
  );
}

// Front Desk: shows Management's decisions on requests this laptop hasn't seen yet.
function DecisionNotice() {
  const D = useStore();
  const KEY = 'safi_seen_decisions_v1';
  const [seen, setSeen] = useAppState(() => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } });
  // First run: treat everything already decided as seen, so old decisions don't pop up.
  useAppEffect(() => { if (seen === null) { const ids = (D.approvals || []).filter(a => a.status !== 'pending').map(a => a.id); localStorage.setItem(KEY, JSON.stringify(ids)); setSeen(ids); } }, [seen]);
  const acks = ((D.settings || {}).approvalAcks) || {};
  // Front desk chime when Management replies.
  const freshIds = (D.approvals || []).filter(a => a.status !== 'pending' && seen && !seen.includes(a.id) && !acks[a.id] && !(a.payload && a.payload.ackAt)).map(a => a.id).join(',');
  useAppEffect(() => { if (freshIds && (D.settings || {}).replyChime !== false) safiSound('reply'); }, [freshIds]);
  if (seen === null) return null;
  // Hidden once any laptop pressed OK (acknowledgement is synced).
  const fresh = (D.approvals || []).filter(a => a.status !== 'pending' && !seen.includes(a.id) && !acks[a.id] && !(a.payload && a.payload.ackAt));
  if (!fresh.length) return null;
  const label = { delete_order: 'Delete order', rewash_order: 'Rewash', edit_order: 'Edit order', refund_order: 'Refund', reprint_receipt: 'Receipt reprint' };
  const dismiss = () => {
    const ids = [...seen, ...fresh.map(a => a.id)]; localStorage.setItem(KEY, JSON.stringify(ids)); setSeen(ids);
    window.SAFI_STORE.ackApprovals(fresh.map(x => x.id));
    setTimeout(() => { try { window.SAFI_CLOUD && window.SAFI_CLOUD.syncNow && window.SAFI_CLOUD.syncNow().catch(() => {}); } catch (e) {} }, 300);
  };
  return (
    <div className="safi-decision">
      <div className="safi-decision__hd"><Icon name="bell" size={16}/><b>Management replied to {fresh.length} request{fresh.length > 1 ? 's' : ''}</b></div>
      <ul>
        {fresh.slice(0, 5).map(a => (
          <li key={a.id}>
            <span className={`safi-pill safi-pill--${a.status === 'approved' ? 'green' : 'red'}`}>{a.status === 'approved' ? 'Approved' : 'Rejected'}</span>
            <span>{label[a.action] || a.action} · <b className="safi-mono">{orderNo(a.target)}</b>{a.decisionNote ? <span className="safi-cell-sub"> — {a.decisionNote}</span> : null}</span>
          </li>
        ))}
      </ul>
      <Button kind="primary" size="sm" icon="check" onClick={dismiss}>OK, got it</Button>
    </div>
  );
}

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [role, setRole] = useAppState('frontdesk');
  const [view, setViewRaw] = useAppState('dashboard');
  const [activeOrderId, setActiveOrderId] = useAppState('SF-2418');
  // Back goes to the screen you were on before (and the order you had open), not always the
  // dashboard, so you can move back and forth between two screens.
  const navRef = React.useRef({ stack: [], view: 'dashboard', order: 'SF-2418' });
  navRef.current.view = view; navRef.current.order = activeOrderId;
  const setView = React.useCallback((v) => {
    const n = navRef.current;
    if (v && v !== n.view) { n.stack.push({ view: n.view, order: n.order }); if (n.stack.length > 40) n.stack.shift(); }
    if (v === 'dashboard') n.stack = [];
    setViewRaw(v);
  }, []);
  const goBack = React.useCallback(() => {
    const n = navRef.current;
    let prev = n.stack.pop();
    while (prev && prev.view === n.view && prev.order === n.order) prev = n.stack.pop();
    if (!prev) { setViewRaw('dashboard'); return false; }
    if (prev.order) setActiveOrderId(prev.order);
    setViewRaw(prev.view);
    return true;
  }, []);
  useAppEffect(() => { window.__safiBack = goBack; }, []);
  const [pinPrompt, setPinPrompt] = useAppState(false);
  const [pinInput, setPinInput] = useAppState('');
  const [pinError, setPinError] = useAppState('');

  // expose setTweak globally so Management Settings screen can call it
  useAppEffect(() => { window.__safiSetTweak = setTweak; }, [setTweak]);
  // Every day at 06:00 the attendant on duty is cleared (and a signed-in staff member is
  // signed out), so whoever reports in the morning signs in fresh. Anything chosen or
  // signed in AFTER today's 06:00 is left alone, so a laptop opening late (before its
  // first cloud pull) can never wipe the attendant the shop set this morning.
  useAppEffect(() => {
    let resetBusy = false;
    const tick = () => {
      const now = new Date();
      if (now.getHours() < 6) return;
      const today = SAFI_TIME.day();
      const cutoff = today + ' 06:00';
      const st = window.SAFI_STORE.get().settings || {};
      const log = st.dutyLog || [];
      const last = log[log.length - 1];
      const dutySetToday = last && String(last.at || '') >= cutoff;
      if (st.dutyResetDay !== today && !dutySetToday && (st.currentStaffId || '') && !resetBusy) {
        // v2.7.1: ask the cloud first. A laptop waking up late (lid closed overnight) still
        // has yesterday's attendant and has not pulled this morning's sign-in yet; clearing
        // then wiped the attendant the shop signed in (12 Dec, 10:17). If anyone signed in
        // after 06:00 on another laptop, take that instead. Can't reach the cloud: wait.
        resetBusy = true;
        (async () => {
          try {
            const c = window.SAFI_CLOUD && window.SAFI_CLOUD.getSettings
              ? await window.SAFI_CLOUD.getSettings(['currentStaffId', 'dutyLog', 'dutyResetDay']) : null;
            if (c) {
              const clog = Array.isArray(c.dutyLog && c.dutyLog.value) ? c.dutyLog.value : [];
              const clast = clog.reduce((a, e) => (!a || String(e.at || '') > String(a.at || '') ? e : a), null);
              const cid = String((c.currentStaffId && c.currentStaffId.value) || '');
              if (clast && String(clast.at || '') >= cutoff) {
                if (cid) window.SAFI_STORE.applyRemoteStaff(cid);
                window.SAFI_STORE.setSetting('dutyResetDay', today);
                return;
              }
            }
            const now2 = (window.SAFI_STORE.get().settings || {});
            const log2 = now2.dutyLog || [];
            const last2 = log2[log2.length - 1];
            if (now2.dutyResetDay === today || (last2 && String(last2.at || '') >= cutoff)) return;
            window.SAFI_STORE.setSetting('dutyResetDay', today);
            window.SAFI_STORE.setCurrentStaff('');
          } catch (e) { /* cloud not reachable: try again next minute */ }
          finally { resetBusy = false; }
        })();
      }
      try {
        const ses = window.safiSession && window.safiSession();
        if (ses && ses.kind !== 'management' && String(ses.at || '') < cutoff) {
          localStorage.removeItem('safi_session_v1');
          if (st.lockEnabled && window.safiLock) window.safiLock('Sign in to start');
        }
      } catch (e) {}
    };
    // First check after the opening sync has had time to pull today's attendant.
    const first = setTimeout(tick, 90000);
    const t = setInterval(tick, 60000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  useAppEffect(() => { window.__safiSetView = setView; }, []);
  // v2.7.6: new receipt terms (7-day claims window), set once for every laptop. A later edit in
  // Settings → Receipt terms is kept. Waits 2 minutes so the opening sync has pulled settings first.
  useAppEffect(() => {
    const t = setTimeout(() => {
      try {
        const st = window.SAFI_STORE.get().settings || {};
        // Already reworded in Settings (mentions the 7 days)? Keep it, just mark as done.
        if (!st.termsV277 && /7 days/i.test(String(st.shopTerms || ''))) { window.SAFI_STORE.setSetting('termsV277', true); }
        else if (!st.termsV277) {
          window.SAFI_STORE.setSetting('shopTerms', "Any concerns about your order must be raised within 7 days of collection/delivery. Claims made after 7 days will not be accepted. Items uncollected after 30 days are donated. Keep this receipt - required for collection. **T&Cs apply.**");
          window.SAFI_STORE.setSetting('termsV277', true);
        }
      } catch (e) {}
    }, 120000);
    return () => clearTimeout(t);
  }, []);
  useAppEffect(() => { window.__safiGoFrontDesk = () => { setRole('frontdesk'); setView('dashboard'); }; }, []);
  useAppEffect(() => { const f = () => { setRole('frontdesk'); setView('dashboard'); }; window.addEventListener('safi-signout', f); return () => window.removeEventListener('safi-signout', f); }, []);
  // Test hook: open an order's receipt (used for print-length checks).
  useAppEffect(() => { window.__safiOpenReceipt = (id) => { setActiveOrderId(id); setView('receipt'); }; }, []);

  // Apply direction + density to root
  useAppEffect(() => {
    document.documentElement.dataset.direction = t.direction;
    document.documentElement.dataset.density = t.density;
  }, [t.direction, t.density]);

  function tryEnterOwner() {
    if (!shop.ownerPin) { setRole('owner'); setView('dashboard'); return; }
    setPinInput(''); setPinError(''); setPinPrompt(true);
  }
  function submitPin() {
    if (pinInput === String(shop.ownerPin)) {
      setPinPrompt(false);
      setRole('owner');
      setView('dashboard');
    } else {
      setPinError('Wrong PIN. Try again.');
      setPinInput('');
    }
  }

  function safeSetRole(r) {
    const ses = window.safiSession && window.safiSession();
    if (r === 'owner' && role !== 'owner' && (window.SAFI_STORE.get().settings || {}).lockEnabled && ses && ses.kind === 'management') { setRole('owner'); setView('dashboard'); return; }
    if (r === 'owner' && role !== 'owner') tryEnterOwner();
    else { setRole(r); setView('dashboard'); }
  }

  const money = (n) => fmtMoney(n, t.currency);
  const lang = t.lang;
  // Shop details live in the synced settings, so a change on one laptop shows on all.
  // Tweak values are only the fallback until the first save.
  const SS = (useStore().settings) || {};
  const pick = (k) => (SS[k] != null && SS[k] !== '' ? SS[k] : t[k]);
  const shop = {
    name: pick('shopName'), tagline: pick('shopTagline'),
    address: pick('shopAddress'), kra: pick('shopKRA'), web: pick('shopWeb'),
    mpesaTill: pick('shopMpesaTill'), bank: pick('shopBank'), footerMsg: pick('shopFooterMsg'),
    terms: pick('shopTerms'),
    ownerPin: pick('ownerPin'),
  };
  window.SAFI_OWNER_PIN = shop.ownerPin;
  window.__safiOwnerPin = String(shop.ownerPin || '');

  const screen = (() => {
    const props = { setView, setActiveOrderId, lang, money, density: t.density, orderId: activeOrderId, shop, setShop: setTweak };
    if (role === 'frontdesk') {
      switch (view) {
        case 'dashboard':    return <FrontDeskDashboard {...props}/>;
        case 'new-order':    return <NewOrder {...props}/>;
        case 'orders':       return <OrdersQueue {...props} role="frontdesk"/>;
        case 'order-detail': return <OrderDetail {...props} role="frontdesk"/>;
        case 'receipt':      return <Receipt {...props}/>;
        case 'customers':    return <CustomersScreen {...props} role="frontdesk"/>;
        case 'payments':     return <PaymentsScreen {...props} role="frontdesk"/>;
        case 'packages':     return <PackagesScreen {...props} role="frontdesk"/>;
        case 'issues':       return <IssuesScreen {...props}/>;
        case 'expenses':     return <ExpensesScreen {...props} role="frontdesk"/>;
        case 'dispatch':     return <DispatchScreen {...props}/>;
        case 'rider-cards':        return <RiderCardsScreen {...props}/>;
        case 'job-card':           return <JobCardSheet {...props}/>;
        case 'messages':     return <MessagesScreen {...props} role="frontdesk"/>;
        case 'machines':     return <MachinesScreen {...props}/>;
        default:             return <FrontDeskDashboard {...props}/>;
      }
    } else {
      switch (view) {
        case 'dashboard':  return <OwnerDashboard {...props}/>;
        case 'reports':    return <ReportsScreen {...props}/>;
        case 'payments':   return <PaymentsScreen {...props} role="owner"/>;
        case 'customers':  return <CustomersScreen {...props} role="owner"/>;
        case 'pricing':    return <PricingScreen {...props}/>;
        case 'packages':   return <PackagesScreen {...props}/>;
        case 'inventory':  return <InventoryScreen {...props}/>;
        case 'staff':      return <StaffScreen {...props}/>;
        case 'payroll':    return <PayrollScreen {...props}/>;
        case 'issues':     return <IssuesScreen {...props}/>;
        case 'expenses':   return <ExpensesScreen {...props} role="owner"/>;
        case 'dispatch':   return <DispatchScreen {...props}/>;
        case 'messages':   return <MessagesScreen {...props} role="owner"/>;
        case 'machines':   return <MachinesScreen {...props}/>;
        case 'approvals':  return <ApprovalsScreen {...props}/>;
        case 'settings':   return <SettingsScreen {...props}/>;
        case 'data':       return <DataScreen {...props}/>;
        case 'cloud':      return <CloudScreen {...props}/>;
        case 'integrity':  return <IntegrityScreen {...props}/>;
        case 'rider-cards':        return <RiderCardsScreen {...props}/>;
        case 'job-card':           return <JobCardSheet {...props}/>;
        case 'order-detail': return <OrderDetail {...props} role="owner"/>;
        case 'orders':     return <OrdersQueue {...props} role="owner"/>;
        default:           return <OwnerDashboard {...props}/>;
      }
    }
  })();

  return (
    <div className="safi-app" data-screen-label={`${role}/${view}`}>
      <Sidebar role={role} setRole={safeSetRole} view={view} setView={(v) => { window.__safiFromDeck = false; setView(v); }} lang={lang} shop={shop} direction={t.direction} setDirection={(d) => setTweak('direction', d)}/>
      <LockScreen onUnlock={(acc) => { if (acc.kind === 'management') { setRole('owner'); setView('dashboard'); } else { if (acc.staffId) window.SAFI_STORE.setCurrentStaff(acc.staffId); setRole('frontdesk'); setView('dashboard'); } }}/>
      <main className="safi-main"><SafetyBar/><UpdateBar/>{window.DispatchReminders && <window.DispatchReminders setView={setView}/>}{view !== 'dashboard' && !['order-detail', 'receipt', 'jobcard'].includes(view) && (
        <button className="safi-backbar" onClick={() => { const deck = window.__safiFromDeck; window.__safiFromDeck = false; window.__safiPreset = null; if (deck) { window.__safiScrollTo = 'reminders'; setView('dashboard'); return; } goBack(); try { const m = document.querySelector('.safi-main'); if (m) m.scrollTop = 0; } catch (e) {} }}><Icon name="arrow-l" size={16}/> Back</button>
      )}{screen}</main>
      <ToastHost/>
      <PinConfirmHost/>
      {role === 'frontdesk' && <DecisionNotice/>}
      <ApprovalChime role={role}/>
      {role === 'frontdesk' && window.safiCounter.is() && <ClosingCheck/>}

      <Modal open={pinPrompt} onClose={() => setPinPrompt(false)} title="Enter Owner PIN" width={360}
        footer={<>
          <Button kind="ghost" onClick={() => setPinPrompt(false)}>Cancel</Button>
          <Button kind="primary" icon="check" onClick={submitPin}>Unlock Owner</Button>
        </>}>
        <div className="safi-pin">
          <p className="safi-cell-sub">Owner area is locked. Enter the 6-digit PIN to access reports, pricing, data backup, and other owner controls.</p>
          <input className="safi-input safi-mono safi-pin__input" type="password" inputMode="numeric" maxLength={6} pattern="[0-9]*"
            value={pinInput} onChange={e => { setPinInput(e.target.value.replace(/\D/g, '').slice(0,6)); setPinError(''); }}
            onKeyDown={e => e.key === 'Enter' && submitPin()}
            placeholder="••••••" autoFocus/>
          {pinError && <p className="safi-pin__err">{pinError}</p>}
          <p className="safi-cell-sub" style={{ fontSize: 11 }}>You can change this PIN in <b>Tweaks → Security</b>.</p>
        </div>
      </Modal>

      <TweaksPanel>
        <TweakSection label="Your shop"/>
        <TweakText label="Shop name" value={t.shopName}
          onChange={(v) => setTweak('shopName', v)}/>
        <TweakText label="Tagline" value={t.shopTagline}
          onChange={(v) => setTweak('shopTagline', v)}/>
        <TweakText label="Address line" value={t.shopAddress}
          onChange={(v) => setTweak('shopAddress', v)}/>
        <TweakText label="KRA / P.O. Box" value={t.shopKRA}
          onChange={(v) => setTweak('shopKRA', v)}/>
        <TweakText label="Website" value={t.shopWeb}
          onChange={(v) => setTweak('shopWeb', v)}/>

        <TweakSection label="Security"/>
        <TweakText label="Owner PIN" value={shop.ownerPin}
          onChange={(v) => setTweak('ownerPin', v)}/>

        <TweakSection label="Direction"/>
        <TweakRadio label="Visual" value={t.direction} options={['navy', 'sky']}
          onChange={(v) => setTweak('direction', v)}/>
        <TweakSection label="Layout"/>
        <TweakRadio label="Density" value={t.density} options={['compact', 'regular', 'comfy']}
          onChange={(v) => setTweak('density', v)}/>
        <TweakSection label="Locale"/>
        <TweakRadio label="Language" value={t.lang} options={['en', 'sw']}
          onChange={(v) => setTweak('lang', v)}/>
        <TweakSelect label="Currency" value={t.currency}
          options={['KES 1,500', 'KSh 1,500', 'Ksh. 1,500/=']}
          onChange={(v) => setTweak('currency', v)}/>
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
