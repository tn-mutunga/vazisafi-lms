
// Local-time date helpers. Never use toISOString() for shop dates: it is UTC, so
// anything done 00:00-03:00 in Nairobi lands on the previous day.
// Kenyan numbers are stored as 9 digits "729 480 592"; the +254 lives in prefix.
window.SAFI_PHONE = (prefix, phone) => {
  let d = String(phone || '').replace(/\D/g, '');
  const pd = String(prefix || '+254').replace(/\D/g, '');
  if (pd && d.startsWith(pd) && d.length > 9) d = d.slice(pd.length);
  d = d.replace(/^0+/, '');
  if (pd === '254') { d = d.slice(-9); return d.length > 6 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : d.replace(/(\d{3})(?=\d)/g, '$1 '); }
  return d.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
};
// Order numbers carry a 2-letter laptop code internally (SF-2446-EG) so two tills can
// never clash. People only ever see SF-2446.
// First name for messages: "T Mutunga" → "T Mutunga" (single letter keeps the next word), "Mutunga T" → "Mutunga".
window.firstName = (name) => { const p = String(name || '').trim().split(/\s+/).filter(Boolean); if (!p.length) return ''; return p.length > 1 && p[0].replace(/\./g, '').length === 1 ? p[0] + ' ' + p[1] : p[0]; };
// Short month name in caps from the computer's clock: 0 = this month, -1 = last month. SEPT kept as 4 letters.
window.monthTag = (off = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + off); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sept','Oct','Nov','Dec'][d.getMonth()]; };
window.orderNo = (id) => String(id || '').replace(/-[A-Z]{2}(-RW\d*)$/, '$1').replace(/-(?!RW\d*$)[A-Z]{2}$/, '');
// One date style on every computer: dd-mm HH:MM (or dd-mm-yy). Input "YYYY-MM-DD[ HH:MM]".
window.dmy = (v, o = {}) => {
  const x = String(v || ''); if (x.length < 10 || x[4] !== '-') return x;
  const d = x.slice(8, 10) + '-' + x.slice(5, 7) + (o.year ? '-' + x.slice(2, 4) : '');
  return o.time === false || x.length < 16 ? d : d + ' ' + x.slice(11, 16);
};
window.dmyT = (d) => window.dmy(SAFI_TIME.stamp(new Date(d)), { year: true });
// Management can exclude test periods (e.g. October practice) from the running totals.
window.safiTrim = (D) => {
  const ex = ((D && D.settings) || {}).excludedPeriods || [];
  if (!ex.length) return D;
  const out = (d) => { const v = String(d || '').slice(0, 10); return ex.some(p => v >= p.from && v <= p.to); };
  return { ...D, orders: (D.orders || []).filter(o => !out(o.in)), expenses: (D.expenses || []).filter(e => !out(e.date)), payments: (D.payments || []).filter(p => !out(p.date)) };
};
window.SAFI_TIME = (() => {
  const p = n => String(n).padStart(2, '0');
  const day = (d = new Date()) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  const stamp = (d = new Date()) => `${day(d)} ${p(d.getHours())}:${p(d.getMinutes())}`;
  const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return day(d); };
  return { day, stamp, daysAgo };
})();
// Vazi Safi — persistent local store
// Backed by localStorage (works offline, persists across sessions on this browser/laptop).
// On first run, seeded from window.SAFI_DATA (sample data).
// Use `SAFI_STORE.<action>(…)` from anywhere; React hook `useStore()` re-renders on changes.

window.SAFI_STORE = (() => {
  const KEY = 'vazi-safi-state-v1';
  const SAMPLE = window.SAFI_DATA;

  // Deep clone helper
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  const loaded = load();
  // v2.7.1: true when nothing was saved on this laptop (first run, or the data was lost).
  window.__safiSeeded = !loaded;
  let state = loaded || clone(SAMPLE);

  // Migration: make sure all expected top-level keys exist (in case of schema bumps)
  for (const k of ['services','customers','staff','orders','revenueTrend','revenueByService','revenueByMethod','payments','packages','discounts','inventory','issues','expenseCategories','expenses']) {
    if (!state[k]) state[k] = clone(SAMPLE[k]);
  }
  // New collections introduced after launch
  if (!state.messages)       state.messages = [];
  if (!state.dispatch)       state.dispatch = [];
  // Pickups/deliveries from before v2.0.1 have no date. Use the linked order's due
  // date, else the day it was scheduled.
  state.dispatch = state.dispatch.map(d => {
    if (d.slotDate) return d;
    const o = d.orderId && (state.orders || []).find(x => x.id === d.orderId);
    const guess = String((d.type === 'delivery' && o && o.due) || d.created || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(guess) ? { ...d, slotDate: guess, slotDateGuessed: true } : d;
  });
  if (!state.approvals)      state.approvals = [];
  if (!state.settings)       state.settings = { firstTimeBagFree: false, freeBagServiceId: 'laundry-bag' };
  // Integrity controls (added to close the unreceipted-order gap)
  if (!state.auditLog)       state.auditLog = [];
  if (!state.shifts)         state.shifts = [];
  if (!state.releases)       state.releases = [];
  if (!state.deliveryCards)  state.deliveryCards = [];
  if (state.settings.payTo === undefined)      state.settings.payTo = '';
  if (state.settings.payToName === undefined)  state.settings.payToName = '';
  if (state.settings.ownerPhone === undefined) state.settings.ownerPhone = '';
  // Tag numbers are optional (owner's call, v0.1.4). Turned off once for existing
  // installs; the owner can switch it back on in Settings and it will stay on.
  if (!state.settings.tagOptionalV014) { state.settings.requireTag = false; state.settings.tagOptionalV014 = true; }
  if (state.settings.requireIntakeSms === undefined) state.settings.requireIntakeSms = true;
  // Loyalty points replace the every-Nth-order discount. Points count from the day this
  // version first ran, so past orders do not all turn into points at once.
  if (state.settings.pointsOn === undefined) { state.settings.pointsOn = true; state.settings.pointsStart = SAFI_TIME.day(); }
  if (state.settings.varianceLimit === undefined)    state.settings.varianceLimit = 100;
  if (!state.smsTemplates || !state.smsTemplates.intake) {
    state.smsTemplates = { ...(state.smsTemplates || {}),
      intake: 'Vazi Safi: order {id} received, {items} item(s), total {total}. Tag {tag}. Pay ONLY to {payto}. Queries {owner}.' };
  }
  if (!state.smsTemplates)   state.smsTemplates = {
    ready:     'Hi {name}, your order {id} is READY for collection/delivery at Vazi Safi. Balance: {balance}. Asante!',
    washing:   'Hi {name}, your order {id} is being washed. We will text you when ready.',
    ironing:   'Hi {name}, your order {id} is being ironed and will be ready soon.',
    collected: 'Hi {name}, your order {id} has been collected. Asante, karibu tena!',
    delivery:  'Hi {name}, our rider {rider} is on the way with your order {id}. Please be available.',
  };
  // Every stage has a default message (added later: drying, dry cleaning).
  state.smsTemplates = {
    washing:   'Hi {name}, your order {id} is being washed. We will text you when ready.',
    ready:     'Hi {name}, your order {id} is READY for collection/delivery at Vazi Safi. Balance: {balance}. Asante!',
    collected: 'Hi {name}, your order {id} has been collected. Asante, karibu tena!',
    delivery:  'Hi {name}, our rider {rider} is on the way with your order {id}. Please be available.',
    drying: 'Hi {name}, your order {id} is drying and will be ready soon.',
    ironing: 'Hi {name}, your order {id} is being ironed and will be ready soon.',
    drycleaning: 'Hi {name}, your order {id} is now being dry cleaned. We will text you when it is ready.',
    ...Object.fromEntries(Object.entries(state.smsTemplates || {}).filter(([, v]) => String(v || '').trim())),
  };
  // Tracking link goes on the order-received SMS (once; the owner can move or remove it).
  // It only appears when a tracking page address is set in Settings.
  if (!state.settings.trackTplV1) {
    state.settings.trackTplV1 = true;
    if (state.smsTemplates.intake && !state.smsTemplates.intake.includes('{track}')) state.smsTemplates.intake = state.smsTemplates.intake.trim() + ' Track: {track}';
  }
  // Backfill category on services from older saves
  for (const s of state.services) {
    if (!s.category) {
      const fromSample = SAMPLE.services.find(x => x.id === s.id);
      s.category = fromSample?.category || 'other';
    }
  }
  // Repair duplicate customer ids from earlier bulk imports.
  {
    const seen = new Set(); let fixed = 0;
    state.customers = (state.customers || []).map(c => {
      if (!seen.has(c.id)) { seen.add(c.id); return c; }
      fixed++;
      const id = 'c-' + Date.now().toString(36) + fixed.toString(36) + Math.random().toString(36).slice(2, 6);
      seen.add(id); return { ...c, id };
    });
    if (fixed) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} console.info('[safi] repaired', fixed, 'duplicate customer ids'); }
  }
  // One-time: curtains are charged by weight.
  if (!state.settings) state.settings = {};
  if (!state.settings.curtainKgV1) {
    state.services = state.services.map(x => x.id === 'curtain' ? { ...x, unit: 'kg' } : x);
    state.settings = { ...state.settings, curtainKgV1: true };
  }
  // Backfill new services (hanger, laundry-bag) if missing from older saves
  for (const sampleSvc of SAMPLE.services) {
    if (!state.services.find(s => s.id === sampleSvc.id)) {
      state.services.push(clone(sampleSvc));
    }
  }
  // Backfill subtypes on existing services
  let migrated = false;
  for (const s of state.services) {
    const sample = SAMPLE.services.find(x => x.id === s.id);
    if (sample?.subtypes && !s.subtypes) { s.subtypes = clone(sample.subtypes); migrated = true; }
    // Convert old string-based subtypes to {name, price?} objects
    if (s.subtypes && s.subtypes.length && typeof s.subtypes[0] === 'string') {
      s.subtypes = s.subtypes.map(name => ({ name }));
      migrated = true;
    }
  }
  // Backfill customer phone prefix
  for (const c of state.customers) {
    if (!c.prefix) {
      // Detect prefix from existing phone if it begins with +
      const m = (c.phone || '').match(/^(\+\d{1,4})\s?(.*)$/);
      if (m) { c.prefix = m[1]; c.phone = m[2].trim(); }
      else c.prefix = '+254';
    }
  }

  // Daily client queue number. Authoritative one-time renumber: an earlier build wrote
  // these from array order rather than time, so fill-only would leave the bad values in
  // place forever. Recompute every order from the time-sorted list, once.
  if (!state.queueNoFixed) {
    const byDay = {};
    // state.orders is newest-first by id, not chronological, so sort on the timestamp
    const asc = [...state.orders].sort((a, b) => String(a.in || '').localeCompare(String(b.in || '')));
    for (const o of asc) {
      const day = String(o.in || '').slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
      o.queueNo = byDay[day];
    }
    // Serials already printed from a wrong number are rewritten to match
    state.deliveryCards = (state.deliveryCards || []).map(c => {
      const o = state.orders.find(x => x.id === c.order);
      return o ? { ...c, queueNo: o.queueNo, serial: `${o.id}-${String(o.queueNo).padStart(2, '0')}` } : c;
    });
    state.queueNoFixed = true;
    migrated = true;
  }
  const listeners = new Set();
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state)); window.__safiStorageFull = 0;
      // Mark this laptop as one with real data (once a session, and never while it is
      // showing sample data after a loss, so the warning stays until the data is back).
      if (!window.__safiSavedMarked && !window.__safiSeeded && window.lms && window.lms.savedFlag) { window.__safiSavedMarked = true; window.lms.savedFlag(true).catch(() => {}); }
    }
    catch (e) {
      // Was silent before: the laptop kept working from memory and anything new was lost
      // on restart. Now it says so, loudly, every 5 minutes until fixed.
      console.warn('Safi: storage full', e);
      const now = Date.now();
      if (!window.__safiStorageFull || now - (window.__safiStorageWarned || 0) > 5 * 60e3) {
        window.__safiStorageWarned = now;
        try { typeof toast === 'function' && toast('This laptop could not save the last change (storage full). Do NOT close the app — tell Management now.', 'error', 20000); } catch (e2) {}
      }
      window.__safiStorageFull = now;
    }
    listeners.forEach(fn => fn(state));
  }
  // v2.6.4: an order's "paid" can never be less than the payments recorded against it.
  // Two laptops each send the whole order row; one that had not yet received a payment
  // (offline, or mid-sync after an update) could send paid = 0 over it, and collected
  // orders showed as due again. The payment lines are the record, so "paid" is lifted back
  // to their total on load and after every download. Refunded orders are left alone.
  function healPaid(st) {
    const sum = {};
    for (const p of st.payments || []) if (p && p.order) sum[p.order] = (sum[p.order] || 0) + (Number(p.amount) || 0);
    let n = 0;
    for (const o of st.orders || []) {
      if (!o || o.refunded) continue;
      const led = Math.round(sum[o.id] || 0);
      if (led > (Number(o.paid) || 0)) { o.paid = led; n++; }
    }
    return n;
  }
  window.SAFI_HEAL_PAID = healPaid;
  if (healPaid(state)) migrated = true;
  // One-time fix (v2.1.4): the shop PC's clock ran a day ahead on 2–3 Oct 2026.
  // SF-2416 (Alvin) and SF-2417 (Diana) were taken on 3 Oct; every earlier
  // order dated 3 or 4 Oct was really taken on 2 Oct.
  if (!state.fixOct2026Dates) {
    const num = (id) => parseInt(String(id).replace(/\D/g, ''), 10) || 0;
    const shift = (s, to) => to + String(s).slice(10);
    for (const o of state.orders || []) {
      const d = String(o.in || '').slice(0, 10);
      const n = num(o.id);
      let to = null;
      if (n >= 2416 && n <= 2417 && d === '2026-10-04') to = '2026-10-03';
      else if (n > 0 && n < 2416 && (d === '2026-10-03' || d === '2026-10-04')) to = '2026-10-02';
      if (!to) continue;
      o.in = shift(o.in, to);
      if (o.due && /^2026-10-0[34]/.test(o.due) && n < 2416) o.due = shift(o.due, '2026-10-03');
      for (const p of state.payments || []) if (p.order === o.id && /^2026-10-0[34]/.test(p.date || '')) p.date = shift(p.date, to);
    }
    state.fixOct2026Dates = true;
    migrated = true;
  }
  // v2.2.2: one phone format for every customer.
  for (const cu of state.customers || []) {
    const fixed = SAFI_PHONE(cu.prefix || '+254', cu.phone);
    if (cu.phone && fixed !== cu.phone) { cu.phone = fixed; migrated = true; }
    if (!cu.prefix) { cu.prefix = '+254'; migrated = true; }
  }
  // v2.2.5: tidy duplicate expense categories (merge expenses into the one kept).
  (() => {
    const BIKE = 'Bike charging, refuelling & wash';
    state.expenseCategories = state.expenseCategories || [];
    const cats = () => state.expenseCategories;
    const norm = (x) => String(x || '').toLowerCase().replace(/\band\b/g, '&').replace(/\s+/g, ' ').trim();
    const find = (n) => cats().filter(c => norm(c.name) === norm(n));
    const merge = (from, into) => {
      if (!from || !into || from.id === into.id) return;
      for (const ex of state.expenses || []) if (ex.category === from.id) ex.category = into.id;
      state.expenseCategories = cats().filter(c => c.id !== from.id);
      migrated = true;
    };
    const dedupe = (n, seedId) => { const l = find(n); if (l.length > 1) { const keep = l.find(c => c.id === seedId) || l[0]; l.filter(c => c !== keep).forEach(c => merge(c, keep)); } };
    merge(find('Detergent & chemicals')[0], find('Detergent & supplies')[0]);
    merge(find('Electricity & water')[0], find('Water & electricity')[0]);
    merge(find('Wages')[0], find('Salaries & wages')[0]);
    merge(find('Equipment & repairs')[0], find('Repairs & maintenance')[0]);
    dedupe('Transport & delivery', 'ec7');
    dedupe('Rent', 'ec5');
    // Bike category: the extra "Other" becomes it (or an earlier "Bike wash" is renamed).
    if (!find(BIKE).length) {
      const old = find('Bike wash')[0];
      const oth = find('Other');
      const pick = old || (oth.length > 1 ? (oth.find(c => c.id !== 'ec9') || oth[0]) : null);
      if (pick) pick.name = BIKE; else state.expenseCategories.push({ id: 'ec-bike', name: BIKE, icon: 'rider', color: 'violet' });
      migrated = true;
    }
    if (!find('Packaging & bags').length) { state.expenseCategories.push({ id: 'ec-pack', name: 'Packaging & bags', icon: 'bag', color: 'amber' }); migrated = true; }
    if (!find('Labour fees').length) { state.expenseCategories.push({ id: 'ec-labour', name: 'Labour fees', icon: 'staff', color: 'green' }); migrated = true; }
    if (!find('Licenses & permits').length) { state.expenseCategories.push({ id: 'ec-licence', name: 'Licenses & permits', icon: 'tag', color: 'gray' }); migrated = true; }
    if (!find('Airtime & internet').length) { state.expenseCategories.push({ id: 'ec-airtime', name: 'Airtime & internet', icon: 'phone', color: 'blue' }); migrated = true; }
    // One-time re-filing of expenses logged under Other / Transport before these existed.
    if (!localStorage.getItem('safi_exp_refile_v1')) {
      const id = (n) => (find(n)[0] || {}).id;
      const from = new Set([id('Other'), id('Transport & delivery')].filter(Boolean));
      const rules = [[/bike wash|ev bike|bike wallet|charg|fuel|petrol|refuel/i, BIKE], [/airtime|bundles|internet|wifi/i, 'Airtime & internet'],
        [/overtime|salary|wage/i, 'Salaries & wages'], [/extension|tape|repair/i, 'Repairs & maintenance']];
      for (const ex of state.expenses || []) {
        if (!from.has(ex.category)) continue;
        const r = rules.find(([re]) => re.test(ex.label || ''));
        if (r && id(r[1]) && !(r[1] === BIKE && /repair/i.test(ex.label || ''))) { ex.category = id(r[1]); migrated = true; }
      }
      localStorage.setItem('safi_exp_refile_v1', '1');
    }
  })();
  // v2.2.7: per-piece washing is priced by Management (default 200) and absorbs the
  // "Trench coats, jackets & shukas" items; that service is retired and old orders follow.
  (() => {
    const wp = (state.services || []).find(x => x.id === 'wash-piece');
    if (!wp) return;
    if (wp.tellerPrice) { delete wp.tellerPrice; migrated = true; }
    if (wp.name !== 'Wash & Fold (per pc)') { wp.name = 'Wash & Fold (per pc)'; migrated = true; }
    if (wp.tileName !== 'Per piece') { wp.tileName = 'Per piece'; migrated = true; }
    if (wp.icon !== 'washpiece') { wp.icon = 'washpiece'; migrated = true; }
    if (!wp.tiers || !wp.tiers.normal) { wp.tiers = { student: 200, normal: 200, corporate: 200 }; migrated = true; }
    wp.subtypes = (wp.subtypes || []).map(st => (typeof st === 'string' ? { name: st } : st));
    for (const st of wp.subtypes) if (st.price == null || st.price === '') { st.price = 200; migrated = true; }
    const coats = (state.services || []).find(x => x.id === 'coats');
    if (coats) {
      for (const st of (coats.subtypes || []).map(x => (typeof x === 'string' ? { name: x } : x))) {
        if (!wp.subtypes.some(w => w.name.toLowerCase() === String(st.name).toLowerCase())) wp.subtypes.push({ name: st.name, price: st.price != null && st.price !== '' ? Number(st.price) : ((coats.tiers || {}).normal || 200) });
      }
      // Keep "Other" last.
      wp.subtypes.sort((a, b) => (a.name === 'Other') - (b.name === 'Other'));
      state.services = state.services.filter(x => x.id !== 'coats');
      migrated = true;
    }
    for (const o of state.orders || []) for (const it of o.items || []) if (it.svc === 'coats') { it.svc = 'wash-piece'; migrated = true; }
  })();
  // General purchases: Management-only, always a Special expense.
  if (!(state.expenseCategories || []).some(c => c.id === 'ec-gp')) {
    state.expenseCategories = [...(state.expenseCategories || []), { id: 'ec-gp', name: 'General purchases', icon: 'bag', color: 'violet', mgmtOnly: true }];
    migrated = true;
  }
  // v2.4.6: the three discount codes, real counts from 0, each switched on/off by Management.
  if (!(state.settings || {}).discountsV2) {
    state.discounts = [
      { id: 'd2', name: 'Bulk over 30 kg', code: 'BULK30', value: 10, type: 'pct', expires: 'always', uses: 0, active: false },
      { id: 'd3', name: 'Loyalty 10th order', code: 'LOYAL10', value: 500, type: 'flat', expires: 'always', uses: 0, active: false },
    ];
    state.settings = { ...(state.settings || {}), discountsV2: true };
    migrated = true;
  }
  // v2.6.4: the KARIBU15 code is gone. Karibu15 is now only the QR sign-up offer (laundry
  // only, once, 14 days), applied by itself; the manual code could be picked for anyone.
  if ((state.discounts || []).some(d => String(d.code).toUpperCase() === 'KARIBU15')) {
    state.discounts = state.discounts.filter(d => String(d.code).toUpperCase() !== 'KARIBU15');
    migrated = true;
  }
  // v2.5.2: Ready SMS mentions delivery too (only if the shop never edited the text).
  if (state.smsTemplates && state.smsTemplates.ready === "Hi {name}, your order {id} is READY for collection at Vazi Safi. Balance: {balance}. Asante!") { state.smsTemplates.ready = "Hi {name}, your order {id} is READY for collection/delivery at Vazi Safi. Balance: {balance}. Asante!"; migrated = true; }
  // v2.5.4: remove the sample issues that shipped with the demo data.
  { const SAMPLE_ISSUES = new Set(['is1', 'is2', 'is3', 'is4', 'is5']); const before = (state.issues || []).length; state.issues = (state.issues || []).filter(i => !SAMPLE_ISSUES.has(i.id)); if (state.issues.length !== before) migrated = true; }
  // Persist any migration changes immediately
  if (migrated) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  // ID helpers
  // Order numbers must be unique across laptops. Each laptop numbers on its own, so two
  // tills could both make SF-2428 before syncing and one would overwrite the other in the
  // cloud. A short per-laptop code (e.g. SF-2428-K) keeps them apart.
  const DEVICE_KEY = 'safi_device_code_v1';
  const deviceCode = (() => {
    let c = localStorage.getItem(DEVICE_KEY);
    if (!c) { const L = 'ABCDEFGHJKMNPQRSTUVWXYZ'; c = L[Math.floor(Math.random() * L.length)] + L[Math.floor(Math.random() * L.length)]; localStorage.setItem(DEVICE_KEY, c); }
    return c;
  })();
  const nextOrderId = () => {
    const max = state.orders.reduce((m, o) => {
      const n = parseInt(String(o.id).replace(/^\D*(\d+).*$/, '$1'), 10) || 0;
      return n > m ? n : m;
    }, 2400);
    let id = `SF-${max + 1}-${deviceCode}`;
    while (state.orders.some(o => o.id === id)) id = `SF-${parseInt(id.slice(3), 10) + 1}-${deviceCode}`;
    return id;
  };
  // Counter + random so ids made in the same millisecond (bulk imports) never collide.
  let idSeq = 0;
  // 10 characters from an alphabet with no look-alikes (0/O, 1/I/L): hard to guess, easy to read.
  const newTrackCode = () => {
    const A = '23456789abcdefghjkmnpqrstuvwxyz';
    const r = new Uint8Array(10);
    try { crypto.getRandomValues(r); } catch (e) { for (let i = 0; i < 10; i++) r[i] = Math.floor(Math.random() * 256); }
    return Array.from(r, b => A[b % A.length]).join('');
  };
  const nextId = (prefix) => `${prefix}-${Date.now().toString(36)}${(idSeq++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 6)}`;

  // Client number: position in today's queue. Resets each morning, so "client 7" means
  // the seventh customer served today — what staff and customers actually say out loud.
  const nextQueueNo = () => {
    const today = SAFI_TIME.day();
    return state.orders.filter(o => String(o.in || '').startsWith(today)).length + 1;
  };

  // The teller on duty is a synced setting; never read the old per-laptop copy directly.
  // Directors / managers are never the attendant on duty.
  const isMgmtRole = (st) => !!st && /director|manager|owner/i.test(st.role || '');
  const staffNameOf = (id) => ((state.staff || []).find(x => x.id === id) || {}).name || '';
  const CREDIT_FROM = '2026-11-01';
  const ledgerOf = (orderId) => Math.round((state.payments || []).reduce((a, p) => a + (p.order === orderId ? Number(p.amount) || 0 : 0), 0));
  const customerBills = (cid) => (state.orders || []).filter(o => cid && o.customer === cid && !o.rewashOf && !o.refunded
    && (Number(o.total) || 0) > 0 && String(o.in || '') >= CREDIT_FROM).sort((a, b) => String(a.in).localeCompare(String(b.in)));
  const curStaff = () => {
    // The synced setting wins, including '' (nobody on duty, e.g. after the 06:00 reset).
    const id = (state.settings && 'currentStaffId' in state.settings) ? (state.settings.currentStaffId || '') : (state.currentStaffId || '');
    const st = (state.staff || []).find(x => x.id === id);
    return st && !isMgmtRole(st) ? id : '';
  };

  const STAGES = ['intake', 'washing', 'drying', 'ironing', 'ready', 'collected'];
  const DC_STAGES = ['intake', 'drycleaning', 'ready', 'collected'];
  const IRON_STAGES = ['intake', 'ironing', 'ready', 'collected'];
  // Orders holding only dry cleaning (bags/hangers ignored) skip washing/drying/ironing.
  const stagesFor = (o) => {
    const real = (o && o.items || []).filter(it => { const sv = (state.services || []).find(x => x.id === it.svc); return !sv || sv.category !== 'supplies'; });
    const dcOnly = real.length > 0 && real.every(it => ((state.services || []).find(x => x.id === it.svc) || {}).category === 'drycleaning');
    if (dcOnly || (o && o.status === 'drycleaning')) return DC_STAGES;
    const ironOnly = real.length > 0 && real.every(it => it.svc === 'ironing');
    return ironOnly ? IRON_STAGES : STAGES;
  };

  const stamp = (d) => SAFI_TIME.stamp(d || new Date());

  // Append-only trail. Every write that could hide money leaves a line here. Nothing in
  // the front-desk UI reads it, so it costs staff nothing to be honest and nothing to
  // forget it exists.
  function stageMark(id, stage) { audit('order.stage', id, stage, { stage }); }
  function audit(action, target, detail, meta) {
    state.auditLog = [{
      id: nextId('au'), at: new Date().toISOString(),
      staff: curStaff(), action,
      target: target || '', detail: detail || '', meta: meta || null,
    }, ...state.auditLog].slice(0, 5000);
  }

  return {
    audit(action, target, detail, meta) { audit(action, target, detail, meta); save(); },
    // Print counts come from the (synced) audit log, so every laptop sees the same number.
    printCount(kind, orderId) { return (state.auditLog || []).filter(a => a.action === 'print.' + kind && a.target === orderId).length; },
    // Receipt and delivery note print once. Management can silently allow one more for a
    // given order (each grant = one extra print). Job card: ten prints.
    printsAllowed(kind, orderId) {
      const g = (((state.settings || {}).printGrants || {})[kind] || {})[orderId] || 0;
      if (kind === 'jobcard') return 10 + g;
      const legacy = kind === 'receipt' ? (((state.settings || {}).reprintGrants || {})[orderId] || 0) : 0;
      return 1 + g + legacy;
    },
    grantPrint(kind, orderId, n = 1) {
      n = Math.max(1, Math.min(20, Math.round(Number(n) || 1)));
      const all = { ...((state.settings || {}).printGrants || {}) };
      const k = { ...(all[kind] || {}) }; k[orderId] = (k[orderId] || 0) + n; all[kind] = k;
      state.settings = { ...(state.settings || {}), printGrants: all };
      audit('print.grant', orderId, kind + ' reprint allowed ×' + n);
      save();
    },
    receiptPrintsAllowed(orderId) { return this.printsAllowed('receipt', orderId); },
    getAudit(filter) {
      let rows = state.auditLog || [];
      if (filter?.staff)  rows = rows.filter(r => r.staff === filter.staff);
      if (filter?.action) rows = rows.filter(r => r.action === filter.action);
      if (filter?.since)  rows = rows.filter(r => r.at >= filter.since);
      return rows;
    },

    // ── Shifts ──────────────────────────────────────────
    // Cash is only auditable if someone counted it at a known moment. A shift is that
    // moment: who was on the counter, from when, and what they declared at the end.
    getOpenShift() { return (state.shifts || []).find(s => !s.closedAt) || null; },
    openShift({ staffId, openingFloat }) {
      if (this.getOpenShift()) return null;
      const sh = {
        id: nextId('sh'), staff: staffId || curStaff(),
        openedAt: new Date().toISOString(), openedAtLabel: stamp(),
        openingFloat: Math.round(openingFloat || 0),
        closedAt: '', declaredCash: 0, expectedCash: 0, variance: 0, note: '',
      };
      state.shifts = [sh, ...state.shifts];
      audit('shift.open', sh.id, `Float ${sh.openingFloat}`);
      save();
      return sh;
    },
    // Expected cash = float + cash taken in during the shift − cash expenses paid out.
    shiftExpected(sh) {
      if (!sh) return 0;
      const from = new Date(sh.openedAt).getTime() - 60e3, to = sh.closedAt ? new Date(sh.closedAt).getTime() + 60e3 : Date.now() + 60e3;
      // Payment/expense dates are shop-local "YYYY-MM-DD HH:MM"; parse as local, compare as instants.
      const inWin = (local) => { const t = new Date(String(local || '').replace(' ', 'T')).getTime(); return t >= from && t <= to; };
      const toIso = (d) => d;
      const cashIn = (state.payments || [])
        .filter(p => p.method === 'cash' && inWin(toIso(p.date)))
        .reduce((n, p) => n + (p.amount || 0), 0);
      const cashOut = (state.expenses || [])
        .filter(e => e.method === 'cash' && inWin(toIso(e.date)))
        .reduce((n, e) => n + (e.amount || 0), 0);
      return (sh.openingFloat || 0) + cashIn - cashOut;
    },
    closeShift({ declaredCash, note }) {
      const sh = this.getOpenShift();
      if (!sh) return null;
      const expected = this.shiftExpected(sh);
      const declared = Math.round(declaredCash || 0);
      const closed = {
        ...sh, closedAt: new Date().toISOString(), closedAtLabel: stamp(),
        declaredCash: declared, expectedCash: expected,
        variance: declared - expected, note: note || '',
      };
      state.shifts = state.shifts.map(s => s.id === sh.id ? closed : s);
      audit('shift.close', sh.id, `Declared ${declared}, expected ${expected}, variance ${closed.variance}`);
      save();
      return closed;
    },

    // ── Garment tags ──────────────────────────────────────
    // A physical numbered tag book is a controlled resource: every number printed must
    // end up against an order or be declared void. Skipped numbers are the audit.
    voidTag(tag, reason) {
      state.voidTags = [...(state.voidTags || []), {
        tag: String(tag), reason: reason || '', at: new Date().toISOString(),
        staff: curStaff(),
      }];
      audit('tag.void', String(tag), reason || '');
      save();
    },

    // ── Rider delivery notes ─────────────────────────────────────────────
    // A controlled document. Every note carries a serial — the order number and the
    // client's queue number for that day — goes out with the rider, and has to come back
    // before that rider is paid.
    cardSerial(order) {
      const q = order.queueNo ? String(order.queueNo).padStart(2, '0') : '00';
      return `${order.id}-${q}`;
    },
    nextCardSerial() {
      const today = SAFI_TIME.day();
      const n = state.orders.filter(o => String(o.in || '').startsWith(today)).length + 1;
      return `${nextOrderId()}-${String(n).padStart(2, '0')}`;
    },
    issueDeliveryCard(orderId, dispatchId) {
      const order = state.orders.find(o => o.id === orderId);
      if (!order) return null;
      const existing = (state.deliveryCards || []).find(c => c.order === orderId);
      if (existing) return existing;
      const d = dispatchId
        ? (state.dispatch || []).find(x => x.id === dispatchId)
        : (state.dispatch || []).find(x => x.orderId === orderId && x.type === 'delivery');
      const due = Math.max(0, (order.total || 0) - (order.paid || 0));
      const card = {
        id: nextId('dc'), serial: this.cardSerial(order),
        dispatch: d?.id || '', order: orderId, customer: order.customer || '',
        rider: d?.rider || '', amountDue: due, tag: order.tag || '',
        queueNo: order.queueNo || null,
        issuedAt: new Date().toISOString(), issuedAtLabel: stamp(),
        issuedBy: curStaff(),
        returnedAt: '', returnedBy: '', receivedAmount: 0,
        receivedMethod: '', receivedTxn: '', note: '',
      };
      state.deliveryCards = [card, ...(state.deliveryCards || [])];
      audit('card.issue', card.serial, `Order ${orderId}, due ${due}`, { rider: card.rider });
      save();
      return card;
    },
    getCardForOrder(orderId) {
      return (state.deliveryCards || []).find(c => c.order === orderId) || null;
    },
    returnDeliveryCard(id, { receivedAmount, receivedMethod, receivedTxn, note }) {
      const card = (state.deliveryCards || []).find(c => c.id === id);
      if (!card) return null;
      const next = {
        ...card,
        returnedAt: new Date().toISOString(), returnedAtLabel: stamp(),
        returnedBy: curStaff(),
        receivedAmount: Math.round(receivedAmount || 0),
        receivedMethod: receivedMethod || '',
        receivedTxn: receivedTxn || '',
        note: note || '',
      };
      state.deliveryCards = state.deliveryCards.map(c => c.id === id ? next : c);
      audit('card.return', card.serial,
        `Received ${next.receivedAmount} of ${card.amountDue} due${next.receivedTxn ? ` (${next.receivedTxn})` : ''}`,
        { rider: card.rider, short: card.amountDue - next.receivedAmount });
      save();
      return next;
    },

    // ── Who took the order out (v2.6.7) ───────────────────
    // order.handover = { how: 'shop', by, at }                         collected at the counter
    //                | { how: 'rider', by: riderId, assignedBy, at,     sent with a rider
    //                    deliveredAt, markedBy }
    // Names are staff ids. "at" values are local stamps "2026-12-03 14:05".
    // late: the rider was only recorded after the delivery (when the balance was collected).
    sendWithRider(orderId, riderId, late) {
      const o = state.orders.find(x => x.id === orderId);
      if (!o || !riderId) return false;
      const prev = o.handover && o.handover.how === 'rider' && !o.handover.deliveredAt ? o.handover : null;
      const tries = (o.handover && o.handover.attempts) || null;
      const h = { how: 'rider', by: riderId, assignedBy: curStaff(), at: stamp(), ...(late ? { late: true } : {}), ...(tries ? { attempts: tries } : {}) };
      state.orders = state.orders.map(x => x.id === orderId ? { ...x, handover: h } : x);
      // The rider's delivery note follows the order (only while it is still out).
      state.deliveryCards = (state.deliveryCards || []).map(c => c.order === orderId && !c.returnedAt ? { ...c, rider: riderId } : c);
      audit('order.rider', orderId, `${prev ? 'Rider changed to' : 'Sent with'} ${staffNameOf(riderId)}, assigned by ${staffNameOf(h.assignedBy) || '—'}`, { rider: riderId, assignedBy: h.assignedBy });
      save();
      return true;
    },
    markDelivered(orderId) {
      const o = state.orders.find(x => x.id === orderId);
      if (!o || !o.handover || o.handover.how !== 'rider') return false;
      if ((o.total || 0) - (o.paid || 0) > 0) return false; // balance first
      const h = { ...o.handover, deliveredAt: stamp(), markedBy: curStaff() };
      state.orders = state.orders.map(x => x.id === orderId ? { ...x, handover: h } : x);
      audit('order.delivered', orderId, `Delivered by ${staffNameOf(h.by)}, marked by ${staffNameOf(h.markedBy) || '—'}`, { rider: h.by });
      save();
      this.setStatus(orderId, 'collected');
      return true;
    },
    // Delivery finished from Pickup & Delivery: keep the rider who was assigned there.
    deliveredFromDispatch(orderId, riderId) {
      const o = state.orders.find(x => x.id === orderId);
      if (!o) return false;
      const base = o.handover && o.handover.how === 'rider' ? o.handover : { how: 'rider', by: riderId || '', assignedBy: curStaff(), at: stamp(), via: 'dispatch', ...(o.handover && o.handover.attempts ? { attempts: o.handover.attempts } : {}) };
      const h = { ...base, by: base.by || riderId || '', deliveredAt: stamp(), markedBy: curStaff() };
      state.orders = state.orders.map(x => x.id === orderId ? { ...x, handover: h } : x);
      audit('order.delivered', orderId, `Delivered by ${staffNameOf(h.by) || '—'} (Pickup & Delivery)`, { rider: h.by });
      save();
      return true;
    },
    // Rider came back without delivering: keep the attempt (who, when, why); the order is
    // waiting for a hand-over again.
    failedDelivery(orderId, reason) {
      const o = state.orders.find(x => x.id === orderId);
      if (!o || !o.handover || o.handover.how !== 'rider' || o.handover.deliveredAt) return false;
      const h0 = o.handover;
      const attempts = [...(h0.attempts || []), { rider: h0.by, assignedBy: h0.assignedBy || '', outAt: h0.at, backAt: stamp(), reason: reason || '', by: curStaff() }];
      state.orders = state.orders.map(x => x.id === orderId ? { ...x, handover: { how: 'none', attempts } } : x);
      audit('order.notdelivered', orderId, `Not delivered by ${staffNameOf(h0.by)}: ${reason || '—'}`, { rider: h0.by });
      save();
      return true;
    },
    collectAtShop(orderId, byId) {
      const o = state.orders.find(x => x.id === orderId);
      if (!o) return false;
      if ((o.total || 0) - (o.paid || 0) > 0) return false;
      const tries = (o.handover && o.handover.attempts) || null;
      const h = { how: 'shop', by: byId || curStaff(), at: stamp(), ...(tries ? { attempts: tries } : {}) };
      state.orders = state.orders.map(x => x.id === orderId ? { ...x, handover: h } : x);
      audit('order.handover', orderId, `Collected at the shop, handed over by ${staffNameOf(h.by) || '—'}`, { by: h.by });
      save();
      this.setStatus(orderId, 'collected');
      return true;
    },
    onDutyId: () => curStaff(),

    // ── Credit on account (v2.6.7) ─────────────────────────
    // An account payment bigger than what is owed is kept on the newest order it paid
    // (that order's "paid" goes above its total). The extra is credit. When the customer
    // has an unpaid order, the credit moves to it: the payment line is split (same code,
    // same date), so cash received is never counted twice.
    creditOf(customerId) {
      return customerBills(customerId).reduce((a, o) => a + Math.max(0, ledgerOf(o.id) - (Number(o.total) || 0)), 0);
    },
    applyCredit(customerId) {
      const bills = customerBills(customerId);
      const over = bills.filter(o => ledgerOf(o.id) > (Number(o.total) || 0));
      const owe = bills.filter(o => ledgerOf(o.id) < (Number(o.total) || 0));
      if (!over.length || !owe.length) return 0;
      let moved = 0;
      for (const t of owe) {
        let need = (Number(t.total) || 0) - ledgerOf(t.id);
        for (const src of over) {
          if (need <= 0) break;
          let spare = ledgerOf(src.id) - (Number(src.total) || 0);
          const lines = state.payments.filter(p => p.order === src.id && p.method !== 'refund' && (Number(p.amount) || 0) > 0)
            .sort((a, b) => String(b.date).localeCompare(String(a.date)));
          for (const ln of lines) {
            if (need <= 0 || spare <= 0) break;
            const x = Math.min(need, spare, Number(ln.amount) || 0);
            if (x <= 0) continue;
            if (x === Number(ln.amount)) {
              state.payments = state.payments.map(p => p.id === ln.id ? { ...p, order: t.id } : p);
            } else {
              state.payments = state.payments.map(p => p.id === ln.id ? { ...p, amount: Number(p.amount) - x } : p);
              const np = { ...ln, id: nextId('p'), order: t.id, amount: x };
              delete np.stmtAmount;
              state.payments = [np, ...state.payments];
            }
            need -= x; spare -= x; moved += x;
            audit('payment.credit', t.id, `KES ${x} credit (${ln.txn || ln.method}) moved from ${src.id}`, { from: src.id, txn: ln.txn || '' });
          }
        }
      }
      if (!moved) return 0;
      const ids = new Set(bills.map(o => o.id));
      state.orders = state.orders.map(o => ids.has(o.id) && !o.refunded ? { ...o, paid: ledgerOf(o.id) } : o);
      save();
      return moved;
    },

    // ── Handover ───────────────────────────────────────────
    logRelease({ orderId, tag, releasedTo, balanceAtRelease }) {
      state.releases = [{
        id: nextId('rl'), at: new Date().toISOString(), atLabel: stamp(),
        order: orderId, tag: tag || '', releasedTo: releasedTo || '',
        staff: curStaff(),
        balanceAtRelease: Math.round(balanceAtRelease || 0),
      }, ...state.releases];
      audit('order.release', orderId, `To ${releasedTo || 'customer'}${balanceAtRelease > 0 ? `, balance ${balanceAtRelease} outstanding` : ''}`);
      save();
    },

    get: () => state,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },

    // ── Messages / SMS log ─────────────────────────────────
    logPrint(kind, orderId) { audit('print.' + kind, orderId || '', kind + ' printed'); save(); },
    logMessage({ to, name, body, orderId, stage, method, customerId, campaignId }) {
      const now = new Date();
      const fmt = SAFI_TIME.stamp(now);
      const msg = {
        id: nextId('msg'), date: fmt, to, name, body,
        orderId: orderId || '', stage: stage || '', customerId: customerId || '',
        method: method || 'sms', status: (state.settings || {}).smsLive ? 'queued' : 'logged',
        campaignId: campaignId || '', gatewayId: '', cost: null, error: '',
      };
      state.messages = [msg, ...state.messages];
      save();
      if (window.SAFI_SMS) window.SAFI_SMS.kick();
      return msg;
    },
    queuedMessages() { return (state.messages || []).filter(m => m.status === 'queued').slice().reverse(); },
    updateMessages(patches) {
      if (!patches.length) return;
      const by = Object.fromEntries(patches.map(p => [p.id, p]));
      state.messages = state.messages.map(m => by[m.id] ? { ...m, ...by[m.id] } : m);
      save();
    },
    retryMessages(ids) {
      const set = new Set(ids);
      state.messages = state.messages.map(m => set.has(m.id) ? { ...m, status: 'queued', error: '' } : m);
      save();
      if (window.SAFI_SMS) window.SAFI_SMS.kick();
    },
    setSmsTemplate(key, body) {
      const next = { ...state.smsTemplates };
      if (body === undefined || body === null) delete next[key];
      else next[key] = body;
      state.smsTemplates = next;
      save();
    },

    // ── Pickup & Delivery dispatch ─────────────────────────
    addDispatch({ orderId, customerId, type, address, area, rider, slotDate, slotStart, slotEnd, notes, contactName, contactPhone }) {
      const id = nextId('dx');
      const d = {
        id, orderId: orderId || '', customerId: customerId || '',
        contactName: contactName || '', contactPhone: contactPhone || '',
        type: type || 'delivery', // 'pickup' or 'delivery'
        address: address || '', area: area || '',
        rider: rider || '', slotDate: slotDate || '', slotStart: slotStart || '', slotEnd: slotEnd || '',
        notes: notes || '', status: 'scheduled',
        created: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
      state.dispatch = [d, ...state.dispatch];
      save();
      return d;
    },
    updateDispatch(id, patch) {
      if (patch.slotDate) patch = { ...patch, slotDateGuessed: false };
      { const was = state.dispatch.find(d => d.id === id);
        if (was && ('slotDate' in patch || 'slotStart' in patch || 'slotEnd' in patch)) {
          const fmt = (x) => `${x.slotDate || '—'} ${x.slotStart || ''}${x.slotEnd ? '–' + x.slotEnd : ''}`.trim();
          const nw = { ...was, ...patch };
          if (fmt(was) !== fmt(nw)) audit('dispatch.time', id, `${was.type === 'pickup' ? 'Pickup' : 'Delivery'}${was.orderId ? ' ' + was.orderId : ''}: ${fmt(was)} → ${fmt(nw)}`);
        } }
      state.dispatch = state.dispatch.map(d => d.id === id ? { ...d, ...patch } : d);
      save();
    },
    removeDispatch(id) {
      state.dispatch = state.dispatch.filter(d => d.id !== id);
      save();
    },

    // ── Active attendant ───────────────────────────────────
    // Saved in settings so it syncs: set Lydia at the shop and every laptop shows Lydia.
    setCurrentStaff(id) {
      { const st = (state.staff || []).find(x => x.id === id); if (st && /director|manager|owner/i.test(st.role || '')) return; }
      // Duty log: who became the attendant and when (synced), so each day shows its shifts.
      const prevLog = ((state.settings || {}).dutyLog) || [];
      const last = prevLog[prevLog.length - 1];
      const dutyLog = (last && last.id === id) ? prevLog : [...prevLog, { id, at: SAFI_TIME.stamp() }].slice(-600);
      state.currentStaffId = id; state.settings = { ...(state.settings || {}), currentStaffId: id, dutyLog }; save();
      // Send it to the cloud now, not at the next 5-minute sync.
      setTimeout(() => { try { window.SAFI_CLOUD && window.SAFI_CLOUD.syncNow && window.SAFI_CLOUD.syncNow().catch(() => {}); } catch (e) {} }, 300);
    },
    // Applied when another laptop changes the teller.
    applyRemoteStaff(id) {
      if (!id || (state.settings || {}).currentStaffId === id) return false;
      state.currentStaffId = id; state.settings = { ...(state.settings || {}), currentStaffId: id };
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
      listeners.forEach(fn => fn(state));
      return true;
    },
    getCurrentStaff() {
      const id = curStaff();
      return (state.staff || []).find(x => x.id === id) || { id: '', name: 'Staff sign in', role: 'tap to choose', shift: '' };
    },

    // ── Staff ──────────────────────────────────────────────
    addStaff(s)   { const id = nextId('s'); state.staff = [...state.staff, { id, active: true, ...s }]; save(); return id; },
    updateStaff(id, patch) { state.staff = state.staff.map(s => s.id === id ? { ...s, ...patch } : s); save(); },
    removeStaff(id) { state.staff = state.staff.filter(s => s.id !== id); save(); },
    // Owner deletes. Orders keep their own record; the customer link just goes empty.
    removeCustomers(ids) {
      const set = new Set(ids);
      const gone = state.customers.filter(c => set.has(c.id));
      if (!gone.length) return 0;
      state.customers = state.customers.filter(c => !set.has(c.id));
      audit('customer.delete', gone.length === 1 ? gone[0].id : gone.length + ' customers',
        gone.slice(0, 20).map(c => c.name + ' ' + (c.phone || '')).join(', ') + (gone.length > 20 ? ' …' : ''));
      save();
      return gone.length;
    },
    // Empty one section. Audit log is never cleared.
    // Clear only records dated within [from, to] (YYYY-MM-DD, inclusive). Reason goes to the audit log.
    clearSectionRange(key, from, to, reason) {
      const dateOf = { orders: r => r.in, payments: r => r.date, expenses: r => r.date, dispatch: r => r.slotDate || r.created, messages: r => r.date, issues: r => r.date, approvals: r => r.requestedAt, shifts: r => r.openedAt, customers: r => r.joined, inventory: r => r.date, packages: r => r.created };
      const get = dateOf[key] || (r => r.date);
      const inR = (r) => { const d = String(get(r) || '').slice(0, 10); return d && d >= from && d <= to; };
      const gone = (state[key] || []).filter(inR);
      const ids = new Set(gone.map(r => r.id));
      state[key] = (state[key] || []).filter(r => !inR(r));
      if (key === 'orders') {
        state.payments = (state.payments || []).filter(p => !ids.has(p.order));
        state.releases = (state.releases || []).filter(r => !ids.has(r.orderId || r.order));
        state.deliveryCards = (state.deliveryCards || []).filter(r => !ids.has(r.orderId || r.order));
        const per = {}; for (const o of state.orders) if (o.customer) { per[o.customer] = per[o.customer] || { n: 0, s: 0 }; per[o.customer].n++; per[o.customer].s += o.total || 0; }
        state.customers = state.customers.map(c => ({ ...c, orders: (per[c.id] || {}).n || 0, spend: (per[c.id] || {}).s || 0 }));
      }
      if (key === 'dispatch') state.deliveryCards = (state.deliveryCards || []).filter(r => !ids.has(r.dispatchId));
      audit('data.clear', key, `${gone.length} row(s) cleared ${from} to ${to} · reason: ${reason || '—'}`);
      save();
      return gone.length;
    },
    clearSection(key) {
      const linked = { orders: ['orders', 'payments', 'releases', 'deliveryCards'], dispatch: ['dispatch', 'deliveryCards'] };
      const keys = linked[key] || [key];
      const n = (state[key] || []).length;
      for (const k of keys) if (Array.isArray(state[k])) state[k] = [];
      if (key === 'orders') state.customers = state.customers.map(c => ({ ...c, orders: 0, spend: 0 }));
      audit('data.clear', key, `${n} row(s) cleared` + (keys.length > 1 ? ` (with ${keys.slice(1).join(', ')})` : ''));
      save();
      return n;
    },

    // ── Orders ─────────────────────────────────────────────
    createOrder({ customerId, items, total, discount, discountPct, paid, method, txn, notes, due, rewashOf, tag, forceId, rewashNote, pointsRedeemed }) {
      const id = forceId || nextOrderId();
      const now = new Date();
      const fmt = (d) => SAFI_TIME.stamp(d);

      // Pre-existing customer counts (used to detect first-timer)
      const cust = customerId ? state.customers.find(c => c.id === customerId) : null;
      const isFirstTime = cust && cust.orders === 0;
      const finalItems = items.map(it => ({ svc: it.svc, subtype: it.subtype || '', qty: it.qty, price: it.price, free: it.free || false, note: it.note || '' }));

      // Auto-add free items based on order content
      if (!rewashOf) {
        // Rule 1: first-time customer gets a free LAUNDRY BAG (only if order has laundry items, gated by setting)
        const hasLaundry = finalItems.some(it => {
          const svc = state.services.find(s => s.id === it.svc);
          return svc?.category === 'laundry';
        });
        // v2.7.6: a QR campaign with "Free laundry bag" ticked (Karibu15 by default) gives the bag on
        // the client's first order, whatever is on it, even if the shop-wide setting is off.
        const qrBag = !!(cust && cust.source && window.SAFI_OFFER && window.SAFI_OFFER.freeBag(cust.source));
        if (isFirstTime && ((state.settings?.firstTimeBagFree && hasLaundry) || qrBag)) {
          const bagSvc = state.settings.freeBagServiceId || 'laundry-bag';
          const hasBag = finalItems.some(i => i.svc === bagSvc && i.free);
          if (!hasBag) finalItems.push({ svc: bagSvc, qty: 1, price: 0, free: true, note: qrBag ? `Free laundry bag · ${window.SAFI_OFFER.nameOf(cust.source)} sign-up` : 'Welcome gift — first laundry order' });
        }
        // Rule 2: any order with a dry cleaning item gets a free DRY CLEANING BAG (always)
        const hasDryClean = finalItems.some(it => {
          const svc = state.services.find(s => s.id === it.svc);
          return svc?.category === 'drycleaning';
        });
        if (hasDryClean && state.services.find(s => s.id === 'dryclean-bag')) {
          const hasDcBag = finalItems.some(i => i.svc === 'dryclean-bag' && i.free);
          if (!hasDcBag) finalItems.push({ svc: 'dryclean-bag', qty: 1, price: 0, free: true, note: 'Complimentary dry cleaning bag' });
        }
      }

      const order = {
        id,
        customer: customerId || '',
        items: finalItems,
        total: Math.round(total),
        discount: Math.round(discount || 0),
        discountPct: discountPct || 0,
        discountCode: arguments[0].discountCode || '',
        paid: Math.round(paid || 0),
        method: method || '—',
        txn: txn || '',
        status: 'intake',
        in: fmt(now),
        due: due || fmt(new Date(now.getTime() + 24 * 3600 * 1000)),
        notes: notes || '',
        rewashOf: rewashOf || '',
        rewashNote: rewashNote || '',
        tag: tag || '',
        queueNo: nextQueueNo(),
        shift: (state.shifts || []).find(s => !s.closedAt)?.id || '',
        // Secret code for the customer's tracking link (only this laptop makes it, so it never clashes).
        track: newTrackCode(),
        pointsRedeemed: Math.max(0, Math.round(pointsRedeemed || 0)),
      };
      state.orders = [order, ...state.orders];

      // If a deposit/payment was recorded, also add to payments ledger
      if (paid > 0 && method && method !== '—') {
        state.payments = [{
          id: nextId('p'),
          date: fmt(now),
          order: id,
          customer: cust?.name || id,
          method, amount: Math.round(paid),
          txn: txn || '',
          verified: false,
        }, ...state.payments];
      }

      // Bump customer aggregate
      if (customerId) {
        state.customers = state.customers.map(c =>
          c.id === customerId ? { ...c, orders: c.orders + 1, spend: c.spend + Math.round(total) } : c
        );
      }
      // Tag who took the order
      if (curStaff()) order.cashier = curStaff();
      order.priceModel = (state.settings || {}).activePriceModel || 'current';
      { const cu = state.customers.find(c => c.id === customerId); if (window.SAFI_PRICING && window.SAFI_PRICING.studentDayLive() && cu && cu.group === 'student') order.priceModel = 'student-thursday'; }
      audit('order.create', id, `${finalItems.length} line(s), total ${order.total}`, { tag: order.tag || '' });
      // Mark the parent order as having been rewashed
      if (rewashOf) {
        state.orders = state.orders.map(o => o.id === rewashOf ? { ...o, rewashedBy: id } : o);
      }
      save();
      // Credit on account pays the new order straight away.
      if (customerId && !rewashOf) { try { if (this.applyCredit(customerId)) return state.orders.find(o => o.id === id) || order; } catch (e) {} }
      return order;
    },
    updateOrder(id, patch) {
      const before = state.orders.find(o => o.id === id);
      state.orders = state.orders.map(o => o.id === id ? { ...o, ...patch } : o);
      if (before && patch.status && patch.status !== before.status) stageMark(id, patch.status);
      if (before) {
        const changed = Object.keys(patch).filter(k => String(before[k]) !== String(patch[k]));
        if (changed.length) {
          audit('order.edit', id, changed.map(k => `${k}: ${before[k] ?? '—'} → ${patch[k]}`).join('; '),
            { afterCollection: before.status === 'collected' });
        }
      }
      save();
    },
    advanceStatus(id) {
      state.orders = state.orders.map(o => {
        if (o.id !== id) return o;
        const ST = stagesFor(o);
        // Holding sits between Washing and Drying and is not in the stage list.
        const idx = o.status === 'holding' ? ST.indexOf('washing') : o.status === 'finalhold' ? ST.indexOf('drying') : ST.indexOf(o.status);
        const next = ST[Math.min(idx + 1, ST.length - 1)];
        if (next === 'collected') return o; // leaving the shop only through Hand-over (who took it out)
        if (next !== o.status) stageMark(id, next);
        return { ...o, status: next };
      });
      save();
    },
    // Optional Holding stage: washed, waiting for a free dryer. Washing → Holding → Drying.
    holdOrder(id) {
      const o = state.orders.find(x => x.id === id);
      if (!o || o.status !== 'washing') return;
      state.orders = state.orders.map(x => x.id === id ? { ...x, status: 'holding' } : x);
      stageMark(id, 'holding');
      save();
    },
    // Final hold: dried but left on the rack (air-drying, unfolded…). Drying → Final hold → next stage.
    finalHoldOrder(id) {
      const o = state.orders.find(x => x.id === id);
      if (!o || o.status !== 'drying') return;
      state.orders = state.orders.map(x => x.id === id ? { ...x, status: 'finalhold' } : x);
      stageMark(id, 'finalhold');
      save();
    },
    // When each order entered each stage (from the synced audit log, so all laptops agree).
    stageTimes(id) {
      const o = state.orders.find(x => x.id === id);
      const t = {};
      if (o && o.in) t.intake = new Date(String(o.in).replace(' ', 'T')).toISOString();
      for (const a of [...(state.auditLog || [])].reverse()) {
        if (a.target !== id) continue;
        const sg = a.action === 'order.stage' ? (a.meta && a.meta.stage) : null;
        if (sg && !t[sg]) t[sg] = a.at;
      }
      return t;
    },
    setStatus(id, status) {
      const before = state.orders.find(o => o.id === id);
      if (status === 'collected' && before && (before.total || 0) - (before.paid || 0) > 0) return; // balance first
      state.orders = state.orders.map(o => o.id === id ? { ...o, status } : o);
      if (before && before.status !== status) stageMark(id, status);
      audit('order.status', id, `${before?.status || '—'} → ${status}`);
      save();
    },
    deleteOrder(id) {
      const o = state.orders.find(x => x.id === id);
      if (!o) return;
      // Undo customer aggregate
      if (o.customer) {
        state.customers = state.customers.map(c =>
          c.id === o.customer
            ? { ...c, orders: Math.max(0, c.orders - 1), spend: Math.max(0, c.spend - o.total) }
            : c
        );
      }
      // Remove associated payments
      state.payments = state.payments.filter(p => p.order !== id);
      // Remove order — the row goes, the record of its going does not
      audit('order.delete', id, `Total ${o.total}, paid ${o.paid || 0}, status ${o.status}`,
        { tag: o.tag || '', total: o.total, paid: o.paid || 0 });
      state.orders = state.orders.filter(x => x.id !== id);
      save();
    },

    // ── Rewash (free redo) ─────────────────────────────────
    createRewash(originalOrderId, itemSelections, note) {
      const orig = state.orders.find(o => o.id === originalOrderId);
      if (!orig) return null;
      // Rewash number = the original's number + -RW (then -RW2, -RW3 …), so they read as a pair.
      let rid = orig.id + '-RW', k = 2;
      while (state.orders.some(o => o.id === rid)) rid = orig.id + '-RW' + (k++);
      // itemSelections is array of indices into orig.items, or null = all
      const selected = itemSelections && itemSelections.length
        ? itemSelections.map(i => orig.items[i]).filter(Boolean)
        : orig.items;
      const items = selected.map(it => ({ svc: it.svc, qty: it.qty, price: 0, free: true, note: 'Rewash — no charge' }));
      return this.createOrder({
        customerId: orig.customer,
        items, total: 0, discount: 0, discountPct: 0,
        paid: 0, method: '—', txn: '', notes: `Rewash of ${orderNo(originalOrderId)}${note ? ' — ' + note : ''}`,
        rewashOf: originalOrderId, forceId: rid, rewashNote: note || '',
      });
    },

    // ── Approvals queue (management approval for destructive actions) ────
    requestApproval({ action, target, reason, payload }) {
      const now = new Date();
      const fmt = SAFI_TIME.stamp(now);
      const a = {
        id: nextId('ap'), action, target,
        reason: reason || '',
        payload: payload || null,
        status: 'pending',
        requestedBy: curStaff(),
        requestedAt: fmt,
        decidedBy: '', decidedAt: '', decisionNote: '',
      };
      state.approvals = [a, ...state.approvals];
      save();
      // Send it to the cloud straight away so Management sees it within seconds.
      setTimeout(() => window.SAFI_CLOUD && window.SAFI_CLOUD.syncNow && window.SAFI_CLOUD.syncNow().catch(() => {}), 300);
      return a;
    },
    // Front Desk pressed "OK, got it". Stored on the approval row itself (payload.ackAt) so it
    // syncs per request; the old shared settings map could be overwritten by another laptop.
    ackApprovals(ids) {
      const at = SAFI_TIME.stamp();
      state.approvals = (state.approvals || []).map(x => ids.includes(x.id) ? { ...x, payload: { ...(x.payload || {}), ackAt: at } } : x);
      save();
    },
    decideApproval(id, decision, note) {
      const now = new Date();
      const fmt = SAFI_TIME.stamp(now);
      const ap = state.approvals.find(a => a.id === id);
      if (!ap) return;
      ap.status = decision;
      ap.decidedAt = fmt;
      ap.decidedBy = curStaff();
      ap.decisionNote = note || '';
      if (decision === 'approved') {
        if (ap.action === 'delete_order')      this.deleteOrder(ap.target);
        else if (ap.action === 'rewash_order') this.createRewash(ap.target, ap.payload?.itemIndices, ap.payload?.note || ap.reason);
        else if (ap.action === 'edit_order')   this.updateOrder(ap.target, ap.payload || {});
        else if (ap.action === 'refund_order') {
          const ro = state.orders.find(x => x.id === ap.target);
          const led = (state.payments || []).filter(p => p.order === ap.target).reduce((s, p) => s + (Number(p.amount) || 0), 0);
          if (ro && led > 0) state.payments = [{ id: nextId('p'), date: SAFI_TIME.stamp(), order: ap.target, customer: '', method: 'refund', amount: -Math.round(led), txn: 'REFUND', verified: true }, ...state.payments];
          this.updateOrder(ap.target, { status: 'collected', paid: 0, refunded: true });
        }
        else if (ap.action === 'reprint_receipt') { const g = { ...((state.settings || {}).reprintGrants || {}) }; g[ap.target] = 1; state.settings = { ...(state.settings || {}), reprintGrants: g }; }
      }
      save();
    },

    // ── Settings (in-store, distinct from cosmetic tweaks) ─
    setSetting(key, value) {
      state.settings = { ...(state.settings || {}), [key]: value };
      save();
    },
    getSettings() { return state.settings || {}; },
    activatePriceModel(id) {
      const from = (state.settings || {}).activePriceModel || 'current';
      if (from === id) return;
      state.settings = { ...(state.settings || {}), activePriceModel: id };
      audit('pricing.activate', id, `Price model ${from} → ${id}`);
      save();
    },
    savePriceModels(list) {
      state.settings = { ...(state.settings || {}), priceModels: list };
      audit('pricing.edit', 'models', `${list.length} price model(s) saved`);
      save();
    },

    // ── Customers ──────────────────────────────────────────
    // One phone number = one customer. Key: country code + the number's digits (no leading 0).
    phoneKey(prefix, phone) {
      const pd = String(prefix || '+254').replace(/\D/g, '') || '254';
      let d = String(phone || '').replace(/\D/g, '');
      if (d.startsWith(pd) && d.length > 9) d = d.slice(pd.length);
      d = d.replace(/^0+/, '');
      if (pd === '254') d = d.slice(-9);
      return d.length >= 7 ? pd + '|' + d : '';
    },
    findByPhone(prefix, phone, exceptId) {
      const k = this.phoneKey(prefix, phone);
      if (!k) return null;
      return state.customers.find(c => c.id !== exceptId && this.phoneKey(c.prefix, c.phone) === k) || null;
    },
    // Customers sharing a phone number (entered more than once before 2.6.7), biggest first.
    duplicatePhones() {
      const by = new Map();
      for (const c of state.customers) { const k = this.phoneKey(c.prefix, c.phone); if (!k) continue; (by.get(k) || by.set(k, []).get(k)).push(c); }
      return [...by.values()].filter(g => g.length > 1).sort((a, b) => b.length - a.length);
    },
    // Move everything from `otherIds` onto `keepId` (orders, pickups, delivery cards, messages),
    // add up their counts, then the duplicates can be deleted.
    mergeCustomers(keepId, otherIds) {
      const keep = state.customers.find(c => c.id === keepId);
      const others = state.customers.filter(c => otherIds.includes(c.id) && c.id !== keepId);
      if (!keep || !others.length) return 0;
      const ids = new Set(others.map(c => c.id));
      const moved = state.orders.filter(o => ids.has(o.customer)).map(o => o.id);
      const movedSet = new Set(moved);
      state.orders = state.orders.map(o => ids.has(o.customer) ? { ...o, customer: keepId } : o);
      state.payments = (state.payments || []).map(p => movedSet.has(p.order) ? { ...p, customer: keep.name } : p);
      state.dispatch = (state.dispatch || []).map(d => ids.has(d.customerId) ? { ...d, customerId: keepId } : d);
      state.deliveryCards = (state.deliveryCards || []).map(d => ids.has(d.customer) ? { ...d, customer: keepId } : d);
      state.messages = (state.messages || []).map(m => ids.has(m.customerId) ? { ...m, customerId: keepId } : m);
      const sum = (k) => others.reduce((s, c) => s + (Number(c[k]) || 0), Number(keep[k]) || 0);
      const extra = {};
      if (!keep.location) extra.location = (others.find(c => c.location) || {}).location || '';
      if (!keep.source) { const q = others.find(c => c.source); if (q) Object.assign(extra, { source: q.source, offerPct: q.offerPct, offerUntil: q.offerUntil }); }
      const joined = [keep, ...others].map(c => c.joined).filter(Boolean).sort()[0] || keep.joined;
      state.customers = state.customers.map(c => c.id === keepId ? { ...c, ...extra, orders: sum('orders'), spend: sum('spend'), loyalty: sum('loyalty'), joined } : c);
      audit('customer.merge', keepId, `${keep.name} ${keep.phone} ← ${others.map(c => c.name).join(', ')} (${moved.length} orders moved)`);
      save();
      return moved.length;
    },
    addCustomer({ name, phone, prefix, group, location }) {
      // Never a second customer for the same number: hand back the one already there.
      const same = this.findByPhone(prefix || '+254', phone);
      if (same) return same;
      const id = nextId('c');
      const today = SAFI_TIME.day();
      const c = { id, name, phone: SAFI_PHONE(prefix || '+254', phone), prefix: prefix || '+254', group: group || 'normal', location: location || '', joined: today, joinedAt: SAFI_TIME.stamp(), orders: 0, spend: 0, loyalty: 0 };
      state.customers = [c, ...state.customers];
      save();
      return c;
    },
    updateCustomer(id, patch) {
      state.customers = state.customers.map(c => {
        if (c.id !== id) return c;
        const n = { ...c, ...patch };
        if ('phone' in patch || 'prefix' in patch) n.phone = SAFI_PHONE(n.prefix || '+254', n.phone);
        return n;
      });
      save();
    },
    importCustomers(rows) {
      const today = SAFI_TIME.day();
      const added = rows.map((r) => {
        // Auto-format phone with spaces based on prefix
        let digits = (r.phone || '').replace(/\D/g, '');
        // A leading 0 is a local-dialling artefact — the prefix replaces it.
        if (digits.length > 9 && digits[0] === '0') digits = digits.replace(/^0+/, '');
        let formatted = digits;
        if (!r.prefix || String(r.prefix).replace(/\D/g, '') === '254') {
          if (digits.length === 9) formatted = digits.slice(0, 3) + ' ' + digits.slice(3, 6) + ' ' + digits.slice(6);
          else formatted = digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
        } else {
          formatted = digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
        }
        return {
          id: nextId('c'),
          name: r.name,
          prefix: !r.prefix ? '+254' : /^\d+$/.test(String(r.prefix).trim()) ? '+' + String(r.prefix).trim() : String(r.prefix).trim(),
          phone: formatted,
          group: r.group || 'normal',
          location: r.location || '',
          joined: today, orders: 0, spend: 0, loyalty: 0,
        };
      });
      added.forEach(a => { a.phone = SAFI_PHONE(a.prefix, a.phone); });
      // Skip numbers already on file (or repeated in the file): one number, one customer.
      const seen = new Set(state.customers.map(c => this.phoneKey(c.prefix, c.phone)).filter(Boolean));
      const fresh = added.filter(a => { const k = this.phoneKey(a.prefix, a.phone); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; });
      this.lastImportSkipped = added.length - fresh.length;
      added.length = 0; added.push(...fresh);
      state.customers = [...added, ...state.customers];
      save();
      return added.length;
    },

    // ── Payments ───────────────────────────────────────────
    recordPayment({ orderId, method, amount, txn, customer }) {
      const now = new Date();
      const fmt = SAFI_TIME.stamp(now);
      const p = {
        id: nextId('p'), date: fmt, order: orderId,
        customer: customer || '', method, amount: Math.round(amount),
        txn: txn || '', verified: false,
      };
      state.payments = [p, ...state.payments];
      audit('payment.record', orderId, `${method} ${Math.round(amount)}${txn ? ` (${txn})` : ''}`);
      // Update order
      state.orders = state.orders.map(o =>
        o.id === orderId
          ? { ...o, paid: (o.paid || 0) + Math.round(amount), method, txn: txn || o.txn }
          : o
      );
      save();
      return p;
    },
    // Management: delete payments (e.g. test data). Each order's "paid" drops by the amount removed.
    removePayments(ids) {
      const set = new Set(ids || []);
      const gone = state.payments.filter(p => set.has(p.id));
      if (!gone.length) return 0;
      const byOrder = {};
      for (const p of gone) byOrder[p.order] = (byOrder[p.order] || 0) + (Number(p.amount) || 0);
      state.orders = state.orders.map(o => byOrder[o.id] ? { ...o, paid: Math.max(0, (o.paid || 0) - byOrder[o.id]) } : o);
      state.payments = state.payments.filter(p => !set.has(p.id));
      try { audit('payment.delete', gone.map(p => p.order).join(','), gone.length + ' payment(s) deleted, KES ' + gone.reduce((a, p) => a + (Number(p.amount) || 0), 0)); } catch (e) {}
      save();
      return gone.length;
    },
    verifyPayment(id, opts = {}) {
      const p = state.payments.find(x => x.id === id);
      state.payments = state.payments.map(x => x.id === id ? { ...x, verified: true,
        stmtAmount: opts.stmtAmount != null ? Math.round(opts.stmtAmount) : x.stmtAmount,
        verifiedBy: opts.manual ? 'manual' : (opts.stmtAmount != null ? 'statement' : (x.verifiedBy || '')) } : x);
      audit('payment.verify', p?.order || id, `${p?.method || ''} ${p?.amount || ''}`);
      save();
    },

    // Correct a wrongly-picked method (M-Pesa ↔ Bank) before verification. Order follows.
    setPaymentMethod(id, method) {
      const p = state.payments.find(x => x.id === id);
      if (!p || p.verified) return;
      state.payments = state.payments.map(x => x.id === id ? { ...x, method } : x);
      const last = state.payments.filter(x => x.order === p.order).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
      if (last) state.orders = state.orders.map(o => o.id === p.order ? { ...o, method: last.method } : o);
      audit('payment.method', p.order, `${p.method} → ${method}`);
      save();
    },

    // ── Expenses ───────────────────────────────────────────
    addExpense({ category, label, amount, method, txn, paidBy, notes, linkedOrder, linkedCustomer }) {
      const now = new Date();
      const fmt = SAFI_TIME.stamp(now);
      const e = {
        id: nextId('ex'), date: fmt, category, label,
        amount: Math.round(amount), method: method || 'cash',
        txn: txn || '', paidBy: paidBy || curStaff(),
        notes: notes || '',
        linkedOrder: linkedOrder || '',
        linkedCustomer: linkedCustomer || '',
      };
      state.expenses = [e, ...state.expenses];
      save();
      return e;
    },
    updateExpense(id, patch) {
      state.expenses = state.expenses.map(e => e.id === id ? { ...e, ...patch } : e);
      save();
    },
    removeExpense(id) {
      state.expenses = state.expenses.filter(e => e.id !== id);
      save();
    },

    addExpenseCategory({ name, icon, color }) {
      const id = nextId('ec');
      state.expenseCategories = [...state.expenseCategories, { id, name, icon: icon || 'package', color: color || 'gray' }];
      save();
      return id;
    },
    updateExpenseCategory(id, patch) {
      state.expenseCategories = state.expenseCategories.map(c => c.id === id ? { ...c, ...patch } : c);
      save();
    },
    removeExpenseCategory(id) {
      state.expenseCategories = state.expenseCategories.filter(c => c.id !== id);
      save();
    },

    // ── Services & pricing ─────────────────────────────────
    addService({ name, unit, tiers, icon }) {
      const id = nextId('svc');
      state.services = [...state.services, { id, name, unit, icon: icon || 'shirt', tiers: tiers || { student: 0, normal: 0, corporate: 0 } }];
      save();
    },
    updateService(id, patch) {
      state.services = state.services.map(s => s.id === id ? { ...s, ...patch } : s);
      save();
    },

    // ── Packages & discounts ───────────────────────────────
    updatePackage(id, patch) { state.packages = state.packages.map(p => p.id === id ? { ...p, ...patch } : p); save(); },
    addPackage(p)    { state.packages  = [...state.packages,  { id: nextId('pk'), subscribers: 0, active: true, ...p }]; save(); },
    addDiscount(d)   { state.discounts = [...state.discounts, { id: nextId('d'),  uses: 0, active: true, ...d }]; save(); },
    setDiscountActive(id, on) { state.discounts = state.discounts.map(d => d.id === id ? { ...d, active: !!on } : d); save(); },
    useDiscount(id) { state.discounts = state.discounts.map(d => d.id === id ? { ...d, uses: (d.uses || 0) + 1 } : d); save(); },

    // ── Inventory ──────────────────────────────────────────
    addInventory(i)  { state.inventory = [...state.inventory, { id: nextId('i'), ...i }]; save(); },
    updateInventory(id, patch) {
      state.inventory = state.inventory.map(i => i.id === id ? { ...i, ...patch } : i);
      save();
    },

    // ── Issues ─────────────────────────────────────────────
    addIssue({ subject, priority, status, order, raisedBy, details }) {
      const now = new Date();
      const fmt = SAFI_TIME.stamp(now);
      const i = {
        id: nextId('is'), date: fmt, subject,
        priority: priority || 'medium', status: status || 'open',
        order: order || '', raisedBy: raisedBy || ((window.SAFI_STORE && window.SAFI_STORE.getCurrentStaff && window.SAFI_STORE.getCurrentStaff().name) || 'Attendant'),
        details: details || '',
      };
      state.issues = [i, ...state.issues];
      save();
      return i;
    },
    updateIssue(id, patch) {
      state.issues = state.issues.map(i => i.id === id ? { ...i, ...patch } : i);
      save();
    },

    // ── Data management ────────────────────────────────────
    snapshot() { return JSON.stringify(state); },
    exportJSON() {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const date = SAFI_TIME.day();
      a.href = url;
      a.download = `vazi-safi-backup-${date}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    importJSON(text) {
      try {
        const next = JSON.parse(text);
        if (!next.orders || !next.customers) throw new Error('Invalid backup file');
        healPaid(next);
        state = next;
        save();
        return true;
      } catch (e) { return false; }
    },
    resetAll() { state = clone(SAMPLE); save(); },

    // Wipe every trace of sample/demo activity and start the books at zero.
    // Keeps only the setup you configured: services & pricing, staff, expense
    // categories, packages, discounts. Ready for a real customer import.
    goLive() {
      state = {
        ...state,
        customers: [],
        orders: [],
        payments: [],
        expenses: [],
        issues: [],
        messages: [],
        dispatch: [],
        approvals: [],
        auditLog: [],
        shifts: [],
        releases: [],
        deliveryCards: [],
        queueNoFixed: true,
        voidTags: [],
        revenueTrend: (state.revenueTrend || []).map(d => ({ ...d, v: 0 })),
        revenueByService: (state.revenueByService || []).map(d => ({ ...d, value: 0, pct: 0 })),
        revenueByMethod: (state.revenueByMethod || []).map(d => ({ ...d, value: 0, pct: 0 })),
      };
      save();
    },

    clearAll() {
      state = {
        ...clone(SAMPLE),
        orders: [], payments: [], issues: [],
        customers: state.customers, // keep customers
      };
      save();
    },

    // Give an older order a tracking code the first time a link is needed for it.
    ensureTrack(id) {
      const o = state.orders.find(x => x.id === id);
      if (!o) return '';
      if (o.track) return o.track;
      const code = newTrackCode();
      state.orders = state.orders.map(x => x.id === id ? { ...x, track: code } : x);
      save();
      return code;
    },

    // Stage constants (for screens)
    STAGES, stagesFor, DC_STAGES,
  };
})();

// ── Loyalty points ─────────────────────────────────────────────────────
// Nothing is stored as a running balance: it is worked out from the customer's orders
// every time, so laptops can never disagree about it. An order earns points once it is
// fully paid (on what was actually charged, after discounts); points used on an order
// are saved on that order (pointsRedeemed). A gap of more than N months between visits
// (default 12) wipes the balance.
window.SAFI_POINTS = (() => {
  const S = () => window.SAFI_STORE.get();
  function cfg() {
    const st = S().settings || {};
    return {
      on: st.pointsOn !== false,
      perKes: Math.max(1, Number(st.pointsPerKes) || 100),      // KES spent for 1 point
      value: Math.max(0.01, Number(st.pointValue) || 1),         // KES off for 1 point
      minRedeem: Math.max(0, Number(st.pointsMinRedeem ?? 100)), // points needed before any can be used
      expiryMonths: Math.max(0, Number(st.pointsExpiryMonths ?? 12)), // 0 = never
      groups: Array.isArray(st.pointsGroups) ? st.pointsGroups : ['normal', 'student'],
      start: String(st.pointsStart || ''),
    };
  }
  const t = (s) => new Date(String(s || '').replace(' ', 'T')).getTime();
  const gapOver = (a, b, months) => {
    if (!months || !a || !b) return false;
    const d = new Date(t(a)); d.setMonth(d.getMonth() + months);
    return t(b) > d.getTime();
  };
  function eligible(cust) { const c = cfg(); return !!(c.on && cust && c.groups.includes(cust.group || 'normal')); }
  function earnedFor(o) {
    const c = cfg();
    if (!o || o.rewashOf || o.refunded || !(o.total > 0) || (o.paid || 0) < o.total) return 0;
    if (c.start && String(o.in || '').slice(0, 10) < c.start) return 0;
    return Math.floor(o.total / c.perKes);
  }
  function pendingFor(o) {
    const c = cfg();
    if (!o || o.rewashOf || o.refunded || !(o.total > 0) || (o.paid || 0) >= o.total) return 0;
    if (c.start && String(o.in || '').slice(0, 10) < c.start) return 0;
    return Math.floor(o.total / c.perKes);
  }
  // Balance and a line-by-line history. excludeId leaves one order out (the one being edited).
  function account(customerId, excludeId) {
    const D = S(), c = cfg();
    const cust = (D.customers || []).find(x => x.id === customerId);
    const out = { balance: 0, pending: 0, earned: 0, used: 0, expired: 0, history: [], eligible: eligible(cust), lastVisit: '' };
    if (!cust) return out;
    const orders = (D.orders || []).filter(o => o.customer === customerId && o.id !== excludeId && !o.rewashOf)
      .slice().sort((a, b) => String(a.in).localeCompare(String(b.in)));
    let bal = 0, last = '';
    for (const o of orders) {
      if (last && bal > 0 && gapOver(last, o.in, c.expiryMonths)) { out.expired += bal; out.history.push({ at: o.in, kind: 'expired', pts: -bal }); bal = 0; }
      const used = Math.max(0, Number(o.pointsRedeemed) || 0);
      if (used) { const u = Math.min(used, bal); bal -= u; out.used += u; out.history.push({ at: o.in, order: o.id, kind: 'used', pts: -u }); }
      const e = out.eligible ? earnedFor(o) : 0;
      if (e) { bal += e; out.earned += e; out.history.push({ at: o.in, order: o.id, kind: 'earned', pts: e }); }
      if (out.eligible) out.pending += pendingFor(o);
      last = o.in;
    }
    if (last && bal > 0 && gapOver(last, SAFI_TIME.stamp(), c.expiryMonths)) { out.expired += bal; out.history.push({ at: SAFI_TIME.stamp(), kind: 'expired', pts: -bal }); bal = 0; }
    out.balance = bal; out.lastVisit = last;
    return out;
  }
  const balance = (customerId) => account(customerId).balance;
  // Most points usable on an order worth `amount` (after other discounts).
  function usable(customerId, amount) {
    const c = cfg(), a = account(customerId);
    if (!c.on || !a.eligible || a.balance < c.minRedeem || !(amount > 0)) return { pts: 0, kes: 0, balance: a.balance };
    const pts = Math.min(a.balance, Math.floor(amount / c.value));
    return { pts, kes: Math.round(pts * c.value), balance: a.balance };
  }
  return { cfg, eligible, earnedFor, pendingFor, account, balance, usable };
})();

// ── Order tracking link ────────────────────────────────────────────────
window.SAFI_TRACK = {
  base() { return String(((window.SAFI_STORE.get().settings || {}).trackUrl) || '').trim().replace(/\/+$/, ''); },
  on() { const st = window.SAFI_STORE.get().settings || {}; return st.trackOn !== false && !!this.base(); },
  link(order) {
    if (!order || !this.on()) return '';
    const code = order.track || window.SAFI_STORE.ensureTrack(order.id);
    return code ? `${this.base()}/?c=${code}` : '';
  },
};

// Fills the {track} and {points} tokens in any SMS. A template without them is returned
// unchanged; a link is only added where the template asks for one.
window.safiTokens = (body, order, customer) => {
  let s = String(body || '');
  if (s.includes('{track}')) {
    const l = window.SAFI_TRACK.link(order);
    // With no link, "Track: {track}" disappears as a whole rather than leaving "Track:" behind.
    s = s.replace(/(\s*)((?:Track(?: your order)?|Fuatilia):?\s*)?\{track\}/gi, (m, sp, pre) => l ? `${sp}${pre || ''}${l}` : '');
  }
  if (s.includes('{points}')) {
    const P = window.SAFI_POINTS;
    const n = customer && P.eligible(customer) ? P.balance(customer.id) : 0;
    s = s.replace(/\{points\}/g, String(n));
  }
  return s;
};

// ── The counter laptop ─────────────────────────────────────────────────
// Shop reminders (the Closing check) belong on the laptop at the counter, not on a
// laptop at home. Each laptop decides for itself (kept on this laptop, not synced):
//   auto   — on if this laptop took an order in the last 7 days (its own code is on the order id)
//   on     — always (this is the counter)
//   off    — never
window.safiCounter = {
  KEY: 'safi_counter_mode_v1',
  mode() { try { return localStorage.getItem(this.KEY) || 'auto'; } catch (e) { return 'auto'; } },
  setMode(m) { try { localStorage.setItem(this.KEY, m); } catch (e) {} },
  code() { try { return localStorage.getItem('safi_device_code_v1') || ''; } catch (e) { return ''; } },
  tookOrdersRecently() {
    const code = this.code();
    if (!code) return false;
    const re = new RegExp('-' + code + '(-RW\\d*)?$');
    const since = SAFI_TIME.daysAgo(7);
    return ((window.SAFI_STORE.get() || {}).orders || []).some(o => re.test(String(o.id)) && String(o.in || '').slice(0, 10) >= since);
  },
  is() { const m = this.mode(); return m === 'on' ? true : m === 'off' ? false : this.tookOrdersRecently(); },
};

// ── QR sign-up campaigns (Management → Settings → QR sign-up) ──────────────
// settings.campaigns = [{ code, name, pct, days, on }]. The cloud's public_signup() reads the
// same setting, so the % and validity are always the shop's own, never the sign-up page's.
// A signed-up customer carries source (campaign code), offerPct and offerUntil (last valid day).
window.SAFI_OFFER = {
  campaigns() { const st = window.SAFI_STORE.get(); return Array.isArray(st.settings && st.settings.campaigns) ? st.settings.campaigns : []; },
  nameOf(code) { const c = this.campaigns().find(x => x.code === code); return c ? c.name : String(code || ''); },
  // { pct, until, state: 'ok' | 'expired' | 'used' } for a customer with a welcome offer, else null.
  // Laundry-only offers (Karibu15) take the % off laundry lines only (not dry cleaning,
  // shoes or Express). Ticked per campaign in Settings; Karibu15 is laundry-only by default.
  // Free laundry bag on the first order (ticked per campaign; Karibu15 by default, as on its posters).
  freeBag(code) { const c = this.campaigns().find(x => x.code === code); return c ? (c.freeBag != null ? !!c.freeBag : code === 'karibu15') : code === 'karibu15'; },
  laundryOnly(code) { const c = this.campaigns().find(x => x.code === code); return c ? (c.laundryOnly != null ? !!c.laundryOnly : code === 'karibu15') : code === 'karibu15'; },
  isLaundryLine(it, services) { if (!it || it.svc === 'express') return false; const sv = (services || []).find(x => x.id === it.svc); return !!sv && sv.category === 'laundry'; },
  of(customer) {
    if (!customer || !(Number(customer.offerPct) > 0)) return null;
    const st = window.SAFI_STORE.get();
    const campaign = customer.source || '';
    const lo = this.laundryOnly(campaign);
    // Used once: the first order (any order), or for a laundry-only offer the first order that
    // had laundry on it. Dry-cleaning-only or shoes-only orders do not use it up.
    const used = (st.orders || []).some(o => o.customer === customer.id && !o.rewashOf &&
      (!lo || (o.items || []).some(it => this.isLaundryLine(it, st.services))));
    const until = customer.offerUntil || '';
    const state = used ? 'used' : (until && SAFI_TIME.day() > until) ? 'expired' : 'ok';
    return { pct: Number(customer.offerPct), until, state, campaign, laundryOnly: lo };
  },
  slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30); },
};
