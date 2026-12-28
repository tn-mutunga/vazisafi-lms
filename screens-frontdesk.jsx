// Vazi Safi — Front Desk screens (live-data version, backed by SAFI_STORE)
// Weight moves in 0.1 kg; pieces, pairs, bags and hangers in whole numbers.
function qtyStep(svc, q, dir) {
  if (svc?.unit === 'kg') return Math.max(0.1, Math.round(((Number(q) || 0) + dir * 0.1) * 10) / 10);
  return Math.max(1, Math.round(Number(q) || 0) + dir);
}
function qtyClean(svc, raw) {
  const v = Math.max(0, parseFloat(raw) || 0);
  return svc?.unit === 'kg' ? Math.round(v * 10) / 10 : Math.round(v);
}
const { useState: useStateFD, useMemo: useMemoFD, useEffect: useEffectFD, useRef: useRefFD } = React;

// ─── Front Desk Dashboard ─────────────────────────────────────────────────
function FrontDeskDashboard({ setView, setActiveOrderId, lang, money }) {
  const [showRecent, setShowRecent] = useStateFD(false);
  useEffectFD(() => { const h = () => setShowRecent(true); window.addEventListener('safi:recent', h); if (window.__safiOpenRecent) { window.__safiOpenRecent = false; setShowRecent(true); } return () => window.removeEventListener('safi:recent', h); }, []);
  const D = useStore();
  const todayStr = SAFI_TIME.day();
  const todayOrders = D.orders.filter(o => o.in.startsWith(todayStr));
  const revenueToday = todayOrders.reduce((s, o) => s + (o.total || 0), 0);
  // Compared with yesterday (orders taken and their value).
  const yStr = SAFI_TIME.daysAgo(1);
  const yOrders = D.orders.filter(o => String(o.in).startsWith(yStr));
  const ordDiff = todayOrders.length - yOrders.length;
  const revDiff = revenueToday - yOrders.reduce((s, o) => s + (o.total || 0), 0);
  const streamToday = (cat) => todayOrders.reduce((s, o) => { const gross = o.items.reduce((g, it) => g + (it.price || 0), 0) || 1; const part = o.items.reduce((ss, it) => ss + (((D.services.find(x => x.id === it.svc) || {}).category || 'other') === cat ? (it.price || 0) : 0), 0); return s + Math.round(part * (o.total || 0) / gross); }, 0);
  const streams = [['laundry', 'Laundry'], ['drycleaning', 'Dry Cleaning'], ['shoes', 'Shoes'], ['other', 'Other']].map(([k, l]) => ({ k, l, v: streamToday(k) }));
  // Pending collection = every order not yet handed back. Drops as each is collected.
  const readyOrders = D.orders.filter(o => o.status !== 'collected');
  const pending = readyOrders.length;
  const pendingBalance = readyOrders.reduce((s, o) => s + Math.max(0, (o.total || 0) - (o.paid || 0)), 0);
  const todayExpenses = (D.expenses || []).filter(e => String(e.date).startsWith(todayStr));
  const expensesToday = todayExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  // Collected today = orders handed over today (any intake date), valued at their total.
  const collectedOrdersToday = D.orders.filter(o => o.status === 'collected' && String(window.SAFI_STORE.stageTimes(o.id).collected || '').startsWith(todayStr));
  const collectedToday = collectedOrdersToday.reduce((s, o) => s + (o.total || 0), 0);
  const washing = D.orders.filter(o => o.status === 'washing').length;
  const ironing = D.orders.filter(o => o.status === 'ironing').length;

  // Today's intake first, then older work still in the shop.
  const active = D.orders.filter(o => o.status !== 'collected');
  const queue = [...active.filter(o => String(o.in).startsWith(todayStr)), ...active.filter(o => !String(o.in).startsWith(todayStr))];
  const isToday = (o) => String(o.in).startsWith(todayStr);

  const openShift = window.SAFI_STORE.getOpenShift();
  const [shiftModal, setShiftModal] = useStateFD(false);

  return (
    <>
      <Topbar
        title={<>{`${t('today', lang)} · ${new Date().toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long' })}`}<LiveClock/></>}
        subtitle="Karibu Vazi Safi 👋 — here is what's happening at the shop right now."
        right={<>
          <BalancesDueButton money={money} setView={setView} setActiveOrderId={setActiveOrderId}/>
          <Button kind={openShift ? 'ghost' : 'secondary'} icon="clock" onClick={() => setShiftModal(true)}>
            {openShift ? 'Close shift' : 'Open shift'}
          </Button>
          <Button kind="primary" icon="plus" onClick={() => setView('new-order')}>{t('new_order', lang)}</Button>
        </>}
      />

      <ShiftModal open={shiftModal} onClose={() => setShiftModal(false)} money={money}/>

      <BacklogAlert D={D} setView={setView}/>

      <div className="safi-grid safi-grid--4 safi-grid--dash">
        <StatCard label={t('orders_today', lang)} value={todayOrders.length} icon="list" delta={`${D.orders.filter(o => o.status !== 'collected').length} active in the shop`}
          sparkline={<div className="safi-streams">{[['normal', 'Normal'], ['student', 'Student'], ['corporate', 'Corporate']].map(([k, l]) => <span key={k} className={`safi-streams__i safi-streams__i--tier-${k}`}><i/>{l} <b className="safi-mono">{todayOrders.filter(o => ((D.customers.find(c => c.id === o.customer) || {}).group || 'normal') === k).length}</b></span>)}</div>}/>
        <StatCard label={t('revenue_today', lang)} value={money(revenueToday)} icon="wallet" deltaKind="none" delta={<><span className={ordDiff < 0 ? 'safi-delta-dn' : 'safi-delta-up'}>{ordDiff < 0 ? '↓' : '↑'} {ordDiff > 0 ? '+' : ordDiff < 0 ? '−' : '±'}{Math.abs(ordDiff)} orders</span>{' · '}<span className={revDiff < 0 ? 'safi-delta-dn' : 'safi-delta-up'}>{revDiff < 0 ? '↓' : '↑'} {revDiff > 0 ? '+' : revDiff < 0 ? '−' : '±'}{money(Math.abs(revDiff))}</span><span className="safi-cell-sub"> vs yesterday</span></>}
          sparkline={<div className="safi-streams">{streams.map(x => <span key={x.k} className={`safi-streams__i safi-streams__i--${x.k}`}><i/><span className="safi-streams__l" title={x.l}>{x.l}</span> <b className="safi-mono">{money(x.v)}</b></span>)}</div>}/>
        <StatCard label={t('pending_collection', lang)} value={pending} icon="package" delta={`${money(pendingBalance)} to collect · ${D.orders.filter(o => o.status === 'ready').length} orders ready now`}/>
        <StatCard label="Intake → Washing → Drying → Ready → Collected" value={(() => { const n = (st) => todayOrders.filter(o => o.status === st).length;
          const parts = [['i', 'I', 'intake'], ['w', 'W', 'washing'], ...(todayOrders.some(o => o.status === 'holding') ? [['h', 'H', 'holding']] : []), ['d', 'D', 'drying'], ...(todayOrders.some(o => o.status === 'finalhold') ? [['fh', 'FH', 'finalhold']] : []), ['r', 'R', 'ready'], ['c', 'C', 'collected']];
          // Each stage keeps its arrow, so a narrow window wraps between stages onto a second row.
          return <span className="safi-stagecount">{parts.map(([c, l, st], i) => <React.Fragment key={c}>{i ? ' ' : null}<span className={`safi-stg is-${c}`}>{i ? <i>→</i> : null}{l}-{n(st)}</span></React.Fragment>)}</span>; })()} icon="wash" delta="Orders taken in today, by stage"/>
      </div>


      <div className="safi-grid safi-grid--2-1">
        <Card title={(() => {
            // Waiting to start washing: every order still at Intake, whatever day it came in.
            const atIntake = D.orders.filter(o => o.status === 'intake' && !o.rewashOf);
            const older = atIntake.filter(o => String(o.in || '').slice(0, 10) < SAFI_TIME.day()).length;
            return <span className="safi-qhead">{t('todays_queue', lang)}
              {atIntake.length > 0 && <button className="safi-qchip" title="Orders waiting to start washing (all days). Tap to see them."
                onClick={() => { window.__safiOrdersUI = { day: SAFI_TIME.day(), filter: 'intake', q: '', dateFilter: '', payFilter: 'any' }; setView('orders'); }}>
                <b>{atIntake.length}</b> at intake{older ? <span> · {older} from earlier days</span> : null}</button>}</span>;
          })()} action={<Button kind="ghost" size="sm" onClick={() => setView('orders')}>View all →</Button>}>
          <div className="safi-queue-scroll"><Table
            cols={[
              { label: '#', render: r => <span className="safi-mono">{orderNo(r.id)}</span> },
              { label: 'Customer', render: r => {
                const c = D.customers.find(x => x.id === r.customer);
                return <div><div className="safi-cell-strong">{c?.name || orderNo(r.id)}{isToday(r) ? <span className="safi-today-pill">Today</span> : <span className="safi-cell-sub" style={{ marginLeft: 6 }}>{String(r.in).slice(8, 10)}-{String(r.in).slice(5, 7)}</span>}</div><div className="safi-cell-sub">{c?.phone || ''}</div></div>;
              }},
              { label: 'Items', render: r => <span className="safi-cell-sub">{r.items.length} {r.items.length === 1 ? 'item' : 'items'}</span> },
              { label: 'Total', render: r => <span className="safi-mono">{money(r.total)}</span> },
              { label: 'Payment', render: r => <PayBadge paid={r.paid} total={r.total}/> },
              { label: 'Status', render: r => <StageTrail order={r}/> },
              { label: '', render: r => <button className="safi-rowlink" onClick={(e) => { e.stopPropagation(); setActiveOrderId(r.id); setView('order-detail'); }}>Open →</button> },
            ]}
            rows={queue}
            rowClass={r => isToday(r) ? 'is-today' : 'is-earlier'}
            onRow={(r) => { setActiveOrderId(r.id); setView('order-detail'); }}
            empty="No active orders. Tap New Order to start one."
          /></div>
        </Card>

        <div className="safi-stack">
          <button className="safi-recent-open" onClick={() => setShowRecent(true)}>
            <span className="safi-recent-open__ico"><Icon name="clock" size={18}/></span>
            <span className="safi-recent-open__txt"><b>{t('recent_orders', lang)}</b></span>
            <span className="safi-recent-open__go">View ›</span>
          </button>
          <Modal open={showRecent} onClose={() => setShowRecent(false)} title={`${t('recent_orders', lang)} · last ${Math.min(50, D.orders.length)}`} width={1100}
            footer={<><Button kind="ghost" onClick={() => setShowRecent(false)}>Close</Button><Button kind="primary" onClick={() => { setShowRecent(false); setView('orders'); }}>All orders →</Button></>}>
            <div className="safi-recent-list is-open safi-recent-list--wide safi-recent-list--scroll">
              {[...D.orders].sort((a, b) => String(b.in).localeCompare(String(a.in))).slice(0, 50).map(o => {
                const c = D.customers.find(x => x.id === o.customer);
                return (
                  <button key={o.id} className="safi-recent-row" onClick={() => { setShowRecent(false); setActiveOrderId(o.id); setView('order-detail'); }}>
                    <span className="safi-recent-row__top"><span className="safi-mono">{orderNo(o.id)}</span><StatusBadge status={o.status} mark={collectMark(o)}/></span>
                    <span className="safi-recent-row__name">{c?.name || orderNo(o.id)}</span>
                    <span className="safi-recent-row__meta"><span className="safi-cell-sub">{String(o.in).slice(8, 10)}-{String(o.in).slice(5, 7)} {String(o.in).slice(11, 16)} · {o.items.length} {o.items.length === 1 ? 'item' : 'items'}</span><b className="safi-mono">{money(o.total)}</b></span>
                  </button>
                );
              })}
              {D.orders.length === 0 && <p className="safi-cell-sub">No orders yet.</p>}
            </div>
          </Modal>
          {window.ServiceClientsToday && <window.ServiceClientsToday/>}
          <Card title={t('quick_actions', lang)}>
            <div className="safi-quick">
              <button className="safi-quick__btn" onClick={() => setView('new-order')}>
                <span className="safi-quick__ico safi-quick__ico--brand"><Icon name="plus" size={20}/></span>
                <span className="safi-quick__lbl">New Order</span>
                <span className="safi-quick__sub">Tag a fresh intake</span>
              </button>
              <button className="safi-quick__btn" onClick={() => setView('payments')}>
                <span className="safi-quick__ico safi-quick__ico--green"><Icon name="mpesa" size={20}/></span>
                <span className="safi-quick__lbl">Record Payment</span>
                <span className="safi-quick__sub">Enter M-Pesa / bank code</span>
              </button>
              <button className="safi-quick__btn" onClick={() => setView('customers')}>
                <span className="safi-quick__ico safi-quick__ico--violet"><Icon name="users" size={20}/></span>
                <span className="safi-quick__lbl">Customers</span>
                <span className="safi-quick__sub">Lookup & history</span>
              </button>
              <button className="safi-quick__btn" onClick={() => setView('issues')}>
                <span className="safi-quick__ico safi-quick__ico--amber"><Icon name="alert" size={20}/></span>
                <span className="safi-quick__lbl">Raise Issue</span>
                <span className="safi-quick__sub">Log a problem</span>
              </button>
            </div>
          </Card>



        </div>
      </div>


      <CollectionReminders D={D} money={money} setView={setView} collectedOrdersToday={collectedOrdersToday} collectedToday={collectedToday}/>



      <OverdueCard D={D} setView={setView} setActiveOrderId={setActiveOrderId} money={money}/>
    </>
  );
}

// ─── Collection reminders (Front Desk dashboard, top row) ─────────────────
// Nudges the attendant to hand over ready laundry, collect the balance and mark it Collected.
function CollectionReminders({ D, money, setView, collectedOrdersToday, collectedToday }) {
  React.useEffect(() => {
    if (window.__safiScrollTo !== 'reminders') return;
    window.__safiScrollTo = null;
    setTimeout(() => { const el = document.getElementById('safi-reminders-deck'); const box = document.querySelector('.safi-main'); if (el) { const top = el.getBoundingClientRect().top - 16; if (box && box.scrollHeight > box.clientHeight) box.scrollBy({ top, behavior: 'smooth' }); else window.scrollBy({ top, behavior: 'smooth' }); } }, 120);
  }, []);
  const now = Date.now();
  const parse = (s) => new Date(String(s || '').replace(' ', 'T')).getTime();
  const open = D.orders.filter(o => o.status !== 'collected');
  const bal = (o) => Math.max(0, (o.total || 0) - (o.paid || 0));
  const old24 = open.filter(o => now - parse(o.in) >= 24 * 3600e3);
  const ready = open.filter(o => o.status === 'ready');
  const readyPaid = ready.filter(o => bal(o) === 0);
  const readyUnpaid = ready.filter(o => bal(o) > 0);
  const today = SAFI_TIME.day();
  const dueToday = (D.dispatch || []).filter(d => d.status !== 'completed' && String(d.slotDate || '').startsWith(today));
  const pickups = dueToday.filter(d => d.type === 'pickup');
  const drops = dueToday.filter(d => d.type !== 'pickup');
  const sum = (arr) => arr.reduce((s, o) => s + bal(o), 0);
  const tiles = [
    { k: 'done', ico: 'income', label: 'Delivered / Collected today', n: collectedOrdersToday.length, sub: money(collectedToday), go: 'payments', preset: { kind: 'collectedToday', ids: collectedOrdersToday.map(o => o.id), label: 'Payments for orders delivered / collected today' }, good: true },
    { k: 'paid', ico: 'package', label: 'Ready ▸ Paid → Hand over', n: readyPaid.length, sub: 'Mark Collected when it leaves', go: 'orders', preset: { kind: 'readyPaid', label: 'Ready ▸ Paid → Hand over' } },
    { k: 'unpaid', ico: 'wallet', label: 'Ready ▸ Balance due', n: readyUnpaid.length, sub: `${money(sum(readyUnpaid))} to collect`, go: 'orders', preset: { kind: 'readyDue', label: 'Ready ▸ Balance due' } },
    { k: 'old', ico: 'clock', label: '24 Hrs + Old orders ▸ Not delivered/Collected', n: old24.length, sub: `${money(sum(old24))} unpaid`, go: 'orders', preset: { kind: 'old24', label: '24 Hrs + Old orders ▸ Not delivered/Collected' } },
    { k: 'pick', ico: 'phone', label: 'Pick-ups due today', n: pickups.length, sub: pickups.length ? 'Not yet collected from client' : 'None scheduled', go: 'dispatch' },
    { k: 'drop', ico: 'truck', label: 'Deliveries due today', n: drops.length, sub: drops.length ? 'Not yet completed' : 'None scheduled', go: 'dispatch' },
  ];
  return (
    <div className="safi-remind-wrap" id="safi-reminders-deck">
    <h3 className="safi-remind-title">Reminders deck</h3>
    <div className="safi-remind">
      {tiles.map(x => (
        <button key={x.k} className={`safi-remind__t safi-remind__t--${x.k}${!x.good && x.n > 0 ? ' is-hot' : ''}`} onClick={() => { window.__safiPreset = x.preset || null; window.__safiFromDeck = true; setView(x.go); }} title="Open">
          <span className="safi-remind__ico"><Icon name={x.ico} size={16}/></span>
          <span className="safi-remind__lbl">{String(x.label).split(' ▸ ').map((part, i) => <React.Fragment key={i}>{i > 0 && <span className="safi-tri"> ▸ </span>}{part}</React.Fragment>)}</span>
          <b className="safi-remind__n">{x.n}</b>
          <span className="safi-remind__sub">{x.sub}</span>
        </button>
      ))}
    </div>
    </div>
  );
}

// ─── New Order screen ─────────────────────────────────────────────────────
function NewOrder({ setView, setActiveOrderId, lang, money, shop }) {
  const D = useStore();
  const [customerId, setCustomerId] = useStateFD('');
  // v2.7.5: prices on this screen use this client's agreed rates (if any).
  window.SAFI_PRICING.setClient(customerId);
  useEffectFD(() => () => window.SAFI_PRICING.setClient(''), []);
  const [group, setGroup] = useStateFD('normal');
  const [items, setItems] = useStateFD([]);
  // Items & services shows either the service buttons or the order's lines, in the same space.
  // Adding something opens the order view; "Add more" goes back to the buttons.
  // "Done" keeps the buttons up: anything added after it goes straight onto the order
  // without the pop-up (for the thing you forgot); "View order" brings the pop-up back.
  const [showTiles, setShowTiles] = useStateFD(true);
  const [pinTiles, setPinTiles] = useStateFD(false);
  const prevCount = useRefFD(0);
  useEffectFD(() => {
    if (items.length > prevCount.current && !pinTiles) setShowTiles(false);
    if (!items.length) { setShowTiles(true); setPinTiles(false); }
    prevCount.current = items.length;
  }, [items.length]);
  const tilesVisible = items.length === 0 || showTiles;
  // While an order is being keyed in, the ring around the shop logo spins (styles.css: data-keying).
  const keying = !!customerId || items.length > 0;
  useEffectFD(() => {
    const el = document.documentElement;
    if (keying) el.dataset.keying = '1'; else delete el.dataset.keying;
    return () => { delete el.dataset.keying; };
  }, [keying]);
  const [discountPct, setDiscountPct] = useStateFD(0);
  const [codeId, setCodeId] = useStateFD('');
  const [deposit, setDeposit] = useStateFD(0);
  const [method, setMethod] = useStateFD('mpesa');
  const [txn, setTxn] = useStateFD('');
  const [notes, setNotes] = useStateFD('');
  const [tag, setTag] = useStateFD('');
  const [search, setSearch] = useStateFD('');
  const [walkIn, setWalkIn] = useStateFD(false);
  const [showAdd, setShowAdd] = useStateFD(false);
  const [subtypePicker, setSubtypePicker] = useStateFD(null);
  const [otherForm, setOtherForm] = useStateFD(null);
  const [delForm, setDelForm] = useStateFD(null);

  const [showPreview, setShowPreview] = useStateFD(false);

  const customer = D.customers.find(c => c.id === customerId);
  const effGroup = customer ? customer.group : group;
  const isFirstTime = customer && customer.orders === 0;
  // Loyalty: every Nth order (default 10) earns a discount on the next one; the count then restarts.
  const LY = D.settings || {};
  // Points replace the visit count: with points on, the every-Nth-order discount is off.
  const PTS = window.SAFI_POINTS;
  const ptsCfg = PTS.cfg();
  const lyOn = !ptsCfg.on && LY.loyaltyOn !== false && Number(LY.loyaltyPct) > 0;
  const [usePts, setUsePts] = useStateFD(false);
  useEffectFD(() => { setUsePts(false); }, [customerId]);
  const lyEvery = Math.max(2, Number(LY.loyaltyEvery) || 10);
  const lyPct = Number(LY.loyaltyPct) || 0;
  const priorOrders = customer ? D.orders.filter(o => o.customer === customer.id && !o.rewashOf).length : 0;
  const lyPos = (priorOrders % (lyEvery + 1)) + 1;   // 1..N+1 within the current cycle
  const isLoyaltyOrder = lyOn && !!customer && lyPos === lyEvery + 1;
  const lyApplied = useRefFD(false);
  useEffectFD(() => {
    if (isLoyaltyOrder) { if (discountPct < lyPct) { setDiscountPct(lyPct); lyApplied.current = true; } }
    else if (lyApplied.current) { lyApplied.current = false; if (!codeId) setDiscountPct(0); }
  }, [customerId, isLoyaltyOrder]);
  // QR sign-up welcome offer: a one-time % on the customer's first order, until offerUntil.
  const offer = window.SAFI_OFFER.of(customer);
  const isWelcomeOrder = !!offer && offer.state === 'ok';
  const wcApplied = useRefFD(false);
  useEffectFD(() => {
    if (isWelcomeOrder && !offer.laundryOnly) { if (discountPct < offer.pct) { setDiscountPct(offer.pct); wcApplied.current = true; } }
    else if (wcApplied.current) { wcApplied.current = false; if (!codeId && !isLoyaltyOrder) setDiscountPct(0); }
  }, [customerId, isWelcomeOrder]);
  const qrBag = !!(customer && customer.source && window.SAFI_OFFER && window.SAFI_OFFER.freeBag(customer.source));
  const freeBagEnabled = D.settings?.firstTimeBagFree || qrBag;

  useEffectFD(() => { if (customer) setGroup(customer.group); }, [customerId]);

  const P = window.SAFI_PRICING;
  // Laundry Express = 50% of the laundry lines (wash/dry/fold, duvets…); dry cleaning, shoes excluded.
  const expressBase = items.reduce((s, it) => {
    if (it.svc === 'express') return s;
    const sv = D.services.find(x => x.id === it.svc);
    return sv && sv.category === 'laundry' ? s + P.line(sv, it.qty, effGroup, it.customPrice) : s;
  }, 0);
  const expressPct = Number((D.settings && D.settings.expressPct) ?? 50);
  // Keep Express priced at expressPct% of the laundry lines, and always as the last line.
  useEffectFD(() => {
    const i = items.findIndex(it => it.svc === 'express');
    if (i < 0) return;
    const want = Math.round(expressBase * expressPct / 100);
    // "Last" = only the other Express line may follow it (so the two never swap back and forth).
    const last = items.slice(i + 1).every(it => it.svc === 'dc-express');
    if (items[i].customPrice !== want || items[i].qty !== 1 || !last) {
      const ex = { ...items[i], qty: 1, customPrice: want, note: `${expressPct}% of laundry value` };
      setItems([...items.filter((_, j) => j !== i), ex]);
    }
  }, [expressBase, items, expressPct]);
  // Dry Cleaning Express = dcExpressPct% (default 75) of the dry cleaning lines only.
  const dcExpressBase = items.reduce((s, it) => {
    if (it.svc === 'dc-express') return s;
    const sv = D.services.find(x => x.id === it.svc);
    return sv && sv.category === 'drycleaning' ? s + P.line(sv, it.qty, effGroup, it.customPrice) : s;
  }, 0);
  const dcExpressPct = Number((D.settings && D.settings.dcExpressPct) ?? 75);
  useEffectFD(() => {
    const i = items.findIndex(it => it.svc === 'dc-express');
    if (i < 0) return;
    const want = Math.round(dcExpressBase * dcExpressPct / 100);
    const last = items.slice(i + 1).every(it => it.svc === 'express');
    if (items[i].customPrice !== want || items[i].qty !== 1 || !last) {
      const ex = { ...items[i], qty: 1, customPrice: want, note: `${dcExpressPct}% of dry cleaning value` };
      setItems([...items.filter((_, j) => j !== i), ex]);
    }
  }, [dcExpressBase, items, dcExpressPct]);
  const subtotal = items.reduce((s, it) => {
    const svc = D.services.find(x => x.id === it.svc);
    return s + P.line(svc, it.qty, effGroup, it.customPrice);
  }, 0);
  const code = (D.discounts || []).find(x => x.id === codeId && x.active !== false);
  const flatOff = code && code.type === 'flat' ? Number(code.value) || 0 : 0;
  // Laundry-only welcome offer (Karibu15): % of the laundry lines only.
  const wcLaundryBase = items.reduce((s, it) => {
    if (!window.SAFI_OFFER.isLaundryLine(it, D.services)) return s;
    const sv = D.services.find(x => x.id === it.svc);
    return s + P.line(sv, it.qty, effGroup, it.customPrice);
  }, 0);
  const welcomeOff = isWelcomeOrder && offer.laundryOnly ? Math.round(wcLaundryBase * offer.pct / 100) : 0;
  const welcomeUsed = isWelcomeOrder && (offer.laundryOnly ? welcomeOff > 0 : discountPct >= offer.pct);
  const baseDiscount = Math.min(subtotal, Math.round(subtotal * (discountPct / 100)) + flatOff + welcomeOff);
  // Points come off after any % / code discount, up to the whole remaining amount.
  const ptsAvail = customer ? PTS.usable(customer.id, subtotal - baseDiscount) : { pts: 0, kes: 0, balance: 0 };
  const ptsUsed = usePts ? ptsAvail.pts : 0;
  const ptsOff = usePts ? ptsAvail.kes : 0;
  const discount = Math.min(subtotal, baseDiscount + ptsOff);
  const total = Math.max(0, subtotal - discount);
  const balance = total;

  const filteredCust = D.customers
    .filter(c => (c.name || '').toLowerCase().includes(search.toLowerCase()) || String(c.phone || '').includes(search))
    .sort((a, b) => {
      // Most frequent clients first (by number of orders), then most recent, then A–Z.
      const n = (c) => D.orders.filter(o => o.customer === c.id).length || c.orders || 0;
      const last = (c) => D.orders.filter(o => o.customer === c.id).reduce((m, o) => (o.in > m ? o.in : m), '');
      return (n(b) - n(a)) || last(b).localeCompare(last(a)) || (a.name || '').localeCompare(b.name || '', 'en', { sensitivity: 'base' });
    });
  // The customer picked for this order stays first until the order is saved.
  { const k = filteredCust.findIndex(c => c.id === customerId); if (k > 0) filteredCust.unshift(filteredCust.splice(k, 1)[0]); }

  function handleSave(thenPrint) {
    if (!customerId) { toast('Pick a customer or add a new one first', 'error'); return; }
    { const cu = D.customers.find(c => c.id === customerId); if (!cu || String(cu.phone || '').replace(/\D/g, '').length < 9) { toast('This customer has no phone number. Add it (Customers → Edit) before saving the order.', 'error'); return; } }
    if (items.length === 0 || subtotal <= 0) {
      toast('Add at least one priced service', 'error');
      return;
    }
    if (D.settings?.requireTag && !String(tag).trim()) {
      toast('Enter the tag number from the tag book', 'error');
      return;
    }
    const linePriced = items.map(it => {
      const svc = D.services.find(s => s.id === it.svc);
      return { svc: it.svc, subtype: it.subtype || '', qty: it.qty, price: P.line(svc, it.qty, effGroup, it.customPrice), ...(it.unit ? { unit: it.unit } : {}) };
    });
    const order = window.SAFI_STORE.createOrder({
      customerId, items: linePriced, total, discount, discountPct,
      discountCode: code ? code.code : (welcomeUsed ? 'WELCOME-' + String(offer.campaign).toUpperCase() : ''),
      paid: 0, method: '—', txn: '',
      notes, tag: String(tag).trim(),
      pointsRedeemed: ptsUsed,
    });
    if (welcomeUsed) window.SAFI_STORE.audit('offer.welcome', order.id, `${offer.pct}% welcome${offer.laundryOnly ? ' on laundry' : ''} (${window.SAFI_OFFER.nameOf(offer.campaign)})`, { campaign: offer.campaign, pct: offer.pct, kes: offer.laundryOnly ? welcomeOff : baseDiscount });
    if (ptsUsed) window.SAFI_STORE.audit('points.redeem', order.id, `${ptsUsed} pts = ${money(ptsOff)}`, { pts: ptsUsed, kes: ptsOff });

    if (code) window.SAFI_STORE.useDiscount(code.id);
    // The customer's copy. This is the control that matters: once they hold a text
    // naming the order and the number to pay, the order cannot quietly not exist.
    if (customer && customer.phone) {
      const st = D.settings || {};
      const tpl = (D.smsTemplates || {}).intake
        || 'Vazi Safi: order {id} received, {items} item(s), total {total}. Tag {tag}. Pay ONLY to {payto}. Queries {owner}.';
      const body = window.safiTokens(tpl, order, customer)
        .replace(/\{name\}/g, firstName(customer.name))
        .replace(/\{id\}/g, orderNo(order.id))
        .replace(/\{tag\}/g, order.tag || '—')
        .replace(/\{items\}/g, String(items.reduce((n, it) => n + (it.qty || 0), 0)))
        .replace(/\{total\}/g, money(total))
        .replace(/\{payto\}/g, st.payTo || 'the shop till')
        .replace(/\{owner\}/g, st.ownerPhone || '');
      window.SAFI_STORE.logMessage({
        to: `${customer.prefix || ''} ${customer.phone}`.trim(),
        name: customer.name, body, orderId: order.id, stage: 'intake', method: 'sms',
      });
    }

    if (lyOn && customer && customer.phone && lyPos === lyEvery) {
      const rounds = Math.floor(priorOrders / (lyEvery + 1));
      const tplL = (D.smsTemplates || {}).loyalty
        || 'Hi {name}, thank you for choosing Vazi Safi! This is your {n}th order{since}. Your next order gets {pct}% off. Asante!';
      const bodyL = tplL.replace(/\{name\}/g, firstName(customer.name)).replace(/\{n\}/g, String(lyEvery)).replace(/\{pct\}/g, String(lyPct))
        .replace(/\{since\}/g, rounds > 0 ? ' since your last discount' : ' with us');
      window.SAFI_STORE.logMessage({ to: `${customer.prefix || ''} ${customer.phone}`.trim(), name: customer.name, body: bodyL, orderId: order.id, stage: 'loyalty', method: 'sms', customerId: customer.id });
    }
    toast(`Order ${orderNo(order.id)} created`, 'success');
    setActiveOrderId(order.id);
    setView(thenPrint ? 'receipt' : 'order-detail');
  }

  return (
    <>
      <Topbar
        title={t('new_order', lang)}
        subtitle="Tag items, calculate, collect payment, print receipt."
        right={<>
          <Button kind="ghost" onClick={() => setView('dashboard')}>{t('cancel', lang)}</Button>
          <Button kind="ghost" icon="search" onClick={() => setShowPreview(true)}>Preview</Button>
          <Button kind="secondary" icon="check" onClick={() => handleSave(false)}>{t('save', lang)}</Button>
          <Button kind="primary" icon="print" onClick={() => handleSave(true)}>{t('save_and_print', lang)}</Button>
          <Button kind="ghost" icon="download" onClick={() => safiPrintInvoice({ items, customer, effGroup, services: D.services, subtotal, discountPct, discount, total, shop, settings: D.settings || {} })}>Download invoice</Button>
        </>}
      />

      {isLoyaltyOrder && (
        <div className="safi-first-banner safi-first-banner--flash safi-loyal-banner">
          <div className="safi-first-banner__icon"><Icon name="tag" size={26}/></div>
          <div className="safi-first-banner__body">
            <b>⭐ LOYALTY REWARD · {customer.name} · order {lyPos} of the cycle</b>
            <p>{customer.name} has completed {lyEvery} orders. A {lyPct}% discount has been applied to this order. Let them know when handing over.</p>
          </div>
          <div className="safi-first-banner__pill">{lyPct}% OFF</div>
        </div>
      )}
      {offer && offer.state !== 'used' && (
        <div className={`safi-first-banner ${isWelcomeOrder ? 'safi-first-banner--flash safi-loyal-banner' : ''}`}>
          <div className="safi-first-banner__icon"><Icon name="tag" size={26}/></div>
          <div className="safi-first-banner__body">
            <b>{isWelcomeOrder ? '🎉 WELCOME OFFER' : 'Welcome offer expired'} · {customer.name} · signed up at {window.SAFI_OFFER.nameOf(offer.campaign)}</b>
            <p>{isWelcomeOrder
              ? (offer.laundryOnly
                ? <>{offer.pct}% off the <span style={{ fontWeight: 700 }}>laundry</span> items on this order (not dry cleaning or shoes), valid until {offer.until}. {welcomeOff > 0 ? <>Applied: <span style={{ fontWeight: 700 }}>− {money(welcomeOff)}</span>.</> : 'Add the laundry items and it is taken off by itself.'} One time only.</>
                : <>{offer.pct}% off this first order has been applied (valid until {offer.until}). Let them know when handing over.</>)
              : <>Their {offer.pct}% first-order offer ended on {offer.until}. No discount applies.</>}</p>
          </div>
          {isWelcomeOrder && <div className="safi-first-banner__pill">{offer.pct}% OFF{offer.laundryOnly ? ' LAUNDRY' : ''}</div>}
        </div>
      )}
      {isFirstTime && (
        <div className="safi-first-banner safi-first-banner--flash">
          <div className="safi-first-banner__icon"><Icon name="bag" size={28}/></div>
          <div className="safi-first-banner__body">
            <b>🎁 FIRST-TIME CUSTOMER · {customer.name}</b>
            <p>
              {freeBagEnabled
                ? (qrBag ? `${window.SAFI_OFFER.nameOf(customer.source)} sign-up: a FREE laundry bag is added to this order automatically. Hand it over with the order.` : 'A complimentary laundry bag will be auto-added to this order. Mention the welcome gift when handing over.')
                : 'New to Vazi Safi! Greet warmly and explain how the process works.'}
            </p>
          </div>
          <div className="safi-first-banner__pill">NEW</div>
        </div>
      )}

      <div className="safi-grid safi-grid--2-1">
        <div className="safi-stack">
          <Card title="1 · Customer">
            <div className="safi-cust-pick">
              <div className="safi-cust-pick__search">
                <Icon name="search" size={16}/>
                <input placeholder="Search by name or phone…" value={search} onChange={e => { setSearch(e.target.value); setWalkIn(false); }}/>
                <button className="safi-cust-pick__walk" onClick={() => setShowAdd(true)}>+ New customer</button>
              </div>
              <div className="safi-cust-pick__list">
                {!walkIn && filteredCust.slice(0, 8).map(c => (
                  <button key={c.id} className={`safi-cust-pick__item ${customerId === c.id ? 'is-active' : ''}`} onClick={() => { setCustomerId(c.id); setWalkIn(false); }}>
                    <span className="safi-cust-pick__avatar">{c.name.split(' ').map(s => s[0]).slice(0, 2).join('')}</span>
                    <span className="safi-cust-pick__name">
                      <b>{c.name}</b>
                      <span>{c.phone}</span>
                    </span>
                    <GroupBadge group={c.group}/>
                  </button>
                ))}
                {!walkIn && filteredCust.length === 0 && <div className="safi-cell-sub" style={{ padding: 12 }}>No match. Tap + New customer.</div>}
                {walkIn && <div className="safi-cell-sub" style={{ padding: 12 }}>Walk-in selected. No customer record will be saved. <button className="safi-rowlink" onClick={() => setWalkIn(false)}>Pick a customer instead</button></div>}
              </div>
              {!customerId && walkIn && (
                <div className="safi-walkin">
                  <label>Walk-in customer · pricing tier</label>
                  <div className="safi-seg">
                    {['student', 'normal', 'corporate'].map(g => (
                      <button key={g} className={`safi-seg__btn ${group === g ? 'is-active' : ''}`} onClick={() => setGroup(g)}>{t(g, lang)}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card title="2 · Items & services" action={<button className="safi-rowlink" onClick={() => setItems([...items, { svc: D.services[0]?.id, qty: 1 }])}>+ Add line</button>}>
            {/* Two views in the same space: the service buttons, and (once something is on the
                order) the order's lines with an "Add more" button that brings the buttons back. */}
            {tilesVisible && items.length > 0 && (
              <div className="safi-tiles-back">
                <span className="safi-cell-sub">{pinTiles ? `${items.length} item${items.length === 1 ? '' : 's'} on this order. Tap a service to add another.` : 'Tap a service to add it.'}</span>
                <Button kind="primary" icon="bag" onClick={() => { setPinTiles(false); setShowTiles(false); }}>View Order Cart ({items.length})</Button>
              </div>
            )}
            <div className="safi-items-stage">
            <div className={`safi-svc-grid ${tilesVisible ? '' : 'is-behind'}`} aria-hidden={!tilesVisible}>
              {(((customer && window.SAFI_PRICING.clientRates(customer.id)) || {}).extra || []).map(x => (
                <button key={'x:' + x.name} className="safi-svc-tile safi-svc-tile--agreed" onClick={() => setItems([...items, { svc: 'other', subtype: x.name, unit: x.unit || 'piece', qty: 1, customPrice: Number(x.price) || 0, note: 'Agreed item' }])}>
                  <span className="safi-svc-tile__ico"><Icon name="tag" size={20}/></span>
                  <span className="safi-svc-tile__lbl">{x.name}</span>
                  <span className="safi-svc-tile__price">{money(x.price)} / {x.unit || 'piece'}</span>
                  <span className="safi-svc-tile__sub">Agreed for {String(customer.name).split(' ')[0]}</span>
                </button>
              ))}
              {D.services.map(s => (
                <button key={s.id} className="safi-svc-tile" onClick={() => {
                  if (s.id === 'express') {
                    if (items.some(it => it.svc === 'express')) { toast('Express is already on this order'); return; }
                    setItems([...items, { svc: 'express', qty: 1, customPrice: Math.round(expressBase * expressPct / 100), note: `${expressPct}% of laundry value` }]);
                  } else if (s.id === 'dc-express') {
                    if (items.some(it => it.svc === 'dc-express')) { toast('Dry Cleaning Express is already on this order'); return; }
                    if (!dcExpressBase) toast('Add the dry cleaning items too: Express is worked out from them', 'success');
                    setItems([...items, { svc: 'dc-express', qty: 1, customPrice: Math.round(dcExpressBase * dcExpressPct / 100), note: `${dcExpressPct}% of dry cleaning value` }]);
                  } else if (s.id === 'other') {
                    setOtherForm({ desc: '', unit: 'piece', qty: 1, price: '' });
                  } else if (s.id === 'delivery') {
                    if (items.some(it => it.svc === 'delivery')) { toast('Pickup / Delivery is already on this order'); return; }
                    setDelForm({ kind: 'Pickup', price: '' });
                  } else if (s.subtypes && s.subtypes.length) {
                    setSubtypePicker({ svc: s });
                  } else {
                    setItems([...items, { svc: s.id, qty: 1 }]);
                  }
                }}>
                  <span className="safi-svc-tile__ico"><Icon name={s.id === 'wash-piece' ? 'washpiece' : s.icon} size={20}/></span>
                  <span className="safi-svc-tile__lbl">{s.id === 'wash-piece' ? 'Wash & Fold (per piece)' : (s.tileName || s.name)}</span>
                  <span className="safi-svc-tile__price">{s.id === 'other' ? 'Any item · kg or pieces' : s.id === 'delivery' ? 'Price set by attendant' : s.id === 'express' ? `${expressPct}% of order value` : s.id === 'dc-express' ? `${dcExpressPct}% of dry cleaning value` : s.tellerPrice ? 'Price set by attendant' : P.ruleFor(s, effGroup) ? P.describe(P.ruleFor(s, effGroup)) : <>{money(P.unitPrice(s, effGroup))} / {s.unit}</>}</span>
                  {s.subtypes && s.subtypes.length > 0 && <span className="safi-svc-tile__sub">Pick from {s.subtypes.length} types →</span>}
                </button>
              ))}
            </div>

            {!tilesVisible && <div className="safi-items-overlay"><div className="safi-items safi-items--panel" role="dialog" aria-label="Items on this order">
              <div className="safi-items__bar">
                <b>On this order · {items.length} item{items.length === 1 ? '' : 's'}</b>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button kind="ghost" icon="plus" onClick={() => { setPinTiles(false); setShowTiles(true); }}>Add more</Button>
                  <Button kind="primary" icon="check" onClick={() => { setPinTiles(true); setShowTiles(true); }}>Done</Button>
                </div>
              </div>
              <div className="safi-items__hd">
                <span>Service / Type</span><span>Qty</span><span>Unit price</span><span>Line total</span><span></span>
              </div>
              {items.map((it, i) => {
                const svc = D.services.find(x => x.id === it.svc);
                const isOther = it.svc === 'other';
                const isTrip = it.svc === 'delivery';
                const qsvc = it.unit ? { unit: it.unit } : svc;
                const unit = it.customPrice ?? P.unitPrice(svc, effGroup);
                const rule = it.customPrice == null ? P.ruleFor(svc, effGroup) : null;
                const upd = patch => { const n = [...items]; n[i] = { ...n[i], ...patch }; setItems(n); };
                return (
                  <div key={i} className="safi-items__row">
                    <div className="safi-items__svc">
                      <select value={it.svc} onChange={e => {
                        const next = [...items];
                        const newSvc = D.services.find(s => s.id === e.target.value);
                        next[i] = e.target.value === 'other'
                          ? { ...next[i], svc: 'other', subtype: '', unit: 'piece', customPrice: next[i].customPrice ?? 0 }
                          : { svc: e.target.value, qty: next[i].qty, subtype: newSvc?.subtypes?.[0] || '' };
                        setItems(next);
                      }}>
                        {D.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                      {isOther && (
                        <div className="safi-other-inline">
                          <input className="safi-items__subtype" placeholder="What is it? e.g. Wedding dress" value={it.subtype || ''} onChange={e => upd({ subtype: e.target.value })}/>
                          <select className="safi-items__subtype" value={it.unit || 'piece'} onChange={e => upd({ unit: e.target.value, qty: e.target.value === 'kg' ? it.qty : Math.max(1, Math.round(it.qty || 1)) })}>
                            <option value="piece">Pieces</option><option value="kg">Kg</option>
                          </select>
                        </div>
                      )}
                      {isTrip && (
                        <select className="safi-items__subtype" value={it.subtype || 'Pickup'} onChange={e => upd({ subtype: e.target.value })}>
                          {['Pickup', 'Delivery', 'Pickup & delivery'].map(k => <option key={k} value={k}>{k}</option>)}
                        </select>
                      )}
                      {!isOther && !isTrip && svc?.subtypes && svc.subtypes.length > 0 && (
                        <select className="safi-items__subtype" value={it.subtype || ''} onChange={e => {
                          const next = [...items]; next[i] = { ...next[i], subtype: e.target.value }; setItems(next);
                        }}>
                          {svc.subtypes.map(st => {
                            const name = typeof st === 'string' ? st : st.name;
                            return <option key={name} value={name}>{name}</option>;
                          })}
                        </select>
                      )}
                    </div>
                    {isTrip ? <span className="safi-cell-sub">1 trip</span> : <div className="safi-qty">
                      <button onClick={() => { const n = [...items]; n[i].qty = qtyStep(qsvc, n[i].qty, -1); setItems(n); }}>−</button>
                      <input type="number" step={qsvc?.unit === 'kg' ? '0.1' : '1'} min="0" value={it.qty} onChange={e => { const n = [...items]; n[i].qty = qtyClean(qsvc, e.target.value); setItems(n); }}/>
                      <span className="safi-qty__unit">{qsvc?.unit}</span>
                      <button onClick={() => { const n = [...items]; n[i].qty = qtyStep(qsvc, n[i].qty, 1); setItems(n); }}>+</button>
                    </div>}
                    {isOther || isTrip
                      ? <input type="number" min="0" className="safi-input safi-mono safi-other-price" placeholder={isTrip ? 'KES charge' : `KES / ${it.unit || 'piece'}`} value={it.customPrice ?? ''} onChange={e => upd({ customPrice: e.target.value === '' ? 0 : Math.max(0, +e.target.value || 0) })}/>
                      : <span className={rule ? 'safi-cell-sub' : 'safi-mono'}>{rule ? P.describe(rule) : money(unit)}</span>}
                    <span className="safi-mono safi-cell-strong">{money(P.line(svc, it.qty, effGroup, it.customPrice))}</span>
                    <button className="safi-items__del" onClick={() => setItems(items.filter((_, j) => j !== i))}>×</button>
                  </div>
                );
              })}
              <div className="safi-items__foot">
                <Button kind="ghost" icon="plus" onClick={() => { setPinTiles(false); setShowTiles(true); }}>Add more</Button>
                <Button kind="primary" icon="check" onClick={() => { setPinTiles(true); setShowTiles(true); }}>Done</Button>
              </div>
            </div></div>}
            </div>
          </Card>

          <Card title="3 · Notes & special instructions">
            <textarea className="safi-textarea" placeholder="e.g. Separate whites, gentle cycle, fragrance-free…" value={notes} onChange={e => setNotes(e.target.value)}/>
            {customer && (
              <div className="safi-residence-row">
                <label>Residence <span className="safi-cell-sub">(optional · saved to customer)</span>
                  <input className="safi-input" defaultValue={customer.location || ''}
                    onBlur={e => {
                      const v = e.target.value.trim();
                      if (v !== (customer.location || '')) {
                        window.SAFI_STORE.updateCustomer(customer.id, { location: v });
                        toast('Residence updated');
                      }
                    }}
                    placeholder="e.g. Karen · Kilimani · Westgate Apt 3B"/>
                </label>
              </div>
            )}
          </Card>
        </div>

        <div className="safi-stack safi-summary-rail">
          <Card title="Summary" className="safi-sticky">
            <div className="safi-sum">
              {customer && window.SAFI_PRICING.clientRates(customer.id) && <div className="safi-sum__row"><span className="safi-agreed">Agreed rates</span><span className="safi-cell-sub">{customer.name}'s contract prices</span></div>}
              <div className="safi-sum__row"><span>{t('subtotal', lang)}</span><span className="safi-mono">{money(subtotal)}</span></div>
              <div className="safi-sum__row">
                <span>{t('discount', lang)}</span>
                <div className="safi-inline-input">
                  {(D.discounts || []).some(x => x.active !== false) && (
                    <select className="safi-input safi-input--code" value={codeId} title="Discount code" onChange={e => { const c = (D.discounts || []).find(x => x.id === e.target.value); setCodeId(e.target.value); setDiscountPct(c && c.type === 'pct' ? Number(c.value) || 0 : 0); }}>
                      <option value="">No code</option>
                      {(D.discounts || []).filter(x => x.active !== false).map(x => <option key={x.id} value={x.id}>{x.code} ({x.type === 'pct' ? x.value + '%' : 'KES ' + x.value})</option>)}
                    </select>
                  )}
                  <input type="number" min="0" max="100" value={discountPct} onChange={e => { setCodeId(''); setDiscountPct(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0))); }}/>
                  <span className="safi-pct">%</span>
                  <span className="safi-cell-sub safi-mono" style={{ marginLeft: 6 }}>— {money(baseDiscount)}</span>
                </div>
              </div>
              {welcomeOff > 0 && <div className="safi-sum__row"><span className="safi-cell-sub">incl. {window.SAFI_OFFER.nameOf(offer.campaign)} {offer.pct}% on laundry</span><span className="safi-cell-sub safi-mono">— {money(welcomeOff)}</span></div>}
              {ptsCfg.on && customer && PTS.eligible(customer) && (
                ptsAvail.pts > 0 ? (
                  <label className="safi-sum__row safi-pts-use" style={{ cursor: 'pointer' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input type="checkbox" checked={usePts} onChange={e => setUsePts(e.target.checked)}/>
                      Use points <span className="safi-cell-sub">({ptsAvail.balance} available)</span>
                    </span>
                    <span className="safi-mono">{usePts ? `— ${money(ptsOff)}` : `${ptsAvail.pts} pts = ${money(ptsAvail.kes)}`}</span>
                  </label>
                ) : (
                  <div className="safi-sum__row"><span className="safi-cell-sub">Points</span><span className="safi-cell-sub safi-mono">{ptsAvail.balance} pts{ptsAvail.balance < ptsCfg.minRedeem ? ` · usable from ${ptsCfg.minRedeem}` : ''}</span></div>
                )
              )}
              <div className="safi-sum__row safi-sum__row--total"><span>{t('total', lang)}</span><span className="safi-mono">{money(total)}</span></div>

              <div className="safi-sum__divider"/>

              <div className="safi-sum__divider"/>

              <div className="safi-tagentry">
                <label>Tag number{D.settings?.requireTag ? <span className="safi-req">required</span> : <span className="safi-cell-sub" style={{ marginLeft: 6, fontWeight: 400 }}>optional</span>}</label>
                <input className="safi-input safi-mono" value={tag} inputMode="numeric"
                  placeholder="e.g. 10482" onChange={e => setTag(e.target.value.replace(/[^\d-]/g, ''))}/>
                <span className="safi-hint">Read it off the tag you pinned to the bundle.</span>
              </div>

              {(D.settings?.payTo || '') && (
                <div className="safi-callout safi-callout--lock">
                  <Icon name="lock" size={14}/>
                  <span>M-Pesa goes to <b className="safi-mono">{D.settings.payTo}</b>{D.settings.payToName ? ` (${D.settings.payToName})` : ''} only.</span>
                </div>
              )}

              <div className="safi-sum__divider"/>
              <div className="safi-sum__row safi-sum__row--balance"><span>{t('balance', lang)}</span><span className="safi-mono">{money(balance)}</span></div>

              <div className="safi-sum__actions">
                <Button kind="ghost" full icon="search" onClick={() => setShowPreview(true)}>Preview</Button>
                <Button kind="secondary" full icon="check" onClick={() => handleSave(false)}>{t('save', lang)}</Button>
                <Button kind="primary" full icon="print" onClick={() => handleSave(true)}>{t('save_and_print', lang)}</Button>
                <Button kind="ghost" full icon="download" onClick={() => safiPrintInvoice({ items, customer, effGroup, services: D.services, subtotal, discountPct, discount, total, shop, settings: D.settings || {} })}>Download invoice</Button>
              </div>
            </div>
          </Card>

          {customer && (
            <Card title="Customer history">
              <div className="safi-mini-cust">
                <div className="safi-mini-cust__row"><span>Total orders</span><b>{customer.orders}</b></div>
                <div className="safi-mini-cust__row"><span>Lifetime spend</span><b className="safi-mono">{money(customer.spend)}</b></div>
                {ptsCfg.on ? (() => {
                  if (!PTS.eligible(customer)) return <div className="safi-mini-cust__row"><span>Points</span><b className="safi-cell-sub">Not for {customer.group} clients</b></div>;
                  const a = PTS.account(customer.id);
                  return <>
                    <div className="safi-mini-cust__row"><span>Points</span><b className="safi-mono">{a.balance} pts · {money(Math.round(a.balance * ptsCfg.value))}</b></div>
                    {a.pending > 0 && <div className="safi-mini-cust__row"><span className="safi-cell-sub">Pending (unpaid orders)</span><span className="safi-cell-sub safi-mono">+{a.pending} pts</span></div>}
                    {a.balance >= ptsCfg.minRedeem && a.balance > 0 && <div className="safi-mini-cust__bonus">Can use {a.balance} pts on this order</div>}
                  </>;
                })() : <>
                  <div className="safi-mini-cust__row"><span>Loyalty</span><b>{customer.loyalty} / 10</b></div>
                  <div className="safi-mini-cust__loy"><div style={{ width: `${customer.loyalty * 10}%` }}/></div>
                  {customer.loyalty >= 9 && <div className="safi-mini-cust__bonus">🎉 Next order: KES 500 off!</div>}
                </>}
              </div>
            </Card>
          )}
        </div>
      </div>

      <AddCustomerModal open={showAdd} onClose={() => setShowAdd(false)} onCreated={(c) => { setCustomerId(c.id); setShowAdd(false); }}/>

      <Modal open={showPreview} onClose={() => setShowPreview(false)} title="Receipt preview" width={420}
        footer={<>
          <Button kind="ghost" onClick={() => setShowPreview(false)}>Close</Button>
          <Button kind="secondary" icon="check" onClick={() => { setShowPreview(false); handleSave(false); }}>Save</Button>
          <Button kind="primary" icon="print" onClick={() => { setShowPreview(false); handleSave(true); }}>Save & print</Button>
        </>}>
        <NewOrderPreview
          items={(() => {
            const bag = D.settings?.freeBagServiceId || 'laundry-bag';
            const hasLaundry = items.some(it => D.services.find(s => s.id === it.svc)?.category === 'laundry');
            return isFirstTime && freeBagEnabled && (hasLaundry || qrBag) && !items.some(i => i.svc === bag && i.free)
              ? [...items, { svc: bag, qty: 1, free: true, subtype: 'Free welcome bag', customPrice: 0 }]
              : items;
          })()} subtotal={subtotal} discount={discount} discountPct={discountPct}
          total={total} deposit={deposit} balance={balance}
          method={method} txn={txn} notes={notes}
          customer={customer} effGroup={effGroup}
          services={D.services} money={money}/>
      </Modal>

      <Modal open={!!delForm} onClose={() => setDelForm(null)} title="Pickup / Delivery" width={420}
        footer={<>
          <Button kind="ghost" onClick={() => setDelForm(null)}>Cancel</Button>
          <Button kind="primary" icon="check" onClick={() => {
            const p = Math.round(+delForm.price);
            if (!(p >= 0) || delForm.price === '') { toast('Enter the charge (0 if free)', 'error'); return; }
            setItems([...items, { svc: 'delivery', subtype: delForm.kind, unit: 'trip', qty: 1, customPrice: p }]);
            setDelForm(null);
          }}>Add to order</Button>
        </>}>
        {delForm && <div className="safi-form">
          <div className="safi-seg">
            {['Pickup', 'Delivery', 'Pickup & delivery'].map(k => <button key={k} className={`safi-seg__btn ${delForm.kind === k ? 'is-active' : ''}`} onClick={() => setDelForm({ ...delForm, kind: k })}>{k}</button>)}
          </div>
          <label>Charge (KES) — set by attendant<input type="number" min="0" autoFocus className="safi-input safi-mono" placeholder="e.g. 400" value={delForm.price} onChange={e => setDelForm({ ...delForm, price: e.target.value })}/></label>
          <p className="safi-hint">Depends on distance. Enter 0 if the trip is free.</p>
        </div>}
      </Modal>

      <Modal open={!!otherForm} onClose={() => setOtherForm(null)} title="Other item or service" width={460}
        footer={<>
          <Button kind="ghost" onClick={() => setOtherForm(null)}>Cancel</Button>
          <Button kind="primary" icon="check" onClick={() => {
            const o = otherForm;
            if (!o.desc.trim()) { toast('Say what the item is', 'error'); return; }
            if (!(+o.price > 0)) { toast('Enter a price', 'error'); return; }
            if (!(+o.qty > 0)) { toast('Enter a quantity', 'error'); return; }
            setItems([...items, { svc: 'other', subtype: o.desc.trim(), unit: o.unit, qty: qtyClean({ unit: o.unit }, o.qty), customPrice: +o.price }]);
            setOtherForm(null);
          }}>Add to order</Button>
        </>}>
        {otherForm && (() => {
          const o = otherForm, set = p => setOtherForm({ ...o, ...p });
          const total = Math.round((+o.qty || 0) * (+o.price || 0));
          return (
            <div className="safi-form">
              <label>What is it?<input className="safi-input" autoFocus placeholder="e.g. Wedding dress, apron, carpet" value={o.desc} onChange={e => set({ desc: e.target.value })}/></label>
              <div>
                <div className="safi-cell-sub" style={{ marginBottom: 6 }}>Charge by</div>
                <div className="safi-seg">
                  <button className={`safi-seg__btn ${o.unit === 'piece' ? 'is-active' : ''}`} onClick={() => set({ unit: 'piece', qty: Math.max(1, Math.round(+o.qty || 1)) })}>Count (pieces)</button>
                  <button className={`safi-seg__btn ${o.unit === 'kg' ? 'is-active' : ''}`} onClick={() => set({ unit: 'kg' })}>Weight (kg)</button>
                </div>
              </div>
              <div className="safi-form__row">
                <label>{o.unit === 'kg' ? 'Weight (kg)' : 'How many'}
                  <div className="safi-qty">
                    <button onClick={() => set({ qty: qtyStep({ unit: o.unit }, o.qty, -1) })}>−</button>
                    <input type="number" step={o.unit === 'kg' ? '0.1' : '1'} min="0" value={o.qty} onChange={e => set({ qty: qtyClean({ unit: o.unit }, e.target.value) })}/>
                    <span className="safi-qty__unit">{o.unit}</span>
                    <button onClick={() => set({ qty: qtyStep({ unit: o.unit }, o.qty, 1) })}>+</button>
                  </div>
                </label>
                <label>Price per {o.unit === 'kg' ? 'kg' : 'piece'} (KES)<input type="number" min="0" className="safi-input safi-mono" value={o.price} onChange={e => set({ price: e.target.value })}/></label>
              </div>
              <div className="safi-other-total"><span>Line total</span><b className="safi-mono">{money(total)}</b></div>
            </div>
          );
        })()}
      </Modal>

      <Modal open={!!subtypePicker} onClose={() => setSubtypePicker(null)}
        title={subtypePicker ? `Choose ${subtypePicker.svc.name} types & quantities` : ''} width={560}
        footer={<>
          <Button kind="ghost" onClick={() => setSubtypePicker(null)}>Cancel</Button>
          <Button kind="primary" icon="check" onClick={() => {
            const picked = (subtypePicker.qty || {});
            const toAdd = [];
            for (const [name, q] of Object.entries(picked)) {
              if (q > 0) {
                const sub = subtypePicker.svc.subtypes.find(s => (typeof s === 'string' ? s : s.name) === name);
                const subObj = typeof sub === 'string' ? { name: sub } : sub;
                const isOtherRow = /^other$/i.test(String(name).trim());
                if (isOtherRow && !subtypePicker.svc.tellerPrice) {
                  const typed = (subtypePicker.price || {})[name];
                  const pr = typed != null && typed !== '' ? Number(typed) || 0 : window.SAFI_PRICING.subPrice(subtypePicker.svc, subObj, effGroup).price;
                  if (pr <= 0) { toast(`Enter a price for ${name}`, 'error'); return; }
                  toAdd.push({ svc: subtypePicker.svc.id, subtype: name, qty: q, customPrice: pr });
                  continue;
                }
                if (subtypePicker.svc.tellerPrice) {
                  const pr = Number((subtypePicker.price || {})[name]) || 0;
                  if (pr <= 0) { toast(`Enter a price for ${name}`, 'error'); return; }
                  toAdd.push({ svc: subtypePicker.svc.id, subtype: name, qty: q, customPrice: pr });
                  continue;
                }
                toAdd.push({
                  svc: subtypePicker.svc.id, subtype: name, qty: q,
                  // store override price if subtype has explicit price, else fall back to tier
                  customPrice: window.SAFI_PRICING.subPrice(subtypePicker.svc, subObj, effGroup).price,
                  note: window.SAFI_PRICING.subPrice(subtypePicker.svc, subObj, effGroup).promo || undefined,
                });
              }
            }
            if (!toAdd.length) { toast('Pick at least one with quantity', 'error'); return; }
            setItems([...items, ...toAdd]);
            setSubtypePicker(null);
            toast(`${toAdd.length} item${toAdd.length > 1 ? 's' : ''} added`);
          }}>Add to order</Button>
        </>}>
        {subtypePicker && (
          <div className="safi-subtype-multi">
            <p className="safi-cell-sub" style={{ marginTop: 0 }}>Set quantity for each type. Items with quantity 0 are skipped.</p>
            {subtypePicker.svc.subtypes.map((st, i) => {
              const sub = typeof st === 'string' ? { name: st } : st;
              const tier = subtypePicker.svc.tiers[effGroup] || 0;
              // "Other" is always priced by the attendant (pre-filled with the standard price).
              const isOther = /^other$/i.test(String(sub.name || '').trim());
              const tp = !!subtypePicker.svc.tellerPrice || isOther;
              const base = window.SAFI_PRICING.subPrice(subtypePicker.svc, sub, effGroup);
              const typed = (subtypePicker.price || {})[sub.name];
              const sp = tp ? { price: typed != null && typed !== '' ? Number(typed) || 0 : (isOther && !subtypePicker.svc.tellerPrice ? base.price : 0), promo: '' } : base;
              const price = sp.price;
              const q = (subtypePicker.qty && subtypePicker.qty[sub.name]) || 0;
              const setQ = (newQ) => setSubtypePicker({ ...subtypePicker, qty: { ...(subtypePicker.qty || {}), [sub.name]: Math.max(0, newQ) }});
              return (
                <div key={i} className={`safi-subtype-multi__row ${q > 0 ? 'is-picked' : ''}`}>
                  <Icon name={subtypePicker.svc.icon} size={16}/>
                  <span className="safi-subtype-multi__name">{sub.name}</span>
                  {tp ? <input type="number" min="0" className="safi-input safi-mono" style={{ width: 90 }} placeholder="KES" value={(subtypePicker.price || {})[sub.name] ?? (isOther && !subtypePicker.svc.tellerPrice ? base.price : '')} onChange={e => setSubtypePicker({ ...subtypePicker, price: { ...(subtypePicker.price || {}), [sub.name]: e.target.value } })}/>
                  : <span className="safi-subtype-multi__price safi-mono">{money(price)}{sub.price != null && sub.price !== tier ? ' *' : ''}</span>}
                  {sp.promo && <span className="safi-tag safi-tag--green" style={{ fontSize: 10 }}>{sp.promo}</span>}
                  <div className="safi-qty">
                    <button onClick={() => setQ(q - 1)}>−</button>
                    <input type="number" value={q} min="0" onChange={e => setQ(parseInt(e.target.value) || 0)}/>
                    <button onClick={() => setQ(q + 1)}>+</button>
                  </div>
                  <span className="safi-subtype-multi__line safi-mono safi-cell-strong">{q > 0 ? money(price * q) : '—'}</span>
                </div>
              );
            })}
            <p className="safi-hint">* indicates a price specific to this subtype (override from Management).</p>
          </div>
        )}
      </Modal>
    </>
  );
}

// ─── Receipt preview (used in New Order before saving) ────────────────────
// ─── Invoice (v2.7.1) ─────────────────────────────────────────────────────
// From New Order, before anything is saved: an A4 invoice of what is on the screen
// (customer, items, discount, total) for a client or their boss to approve. No order is
// created and nothing changes; the number is the date and time (INV-261212-1430).
function safiPrintInvoice({ items, customer, effGroup, services, subtotal, discountPct, discount, total, shop, settings }) {
  if (!items || !items.length) { toast('Add the items first', 'error'); return; }
  const PR = window.SAFI_PRICING;
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const K = (n) => 'KES ' + Math.round(Number(n) || 0).toLocaleString('en-KE');
  const now = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  const no = `INV-${String(now.getFullYear()).slice(2)}${p2(now.getMonth() + 1)}${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}`;
  const day = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const until = new Date(now.getTime() + 14 * 864e5);
  const rows = items.map(l => {
    const s = services.find(x => x.id === l.svc) || {};
    const unitName = (l.unit || s.unit) === 'piece' ? 'pc' : (l.unit || s.unit || '');
    const rule = l.customPrice == null && PR.ruleFor ? PR.ruleFor(s, effGroup) : null;
    const unit = rule ? PR.describe(rule) : K(l.customPrice ?? PR.unitPrice(s, effGroup));
    const name = l.subtype ? (/^other$/i.test(s.id || '') || /^other$/i.test(s.name || '') ? l.subtype : `${s.name || ''} · ${l.subtype}`) : (s.name || l.svc);
    return `<tr><td>${esc(name)}${l.free ? ' <small>(free)</small>' : ''}</td><td class="n">${esc(l.qty)} ${esc(unitName)}</td><td class="n">${esc(unit)}</td><td class="n">${K(PR.line(s, l.qty, effGroup, l.customPrice))}</td></tr>`;
  }).join('');
  const cname = customer ? customer.name : 'Walk-in customer';
  const phone = customer ? `${customer.prefix || '+254'} ${customer.phone || ''}` : '';
  const strip = (v, re) => String(v || '').replace(re, '');
  const payLines = [
    shop && shop.mpesaTill ? `M-Pesa Paybill: <b>${esc(strip(shop.mpesaTill, /^.*?paybill\s*:?\s*/i))}</b>` : '',
    shop && shop.bank ? `Send Money: <b>${esc(strip(shop.bank, /^.*?send money\s*:?\s*/i))}</b>` : '',
  ].filter(Boolean).join(' &nbsp;·&nbsp; ');
  const fname = `Invoice ${no} - ${String(cname).split(' ')[0]}`;
  const logo = window.VAZI_LOGO_LETTERHEAD || window.VAZI_LOGO_LOCKUP;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(fname)}</title><style>
@page{size:A4;margin:16mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Arial,Helvetica,sans-serif;color:#1d1730;font-size:12.5px}
.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #5C2D91;padding-bottom:10px;margin-bottom:16px}.hd .logo{height:120px;width:auto;display:block}.hd h1{margin:0;color:#5C2D91}
.hd .r{text-align:right}.ttl{font-size:26px;letter-spacing:.08em;color:#5C2D91;font-weight:800}.m{color:#5b5670;margin-top:3px}
.two{display:flex;justify-content:space-between;gap:20px;margin-bottom:16px}.box span{display:block;font-size:10.5px;text-transform:uppercase;color:#5b5670;letter-spacing:.05em;margin-bottom:3px}.box b{font-size:15px}
table{width:100%;border-collapse:collapse}th,td{padding:8px;border-bottom:1px solid #e6e2ef;text-align:left;vertical-align:top}th{background:#f3f0f8;font-size:10.5px;text-transform:uppercase}td.n,th.n{text-align:right;white-space:nowrap}small{color:#5b5670}
.tot{margin-left:auto;width:300px;margin-top:10px}.tot div{display:flex;justify-content:space-between;padding:5px 8px}.tot .g{border-top:2px solid #1d1730;font-size:16px;font-weight:800;margin-top:4px;padding-top:8px}
.pay{margin-top:22px;padding:10px 12px;background:#f3f0f8;border-radius:8px}.ft{margin-top:26px;font-size:10.5px;color:#5b5670;text-align:center}
</style></head><body>
<div class="hd"><div>${logo ? `<img class="logo" src="${logo}" alt="${esc(shop && shop.name)}">` : `<h1>${esc(shop && shop.name)}</h1>`}<div class="m">${esc(shop && shop.address)}</div><div class="m">${esc(shop && shop.kra)}</div></div>
<div class="r"><div class="ttl">INVOICE</div><div class="m">No. <b>${no}</b></div><div class="m">Date: ${day(now)}</div><div class="m">Valid until: ${day(until)}</div></div></div>
<div class="two"><div class="box"><span>Bill to</span><b>${esc(cname)}</b>${phone.trim() ? `<div class="m">${esc(phone)}</div>` : ''}</div></div>
<table><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="tot"><div><span>Subtotal</span><span>${K(subtotal)}</span></div>${discountPct > 0 ? `<div><span>Discount (${discountPct}%)</span><span>− ${K(discount)}</span></div>` : ''}<div class="g"><span>TOTAL</span><span>${K(total)}</span></div></div>
${payLines ? `<div class="pay"><b>How to pay</b><br>${payLines}${settings.payToName ? ` &nbsp;·&nbsp; ${esc(settings.payToName)}` : ''}</div>` : ''}
<p class="ft">${esc(shop && shop.name)}${settings.ownerPhone ? ' · ' + esc(settings.ownerPhone) : ''} · This invoice is valid for 14 days. Asante sana!</p>
</body></html>`;
  try { window.SAFI_STORE.audit && window.SAFI_STORE.audit('invoice.print', no, `${cname} · ${K(total)}`); } catch (e) {}
  safiSavePdf(html, fname);
}


// ─── Agreed rates for one corporate client (v2.7.5, Management) ───────────
// Stored in synced settings.clientRates[customerId]; merged per client (newest wins).
// Anything left blank uses the Corporate price list.
function ClientRatesModal({ customer, onClose }) {
  const D = useStore();
  const P = window.SAFI_PRICING;
  const cur = P.clientRates(customer.id) || {};
  const wf0 = cur.wf || null;
  // First tab: a plain per-kg price for this client (blank = the Corporate list). It stays on this tab.
  const plain = wf0 && wf0.base == null && wf0.rate != null && !Number(wf0.min);
  const [wfKind, setWfKind] = useStateFD(wf0 ? (wf0.base != null ? 'block' : plain ? 'list' : 'perkg') : 'list');
  const [listRate, setListRate] = useStateFD(plain ? String(wf0.rate) : '');
  const [wf, setWf] = useStateFD(wf0 || {});
  const [svc, setSvc] = useStateFD({ ...(cur.svc || {}) });
  const [sub, setSub] = useStateFD({ ...(cur.sub || {}) });
  const [note, setNote] = useStateFD(cur.note || '');
  const [open, setOpen] = useStateFD({});
  // v2.7.6: items only this client has (e.g. Overall, Uniform set): name, unit, price.
  const [extra, setExtra] = useStateFD((cur.extra || []).map(x => ({ ...x })));
  const [nx, setNx] = useStateFD({ name: '', unit: 'piece', price: '' });
  const skip = new Set(['express', 'dc-express', 'delivery', 'other', 'wash-fold', 'laundry-bag']);
  const list = (D.services || []).filter(x => !skip.has(x.id));
  const wfSvc = (D.services || []).find(x => x.id === 'wash-fold');
  const corpRule = P.corporateRule();
  const listWf = corpRule ? P.describe(corpRule) : `KES ${(wfSvc && wfSvc.tiers && wfSvc.tiers.corporate) || 0}/kg`;
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !isNaN(Number(v))).map(([k, v]) => [k, Number(v)]));
  function save(clear) {
    const all = { ...((D.settings || {}).clientRates || {}) };
    const now = Date.now();
    if (clear) all[customer.id] = { deleted: true, u: now };
    else {
      const w = wfKind === 'list' ? (Number(listRate) > 0 ? { rate: Number(listRate), min: 0 } : null) : wfKind === 'perkg' ? { rate: Number(wf.rate) || 0, min: Number(wf.min) || 0 } : wfKind === 'block' ? { base: Number(wf.base) || 0, upTo: Number(wf.upTo) || 0, extra: Number(wf.extra) || 0 } : null;
      const ex = extra.filter(x => String(x.name || '').trim() && Number(x.price) > 0).map(x => ({ name: String(x.name).trim(), unit: x.unit || 'piece', price: Number(x.price) }));
      if (nx.name.trim() && Number(nx.price) > 0) ex.push({ name: nx.name.trim(), unit: nx.unit, price: Number(nx.price) });
      all[customer.id] = { u: now, wf: w, svc: clean(svc), sub: clean(sub), extra: ex, note: note.trim() };
    }
    window.SAFI_STORE.setSetting('clientRates', all);
    try { window.SAFI_STORE.audit('pricing.client', customer.id, clear ? `${customer.name}: agreed rates removed` : `${customer.name}: agreed rates saved`); } catch (e) {}
    toast(clear ? 'Agreed rates removed' : 'Agreed rates saved');
    onClose();
  }
  const subsOf = (x) => (x.subtypes || []).map(t => typeof t === 'string' ? { name: t } : t).filter(t => !/^other$/i.test(t.name || ''));
  return (
    <Modal open onClose={onClose} title={`Agreed rates · ${customer.name}`} width={720}
      footer={<>
        {P.clientRates(customer.id) && <Button kind="ghost" onClick={() => save(true)}>Remove all</Button>}
        <span style={{ flex: 1 }}/>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="primary" icon="check" onClick={() => save(false)}>Save rates</Button>
      </>}>
      <div className="safi-form">
        <p className="safi-cell-sub" style={{ marginTop: 0 }}>Prices agreed with this client. Leave a box blank to use the Corporate price list (shown greyed). New orders use these at once on every laptop; orders already taken keep their price.</p>
        <div className="safi-pm__edit">
          <b>Wash & Fold</b>
          <div className="safi-seg">
            <button className={`safi-seg__btn ${wfKind === 'list' ? 'is-active' : ''}`} onClick={() => setWfKind('list')}>{Number(listRate) > 0 ? `Per kg (KES ${Number(listRate).toLocaleString('en-KE')}/kg)` : `Corporate list (${listWf})`}</button>
            <button className={`safi-seg__btn ${wfKind === 'perkg' ? 'is-active' : ''}`} onClick={() => { const L = (wfSvc && wfSvc.tiers && wfSvc.tiers.corporate) || 100; setWfKind('perkg'); if (wf.rate == null || wf.rate === '') setWf({ ...wf, rate: L, min: wf.min ?? 0 }); }}>Per kg + minimum</button>
            <button className={`safi-seg__btn ${wfKind === 'block' ? 'is-active' : ''}`} onClick={() => { const L = (wfSvc && wfSvc.tiers && wfSvc.tiers.corporate) || 100; setWfKind('block'); if (wf.base == null || wf.base === '') setWf({ ...wf, base: L * 7, upTo: 7, extra: L }); }}>Standing charge</button>
          </div>
          {wfKind === 'list' && <div className="safi-form__row">
            <label>KES per kg for this client (blank = Corporate list)<input type="number" className="safi-input safi-mono" placeholder={String((wfSvc && wfSvc.tiers && wfSvc.tiers.corporate) || '')} value={listRate} onChange={e => setListRate(e.target.value)}/></label>
            <span/>
          </div>}
          {wfKind === 'perkg' && <div className="safi-form__row">
            <label>KES per kg<input type="number" className="safi-input safi-mono" value={wf.rate ?? ''} onChange={e => setWf({ ...wf, rate: e.target.value })}/></label>
            <label>Minimum (0 = none)<input type="number" className="safi-input safi-mono" value={wf.min ?? ''} onChange={e => setWf({ ...wf, min: e.target.value })}/></label>
          </div>}
          {wfKind === 'block' && <div className="safi-form__row">
            <label>Charge (KES)<input type="number" className="safi-input safi-mono" value={wf.base ?? ''} onChange={e => setWf({ ...wf, base: e.target.value })}/></label>
            <label>Up to (kg)<input type="number" className="safi-input safi-mono" value={wf.upTo ?? ''} onChange={e => setWf({ ...wf, upTo: e.target.value })}/></label>
            <label>Extra per kg<input type="number" className="safi-input safi-mono" value={wf.extra ?? ''} onChange={e => setWf({ ...wf, extra: e.target.value })}/></label>
          </div>}
        </div>
        <div className="safi-crates">
          {list.map(x => {
            const subs = subsOf(x);
            const set = Object.keys(sub).some(k => k.startsWith(x.id + '|') && sub[k] !== '') || (svc[x.id] != null && svc[x.id] !== '');
            return (
              <div key={x.id} className="safi-crates__svc">
                <div className="safi-crates__row">
                  <b>{x.name}</b><span className="safi-cell-sub">per {x.unit}</span>
                  <input type="number" className="safi-input safi-mono" placeholder={String((x.tiers && x.tiers.corporate) || 0)} value={svc[x.id] ?? ''} onChange={e => setSvc({ ...svc, [x.id]: e.target.value })}/>
                  {subs.length > 0 ? <button className="safi-rowlink" onClick={() => setOpen({ ...open, [x.id]: !open[x.id] })}>{open[x.id] ? 'Hide types' : `${subs.length} types${set ? ' · set' : ''}`}</button> : <span/>}
                </div>
                {open[x.id] && subs.map(t => (
                  <div key={t.name} className="safi-crates__row safi-crates__row--sub">
                    <span>{t.name}</span><span/>
                    <input type="number" className="safi-input safi-mono" placeholder={String(P.subBase(x, t, 'corporate'))} value={sub[x.id + '|' + t.name] ?? ''} onChange={e => setSub({ ...sub, [x.id + '|' + t.name]: e.target.value })}/>
                    <span/>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        <div className="safi-pm__edit">
          <b>Extra items for this client</b>
          <p className="safi-cell-sub" style={{ margin: '0 0 6px' }}>Things not in the price list (e.g. Overall, Uniform set, Chef jacket). They show as their own buttons in New Order when this client is picked.</p>
          {extra.map((x, i) => (
            <div key={i} className="safi-crates__x">
              <input className="safi-input" value={x.name} placeholder="Item name" onChange={e => { const n = [...extra]; n[i] = { ...x, name: e.target.value }; setExtra(n); }}/>
              <select className="safi-input" value={x.unit || 'piece'} onChange={e => { const n = [...extra]; n[i] = { ...x, unit: e.target.value }; setExtra(n); }}>
                <option value="piece">per piece</option><option value="kg">per kg</option><option value="pair">per pair</option><option value="set">per set</option>
              </select>
              <input type="number" className="safi-input safi-mono" value={x.price} placeholder="KES" onChange={e => { const n = [...extra]; n[i] = { ...x, price: e.target.value }; setExtra(n); }}/>
              <button className="safi-items__del" onClick={() => setExtra(extra.filter((_, j) => j !== i))} title="Remove">×</button>
            </div>
          ))}
          <div className="safi-crates__x">
            <input className="safi-input" value={nx.name} placeholder="New item, e.g. Overall" onChange={e => setNx({ ...nx, name: e.target.value })}/>
            <select className="safi-input" value={nx.unit} onChange={e => setNx({ ...nx, unit: e.target.value })}>
              <option value="piece">per piece</option><option value="kg">per kg</option><option value="pair">per pair</option><option value="set">per set</option>
            </select>
            <input type="number" className="safi-input safi-mono" value={nx.price} placeholder="KES" onChange={e => setNx({ ...nx, price: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter' && nx.name.trim() && Number(nx.price) > 0) { e.preventDefault(); e.stopPropagation(); setExtra([...extra, { ...nx }]); setNx({ name: '', unit: 'piece', price: '' }); } }}/>
            <Button kind="secondary" size="sm" icon="plus" onClick={() => { if (!nx.name.trim() || !(Number(nx.price) > 0)) { toast('Item name and price', 'error'); return; } setExtra([...extra, { ...nx }]); setNx({ name: '', unit: 'piece', price: '' }); }}>Add</Button>
          </div>
        </div>
        <label>Note (optional)<input className="safi-input" value={note} placeholder="e.g. Agreed with the manager, Dec 2026 · reviewed every 6 months" onChange={e => setNote(e.target.value)}/></label>
      </div>
    </Modal>
  );
}

// v2.7.4: open Pickup & Delivery with the schedule form already filled in.
window.safiScheduleDispatch = (pre) => { window.__safiDispatchOpen = pre || { type: 'delivery' }; window.__safiSetView && window.__safiSetView('dispatch'); };

function NewOrderPreview({ items, subtotal, discount, discountPct, total, deposit, balance, method, txn, customer, effGroup, services, money }) {
  // Group by service
  const groups = [];
  const seen = new Map();
  for (const it of items) {
    if (!seen.has(it.svc)) { seen.set(it.svc, groups.length); groups.push({ svc: it.svc, lines: [] }); }
    groups[seen.get(it.svc)].lines.push(it);
  }
  return (
    <div className="safi-preview">
      <div className="safi-receipt" style={{ width: '100%', boxShadow: 'none', padding: 12 }}>
        <div className="safi-receipt__rule" style={{ marginTop: 0 }}/>
        <div className="safi-receipt__cust">
          <span className="safi-receipt__cname">{firstName(customer?.name || 'Walk-in customer')}</span><br/>
          {customer?.phone || ''}
          {customer && <div><span className="safi-receipt__tag">{customer.group} tier</span></div>}
        </div>
        <div className="safi-receipt__rule"/>
        <table className="safi-receipt__items">
          <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
          <tbody>
            {groups.flatMap((g, gi) => {
              const s = services.find(x => x.id === g.svc);
              const PR = window.SAFI_PRICING;
              const subSum = g.lines.reduce((sum, l) => sum + PR.line(s, l.qty, effGroup, l.customPrice), 0);
              if (g.lines.length === 1 && !g.lines[0].subtype) {
                const l = g.lines[0];
                const unit = l.customPrice ?? PR.unitPrice(s, effGroup);
                const rule = l.customPrice == null ? PR.ruleFor(s, effGroup) : null;
                return [<tr key={gi}><td><b>{s?.name}</b></td><td>{l.qty} {(l.unit || s?.unit) === 'piece' ? 'pc' : (l.unit || s?.unit)}</td><td className="safi-mono">{rule ? PR.describe(rule) : (v => Math.round(v || 0).toLocaleString('en-KE'))(unit)}</td><td className="safi-mono">{money(PR.line(s, l.qty, effGroup, l.customPrice))}</td></tr>];
              }
              return [
                <tr key={`gh${gi}`} className="safi-receipt__items-group"><td colSpan="4"><b>{s?.name}</b></td></tr>,
                ...g.lines.map((l, li) => {
                  const unit = l.customPrice ?? PR.unitPrice(s, effGroup);
                  return <tr key={`g${gi}l${li}`} className="safi-receipt__items-sub">
                    <td>{l.subtype || s?.name}</td><td>{l.qty} {(l.unit || s?.unit) === 'piece' ? 'pc' : (l.unit || s?.unit)}</td>
                    <td className="safi-mono">{(v => Math.round(v || 0).toLocaleString('en-KE'))(unit)}</td><td className="safi-mono">{money(PR.line(s, l.qty, effGroup, l.customPrice))}</td>
                  </tr>;
                }),
                g.lines.length > 1 && <tr key={`gs${gi}`} className="safi-receipt__items-subtotal"><td colSpan="3" style={{ textAlign: 'right' }}>Subtotal</td><td className="safi-mono"><b>{money(subSum)}</b></td></tr>,
              ].filter(Boolean);
            })}
          </tbody>
        </table>
        <div className="safi-receipt__rule"/>
        <dl className="safi-receipt__totals">
          <div><dt>Subtotal</dt><dd className="safi-mono">{money(subtotal)}</dd></div>
          {discountPct > 0 && <div><dt>Discount ({discountPct}%)</dt><dd className="safi-mono">— {money(discount)}</dd></div>}
          <div className="safi-receipt__grand"><dt>TOTAL</dt><dd className="safi-mono">{money(total)}</dd></div>
          {deposit > 0 && <div><dt>Paid ({method.toUpperCase()})</dt><dd className="safi-mono">{money(deposit)}</dd></div>}
          {txn && <div><dt>Txn</dt><dd className="safi-mono">{txn}</dd></div>}
          {balance > 0 && <div><dt>Balance</dt><dd className="safi-mono">{money(balance)}</dd></div>}
        </dl>
        {balance > 0 && (
          <div className="safi-receipt__balance">
            <div className="safi-receipt__balance-lbl">BALANCE DUE ON COLLECTION</div>
            <div className="safi-receipt__balance-amt safi-mono">{money(balance)}</div>
          </div>
        )}
      </div>
      <p className="safi-cell-sub" style={{ textAlign: 'center', marginTop: 12 }}>This is a preview — order not yet saved.</p>
    </div>
  );
}

// ─── Add Customer Modal (reusable) ────────────────────────────────────────
function AddCustomerModal({ open, onClose, onCreated }) {
  const [name, setName]     = useStateFD('');
  const [prefix, setPrefix] = useStateFD('+254');
  const [phone, setPhone]   = useStateFD('');
  const [group, setGroup]   = useStateFD('normal');
  const [residence, setResidence] = useStateFD('');

  useEffectFD(() => { if (open) { setName(''); setPrefix('+254'); setPhone(''); setGroup('normal'); setResidence(''); } }, [open]);

  function submit() {
    if (!name.trim()) { toast('Name required', 'error'); return; }
    if (String(phone || '').replace(/\D/g, '').replace(/^0+/, '').length < 9) { toast('Phone number is required (9 digits, e.g. 712 345 678)', 'error'); return; }
    const fullPhone = phone ? phone.trim() : '';
    const same = window.SAFI_STORE.findByPhone(prefix, fullPhone);
    if (same) {
      toast(`${prefix} ${same.phone} already belongs to ${same.name}. Using ${same.name}.`, 'error', 6000);
      onCreated?.(same);
      return;
    }
    const c = window.SAFI_STORE.addCustomer({
      name: name.trim(), phone: fullPhone, prefix, group,
      location: residence.trim(),
    });
    toast(`${c.name} added`, 'success');
    onCreated?.(c);
  }

  return (
    <Modal open={open} onClose={onClose} title="Add customer"
      footer={<>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="primary" icon="check" onClick={submit}>Add customer</Button>
      </>}>
      <div className="safi-form">
        <label>Name<input className="safi-input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Jane Wanjiku"/></label>
        <label>Phone <span className="safi-req-inline">required</span>
          <PhoneInput prefix={prefix} phone={phone} onChange={(v) => { setPrefix(v.prefix); setPhone(v.phone); }}/>
        </label>
        <label>Pricing tier
          <div className="safi-seg">
            {['student', 'normal', 'corporate'].map(g => (
              <button key={g} className={`safi-seg__btn ${group === g ? 'is-active' : ''}`} onClick={() => setGroup(g)}>{g[0].toUpperCase() + g.slice(1)}</button>
            ))}
          </div>
        </label>
        <label>Residence <span className="safi-cell-sub">(optional)</span>
          <input className="safi-input" value={residence} onChange={e => setResidence(e.target.value)} placeholder="e.g. Karen · Kilimani · Westgate Apt 3B"/>
        </label>
      </div>
    </Modal>
  );
}


// ─── dd-mm hh:mm for order dates ──────────────────────────────────────────
function dm(s) { s = String(s || ''); return s.length >= 10 ? `${s.slice(8, 10)}-${s.slice(5, 7)}${s.length >= 16 ? ' ' + s.slice(11, 16) : ''}` : s; }
// ─── Stage trail: each stage entered, its time, washing/drying durations ─────
const STAGE_LBL = { intake: 'Intake', washing: 'Washing', drying: 'Drying', ironing: 'Ironing', drycleaning: 'Dry cleaning', ready: 'Ready', collected: 'Collected' };
function durTxt(ms) { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}hr ${m % 60}min`; }
// Washer / dryer alert timings come from Management → Settings (synced to every laptop).
function machineTimers() { const t = (window.SAFI_STORE.get().settings || {}).machineTimers || {}; return { wash: +t.wash || 60, dry: +t.dry || 90, every: +t.every || 30, length: +t.length || 7, flash: +t.flash || 3 }; }
function stageAlert(stage, mins) { const T = machineTimers(); const start = stage === 'washing' ? T.wash : stage === 'drying' ? T.dry : null; return start != null && mins >= start && ((mins - start) % T.every) < T.length; }
function hmOf(iso) { const d = new Date(iso); return isNaN(d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
// One stage at a time: the current badge, the time it was entered, and for washing /
// drying a running minute timer (green dot blinks after 1hr / 1hr30, every 30 min).
function StageTrail({ order }) {
  useStore();
  const times = window.SAFI_STORE.stageTimes(order.id);
  const at = times[order.status];
  const timed = order.status === 'washing' || order.status === 'drying' || order.status === 'holding' || order.status === 'finalhold';
  const [, tick] = useStateFD(0);
  useEffectFD(() => { if (!timed || !at) return; const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t); }, [timed, at]);
  const mins = at ? (Date.now() - new Date(at)) / 60000 : 0;
  const alert = timed && at && stageAlert(order.status, mins);
  return (
    <div className="safi-stage1">
      <span className={`safi-stage1__b${alert ? ' is-alert' : ''}`} style={alert ? { '--safi-flash': machineTimers().flash + 's' } : null}><StatusBadge status={order.status} mark={collectMark(order)}/>{needsHandover(order) && <HandoverFlag o={order}/>}</span>
      {order.status !== 'collected' && <span className="safi-stage1__t safi-mono">{at ? hmOf(at) : '—'}</span>}
      {timed && at && <span className="safi-stage1__d">{durTxt(Date.now() - new Date(at))}</span>}
    </div>
  );
}

// ─── Orders queue ─────────────────────────────────────────────────────────
// Ready, and nobody recorded as taking it out yet (or sent with a rider, not confirmed).
// Hand-over tracking starts with orders taken in from 1 Dec 2026 (older ones are not flagged).
const SAFI_HO_FROM = '2026-12-01';
function needsHandover(o) {
  return !!o && o.status === 'ready' && (String(o.in || '') >= SAFI_HO_FROM || !!o.handover) && (!o.handover || o.handover.how === 'none' || (o.handover.how === 'rider' && !o.handover.deliveredAt));
}
function HandoverFlag({ o }) {
  const h = o.handover;
  const D = window.SAFI_STORE.get();
  const tip = h && h.how === 'rider' && !h.deliveredAt
    ? `With ${((D.staff || []).find(s => s.id === h.by) || {}).name || 'a rider'}: mark delivered once done`
    : 'Hand-over due: record Collected at the shop or Send with a rider';
  return <span className={`safi-hoflag${h && h.how === 'rider' ? ' safi-hoflag--out' : ''}`} title={tip}>⚑</span>;
}

function OrdersQueue({ setView, setActiveOrderId, lang, money, role }) {
  const D = useStore();
  // Coming back to Orders from another screen keeps the last filters (same day only;
  // a new day starts again on Today).
  const ui0 = (() => { const u = window.__safiOrdersUI; return u && u.day === SAFI_TIME.day() && !window.__safiPreset ? u : null; })();
  const [filter, setFilter] = useStateFD(ui0 ? ui0.filter : 'all'); // default: every order for the chosen day, collected included
  const [q, setQ] = useStateFD(ui0 ? ui0.q : '');
  const [preset, setPreset] = useStateFD(() => { const p = window.__safiPreset; window.__safiPreset = null; return p && p.kind !== 'collectedToday' ? p : null; });
  const [dateFilter, setDateFilter] = useStateFD(() => preset ? '' : ui0 ? ui0.dateFilter : SAFI_TIME.day()); // default: today; empty = any date

  const [payFilter, setPayFilter] = useStateFD(ui0 ? ui0.payFilter : 'any');
  useEffectFD(() => { window.__safiOrdersUI = { day: SAFI_TIME.day(), filter, q, dateFilter, payFilter }; }, [filter, q, dateFilter, payFilter]);
  const nowMs = Date.now();
  const filtered = D.orders.filter(o => {
    // Reminders-deck shortcut
    if (preset) {
      const b = (o.total || 0) - (o.paid || 0);
      if (preset.kind === 'readyPaid' && !(o.status === 'ready' && b <= 0)) return false;
      if (preset.kind === 'readyDue' && !(o.status === 'ready' && b > 0)) return false;
      if (preset.kind === 'old24' && !(o.status !== 'collected' && nowMs - new Date(String(o.in || '').replace(' ', 'T')).getTime() >= 24 * 3600e3)) return false;
    }
    // Status filter
    if (filter === 'active') { if (o.status === 'collected') return false; }
    else if (filter !== 'all' && o.status !== filter) return false;
    // Date filter (a client search shows the whole current month instead of one day)
    if (q) {
      // Client search: this month + last 30 days, plus anything still uncollected or owing (any date).
      const owes = o.status !== 'collected' || (o.total || 0) - (o.paid || 0) > 0;
      const d10 = String(o.in || '').slice(0, 10);
      if (!owes && !d10.startsWith(SAFI_TIME.day().slice(0, 7)) && d10 < SAFI_TIME.daysAgo(30)) return false;
    }
    else if (dateFilter && payFilter !== 'handover' && !o.in.startsWith(dateFilter)) return false;
    // Payment / collection filter
    const bal = (o.total || 0) - (o.paid || 0);
    if (payFilter === 'unpaid' && !((o.paid || 0) === 0 && (o.total || 0) > 0)) return false;
    if (payFilter === 'partial' && !((o.paid || 0) > 0 && bal > 0)) return false;
    if (payFilter === 'paid' && bal > 0) return false;
    if (payFilter === 'uncollected' && o.status === 'collected') return false;
    if (payFilter === 'waiting' && o.status !== 'ready') return false;
    if (payFilter === 'handover' && !needsHandover(o)) return false;
    // Search
    if (q) {
      const c = D.customers.find(x => x.id === o.customer);
      const hay = (o.id + ' ' + (c?.name || '') + ' ' + (c?.phone || '')).toLowerCase();
      const qq = q.toLowerCase(), qd = q.replace(/\D/g, '');
      if (!hay.includes(qq) && !(qd.length >= 3 && String(c?.phone || '').replace(/\D/g, '').includes(qd))) return false;
    }
    return true;
  });

  // Counts follow the chosen day (Today / Yesterday / a date); Any date = everything.
  const dateOrders = dateFilter ? D.orders.filter(o => String(o.in).startsWith(dateFilter)) : D.orders;
  const statusCounts = ['intake', 'washing', 'holding', 'drying', 'finalhold', 'ironing', 'drycleaning', 'ready', 'collected'].map(s => ({ s, n: dateOrders.filter(o => o.status === s).length }));
  const activeCount = dateOrders.filter(o => o.status !== 'collected').length;
  const tierOf = (o) => (D.customers.find(c => c.id === o.customer) || {}).group || 'normal';
  const tierN = (g) => dateOrders.filter(o => tierOf(o) === g).length;
  const tierLine = `${tierN('student')} student${tierN('student') === 1 ? '' : 's'} · ${tierN('normal')} normal · ${tierN('corporate')} corporate`;
  const dayTellers = [...new Set(dateOrders.map(o => (D.staff.find(s => s.id === o.cashier) || {}).name).filter(Boolean))];

  const todayStr = SAFI_TIME.day();
  const yesterdayStr = SAFI_TIME.day(new Date(Date.now() - 86400e3));
  // Attendant shifts for the chosen day, from the synced duty log.
  const dutyShifts = (() => {
    if (!dateFilter) return [];
    const log = (((D.settings || {}).dutyLog) || []).slice().sort((x, y) => String(x.at).localeCompare(String(y.at)));
    const isAtt = (id) => { const s = D.staff.find(x => x.id === id); return !!s && !/director|manager|owner/i.test(s.role || ''); };
    // Only this day's entries: yesterday's attendant is never carried into today.
    // A sign-out ('' in the log) is kept, so the time after it shows as Awaiting sign-in (today) or Off duty (past days), not as someone else.
    let day = log.filter(e => String(e.at).slice(0, 10) === dateFilter).map(e => ({ id: isAtt(e.id) ? e.id : '', at: String(e.at) }));
    // Anyone who took orders that day but is missing from the log still shows, from their first order.
    const inLog = new Set(day.map(e => e.id).filter(Boolean));
    const firstOrder = {};
    for (const o of dateOrders) { if (o.cashier && isAtt(o.cashier) && !inLog.has(o.cashier)) { const at = String(o.in || ''); if (!firstOrder[o.cashier] || at < firstOrder[o.cashier]) firstOrder[o.cashier] = at; } }
    day = day.concat(Object.entries(firstOrder).map(([id, at]) => ({ id, at }))).sort((x, y) => x.at.localeCompare(y.at));
    // Collapse repeats, and drop sign-outs before the first sign-in.
    let seq = day.filter((e, k) => k === 0 || day[k - 1].id !== e.id);
    while (seq.length && !seq[0].id) seq.shift();
    seq = seq.filter((e, k) => k === 0 || seq[k - 1].id !== e.id);
    // No log yet (e.g. never switched since updating): show who is on duty now.
    if (!seq.length && dateFilter === todayStr) { const cur = window.SAFI_STORE.getCurrentStaff(); if (cur && cur.id) seq = [{ id: cur.id, at: dateFilter + ' 00:00', carried: true }]; }
    const nm = (id) => id ? ((D.staff.find(x => x.id === id) || {}).name || '—') : (dateFilter === todayStr ? 'Awaiting sign-in' : 'Off duty');
    const endOfDay = dateFilter === todayStr ? 'now' : '23:59';
    return seq.map((e, k) => ({ name: nm(e.id), system: !e.id, from: e.carried ? 'start of day' : e.at.slice(11, 16), to: seq[k + 1] ? String(seq[k + 1].at).slice(11, 16) : endOfDay }));
  })();

  return (
    <>
      <Topbar
        title={t('nav_orders', lang)}
        subtitle={`${dateFilter ? `${dateOrders.length} orders on ${dateFilter.split('-').reverse().join('-')} · ` : ''}${activeCount} active · ${tierLine}${dateFilter && dayTellers.length ? ` · Orders taken by: ${dayTellers.join(', ')}` : ''}${dateFilter === SAFI_TIME.day() ? ` · On duty now: ${window.SAFI_STORE.getCurrentStaff().id ? window.SAFI_STORE.getCurrentStaff().name : 'Awaiting sign-in'}` : ''}`}
        right={<>
          {role === 'owner' && <Button kind="ghost" icon="print" onClick={() => window.print()}>{t('print', lang)}</Button>}
          <Button kind="primary" icon="plus" onClick={() => setView('new-order')}>{t('new_order', lang)}</Button>
        </>}
      />

      {dutyShifts.length > 0 && (
        <div className="safi-duty">
          <Icon name="staff" size={15}/>
          <b>Attendant on duty</b>
          {dutyShifts.map((d, k) => <span key={k} className="safi-duty__s" style={d.system ? { opacity: .6 } : undefined} title={d.system ? 'Signed out: nobody on duty' : undefined}><b>{d.name}</b> {d.from} – {d.to}</span>)}
        </div>
      )}

      <div className="safi-status-strip">
        <button className={`safi-status-strip__btn ${filter === 'active' ? 'is-active' : ''}`} onClick={() => setFilter('active')}>
          <span>Active</span><b>{activeCount}</b>
        </button>
        <button className={`safi-status-strip__btn ${filter === 'all' ? 'is-active' : ''}`} onClick={() => setFilter('all')}>
          <span>{dateFilter ? 'All' : 'All time'}</span><b>{dateOrders.length}</b>
        </button>
        {statusCounts.map(({ s, n }) => (
          <button key={s} className={`safi-status-strip__btn ${filter === s ? 'is-active' : ''}`} onClick={() => setFilter(s)}>
            <StatusBadge status={s}/><b>{n}</b>
          </button>
        ))}
      </div>

      {preset && <div className="safi-preset"><Icon name="tag" size={14}/><span>Showing: <b>{preset.label}</b> · {filtered.length} order{filtered.length === 1 ? '' : 's'} · {money(filtered.reduce((s, o) => s + Math.max(0, (o.total || 0) - (o.paid || 0)), 0))} unpaid</span><button className="safi-rowlink" onClick={() => { setPreset(null); setDateFilter(SAFI_TIME.day()); }}>Show all orders</button></div>}
      <Card pad={false}>
        <div className="safi-toolbar safi-toolbar--pay">
          <span className="safi-cell-sub">Show</span>
          {[['any', 'All'], ['unpaid', 'Unpaid'], ['partial', 'Part-paid'], ['paid', 'Paid'], ['uncollected', 'Uncollected'], ['waiting', 'Ready, not collected']].map(([k, l]) => (
            <button key={k} className={`safi-chip ${payFilter === k ? 'is-active' : ''}`} onClick={() => setPayFilter(k)}>{l}</button>
          ))}
          {(() => { const n = D.orders.filter(needsHandover).length; return n ? <button className={`safi-chip safi-chip--flag ${payFilter === 'handover' ? 'is-active' : ''}`} onClick={() => setPayFilter('handover')} title="Ready orders with nobody recorded as taking them out">⚑ Hand-over due · {n}</button> : null; })()}
        </div>
        <div className="safi-toolbar">
          <div className="safi-cust-pick__search safi-cust-pick__search--inline">
            <Icon name="search" size={16}/>
            <input placeholder="Search client name, phone or order #…" value={q} onChange={e => setQ(e.target.value)}/>
          </div>
          <div className="safi-toolbar__filters">
            <button className={`safi-chip ${dateFilter === todayStr ? 'is-active' : ''}`} onClick={() => setDateFilter(todayStr)}>Today</button>
            <button className={`safi-chip ${dateFilter === yesterdayStr ? 'is-active' : ''}`} onClick={() => setDateFilter(yesterdayStr)}>Yesterday</button>
            {(() => { const d = new Date(); const thisM = SAFI_TIME.day().slice(0, 7); const x = new Date(d.getFullYear(), d.getMonth() - 1, 1); const lastM = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; return <>
              <button className={`safi-chip ${dateFilter === thisM ? 'is-active' : ''}`} onClick={() => setDateFilter(thisM)}>{monthTag(0)}</button>
              <button className={`safi-chip ${dateFilter === lastM ? 'is-active' : ''}`} onClick={() => setDateFilter(lastM)}>{monthTag(-1)}</button>
            </>; })()}
            <button className={`safi-chip ${!dateFilter ? 'is-active' : ''}`} onClick={() => setDateFilter('')}>Any date</button>
            <label className="safi-input safi-input--inline safi-datepick" title="Pick a date">
              <span className="safi-mono">{dateFilter ? dateFilter.split('-').reverse().join('-') : 'dd-mm-yyyy'}</span>
              <Icon name="calendar" size={14}/>
              <input type="date" className="safi-datepick__native" value={dateFilter} onChange={e => setDateFilter(e.target.value)} max={todayStr} title="Pick a specific date"/>
            </label>
          </div>
        </div>

        <div className={q ? 'safi-ordscroll' : ''}>
        <Table
          cols={[
            { label: t('order_id', lang), render: r => <span className={`safi-mono safi-cell-strong${r.rewashOf ? ' safi-rwid' : ''}`} title={r.rewashOf ? `Rewash of ${orderNo(r.rewashOf)}${r.rewashNote ? ': ' + r.rewashNote : ''}` : undefined}>{orderNo(r.id)}</span> },
            { label: t('customer', lang), render: r => {
                const c = D.customers.find(x => x.id === r.customer);
                return <div><div className="safi-cell-strong">{c?.name || orderNo(r.id)}</div><div className="safi-cell-sub">{c?.phone || ''}</div></div>;
              }},
            { label: 'In', render: r => <span className="safi-cell-sub">{dm(r.in)}</span> },
            { label: 'Due', render: r => <span className="safi-cell-sub">{dm(r.due)}</span> },
            { label: 'Items', render: r => {
              // One entry per service, its types in brackets: "Ironing (Shirt, Trouser)".
              const g = [];
              // Weighed lines (unit kg) show their weight: "Wash 6.5 kg".
              for (const i of r.items) {
                const sv = D.services.find(s => s.id === i.svc);
                const nm = (sv?.name || i.svc || '').split(' ')[0];
                let e = g.find(x => x.nm === nm); if (!e) { e = { nm, subs: [], kg: 0 }; g.push(e); }
                if (i.subtype && !e.subs.includes(i.subtype)) e.subs.push(i.subtype);
                if (sv && sv.unit === 'kg') e.kg += Number(i.qty) || 0;
              }
              const kg = (n) => `${Math.round(n * 10) / 10} kg`;
              return <span>{g.map((e, k) => <React.Fragment key={k}>{k ? ', ' : ''}{e.nm}{e.kg > 0 && <b className="safi-kg"> {kg(e.kg)}</b>}{e.subs.length ? ` (${e.subs.join(', ')})` : ''}</React.Fragment>)}</span>;
            } },
            { label: t('total', lang), render: r => <span className="safi-mono">{money(r.total)}</span> },
            { label: t('paid', lang), render: r => <PayBadge paid={r.paid} total={r.total}/> },
            { label: t('method', lang), render: r => <MethodBadge method={r.method}/> },
            { label: t('status', lang), render: r => <StageTrail order={r}/> },
            { label: '', render: r => <button className="safi-rowlink" onClick={(e) => { e.stopPropagation(); setActiveOrderId(r.id); setView('order-detail'); }}>Open →</button> },
          ]}
          rows={q ? [...filtered].sort((a, b) => { const owe = o => (o.status !== 'collected' || (o.total || 0) - (o.paid || 0) > 0) ? 0 : 1; return owe(a) - owe(b) || String(b.in).localeCompare(String(a.in)); }) : filtered}
          onRow={r => { setActiveOrderId(r.id); setView('order-detail'); }}
          empty={q ? `No recent or open orders for "${q}".` : dateFilter ? `No orders on ${dateFilter.split('-').reverse().join('-')}.` : "No orders match your filter."}
        />
        </div>
      </Card>
    </>
  );
}

// ─── Order Detail ─────────────────────────────────────────────────────────
function OrderDetail({ orderId, setView, setActiveOrderId, lang, money, role }) {
  const D = useStore();
  const o = D.orders.find(x => x.id === orderId) || D.orders[0];
  const [showPay, setShowPay] = useStateFD(false);
  const [showRewash, setShowRewash] = useStateFD(false);
  const [showDelete, setShowDelete] = useStateFD(false);
  const [showAdvance, setShowAdvance] = useStateFD(false);
  const [holdFront, setHoldFront] = useStateFD('fh'); // which overlapping hold bubble is on top
  const [showEdit, setShowEdit] = useStateFD(false);
  const isManagement = role === 'owner';
  if (!o) return <div style={{ padding: 40 }}><h2>No order selected.</h2><Button onClick={() => setView('orders')}>Back to orders</Button></div>;
  const c = D.customers.find(x => x.id === o.customer);
  const stages = window.SAFI_STORE.stagesFor(o);
  const curIdx = o.status === 'holding' ? stages.indexOf('washing') : o.status === 'finalhold' ? stages.indexOf('drying') : stages.indexOf(o.status);
  const parent = o.rewashOf ? D.orders.find(x => x.id === o.rewashOf) : null;
  const rewashChild = o.rewashedBy ? D.orders.find(x => x.id === o.rewashedBy) : null;

  // Called by the Hand-over card once the store has recorded who took the order out.
  function markCollected() {
    const balance = 0;
    window.SAFI_STORE.logRelease({
      orderId: o.id, tag: o.tag || '',
      releasedTo: c?.name || o.id, balanceAtRelease: balance,
    });
    // Mandatory SMS for collection
    if (c && c.phone && (((D.settings && D.settings.smsStages) || {}).collected !== false)) {
      const tpl = (D.smsTemplates || {}).collected || 'Hi {name}, your order {id} has been collected. Asante, karibu tena!';
      const body = window.safiTokens(tpl, o, c)
        .replace(/\{name\}/g, firstName(c.name))
        .replace(/\{id\}/g, orderNo(o.id))
        .replace(/\{balance\}/g, `KES ${Math.round(o.total - o.paid).toLocaleString('en-KE')}`)
        .replace(/\{due\}/g, '')
        .replace(/\{rider\}/g, '—');
      window.SAFI_STORE.logMessage({
        to: `${c.prefix || ''} ${c.phone}`.trim(),
        name: c.name, body,
        orderId: o.id, stage: 'collected',
        method: 'sms',
      });
      toast(`SMS sent to ${c.name}`);
    }
  }

  return (
    <>
      <Topbar
        title={<><span className="safi-back" title="Back to where you were" onClick={() => { if (!(window.__safiBack && window.__safiBack())) setView('orders'); }}><Icon name="arrow-l" size={16}/></span> Order <span className="safi-mono">{orderNo(o.id)}</span>{o.rewashOf && <span className="safi-tag safi-tag--violet" style={{ marginLeft: 8 }}>REWASH</span>}{o.rewashedBy && <span className="safi-tag safi-tag--amber" style={{ marginLeft: 8 }}>Has rewash</span>}</>}
        subtitle={`${c?.name || orderNo(o.id)} · placed ${dm(o.in)} · due ${dm(o.due)}${parent ? ` · rewash of ${orderNo(parent.id)}` : ''}`}
        right={<>
          <Button kind="ghost" icon="wrench" onClick={() => setShowRewash(true)}>Rewash (free)</Button>
          <Button kind="ghost" icon="pen" onClick={() => setShowEdit(true)}>Edit</Button>
          <Button kind="ghost" icon="alert" onClick={() => setView('issues')}>Issue</Button>
          <Button kind="ghost" icon="print" onClick={() => setView('receipt')}>{t('print', lang)}</Button>
          {o.status === 'washing' && <Button kind="ghost" icon="clock" onClick={() => { window.SAFI_STORE.holdOrder(o.id); toast('Moved to Holding (waiting for a dryer)'); }}>Hold (dryers busy)</Button>}
          {o.status === 'drying' && <span className="safi-fhbtn"><Button kind="ghost" icon="clock" onClick={() => { window.SAFI_STORE.finalHoldOrder(o.id); toast('Moved to Final Hold (air drying, unfolded)'); }}>Final Hold (air drying, unfolded etc)</Button></span>}
          {curIdx >= 0 && curIdx < stages.length - 1 && stages[curIdx + 1] !== 'collected' && <Button kind="primary" icon="arrow" onClick={() => { setShowAdvance(true); }}>Advance → {stages[curIdx + 1]}</Button>}
          <Button kind="ghost" onClick={() => setShowDelete(true)} icon="alert"><span style={{ color: 'var(--red)' }}>Delete</span></Button>
        </>}
      />

      {(o.rewashOf || o.rewashedBy) && (
        <div className="safi-rwlink">
          <Icon name="wrench" size={16}/>
          {o.rewashOf
            ? <span><b>Rewash of {orderNo(o.rewashOf)}</b>{o.rewashNote ? <> · {o.rewashNote}</> : null}</span>
            : <span><b>Rewashed as {orderNo(o.rewashedBy)}</b>{(rewashChild && rewashChild.rewashNote) ? <> · {rewashChild.rewashNote}</> : null}</span>}
          <button className="safi-rowlink" onClick={() => { setActiveOrderId && setActiveOrderId(o.rewashOf || o.rewashedBy); }}>Open {orderNo(o.rewashOf || o.rewashedBy)} ›</button>
        </div>
      )}

      <Card>
        <div className={`safi-stepper${(o.status === 'holding' || o.status === 'finalhold' || window.SAFI_STORE.stageTimes(o.id).holding || window.SAFI_STORE.stageTimes(o.id).finalhold) ? ' has-hold' : ''}${holdFront === 'h' ? ' front-h' : ''}`} onClick={e => { const h = e.target.closest && e.target.closest('.safi-stepper__hold'); if (!h) return; setHoldFront(h.classList.contains('safi-stepper__hold--fh') ? 'fh' : 'h'); }}>
          {stages.map((s, i) => (
            <div key={s} className={`safi-stepper__node ${i < curIdx ? 'is-done' : i === curIdx ? 'is-cur' : ''} ${(s === 'collected' && o.status === 'ready') ? 'is-clickable' : ''}`}
                 onClick={() => { if (s === 'collected' && o.status === 'ready') { const h = document.getElementById('safi-handover'); h && h.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }}
                 title={s === 'collected' && o.status === 'ready' ? 'Hand it over in the Hand-over card below' : ''}>
              <div className="safi-stepper__dot">
                {i < curIdx ? <Icon name="check" size={14} stroke="#fff"/> : <span>{i + 1}</span>}
              </div>
              <div className="safi-stepper__lbl">{t(s, lang)}</div>
              {(() => { const tm = window.SAFI_STORE.stageTimes(o.id); const at = tm[s]; if (!at) return null; const nx = (s === 'washing' && tm.holding) ? tm.holding : (s === 'drying' && tm.finalhold) ? tm.finalhold : stages.slice(i + 1).map(x => tm[x]).find(Boolean); const dur = (s === 'washing' || s === 'drying') ? durTxt((nx ? new Date(nx) : (s === o.status ? new Date() : null)) - new Date(at)) : null; const total = (s === 'ready' && tm.washing) ? durTxt(new Date(at) - new Date(tm.washing)) : null; return <div className="safi-stepper__at"><span className="safi-mono">{hmOf(at)}</span>{dur && (nx || s === o.status) ? <span>{nx ? dur : `${dur} so far`}</span> : null}{total ? <span className="safi-stepper__total" title="Order duration: start of washing to Ready"><Icon name="clockface" size={16}/>{total}</span> : null}</div>; })()}
              {i < stages.length - 1 && <div className={`safi-stepper__line ${i < curIdx ? 'is-done' : ''}`}/>}
              {s === 'washing' && (() => { const tm = window.SAFI_STORE.stageTimes(o.id); if (!tm.holding && o.status !== 'holding') return null; const cur = o.status === 'holding'; const end = tm.drying ? new Date(tm.drying) : (cur ? new Date() : null); return (
                <div className={`safi-stepper__hold${cur ? ' is-cur' : ''}`} title="Holding: washed, waiting for a free dryer">
                  <span className="safi-stepper__holddot">H</span>
                  <span><b>Holding</b> <span className="safi-mono">{tm.holding ? hmOf(tm.holding) : ''}</span>{tm.holding && end ? <span> · {durTxt(end - new Date(tm.holding))}{cur ? ' so far' : ''}</span> : null}</span>
                </div>); })()}
              {s === 'drying' && (() => { const tm = window.SAFI_STORE.stageTimes(o.id); if (!tm.finalhold && o.status !== 'finalhold') return null; const cur = o.status === 'finalhold'; const after = stages.slice(i + 1).map(x => tm[x]).find(Boolean); const end = after ? new Date(after) : (cur ? new Date() : null); return (
                <div className={`safi-stepper__hold safi-stepper__hold--fh${cur ? ' is-cur' : ''}`} title="Final Hold: air-drying, unfolded, still on the rack">
                  <span className="safi-stepper__holddot">FH</span>
                  <span><b>Final Hold</b> <span className="safi-mono">{tm.finalhold ? hmOf(tm.finalhold) : ''}</span>{tm.finalhold && end ? <span> · {durTxt(end - new Date(tm.finalhold))}{cur ? ' so far' : ''}</span> : null}</span>
                </div>); })()}
            </div>
          ))}
        </div>
      </Card>

      {o.status !== 'ready' && o.status !== 'collected' && !o.refunded && (() => {
        // v2.7.4: a client can ask for a delivery day at intake or while it is being washed.
        const dx = (D.dispatch || []).find(x => x.orderId === o.id && x.type === 'delivery' && !['completed', 'cancelled', 'failed'].includes(x.status));
        return <div className="safi-dxline">
          <Icon name="calendar" size={15}/>
          <span>{dx ? <>Delivery booked for <b>{dx.slotDate ? dx.slotDate.split('-').reverse().join('-') : 'a day not set'}{dx.slotStart ? ' · ' + dx.slotStart + (dx.slotEnd ? '–' + dx.slotEnd : '') : ''}</b></> : 'Client wants it delivered on a set day?'}</span>
          <button className="safi-hobar__b" onClick={() => window.safiScheduleDispatch({ type: 'delivery', orderId: o.id })}>{dx ? 'Change' : 'Schedule delivery'}</button>
        </div>;
      })()}
      {o.status === 'ready' && (String(o.in || '') >= SAFI_HO_FROM || o.handover) && !(o.handover && o.handover.how === 'rider' && !o.handover.deliveredAt) && (
        <div className="safi-hobar">
          <Icon name="alert" size={16}/>
          <span><b>Ready{(o.total || 0) - (o.paid || 0) <= 0 ? ' · paid' : ''}.</b> When it leaves the shop, record who took it out.</span>
          <button className="safi-hobar__b" onClick={() => window.dispatchEvent(new CustomEvent('safi-handover', { detail: 'shop' }))}><Icon name="home" size={14}/>Collected at the shop</button>
          <button className="safi-hobar__b" onClick={() => window.dispatchEvent(new CustomEvent('safi-handover', { detail: 'rider' }))}><Icon name="rider" size={14}/>Send with a rider</button>
          {(() => { // v2.7.4: client wants it on a later day → schedule the delivery from here
            const dx = (D.dispatch || []).find(x => x.orderId === o.id && x.type === 'delivery' && !['completed', 'cancelled', 'failed'].includes(x.status));
            return dx
              ? <button className="safi-hobar__b safi-hobar__b--sched" onClick={() => window.safiScheduleDispatch({ type: 'delivery', orderId: o.id })} title="Open Pickup & Delivery">
                  <Icon name="calendar" size={14}/>Delivery {dx.slotDate ? dx.slotDate.slice(8, 10) + '-' + dx.slotDate.slice(5, 7) : 'scheduled'}{dx.slotStart ? ' ' + dx.slotStart : ''}</button>
              : <button className="safi-hobar__b" onClick={() => window.safiScheduleDispatch({ type: 'delivery', orderId: o.id })}><Icon name="calendar" size={14}/>Schedule delivery</button>;
          })()}
        </div>
      )}

      <div className="safi-grid safi-grid--2-1">
        <div className="safi-stack">
          <Card title="Items">
            <Table
              cols={[
                { label: 'Service', render: r => {
                    const s = D.services.find(x => x.id === r.svc);
                    return <span><Icon name={s?.icon} size={14}/> <b style={{ marginLeft: 6 }}>{s?.name}{r.subtype ? ` · ${r.subtype}` : ''}</b>{r.free && <span className="safi-tag safi-tag--green" style={{ marginLeft: 6 }}>FREE</span>}{r.note && <div className="safi-cell-sub">{r.note}</div>}</span>;
                  }},
                { label: 'Qty', render: r => <span>{r.qty} {D.services.find(x => x.id === r.svc)?.unit}</span> },
                { label: 'Unit price', render: r => <span className="safi-mono">{money(r.qty ? r.price / r.qty : 0)}</span> },
                { label: 'Line total', render: r => <span className={`safi-mono ${r.price > 0 ? 'safi-cell-strong' : 'safi-cell-sub'}`}>{r.price > 0 ? money(r.price) : '—'}</span> },
              ]}
              rows={o.items}
            />
            <div className="safi-sum safi-sum--inline">
              <div className="safi-sum__row"><span>{t('subtotal', lang)}</span><span className="safi-mono">{money(o.total + (o.discount || 0))}</span></div>
              <div className="safi-sum__row"><span>{t('discount', lang)}</span><span className="safi-mono">— {money(o.discount || 0)}</span></div>
              <div className="safi-sum__row safi-sum__row--total"><span>{t('total', lang)}</span><span className="safi-mono">{money(o.total)}</span></div>
            </div>
          </Card>
          <OrderNotes order={o}/>
          <HandOverCard o={o} c={c} money={money} onCollected={markCollected}/>
        </div>

        <div className="safi-stack">
          <Card title="Customer" action={c ? <span className="safi-cell-sub">Tap to view / edit</span> : null}>
            <div className={`safi-cust-card${c ? ' is-link' : ''}`} role={c ? 'button' : undefined} tabIndex={c ? 0 : undefined}
              title={c ? 'Open in Customers to edit' : ''}
              onClick={() => { if (!c) return; window.__safiOpenCustomer = c.id; setView('customers'); }}
              onKeyDown={e => { if (c && e.key === 'Enter') { window.__safiOpenCustomer = c.id; setView('customers'); } }}>
              <div className="safi-cust-card__avatar">{(c?.name || 'WI').split(' ').map(s => s[0]).slice(0, 2).join('')}</div>
              <div>
                <div className="safi-cust-card__name">{c?.name || orderNo(o.id)}</div>
                {c && <div className="safi-cust-card__phone"><Icon name="phone" size={12}/> {c.phone}</div>}
                <div className="safi-cust-card__meta">
                  {c && <GroupBadge group={c.group}/>}
                  {c && <span className="safi-cell-sub">· {c.orders} orders · {money(c.spend)} lifetime</span>}
                  {c && window.SAFI_POINTS.cfg().on && window.SAFI_POINTS.eligible(c) && <span className="safi-cell-sub">· {window.SAFI_POINTS.balance(c.id)} pts</span>}
                </div>
              </div>
            </div>
          </Card>

          {isManagement && <PrintPermissions o={o}/>}
          <Card title="Payment">
            <div className="safi-paybox">
              <div className="safi-paybox__row"><span>{t('total', lang)}</span><b className="safi-mono">{money(o.total)}</b></div>
              <div className="safi-paybox__row"><span>{t('paid', lang)}</span><b className="safi-mono">{money(o.paid)}</b></div>
              <div className="safi-paybox__row safi-paybox__row--balance"><span>{o.total - o.paid < 0 ? 'Credit (for next orders)' : t('balance', lang)}</span><b className="safi-mono">{money(Math.abs(o.total - o.paid))}</b></div>
              {(() => { const ps = D.payments.filter(p => p.order === o.id); return ps.length ? (
                <div className="safi-paylist">
                  {ps.map(p => <div key={p.id} className="safi-paylist__r"><button className="safi-paylist__m" title={p.verified ? 'Verified — cannot change' : 'Wrong method? Tap to switch M-Pesa / Bank'} disabled={p.verified} onClick={() => { const m = p.method === 'bank' ? 'mpesa' : 'bank'; window.SAFI_STORE.setPaymentMethod(p.id, m); toast(`Changed to ${m === 'bank' ? 'Bank' : 'M-Pesa'}`); }}><MethodBadge method={p.method}/>{!p.verified && <span className="safi-paylist__sw">⇄</span>}</button><span className="safi-mono">{p.txn || '—'}</span><span className="safi-cell-sub">{dm(p.date)}</span><b className="safi-mono">{money(p.amount)}</b></div>)}
                </div>
              ) : <div className="safi-paybox__meta"><span className="safi-cell-sub">No payments yet</span></div>; })()}
              {o.total - o.paid > 0 && <Button kind="primary" full icon="wallet" onClick={() => setShowPay(true)}>Collect balance · {money(o.total - o.paid)}</Button>}
            </div>
          </Card>

          <RunningBill c={c} o={o} money={money} setView={setView} setActiveOrderId={setActiveOrderId}/>

        </div>
      </div>

      <PaymentModal open={showPay} onClose={() => setShowPay(false)}
        orderId={o.id} suggested={o.total - o.paid} onCollected={markCollected}
        customerName={c?.name || orderNo(o.id)}/>

      <RewashModal open={showRewash} onClose={() => setShowRewash(false)} order={o} isManagement={isManagement}
        onDone={(r) => { toast(`Rewash ${orderNo(r.id)} created (free)`); setActiveOrderId && setActiveOrderId(r.id); setView('order-detail'); }}/>

      <ApprovalRequestModal
        open={showDelete} onClose={() => setShowDelete(false)}
        action="delete_order" target={o.id}
        title={`Delete order ${orderNo(o.id)}?`}
        description="This permanently removes the order and any linked payments. The customer's order count is reversed."
        confirmLabel={isManagement ? 'Delete permanently' : 'Request approval to delete'}
        isManagement={isManagement}
        danger
        onDirectApprove={() => {
          window.SAFI_STORE.deleteOrder(o.id);
          toast(`Order ${orderNo(o.id)} deleted`);
          setView('orders');
        }}/>

      <AdvanceModal
        open={showAdvance} onClose={() => setShowAdvance(false)}
        order={o} customer={c} stages={stages} curIdx={curIdx}/>

      <EditOrderModal
        open={showEdit} onClose={() => setShowEdit(false)}
        order={o} isManagement={isManagement}/>
    </>
  );
}

// ─── Payment Modal ────────────────────────────────────────────────────────
// October 2026 was the testing month. The Running bill counts orders from 1 Nov onwards.
// Balances due is looked at by month: this month and last month (Nov | Oct now,
// Dec | Nov in December). Opens on this month.
// One M-Pesa/bank payment split over several orders (or kept partly as credit) is several
// ledger lines with the same code. The statement shows it once, so compare the statement
// amount with the total of those lines, not with one line.
window.safiCodeTotal = safiCodeTotal;
function safiCodeTotal(p) {
  const code = String(p.txn || '').trim().toUpperCase();
  if (!code) return Number(p.amount) || 0;
  const t0 = new Date(String(p.date || '').replace(' ', 'T'));
  return Math.round((window.SAFI_STORE.get().payments || []).filter(q => String(q.txn || '').trim().toUpperCase() === code && q.method === p.method
    && Math.abs(new Date(String(q.date || '').replace(' ', 'T')) - t0) <= 600e3).reduce((a, q) => a + (Number(q.amount) || 0), 0));
}

// ─── Hand-over (order detail) ─────────────────────────────────────────────
// Who took the order out. Collected at the shop: the attendant on duty is recorded as
// "Handed over by". Sent with a rider: the attendant picks the rider and is recorded as
// "Assigned by"; the order shows Out for delivery until someone marks it delivered.
function HandOverCard({ o, c, money, onCollected }) {
  const D = useStore();
  const S = window.SAFI_STORE;
  const [mode, setMode] = useStateFD(''); // '' | 'shop' | 'rider' | 'paid' | 'fail'
  const [why, setWhy] = useStateFD('');
  const [whyNote, setWhyNote] = useStateFD('');
  const [pick, setPick] = useStateFD('');
  const name = (id) => (D.staff.find(s => s.id === id) || {}).name || '—';
  const when = (v) => { const x = String(v || ''); return x.length >= 16 ? `${dm(x)}` : x; };
  const duty = S.onDutyId();
  const active = D.staff.filter(s => s.active !== false && !/director|manager|owner/i.test(s.role || ''));
  const riders = active.filter(s => /rider/i.test(s.role || ''));
  const riderList = riders.length ? riders : active;
  const h = o.handover || null;
  const balance = Math.max(0, (o.total || 0) - (o.paid || 0));
  const out = h && h.how === 'rider' && !h.deliveredAt && o.status !== 'collected';
  // Rider collected the balance at the door: record it, then mark delivered.
  const [pm, setPm] = useStateFD('mpesa');
  const [pAmt, setPAmt] = useStateFD(0);
  const [pTxn, setPTxn] = useStateFD('');
  function paidAndDelivered() {
    const amt = Math.round(Number(pAmt) || 0);
    if (amt < balance) { toast(`The full balance ${money(balance)} is needed to mark it delivered`, 'error'); return; }
    if (pm !== 'cash' && String(pTxn || '').trim().length < 5) { toast('Transaction code needs at least 5 characters (ideally the last 5)', 'error'); return; }
    S.recordPayment({ orderId: o.id, method: pm, amount: amt, txn: pTxn, customer: c ? c.name : o.id });
    if (!S.markDelivered(o.id)) { toast('Payment recorded, but it could not be marked delivered', 'error'); setMode(''); return; }
    onCollected && onCollected();
    toast(`${money(amt)} recorded · marked delivered`, 'success');
    setMode('');
  }
  // The Ready banner at the top of the order page opens the same steps.
  useEffectFD(() => {
    const f = (e) => { if (e.detail === 'shop') openShop(); else if (e.detail === 'rider') openRider(); };
    window.addEventListener('safi-handover', f);
    return () => window.removeEventListener('safi-handover', f);
  });
  function openRider() { setPick((h && h.how === 'rider' && h.by) || riderList[0]?.id || ''); setMode('rider'); }
  function openShop() { setPick(duty || active[0]?.id || ''); setMode('shop'); }
  function sendOut() {
    if (!duty) { toast('Set the attendant on duty first: they are recorded as Assigned by', 'error'); return; }
    if (!pick) { toast('Pick the rider', 'error'); return; }
    if (pick === duty) { toast(`${name(pick)} is the attendant on duty: a rider cannot assign themselves. Set the attendant on duty first.`, 'error'); return; }
    S.sendWithRider(o.id, pick);
    toast(`${name(pick)} is taking ${orderNo(o.id)} out`, 'success');
    setMode('');
  }
  function shopDone() {
    if (!S.onDutyId()) { toast('Set the attendant on duty first', 'error'); return; }
    if (balance > 0) { toast(`Balance ${money(balance)} still due. Collect payment first.`, 'error'); return; }
    if (!S.collectAtShop(o.id, pick)) { toast('Could not mark it collected', 'error'); return; }
    onCollected && onCollected();
    toast('Collected at the shop', 'success');
    setMode('');
  }
  function delivered() {
    if (!S.onDutyId()) { toast('Set the attendant on duty first: they are recorded as marking it delivered', 'error'); return; }
    if (balance > 0) { setPm('mpesa'); setPAmt(balance); setPTxn(''); setMode('paid'); return; }
    if (!S.markDelivered(o.id)) { toast('Could not mark it delivered', 'error'); return; }
    onCollected && onCollected();
    toast('Marked delivered', 'success');
  }
  let body;
  if (o.status === 'collected') {
    if (h && h.how === 'rider') body = (
      <div className="safi-ho safi-ho--done"><Icon name="rider" size={20}/><div><b>Delivered by {name(h.by)}</b>
        <div className="safi-ho__m">Assigned by <em>{name(h.assignedBy)}</em> · {when(h.at)}{h.deliveredAt ? <><br/>Marked delivered by <em>{name(h.markedBy)}</em> · {when(h.deliveredAt)}</> : null}</div></div></div>);
    else if (h && h.how === 'shop') body = (
      <div className="safi-ho safi-ho--done"><Icon name="home" size={20}/><div><b>Collected at the shop</b>
        <div className="safi-ho__m">Handed over by <em>{name(h.by)}</em> · {when(h.at)}</div></div></div>);
    else { const r = (D.releases || []).find(x => x.order === o.id); body = (
      <div className="safi-ho safi-ho--done"><Icon name="check" size={20}/><div><b>Collected</b>
        <div className="safi-ho__m">{r && r.staff ? <>Released by <em>{name(r.staff)}</em> · {r.atLabel ? dm(r.atLabel) : ''}</> : 'Before hand-over tracking (v2.6.7).'}</div></div></div>); }
  } else if (out) {
    body = (<>
      <div className="safi-ho safi-ho--out"><Icon name="rider" size={20}/><div><b>Out for delivery · with {name(h.by)}</b>
        <div className="safi-ho__m">Assigned by <em>{name(h.assignedBy)}</em> · {when(h.at)}</div>
        <button className="safi-rowlink" onClick={openRider}>Change rider</button></div></div>
      <div className="safi-ho__btns">
        <Button kind="primary" full icon="check" onClick={delivered}>Mark delivered</Button>
        <Button kind="ghost" full icon="alert" onClick={() => { setWhy(''); setWhyNote(''); setMode('fail'); }}>Not delivered</Button>
      </div>
      {balance > 0 && <div className="safi-cell-sub">Balance <b className="safi-rb__owe">{money(balance)}</b> to be paid on delivery. Mark delivered asks for the payment code.</div>}
    </>);
  } else if (o.status === 'ready') {
    body = (<>
      <div className="safi-ho__btns">
        <button className="safi-ho__b" onClick={openShop}><Icon name="home" size={18}/><b>Collected at the shop</b><span>Customer picks it up here</span></button>
        <button className="safi-ho__b" onClick={openRider}><Icon name="rider" size={18}/><b>Send with a rider</b><span>Pick the rider taking it out</span></button>
      </div>
      <div className="safi-cell-sub">{balance > 0 ? <>Balance <b className="safi-rb__owe">{money(balance)}</b>. <b>At the shop:</b> must be paid before it is collected. <b>With a rider:</b> Rider to collect balance due upon delivery.</> : 'Paid in full.'}</div>
    </>);
  } else {
    body = <div className="safi-cell-sub">Available once the order is Ready.</div>;
  }
  const tries = (o.handover && o.handover.attempts) || [];
  function notDelivered() {
    const r = why === 'Other' ? whyNote.trim() : (why + (whyNote.trim() ? ` · ${whyNote.trim()}` : ''));
    if (!why || (why === 'Other' && !whyNote.trim())) { toast('Say why it was not delivered', 'error'); return; }
    S.failedDelivery(o.id, r);
    toast(`${orderNo(o.id)} back in the shop: ${r}`, 'success');
    setMode('');
  }
  return (
    <Card title="Hand-over" action={out ? <span className="safi-tag safi-tag--amber">Out for delivery</span> : null}>
      <div id="safi-handover" className="safi-ho__wrap">{body}
        {tries.length > 0 && <div className="safi-ho__tries">
          <b>{tries.length} failed deliver{tries.length === 1 ? 'y' : 'ies'}</b>
          {tries.map((t, i) => <div key={i}>{dm(t.backAt)} · {name(t.rider)} · {t.reason || '—'}</div>)}
        </div>}
      </div>
      <Modal open={mode === 'fail'} onClose={() => setMode('')} title={`Not delivered · ${orderNo(o.id)}`}
        footer={<><Button kind="ghost" onClick={() => setMode('')}>Cancel</Button><Button kind="primary" icon="check" onClick={notDelivered}>Back in the shop</Button></>}>
        <div className="safi-form">
          <div className="safi-cell-sub">{h && h.by ? name(h.by) : 'The rider'} brought it back. The order goes back to waiting for a hand-over.</div>
          <label>Why?
            <div className="safi-ho__why">
              {['Client not in', 'Wrong address', 'Client asked for another day', 'Client did not pay', 'Other'].map(r => <button key={r} className={`safi-chip ${why === r ? 'is-active' : ''}`} onClick={() => setWhy(r)}>{r}</button>)}
            </div></label>
          <label>{why === 'Other' ? 'Reason' : 'Note (optional)'}<input className="safi-input" value={whyNote} onChange={e => setWhyNote(e.target.value)} placeholder="e.g. Will deliver Saturday morning"/></label>
        </div>
      </Modal>
      <Modal open={mode === 'rider'} onClose={() => setMode('')} title={`${out ? 'Change rider' : 'Send with a rider'} · ${orderNo(o.id)}`}
        footer={<><Button kind="ghost" onClick={() => setMode('')}>Cancel</Button><Button kind="primary" icon="rider" onClick={sendOut}>Send out</Button></>}>
        <div className="safi-form">
          {c && <div className="safi-cell-sub">{c.name}{c.location ? ` · ${c.location}` : ''}</div>}
          <label>Rider taking it out
            <select className="safi-input" value={pick} onChange={e => setPick(e.target.value)}>
              {riderList.map(s => <option key={s.id} value={s.id}>{s.name}{s.role ? ` · ${s.role}` : ''}</option>)}
            </select></label>
          <label>Assigned by
            <div className="safi-ho__lock">{duty ? <><b>{name(duty)}</b><span>on duty · {dm(SAFI_TIME.stamp())}</span></> : <span className="safi-rb__owe">Nobody is on duty. Set the attendant on duty first.</span>}</div></label>
        </div>
      </Modal>
      <Modal open={mode === 'paid'} onClose={() => setMode('')} title={`Payment at delivery · ${orderNo(o.id)}`}
        footer={<><Button kind="ghost" onClick={() => setMode('')}>Cancel</Button><Button kind="primary" icon="check" onClick={paidAndDelivered}>Record & mark delivered</Button></>}>
        <div className="safi-form">
          <div className="safi-cell-sub">Record the balance of <b>{money(balance)}</b>{c ? ` paid by ${c.name}` : ''} (to the paybill, or to the rider).</div>
          <label>Method
            <div className="safi-seg safi-seg--full">
              {['mpesa', 'bank', 'cash'].map(m => <button key={m} className={`safi-seg__btn ${pm === m ? 'is-active' : ''}`} onClick={() => setPm(m)}>{m === 'mpesa' ? 'M-Pesa' : m === 'bank' ? 'Bank' : 'Cash'}</button>)}
            </div></label>
          <label>Amount (KES)<input type="number" className="safi-input safi-mono" value={pAmt} onChange={e => setPAmt(parseFloat(e.target.value) || 0)}/></label>
          <label>{pm === 'mpesa' ? 'M-Pesa transaction code' : pm === 'bank' ? 'Bank reference' : 'Cash reference (optional)'}
            <input className="safi-input safi-mono" maxLength={20} value={pTxn} onChange={e => setPTxn(e.target.value.toUpperCase().replace(/\s/g, ''))} placeholder={pm === 'cash' ? 'e.g. delivery note no.' : 'Last 5, e.g. KL2M9'}/></label>
        </div>
      </Modal>
      <Modal open={mode === 'shop'} onClose={() => setMode('')} title={`Collected at the shop · ${orderNo(o.id)}`}
        footer={<><Button kind="ghost" onClick={() => setMode('')}>Cancel</Button><Button kind="primary" icon="check" onClick={shopDone}>Mark collected</Button></>}>
        <div className="safi-form">
          {c && <div className="safi-cell-sub">{c.name} picks it up at the counter.</div>}
          <label>Handed over by
            <select className="safi-input" value={pick} onChange={e => setPick(e.target.value)}>
              {active.map(s => <option key={s.id} value={s.id}>{s.name}{s.id === duty ? ' (on duty)' : ''}</option>)}
            </select></label>
          <div className="safi-cell-sub">Defaults to the attendant on duty.</div>
        </div>
      </Modal>
    </Card>
  );
}

// Hand-overs as a PDF, saved as "Hand over report" (same rows as on screen).
function downloadHandoverReport({ rows, D, P, who, totals }) {
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const name = (id) => ((D.staff || []).find(s => s.id === id) || {}).name || '—';
  const cust = (o) => ((D.customers || []).find(c => c.id === o.customer) || {}).name || '';
  const dt = (v) => { const x = String(v || ''); return x.length >= 16 ? `${x.slice(8, 10)}-${x.slice(5, 7)}-${x.slice(0, 4)} ${x.slice(11, 16)}` : x; };
  const dd = (v) => String(v || '').split('-').reverse().join('-');
  const st = D.settings || {};
  const shop = st.shopName || 'Vazi Safi Laundry';
  const now = new Date();
  const printed = now.toLocaleDateString('en-KE', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + SAFI_TIME.stamp(now).slice(11, 16);
  const period = `${P.label} (${dd(P.from)} – ${dd(P.to)})`;
  const cnt = (f) => rows.filter(f).length;
  const open = (o) => !o.handover || o.handover.how === 'none';
  const body = rows.map(o => {
    const h = o.handover; const tries = (h && h.attempts) || [];
    const fail = tries.length ? `<br><small class="w">${tries.length} failed: ${esc(tries.map(t => `${t.reason || '—'} (${name(t.rider).split(' ')[0]}, ${dt(t.backAt)})`).join('; '))}</small>` : '';
    const how = open(o) ? '<span class="w">Waiting</span>' : h.how === 'shop' ? 'At shop' : (h.deliveredAt || o.status === 'collected') ? 'Delivered' : 'Out';
    const bal = Math.max(0, (o.total || 0) - (o.paid || 0));
    const out = open(o) ? `${bal > 0 ? `Balance ${hoMoney(bal)}` : 'Paid'}${fail}` : h.how === 'shop' ? `—${fail}` : `<b>${esc(name(h.by))}</b><br><small>${h.deliveredAt ? `delivered ${esc(dt(h.deliveredAt))}` : `out since ${esc(dt(h.at))}`}</small>${fail}`;
    const by = open(o) ? '<small>Not recorded yet</small>' : `${h.how === 'shop' ? 'Handed over by' : 'Assigned by'} ${esc(name(h.how === 'shop' ? h.by : h.assignedBy))}<br><small>${esc(dt(h.at))}</small>`;
    const pay = hoPay(D, o);
    const payTd = pay.dash ? '–' : `${pay.codes.length ? `<b>${esc(pay.codes.join(', '))}</b><br>` : ''}<small${pay.paid ? '' : ' class="w"'}>${pay.paid ? 'Paid' : `Unpaid · ${hoMoney(pay.bal)}`}</small>`;
    return `<tr><td><b>${esc(orderNo(o.id))}</b><br><small>${esc(cust(o))}</small></td><td>${esc(dt(o.in))}</td><td>${how}</td><td>${out}</td><td>${by}</td><td>${payTd}</td></tr>`;
  }).join('');
  const rt = (totals || []).map(r => `<tr><td><b>${esc(name(r.id))}</b></td><td class="n">${r.delivered}</td><td class="n">${r.out}</td><td class="n">${r.failed}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Hand over report</title><style>
@page{size:A4;margin:14mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Arial,Helvetica,sans-serif;color:#1d1730;font-size:11.5px}
.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #5C2D91;padding-bottom:10px;margin-bottom:12px}.hd .logo{height:90px;width:auto}.hd h1{margin:0;color:#5C2D91}.r{text-align:right}.ttl{font-size:18px;letter-spacing:.04em}small,.m{color:#5b5670}
.sum{display:flex;gap:8px;margin:8px 0 12px}.sum div{flex:1;border:1px solid #e6e2ef;border-radius:8px;padding:7px 9px}.sum span{display:block;font-size:9.5px;text-transform:uppercase;color:#5b5670}.sum b{font-size:15px}
h2{font-size:13px;margin:14px 0 6px}table{width:100%;border-collapse:collapse}th,td{padding:6px 7px;border-bottom:1px solid #e6e2ef;text-align:left;vertical-align:top}th{background:#f3f0f8;font-size:10px;text-transform:uppercase}td.n,th.n{text-align:right}.w{color:#c2410c;font-weight:700}.ft{margin-top:16px;text-align:center;font-size:10px;color:#5b5670}
</style></head><body>
<div class="hd"><div>${window.VAZI_LOGO_LETTERHEAD || window.VAZI_LOGO_LOCKUP ? `<img class="logo" src="${window.VAZI_LOGO_LETTERHEAD || window.VAZI_LOGO_LOCKUP}">` : `<h1>${esc(shop)}</h1>`}</div><div class="r"><b class="ttl">HAND OVER REPORT</b><div class="m">${esc(period)} · ${esc(who)}</div><div class="m">Printed ${esc(printed)}</div></div></div>
<div class="sum"><div><span>Delivered by riders</span><b>${cnt(o => !open(o) && o.handover.how === 'rider' && (o.handover.deliveredAt || o.status === 'collected'))}</b></div><div><span>Out with riders</span><b>${cnt(o => !open(o) && o.handover.how === 'rider' && !o.handover.deliveredAt && o.status !== 'collected')}</b></div><div><span>Collected at shop</span><b>${cnt(o => !open(o) && o.handover.how === 'shop')}</b></div><div><span>Waiting (not recorded)</span><b style="color:#c2410c">${cnt(open)}</b></div></div>
${rt ? `<h2>By rider</h2><table><thead><tr><th>Rider</th><th class="n">Delivered</th><th class="n">Still out</th><th class="n">Failed</th></tr></thead><tbody>${rt}</tbody></table>` : ''}
<h2>Orders</h2><table><thead><tr><th>Order</th><th>Order date</th><th>How</th><th>Taken out by</th><th>Assigned / handed over by</th><th>Payment</th></tr></thead><tbody>${body || '<tr><td colspan="6" class="m">No hand-overs in this period.</td></tr>'}</tbody></table>
<p class="ft">${esc(shop)} · Hand over report</p></body></html>`;
  safiSavePdf(html, 'Hand over report');
}
// Save an HTML page as a PDF: straight to Downloads in the desktop app, else the print window.
function safiSavePdf(html, fname) {
  if (window.lms && window.lms.savePdf) {
    window.lms.savePdf(html, fname).then(r => {
      if (r && r.ok) toast(`Saved ${fname}.pdf in Downloads`, 'success');
      else toast('Could not save the PDF: ' + ((r && r.reason) || 'unknown error'), 'error');
    }).catch(e => toast('Could not save the PDF: ' + (e.message || e), 'error'));
    return;
  }
  const old = document.getElementById('safi-stmt-frame'); if (old) old.remove();
  const fr = document.createElement('iframe');
  fr.id = 'safi-stmt-frame';
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr);
  const doc = fr.contentWindow.document; doc.open(); doc.write(html); doc.close();
  const prev = document.title; document.title = fname;
  const restore = () => { document.title = prev; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast('Could not open the print window', 'error'); } setTimeout(restore, 4000); }, 300);
  toast(`Choose "Save as PDF" · file name ${fname}`);
}

// Hand-over helpers shared by the list and its PDF.
const hoOpen = (o) => !o.handover || o.handover.how === 'none';           // nobody recorded yet
const hoTracked = (o) => String(o.in || '') >= SAFI_HO_FROM || !!o.handover; // older ones once someone starts a hand-over
const hoMoney = (n) => 'KES ' + Math.round(Number(n) || 0).toLocaleString('en-KE');
function hoPeriod(per, cf, ct) {
  const today = SAFI_TIME.day();
  if (per === 'custom') { const from = cf || today.slice(0, 7) + '-01'; const to = ct && ct >= from ? ct : today; return { from, to, label: 'Custom' }; }
  const mName = (d) => d.toLocaleDateString('en-GB', { month: 'short' });
  if (per === 'yday') { const y = SAFI_TIME.day(new Date(Date.now() - 864e5)); return { from: y, to: y, label: 'Yesterday' }; }
  if (per === 'month') return { from: today.slice(0, 7) + '-01', to: today, label: mName(new Date()) };
  if (per === 'last') { const d = new Date(); const a = new Date(d.getFullYear(), d.getMonth() - 1, 1), b = new Date(d.getFullYear(), d.getMonth(), 0); return { from: SAFI_TIME.day(a), to: SAFI_TIME.day(b), label: mName(a) }; }
  const n = Number(per) || 7;
  return { from: SAFI_TIME.day(new Date(Date.now() - (n - 1) * 864e5)), to: today, label: n === 1 ? 'Today' : `Last ${n} days` };
}
// Payment column: before the hand-over a dash; after it the payment code(s) and Paid / Unpaid.
function hoPay(D, o) {
  const open = !o.handover || o.handover.how === 'none';
  if (open) return { dash: true };
  const ps = (D.payments || []).filter(p => p.order === o.id && (Number(p.amount) || 0) > 0);
  const codes = [...new Set(ps.map(p => String(p.txn || '').trim().toUpperCase() || (p.method === 'cash' ? 'CASH' : '')).filter(Boolean))];
  const bal = Math.max(0, (o.total || 0) - (o.paid || 0));
  return { dash: false, codes, paid: bal <= 0, bal };
}
// Per rider: deliveries, still out, failed attempts.
function hoRiderTotals(D, from, to) {
  const t = {};
  const get = (id) => (t[id] = t[id] || { id, delivered: 0, out: 0, failed: 0 });
  for (const o of D.orders) {
    const h = o.handover; if (!h) continue;
    if (h.how === 'rider') {
      const d = String(h.deliveredAt || h.at || '').slice(0, 10);
      if (d >= from && d <= to) {
        if (h.deliveredAt || o.status === 'collected') get(h.by).delivered++;
        else get(h.by).out++;
      }
    }
    for (const a of h.attempts || []) { const d = String(a.backAt || '').slice(0, 10); if (d >= from && d <= to) get(a.rider).failed++; }
  }
  return Object.values(t).filter(x => x.id);
}

// Hand-overs list (Pickup & Delivery, Riders): who took each order out, who assigned them,
// money riders collected, failed deliveries, and orders still waiting.
function HandOversCard({ setView, setActiveOrderId }) {
  const D = useStore();
  // Coming back to this list keeps the period and filter you had (same day).
  const ui0 = (() => { const u = window.__safiHoUI; return u && u.day === SAFI_TIME.day() ? u : null; })();
  const [who, setWho] = useStateFD(ui0 ? ui0.who : 'all');
  const [per, setPer] = useStateFD(ui0 ? ui0.per : 'month'); // default: this month
  const [cf, setCf] = useStateFD(ui0 ? ui0.cf : '');
  const [ct, setCt] = useStateFD(ui0 ? ui0.ct : '');
  const [pay, setPay] = useStateFD(ui0 && ['paid', 'unpaid', 'failed'].includes(ui0.pay) ? ui0.pay : 'any'); // v2.7.2: Paid / Unpaid · v2.7.3: Failed
  useEffectFD(() => { window.__safiHoUI = { day: SAFI_TIME.day(), who, per, cf, ct, pay }; }, [who, per, cf, ct, pay]);
  const name = (id) => (D.staff.find(s => s.id === id) || {}).name || '—';
  const P = hoPeriod(per, cf, ct);
  const inP = (v) => { const d = String(v || '').slice(0, 10); return d >= P.from && d <= P.to; };
  const rows = D.orders.filter(o => o.handover && o.handover.how !== 'none' && inP(o.handover.deliveredAt || o.handover.at));
  const waiting = D.orders.filter(o => o.status === 'ready' && hoOpen(o) && hoTracked(o) && inP(o.in));
  const riders = [...new Set(rows.filter(o => o.handover.how === 'rider').map(o => o.handover.by))];
  const byDate = (a, b) => String(b.in || '').localeCompare(String(a.in || '')) || String(b.id).localeCompare(String(a.id));
  // Not delivered yet, any date: waiting for a hand-over, or out with a rider and not confirmed.
  const pendingAll = D.orders.filter(needsHandover);
  const pendingOut = pendingAll.filter(o => o.handover && o.handover.how === 'rider').length;
  // A rider's list: orders they took out in the period, plus ones they brought back undelivered.
  const riderOrders = (rid) => D.orders.filter(o => { const h = o.handover; if (!h) return false;
    return (h.how === 'rider' && h.by === rid && inP(h.deliveredAt || h.at)) || (h.attempts || []).some(a => a.rider === rid && inP(a.backAt)); });
  const isRider = who !== 'all' && who !== 'pending' && who !== 'waiting' && who !== 'shop';
  const base = (who === 'pending' ? pendingAll : who === 'waiting' ? waiting : isRider ? riderOrders(who)
    : [...(who === 'all' ? waiting : []), ...rows.filter(o => who === 'all' || o.handover.how === 'shop')]).sort(byDate);
  const owes = (o) => Math.round((Number(o.total) || 0) - (Number(o.paid) || 0)) > 0;
  const failed = (o) => !!(o.handover && (o.handover.attempts || []).length);
  const payTest = { any: () => true, paid: o => !owes(o), unpaid: owes, failed };
  const shown = base.filter(payTest[pay] || payTest.any);
  const totals = hoRiderTotals(D, P.from, P.to);
  const cust = (o) => (D.customers.find(c => c.id === o.customer) || {}).name || '';
  const whoLabel = (who === 'pending' ? 'Not delivered yet (all dates)' : who === 'all' ? 'All' : who === 'waiting' ? 'Waiting' : who === 'shop' ? 'At shop' : name(who))
    + (pay === 'any' ? '' : ' · ' + { paid: 'Paid', unpaid: 'Unpaid', failed: 'Failed delivery' }[pay]);
  return (
    <Card title="Hand-overs · who took each order out" pad={false}
      action={<div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><div className="safi-seg safi-ho__seg">{[[1, 'Today'], ['yday', 'Yesterday'], [7, '7 days'], [30, '30 days'], ['month', hoPeriod('month').label], ['last', hoPeriod('last').label], ['custom', 'Custom']].map(([d, l]) => <button key={d} className={`safi-seg__btn ${per === d ? 'is-active' : ''}`} onClick={() => { setPer(d); if (d === 'custom' && !cf) { setCf(SAFI_TIME.day().slice(0, 7) + '-01'); setCt(SAFI_TIME.day()); } }}>{l}</button>)}</div>
        {per === 'custom' && <div className="safi-rb__dr"><input type="date" className="safi-input" value={cf} max={SAFI_TIME.day()} onChange={e => setCf(e.target.value)}/> to <input type="date" className="safi-input" value={ct} max={SAFI_TIME.day()} onChange={e => setCt(e.target.value)}/></div>}
        <Button kind="ghost" icon="print" onClick={() => downloadHandoverReport({ rows: shown, D, P, who: whoLabel, totals })}>Download PDF</Button></div>}>
      <div className="safi-ho__per">{P.label} · {P.from.split('-').reverse().join('-')} – {P.to.split('-').reverse().join('-')} · orders taken in or handed over in this period</div>
      {(totals.length > 0 || pendingAll.length > 0) && <div className="safi-ho__riders">
        {pendingAll.length > 0 && <button className={`safi-ho__rt safi-ho__pend${who === 'pending' ? ' is-on' : ''}`} onClick={() => setWho(who === 'pending' ? 'all' : 'pending')} title="Every order not yet collected or delivered, whatever its date. Tap to list them.">
          <b>⚑ Not delivered yet · all dates</b><span className="safi-ho__pn">{pendingAll.length}</span><span>{pendingAll.length - pendingOut} waiting{pendingOut ? ` · ${pendingOut} out with riders` : ''}</span></button>}
        {totals.map(r => <button key={r.id} className={`safi-ho__rt safi-ho__rider${who === r.id ? ' is-on' : ''}`} onClick={() => setWho(who === r.id ? 'all' : r.id)} title={`Tap to list the orders ${name(r.id)} took out`}><b>{name(r.id)}</b><span>{r.delivered} delivered{r.out ? ` · ${r.out} out` : ''}{r.failed ? ` · ${r.failed} failed` : ''}</span></button>)}
      </div>}
      <div className="safi-ho__filt">
        {[['all', `All (${rows.length + waiting.length})`], ...(waiting.length ? [['waiting', `⚑ Waiting (${waiting.length})`]] : []), ...[...new Set([...riders, ...totals.map(t => t.id)])].map(r => [r, `${name(r).split(' ')[0]} (${riderOrders(r).length})`]), ['shop', `At shop (${rows.filter(o => o.handover.how === 'shop').length})`]].map(([k, l]) => (
          <button key={k} className={`safi-chip ${who === k ? 'is-active' : ''}`} onClick={() => setWho(k)}>{l}</button>))}
        <span style={{ flex: 1 }}/>
        <div className="safi-seg">{[['paid', `Paid (${base.filter(payTest.paid).length})`], ['unpaid', `Unpaid (${base.filter(owes).length})`], ['failed', `Failed (${base.filter(failed).length})`]].map(([k, l]) => (
          <button key={k} className={`safi-seg__btn ${pay === k ? 'is-active' : ''}`} onClick={() => setPay(pay === k ? 'any' : k)} title={pay === k ? 'Tap again to show all' : undefined}>{l}</button>))}</div>
      </div>
      <Table
        cols={[
          { label: 'Order', render: o => <span><b className="safi-mono">{orderNo(o.id)}</b><div className="safi-cell-sub">{cust(o)} · {dm(o.in)}</div></span> },
          { label: 'How', render: o => hoOpen(o) ? <span className="safi-tag safi-tag--red">⚑ Waiting</span> : o.handover.how === 'shop' ? <span className="safi-tag safi-tag--violet">At shop</span> : (o.handover.deliveredAt || o.status === 'collected') ? <span className="safi-tag safi-tag--green">Delivered</span> : <span className="safi-tag safi-tag--amber">Out</span> },
          { label: 'Taken out by', render: o => { const h = o.handover; const tries = (h && h.attempts) || [];
              const fail = tries.length ? <div className="safi-ho__fail">{tries.length} failed: {tries[tries.length - 1].reason || '—'} ({name(tries[tries.length - 1].rider).split(' ')[0]}, {dm(tries[tries.length - 1].backAt)})</div> : null;
              if (hoOpen(o)) return <span className="safi-cell-sub">{(o.total || 0) - (o.paid || 0) > 0 ? `Balance ${hoMoney(o.total - o.paid)}` : 'Paid'} · ready since {dm((window.SAFI_STORE.stageTimes(o.id) || {}).ready || o.in)}{fail}</span>;
              if (h.how === 'shop') return <span className="safi-cell-sub">—{fail}</span>;
              return <span><b>{name(h.by)}</b><div className="safi-cell-sub">{h.deliveredAt ? `delivered ${dm(h.deliveredAt)}` : `out since ${dm(h.at)}`}</div>{fail}</span>; } },
          { label: 'Assigned / handed over by', render: o => hoOpen(o) ? <span className="safi-cell-sub">Not recorded yet</span> : <span>{o.handover.how === 'shop' ? 'Handed over by ' : 'Assigned by '}{name(o.handover.how === 'shop' ? o.handover.by : o.handover.assignedBy)}<div className="safi-cell-sub">{dm(o.handover.at)}</div></span> },
          { label: 'Payment', render: o => { const p = hoPay(D, o); return p.dash ? <span className="safi-cell-sub">–</span> : <span>{p.codes.length ? <b className="safi-mono">{p.codes.join(', ')}</b> : null}<div className={p.paid ? 'safi-rb__ok' : 'safi-rb__owe'} style={{ fontSize: 12 }}>{p.paid ? 'Paid' : `Unpaid · ${hoMoney(p.bal)}`}</div></span>; } },
        ]}
        rows={shown}
        onRow={setView && setActiveOrderId ? (r => { setActiveOrderId(r.id); setView('order-detail'); }) : undefined}
        empty="No hand-overs recorded in this period."
      />
    </Card>
  );
}

const SAFI_BAL_FROM = '2026-11-01';
function balMonths() {
  const d = new Date(); const cur = SAFI_TIME.day(d).slice(0, 7);
  const p = new Date(d.getFullYear(), d.getMonth() - 1, 1); const prev = SAFI_TIME.day(p).slice(0, 7);
  const name = (ym) => ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(ym.slice(5, 7)) - 1];
  return [{ key: cur, label: name(cur) }, { key: prev, label: name(prev) }];
}
function BalMonthSwitch({ value, onChange }) {
  return (
    <div className="safi-seg safi-balfrom">
      {balMonths().map(m => <button key={m.key} className={`safi-seg__btn ${value === m.key ? 'is-active' : ''}`} onClick={() => onChange(m.key)}>{m.label}</button>)}
    </div>
  );
}
// Order is in the chosen period: a month "2026-11", or 'all' = from 1 Nov.
const inBalPeriod = (o, period) => period && period !== 'all' ? String(o.in || '').startsWith(period) : String(o.in || '') >= SAFI_BAL_FROM;

// ─── Running bill (order detail) ──────────────────────────────────────────
// For customers who pay now and then: every order (bill) and every payment, with the balance
// after each. One M-Pesa code paying several orders shows as one payment line here; the PDF
// lists it order by order. Money paid beyond what is owed is credit and pays the next order.
// Statement period: this month by default, last month, all (from 1 Nov 2026) or custom dates.
function rbPeriod(kind, f, t) {
  const today = SAFI_TIME.day();
  if (kind === 'month') return { from: today.slice(0, 7) + '-01', to: today };
  if (kind === 'last') { const d = new Date(); const a = new Date(d.getFullYear(), d.getMonth() - 1, 1); const b = new Date(d.getFullYear(), d.getMonth(), 0); return { from: SAFI_TIME.day(a), to: SAFI_TIME.day(b) }; }
  if (kind === 'all') return { from: SAFI_BAL_FROM, to: today };
  const from = (f && f >= SAFI_BAL_FROM) ? f : SAFI_BAL_FROM;
  const to = t && t >= from ? t : today;
  return { from, to };
}
// Ledger for a customer: bills (orders from 1 Nov) and their payment lines.
function rbLedger(D, c) {
  const bills = D.orders.filter(x => x.customer === c.id && !x.rewashOf && !x.refunded && (Number(x.total) || 0) > 0 && String(x.in || '') >= SAFI_BAL_FROM)
    .sort((a, b) => String(a.in).localeCompare(String(b.in)));
  const ids = new Set(bills.map(x => x.id));
  const byId = Object.fromEntries(bills.map(x => [x.id, x]));
  const lines = D.payments.filter(p => ids.has(p.order));
  const led = {}; for (const p of lines) led[p.order] = (led[p.order] || 0) + (Number(p.amount) || 0);
  // Part of a payment line that is credit: a line sitting on an order taken after the payment
  // (credit moved there later), or the overpaid part of the order it sits on.
  const creditPart = (p) => {
    const o = byId[p.order]; const a = Number(p.amount) || 0;
    if (!o || a <= 0) return 0;
    if (String(o.in || '') > String(p.date || '')) return a;
    return Math.max(0, Math.min(a, (led[o.id] || 0) - (Number(o.total) || 0)));
  };
  const methodName = (m) => m === 'bank' ? 'Bank' : m === 'mpesa' ? 'M-Pesa' : m === 'refund' ? 'Refund' : (m || '');
  // Group lines: same code, same method, within 10 minutes = one payment.
  const sorted = [...lines].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const groups = [];
  for (const p of sorted) {
    const code = String(p.txn || '').trim().toUpperCase();
    const g = code && groups.find(g => g.code === code && g.method === p.method && Math.abs(new Date(String(p.date).replace(' ', 'T')) - new Date(String(g.at).replace(' ', 'T'))) <= 600e3);
    if (g) { g.lines.push(p); g.amt += Number(p.amount) || 0; g.credit += creditPart(p); }
    else groups.push({ code, method: p.method, at: String(p.date || ''), lines: [p], amt: Number(p.amount) || 0, credit: creditPart(p) });
  }
  const billed = bills.reduce((s, x) => s + (Number(x.total) || 0), 0);
  const paid = bills.reduce((s, x) => s + (led[x.id] || 0), 0);
  const due = x => Math.max(0, (Number(x.total) || 0) - (led[x.id] || 0));
  const unpaid = bills.filter(x => due(x) > 0);
  const status = (x) => {
    const p = led[x.id] || 0, t = Number(x.total) || 0;
    if (p >= t) return lines.some(l => l.order === x.id && String(l.date || '') < String(x.in || '')) ? ['green', 'Paid from credit'] : ['green', 'Paid ✓'];
    if (p > 0) return ['amber', `${Math.round(t - p).toLocaleString('en-KE')} left`];
    return ['gray', 'Unpaid'];
  };
  return { bills, byId, lines, led, groups, billed, paid, bal: billed - paid, due, unpaid, status, creditPart, methodName };
}

function RunningBill({ c, o, money, setView, setActiveOrderId }) {
  const D = useStore();
  const [showAll, setShowAll] = useStateFD(false);
  const [showPay, setShowPay] = useStateFD(false);
  const [showSt, setShowSt] = useStateFD(false);
  const [per, setPer] = useStateFD('month');
  const [cf, setCf] = useStateFD('');
  const [ct, setCt] = useStateFD('');
  if (!c) return null;
  const L = rbLedger(D, c);
  if (!L.bills.length) return null;
  const { from, to } = rbPeriod(per, cf, ct);
  const owed = L.unpaid.reduce((s, x) => s + L.due(x), 0);
  // Time line: bills and grouped payments.
  const all = [
    ...L.bills.map(x => ({ k: 'b' + x.id, at: String(x.in || ''), t: 0, bill: x, amt: Number(x.total) || 0, order: x.id })),
    ...L.groups.map((g, i) => ({ k: 'g' + i + g.at, at: g.at, t: 1, g, amt: -g.amt })),
  ].sort((a, b) => a.at.localeCompare(b.at) || a.t - b.t);
  let run = 0, bf = 0;
  const rows = [];
  for (const e of all) {
    run += e.amt; e.bal = run;
    const d = e.at.slice(0, 10);
    if (d < from) bf = run; else if (d <= to) rows.push(e);
  }
  const list = [...rows].reverse();
  const shown = showAll ? list : list.slice(0, 8);
  const open = id => { if (id !== o.id && setActiveOrderId) { setActiveOrderId(id); setView('order-detail'); } };
  const balTxt = v => v < 0 ? `${money(-v)} CR` : money(v);
  const fmtDay = (d) => { const x = new Date(d + 'T00:00'); return isNaN(x) ? d : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  return (
    <Card title="Running bill" action={<span className={`safi-cell-sub ${owed > 0 ? 'safi-rb__owe' : 'safi-rb__ok'}`}>{owed > 0 ? `${L.unpaid.length} unpaid order${L.unpaid.length === 1 ? '' : 's'}` : L.bal < 0 ? 'In credit' : 'All paid up'}</span>}>
      <div className="safi-rb">
        <div className="safi-paybox__row"><span>Running bill · {L.bills.length} order{L.bills.length === 1 ? '' : 's'}</span><b className="safi-mono">{money(L.billed)}</b></div>
        <div className="safi-paybox__row"><span>Paid so far</span><b className="safi-mono">{money(L.paid)}</b></div>
        <div className="safi-rb__total">
          <span>{L.bal < 0 ? 'In credit' : 'Running balance'}</span>
          <b className="safi-mono">{money(Math.abs(L.bal))}</b>
        </div>
        {L.unpaid.length > 0 && <div className="safi-rb__unpaid">
          {L.unpaid.map(x => (
            <button key={x.id} className={`safi-rb__u${x.id === o.id ? ' is-here' : ''}`} onClick={() => open(x.id)} title={x.id === o.id ? 'This order' : 'Open this order'}>
              <span className="safi-mono">{orderNo(x.id)}</span>
              <span className="safi-cell-sub">{dm(x.in)}</span>
              <span className="safi-cell-sub safi-mono" title="Paid / order total">{Math.round(L.led[x.id] || 0).toLocaleString('en-KE')} / {Math.round(x.total).toLocaleString('en-KE')}</span>
              <b className="safi-mono">{money(L.due(x))}</b>
            </button>
          ))}
        </div>}
        {owed > 0 && <Button kind="secondary" full icon="wallet" onClick={() => setShowPay(true)}>Pay towards account · {money(owed)}</Button>}
        <button className="safi-rb__toggle" onClick={() => setShowSt(!showSt)}>{showSt ? 'Hide statement ▴' : 'View statement ▾'}</button>
        {showSt && <>
          <div className="safi-rb__per">
            <div className="safi-seg">
              {[['month', 'This month'], ['last', 'Last month'], ['all', 'All'], ['custom', 'Custom']].map(([k, l]) => (
                <button key={k} className={`safi-seg__btn ${per === k ? 'is-active' : ''}`} onClick={() => { setPer(k); setShowAll(false); if (k === 'custom' && !cf) { const p = rbPeriod('month'); setCf(p.from); setCt(p.to); } }}>{l}</button>
              ))}
            </div>
            {per === 'custom'
              ? <div className="safi-rb__dr">From <input type="date" className="safi-input" value={cf} min={SAFI_BAL_FROM} max={SAFI_TIME.day()} onChange={e => setCf(e.target.value)}/> to <input type="date" className="safi-input" value={ct} min={SAFI_BAL_FROM} max={SAFI_TIME.day()} onChange={e => setCt(e.target.value)}/></div>
              : <div className="safi-cell-sub">{fmtDay(from)} – {fmtDay(to)}</div>}
          </div>
          <div className="safi-rb__head"><span>Statement</span><span>Amount</span><span>Balance</span></div>
          <div className="safi-rb__list">
            {shown.map(e => e.bill ? (
              <div key={e.k} className={`safi-rb__r is-bill${e.order === o.id ? ' is-here' : ''}`}>
                <div><div className="safi-rb__l">Order {orderNo(e.order)} {(() => { const [k, l] = L.status(e.bill); return <span className={`safi-tag safi-tag--${k} safi-rb__tag`}>{l}</span>; })()}</div><div className="safi-cell-sub">{dm(e.at)}</div></div>
                <span className="safi-mono">+ {money(e.amt)}</span>
                <b className="safi-mono">{balTxt(e.bal)}</b>
              </div>
            ) : (
              <div key={e.k} className={`safi-rb__r is-pay${e.g.lines.some(l => l.order === o.id) ? ' is-here' : ''}`}>
                <div><div className="safi-rb__l">Paid · {L.methodName(e.g.method)}{e.g.code ? ' ' + e.g.code : ''} {e.g.credit > 0 && <span className="safi-tag safi-tag--violet safi-rb__tag">{Math.round(e.g.credit).toLocaleString('en-KE')} credit</span>}</div><div className="safi-cell-sub">{dm(e.at)}</div></div>
                <span className="safi-mono">− {money(-e.amt)}</span>
                <b className="safi-mono">{balTxt(e.bal)}</b>
              </div>
            ))}
            {!list.length && <div className="safi-cell-sub" style={{ padding: '8px 0' }}>No orders or payments in this period.</div>}
            <div className="safi-rb__r is-bf"><div><div>Brought forward</div><div className="safi-cell-sub">{dm(from)}</div></div><span></span><b className="safi-mono">{balTxt(bf)}</b></div>
          </div>
          {list.length > 8 && <button className="safi-rb__more" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show less' : `Show all ${list.length} entries`}</button>}
        </>}
        <Button kind="ghost" full icon="print" onClick={() => downloadStatement({ c, o, L, from, to })}>Download statement (PDF)</Button>
      </div>
      <AccountPaymentModal open={showPay} onClose={() => setShowPay(false)} customer={c} unpaid={L.unpaid.map(x => ({ ...x, paid: L.led[x.id] || 0 }))} owed={owed} money={money}/>
    </Card>
  );
}

// Customer statement as a PDF for the chosen period. File name: first name + order no.,
// e.g. "Timothy-2678". Payments are listed order by order ("to SF-2764"); money kept as
// credit has its own line.
function downloadStatement({ c, o, L, from, to }) {
  const st = window.SAFI_STORE.get().settings || {};
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const K = (n) => 'KES ' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-KE');
  const KB = (n) => (Number(n) || 0) < 0 ? K(n) + ' CR' : K(n);
  const first = String(c.name || 'Customer').trim().split(/\s+/)[0].replace(/[^A-Za-z0-9'-]/g, '') || 'Customer';
  const fname = `${first}-${String(orderNo(o.id)).replace(/\D/g, '')}`;
  const now = new Date();
  const printed = now.toLocaleDateString('en-KE', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + SAFI_TIME.stamp(now).slice(11, 16);
  const longDay = (d) => { const x = new Date(d + 'T00:00'); return isNaN(x) ? d : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const dPart = (v) => { const x = String(v || ''); return x.length >= 10 && x[4] === '-' ? `${x.slice(8, 10)}-${x.slice(5, 7)}-${x.slice(0, 4)}` : x; };
  const tPart = (v) => { const x = String(v || ''); return x.length >= 16 ? x.slice(11, 16) : ''; };
  const shop = st.shopName || 'Vazi Safi Laundry';
  // Flat time line: bills, and each payment line (split into "to order" and "kept as credit").
  const ev = [
    ...L.bills.map(x => ({ at: String(x.in || ''), t: 0, label: `Order ${orderNo(x.id)}`, sub: '', amt: Number(x.total) || 0 })),
    ...L.lines.flatMap(p => {
      const a = Number(p.amount) || 0, cr = L.creditPart(p), lab = `Paid · ${L.methodName(p.method)}${p.txn ? ' ' + p.txn : ''}`;
      const out = [];
      const oi = String((L.byId[p.order] || {}).in || '');
      if (a - cr !== 0) out.push({ at: String(p.date || ''), t: 1, oi, label: lab, sub: `to ${orderNo(p.order)}`, amt: -(a - cr) });
      if (cr > 0) out.push({ at: String(p.date || ''), t: 2, label: lab, sub: 'kept as credit for next orders', amt: -cr });
      return out;
    }),
  ].sort((a, b) => a.at.localeCompare(b.at) || a.t - b.t || String(a.oi || '').localeCompare(String(b.oi || '')));
  let run = 0, bf = 0; const rows = [];
  for (const e of ev) { run += e.amt; e.bal = run; const d = e.at.slice(0, 10); if (d < from) bf = run; else if (d <= to) rows.push(e); }
  const close = rows.length ? rows[rows.length - 1].bal : bf;
  const charged = rows.filter(e => e.amt > 0).reduce((s, e) => s + e.amt, 0);
  const paidIn = rows.filter(e => e.amt < 0).reduce((s, e) => s - e.amt, 0);
  const balColor = close === 0 ? '#5C2D91' : close > 0 ? '#c62828' : '#1f8a4c';
  const stRows = rows.map(e => `<tr${e.amt < 0 ? ' class="pay-r"' : ''}><td>${esc(dPart(e.at))}</td><td>${esc(tPart(e.at))}</td><td>${esc(e.label)}${e.sub ? `<br><small>${esc(e.sub)}</small>` : ''}</td><td class="n">${e.amt < 0 ? '' : K(e.amt)}</td><td class="n pd">${e.amt < 0 ? K(-e.amt) : ''}</td><td class="n"><b>${KB(e.bal)}</b></td></tr>`).join('');
  const unpaid = L.unpaid;
  const owed = unpaid.reduce((s, x) => s + L.due(x), 0);
  const upRows = unpaid.map(x => `<tr><td>${esc(orderNo(x.id))}</td><td>${esc(dPart(x.in))}</td><td>${esc(tPart(x.in))}</td><td class="n">${K(x.total)}</td><td class="n pd">${K(L.led[x.id] || 0)}</td><td class="n"><b>${K(L.due(x))}</b></td></tr>`).join('');
  const pay = st.payTo ? `<p class="pay">Pay to <b>${esc(st.payTo)}</b>${st.payToName ? ` (${esc(st.payToName)})` : ''}. Use your name or order number as the reference.</p>` : '';
  const msg = unpaid.length
    ? `<h2>Unpaid orders</h2><table><thead><tr><th>Order</th><th>Date</th><th>Time</th><th class="n">Total</th><th class="n">Paid</th><th class="n">Balance</th></tr></thead><tbody>${upRows}</tbody><tfoot><tr><td colspan="5">Total owed</td><td class="n">${K(owed)}</td></tr></tfoot></table>`
    : L.bal < 0 ? `<p><b>You have <span style="color:#1f8a4c">${K(L.bal)}</span> credit for your next orders. Thank you!</b></p>` : '<p><b>All orders are paid. Thank you!</b></p>';
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(fname)}</title><style>
@page{size:A4;margin:14mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Arial,Helvetica,sans-serif;color:#1d1730;font-size:12px}
.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #5C2D91;padding-bottom:10px;margin-bottom:12px}
.hd h1{margin:0;color:#5C2D91;font-size:22px}.hd .logo{height:120px;width:auto;display:block}.hd .ttl{font-size:18px;letter-spacing:.04em}.hd .ts{font-size:12px;color:#5b5670;margin-top:4px}.hd .r{text-align:right}.hd small,.muted{color:#5b5670}
h2{font-size:14px;margin:16px 0 6px}.sum{display:flex;gap:10px;margin:8px 0}.sum div{flex:1;border:1px solid #e6e2ef;border-radius:8px;padding:8px 10px}.sum span{display:block;font-size:10px;text-transform:uppercase;color:#5b5670}.sum b{font-size:16px}
table{width:100%;border-collapse:collapse}th,td{padding:6px 7px;border-bottom:1px solid #e6e2ef;text-align:left;vertical-align:top}th{background:#f3f0f8;font-size:10.5px;text-transform:uppercase}td.n,th.n{text-align:right;white-space:nowrap}td:first-child,td:nth-child(2){white-space:nowrap}td.pd,.pdb b{color:#1f8a4c;font-weight:700}small{color:#5b5670}
tr.pay-r td{background:#f2fbf5}tr.bf td{background:#f4effa;font-weight:700}tfoot td{font-weight:700;border-top:2px solid #1d1730;border-bottom:0}.pay{margin-top:14px;padding:8px 10px;background:#fff7ef;border:1px solid #f5d3b3;border-radius:8px}.ft{margin-top:18px;font-size:10.5px;color:#5b5670;text-align:center}
</style></head><body>
<div class="hd"><div>${window.VAZI_LOGO_LETTERHEAD || window.VAZI_LOGO_LOCKUP ? `<img class="logo" src="${window.VAZI_LOGO_LETTERHEAD || window.VAZI_LOGO_LOCKUP}" alt="${esc(shop)}">` : `<h1>${esc(shop)}</h1><small>Wash · Dry · Fold</small>`}</div><div class="r"><b class="ttl">STATEMENT</b><div class="ts">${esc(longDay(from))} – ${esc(longDay(to))}</div><div class="ts">Printed ${esc(printed)}</div></div></div>
<div><b style="font-size:15px">${esc(c.name)}</b><br><span class="muted">${esc(c.prefix || '+254')} ${esc(c.phone || '')}</span></div>
<div class="sum"><div><span>Brought forward</span><b>${KB(bf)}</b></div><div><span>Charged</span><b>${K(charged)}</b></div><div class="pdb"><span>Paid</span><b>${K(paidIn)}</b></div><div><span>Running balance${close < 0 ? ' · in credit' : ''}</span><b style="color:${balColor}">${KB(close)}</b></div></div>
${msg}
<h2>Statement</h2><table><thead><tr><th>Date</th><th>Time</th><th>Details</th><th class="n">Charged</th><th class="n">Paid</th><th class="n">Balance</th></tr></thead><tbody><tr class="bf"><td colspan="5">Brought forward · ${esc(dPart(from))}</td><td class="n">${KB(bf)}</td></tr>${stRows || '<tr><td colspan="6" class="muted">No orders or payments in this period.</td></tr>'}</tbody></table>
${owed > 0 ? pay : ''}
<p class="ft">${esc(shop)}${st.ownerPhone ? ' · ' + esc(st.ownerPhone) : ''} · Thank you for choosing us.</p>
</body></html>`;
  // Desktop app: saved straight to Downloads as a real PDF (and the folder opens).
  if (window.lms && window.lms.savePdf) {
    window.lms.savePdf(html, fname).then(r => {
      if (r && r.ok) toast(`Saved ${fname}.pdf in Downloads`, 'success');
      else toast('Could not save the PDF: ' + ((r && r.reason) || 'unknown error'), 'error');
    }).catch(e => toast('Could not save the PDF: ' + (e.message || e), 'error'));
    return;
  }
  const old = document.getElementById('safi-stmt-frame'); if (old) old.remove();
  const fr = document.createElement('iframe');
  fr.id = 'safi-stmt-frame';
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr);
  const doc = fr.contentWindow.document;
  doc.open(); doc.write(html); doc.close();
  // The saved file takes the page title as its name, so set both titles while printing.
  const prev = document.title;
  document.title = fname;
  const restore = () => { document.title = prev; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  setTimeout(() => {
    try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast('Could not open the print window', 'error'); }
    setTimeout(restore, 4000);
  }, 300);
  toast(`Choose "Save as PDF" · file name ${fname}`);
}

// One payment shared across several orders, oldest first. Each order gets its own ledger line
// with the same code (the integrity scan treats that as one split payment, not code reuse).
function AccountPaymentModal({ open, onClose, customer, unpaid, owed, money }) {
  const [method, setMethod] = useStateFD('mpesa');
  const [amount, setAmount] = useStateFD(owed);
  const [txn, setTxn] = useStateFD('');
  useEffectFD(() => { if (open) { setAmount(owed); setTxn(''); setMethod('mpesa'); } }, [open, owed]);
  const plan = [];
  let left = Math.round(Number(amount) || 0);
  for (const x of unpaid) {
    if (left <= 0) break;
    const due = Math.max(0, (Number(x.total) || 0) - (Number(x.paid) || 0));
    const pay = Math.min(due, left);
    plan.push({ id: x.id, due, pay, rest: due - pay });
    left -= pay;
  }
  // Paid more than owed: the extra rides on the newest order paid and is kept as credit.
  const extra = Math.max(0, left);
  if (extra > 0 && plan.length) plan[plan.length - 1].extra = extra;
  function submit() {
    const amt = Math.round(Number(amount) || 0);
    if (amt <= 0) { toast('Enter amount', 'error'); return; }

    if (String(txn || '').trim().length < 5) { toast('Transaction code needs at least 5 characters (ideally the last 5)', 'error'); return; }
    const S = window.SAFI_STORE;
    for (const p of plan) {
      if (p.pay + (p.extra || 0) <= 0) continue;
      S.recordPayment({ orderId: p.id, method, amount: p.pay + (p.extra || 0), txn, customer: customer.name });
      if (p.rest > 0) {
        const ord = S.get().orders.find(x => x.id === p.id);
        const line = `[${dm(SAFI_TIME.stamp())}] Part payment KES ${p.pay.toLocaleString('en-KE')} (${String(txn).toUpperCase()}) from an account payment of KES ${amt.toLocaleString('en-KE')}. KES ${p.rest.toLocaleString('en-KE')} left on this order.`;
        S.updateOrder(p.id, { notes: ord && ord.notes ? `${ord.notes}\n${line}` : line });
      }
    }
    S.audit && S.audit('payment.account', customer.id, `${method} ${amt} (${txn}) across ${plan.filter(p => p.pay > 0).map(p => orderNo(p.id)).join(', ')}`);
    toast(`${money(amt)} recorded across ${plan.filter(p => p.pay > 0).length} order(s)${extra > 0 ? ` · ${money(extra)} kept as credit` : ''}`, 'success');
    onClose();
  }
  return (
    <Modal open={open} onClose={onClose} title={`Pay towards account · ${customer.name}`}
      footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button kind="primary" icon="check" onClick={submit}>Record payment</Button></>}>
      <div className="safi-form">
        <label>Method
          <div className="safi-seg safi-seg--full">
            {['mpesa', 'bank'].map(m => (
              <button key={m} className={`safi-seg__btn ${method === m ? 'is-active' : ''}`} onClick={() => setMethod(m)}>
                <Icon name={m === 'mpesa' ? 'mpesa' : 'wallet'} size={14}/>{m === 'mpesa' ? 'M-Pesa' : 'Bank'}
              </button>
            ))}
          </div>
        </label>
        <label>Amount (KES) <span className="safi-cell-sub">owed {money(owed)}</span>
          <input type="number" className="safi-input safi-mono" value={amount} onChange={e => setAmount(parseFloat(e.target.value) || 0)}/></label>
        <label>{method === 'mpesa' ? 'M-Pesa transaction code' : 'Bank reference'} <span className="safi-cell-sub">(min. 5, ideally last 5)</span>
          <input className={`safi-input safi-mono ${txn && txn.length < 5 ? 'is-error' : ''}`} maxLength={20} value={txn} onChange={e => setTxn(e.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="Last 5, e.g. KL2M9"/></label>
        <div className="safi-rb__plan">
          <div className="safi-cell-sub">Oldest orders are cleared first:</div>
          {plan.map(p => (
            <div key={p.id} className="safi-rb__pr">
              <span className="safi-mono">{orderNo(p.id)}</span>
              <span className="safi-mono">{money(p.pay)}</span>
              <span className={p.rest ? 'safi-rb__owe' : 'safi-rb__ok'}>{p.rest ? `${money(p.rest)} left` : 'Cleared'}</span>
            </div>
          ))}
          {(Number(amount) || 0) < owed && (Number(amount) || 0) > 0 && <div className="safi-cell-sub">Still owed after this: <b className="safi-mono">{money(owed - Math.round(Number(amount) || 0))}</b></div>}
          {extra > 0 && <div className="safi-rb__pr"><span className="safi-rb__cr">Kept as credit for next orders</span><span className="safi-mono">{money(extra)}</span><span className="safi-rb__cr">Credit</span></div>}
        </div>
      </div>
    </Modal>
  );
}

// ─── Balances due (dashboard pop-up) ──────────────────────────────────────
// Everyone who owes money right now: one line per customer with their running balance,
// how many orders are unpaid and since when. Tap a customer to see the orders; tap an
// order to open it (Collect balance / Pay towards account are there).
function BalancesDueButton({ money, setView, setActiveOrderId }) {
  const D = useStore();
  const [open, setOpen] = useStateFD(false);
  const [period, setPeriod] = useStateFD(() => balMonths()[0].key);
  const rows = balancesDue(D, period);
  const total = rows.reduce((s, r) => s + r.owed, 0);
  return (
    <>
      {(() => { const cut = balAlertCutoff(D); const over = cut > 0 && total > cut; return (
        <Button kind="ghost" icon="wallet" onClick={() => setOpen(true)} className={over ? 'safi-balflash' : ''} title={over ? `Balances due are over ${money(cut)} (Settings → Backlog alerts)` : undefined}>Balances due{total > 0 ? ` · ${money(total)}` : ''}</Button>); })()}
      <BalancesDueModal open={open} onClose={() => setOpen(false)} rows={rows} total={total} money={money} setView={setView} setActiveOrderId={setActiveOrderId} period={period} setPeriod={setPeriod}/>
    </>
  );
}

// The "Balances due" button flashes red once the total passes the cut-off set in
// Settings → Backlog alerts (default 50,000; 0 switches it off).
function balAlertCutoff(D) {
  const v = D && D.settings && D.settings.balanceAlertCutoff;
  return v === undefined || v === null || v === '' ? 50000 : Math.max(0, Number(v) || 0);
}
window.balAlertCutoff = balAlertCutoff;

function balancesDue(D, period) {
  const by = new Map();
  for (const o of D.orders || []) {
    if (o.rewashOf || o.refunded) continue;
    if (period && !inBalPeriod(o, period)) continue;
    const due = Math.max(0, (Number(o.total) || 0) - (Number(o.paid) || 0));
    if (due <= 0) continue;
    const key = o.customer || ('walkin:' + o.id);
    const c = o.customer ? (D.customers || []).find(x => x.id === o.customer) : null;
    const r = by.get(key) || { key, name: c ? c.name : `Walk-in · ${orderNo(o.id)}`, phone: c ? c.phone : '', group: c ? c.group : '', owed: 0, orders: [] };
    r.owed += due; r.orders.push({ o, due });
    by.set(key, r);
  }
  const list = [...by.values()];
  for (const r of list) { r.orders.sort((a, b) => String(a.o.in).localeCompare(String(b.o.in))); r.oldest = r.orders[0].o.in || ''; }
  return list;
}

function BalancesDueModal({ open, onClose, rows, total, money, setView, setActiveOrderId, period, setPeriod }) {
  const [q, setQ] = useStateFD('');
  const [sort, setSort] = useStateFD('amount');
  const [openKey, setOpenKey] = useStateFD('');
  const days = s => { const t = Date.parse(String(s || '').replace(' ', 'T')); return isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 864e5)); };
  const qq = q.trim().toLowerCase();
  const shown = rows.filter(r => !qq || r.name.toLowerCase().includes(qq) || String(r.phone).replace(/\s/g, '').includes(qq.replace(/\s/g, '')))
    .sort((a, b) => sort === 'oldest' ? String(a.oldest).localeCompare(String(b.oldest)) : sort === 'name' ? a.name.localeCompare(b.name) : b.owed - a.owed);
  const go = id => { if (setActiveOrderId) setActiveOrderId(id); setView('order-detail'); onClose(); };
  return (
    <Modal open={open} onClose={onClose} title="Balances due" width={620}
      footer={<Button kind="ghost" onClick={onClose}>Close</Button>}>
      <div className="safi-bd">
        <div className="safi-bd__sum">
          <div><span>Total owed</span><b className="safi-mono">{money(total)}</b></div>
          <div><span>Customers</span><b>{rows.length}</b></div>
          <div><span>Unpaid orders</span><b>{rows.reduce((s, r) => s + r.orders.length, 0)}</b></div>
        </div>
        <div className="safi-bd__bar">
          {setPeriod && <BalMonthSwitch value={period} onChange={setPeriod}/>}
          <input className="safi-input" placeholder="Search name or phone…" value={q} onChange={e => setQ(e.target.value)}/>
          <select className="safi-input" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="amount">Biggest balance</option>
            <option value="oldest">Owing longest</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        {!shown.length && <p className="safi-cell-sub" style={{ textAlign: 'center', padding: 20 }}>{rows.length ? 'No one matches that search.' : 'Nobody owes anything right now. 🎉'}</p>}
        <div className="safi-bd__list">
          {shown.map(r => (
            <div key={r.key} className={`safi-bd__c${openKey === r.key ? ' is-open' : ''}`}>
              <button className="safi-bd__row" onClick={() => setOpenKey(openKey === r.key ? '' : r.key)}>
                <span className="safi-cust-pick__avatar">{r.name.split(' ').map(s => s[0]).slice(0, 2).join('')}</span>
                <span className="safi-bd__who"><b>{r.name}</b><span className="safi-cell-sub">{r.phone || '—'}{r.group ? ` · ${r.group}` : ''}</span></span>
                <span className="safi-bd__meta safi-cell-sub">{r.orders.length} order{r.orders.length === 1 ? '' : 's'}<br/>since {dm(r.oldest)}{days(r.oldest) >= 14 ? <em className="safi-bd__late"> · {days(r.oldest)} days</em> : null}</span>
                <b className="safi-mono safi-bd__amt">{money(r.owed)}</b>
                <span className="safi-bd__chev">{openKey === r.key ? '▴' : '▾'}</span>
              </button>
              {openKey === r.key && (
                <div className="safi-bd__orders">
                  {r.orders.map(({ o, due }) => (
                    <button key={o.id} className="safi-rb__u" onClick={() => go(o.id)} title="Open this order">
                      <span className="safi-mono">{orderNo(o.id)}</span>
                      <span className="safi-cell-sub">{dm(o.in)}</span>
                      <span className="safi-cell-sub safi-mono">{Math.round(o.paid || 0).toLocaleString('en-KE')} / {Math.round(o.total).toLocaleString('en-KE')}</span>
                      <b className="safi-mono">{money(due)}</b>
                    </button>
                  ))}
                  <span className="safi-cell-sub">Tap an order to open it and collect payment.</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

// ─── On the statement, not recorded (pop-up) ──────────────────────────────
// Money that reached M-Pesa / the bank (from uploaded statements) whose code is on no
// payment in the system. Suggests the likely order (same amount owed, or the payer's
// phone / name in the statement details) and records it there in one tap.
function UnrecordedPayments({ money }) {
  const D = useStore();
  const [open, setOpen] = useStateFD(false);
  const [range, setRange] = useStateFD('all');
  const [pick, setPick] = useStateFD(null);   // statement entry being recorded
  const st = D.settings || {};
  const ignored = st.statementIgnored || {};
  const tail = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-5);
  const known = new Set([...(D.payments || []).map(p => tail(p.txn)), ...(D.expenses || []).map(e => tail(e.txn))].filter(Boolean));
  const thisM = SAFI_TIME.day().slice(0, 7);
  const lastD = new Date(); lastD.setDate(1); lastD.setMonth(lastD.getMonth() - 1);
  const lastM = SAFI_TIME.day(lastD).slice(0, 7);
  const all = Object.values(st.statementEntries || {}).filter(e => e && e.code && !known.has(tail(e.code)) && !ignored[e.code])
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const list = all.filter(e => range === 'all' || String(e.date || '').startsWith(range === 'this' ? thisM : lastM));
  const total = list.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const ignore = (code) => { window.SAFI_STORE.setSetting('statementIgnored', { ...ignored, [code]: true }); toast('Marked as not a customer payment'); };
  return (
    <>
      <Button kind={all.length ? 'secondary' : 'ghost'} icon="alert" onClick={() => setOpen(true)}>Not recorded{all.length ? ` · ${all.length}` : ''}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="On the statement, not recorded" width={760}
        footer={<Button kind="ghost" onClick={() => setOpen(false)}>Close</Button>}>
        <div className="safi-bd">
          <p className="safi-cell-sub" style={{ margin: 0 }}>Money that reached M-Pesa or the bank (from the statements you uploaded) but whose code is on no payment in the system. Record it against the right order, or mark it as not a customer payment (e.g. a transfer or float).</p>
          {!Object.keys(st.statementEntries || {}).length && <div className="safi-callout"><Icon name="alert" size={14}/><span>No statements uploaded yet. Use <b>Upload statement & verify</b> first.</span></div>}
          <div className="safi-bd__sum">
            <div><span>Not recorded</span><b className="safi-mono">{money(total)}</b></div>
            <div><span>Payments</span><b>{list.length}</b></div>
            <div><span>Show</span>
              <select className="safi-input" value={range} onChange={e => setRange(e.target.value)} style={{ marginTop: 4 }}>
                <option value="all">All statements</option><option value="this">This month</option><option value="last">Last month</option>
              </select></div>
          </div>
          {!list.length && Object.keys(st.statementEntries || {}).length > 0 && <p className="safi-cell-sub" style={{ textAlign: 'center', padding: 16 }}>Every payment on the statements is recorded. 🎉</p>}
          <div className="safi-bd__list">
            {list.map(e => {
              const sug = suggestOrdersFor(D, e).slice(0, 2);
              return (
                <div key={e.code} className="safi-up">
                  <div className="safi-up__top">
                    <span className="safi-mono safi-up__code">{e.code}</span>
                    <span className="safi-cell-sub">{e.date ? dm(e.date) : '—'}</span>
                    <b className="safi-mono safi-up__amt">{money(e.amount)}</b>
                  </div>
                  {e.details && <div className="safi-cell-sub safi-up__det">{e.details}</div>}
                  {sug.length > 0 && <div className="safi-cell-sub">Likely: {sug.map(x => `${x.name} · ${orderNo(x.o.id)} (owes ${money(x.due)}${x.why ? ', ' + x.why : ''})`).join('  ·  ')}</div>}
                  <div className="safi-up__act">
                    <Button kind="primary" icon="wallet" onClick={() => setPick(e)}>Record to order</Button>
                    <button className="safi-rowlink" onClick={() => ignore(e.code)}>Not a customer payment</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
      <RecordStatementPayment entry={pick} onClose={() => setPick(null)} money={money}/>
    </>
  );
}

// Unpaid orders ranked for a statement line: payer phone in the details, then name, then
// an order whose balance equals the amount.
function suggestOrdersFor(D, e) {
  const det = String(e.details || '').toUpperCase();
  const digits = det.replace(/\D/g, '');
  const out = [];
  for (const r of balancesDue(D)) {
    const c = (D.customers || []).find(x => x.name === r.name && x.phone === r.phone);
    const ph = String(r.phone || '').replace(/\D/g, '').slice(-9);
    const phoneHit = ph.length >= 7 && (digits.includes(ph) || (digits.length >= 6 && ph.endsWith(digits.slice(-3)) && /\*{2,}/.test(det) && digits.slice(0, 3) === ('254' + ph).slice(0, 3)));
    const nameHit = c && String(c.name).toUpperCase().split(/\s+/).filter(w => w.length > 2).some(w => det.includes(w));
    for (const { o, due } of r.orders) {
      const amtHit = Math.round(due) === Math.round(Number(e.amount) || 0);
      const score = (phoneHit ? 4 : 0) + (nameHit ? 2 : 0) + (amtHit ? 3 : 0);
      if (score) out.push({ o, due, name: r.name, score, why: [phoneHit && 'phone', nameHit && 'name', amtHit && 'same amount'].filter(Boolean).join(' + ') });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

function RecordStatementPayment({ entry, onClose, money }) {
  const D = useStore();
  const [q, setQ] = useStateFD('');
  const [sel, setSel] = useStateFD('');
  const [method, setMethod] = useStateFD('mpesa');
  useEffectFD(() => {
    if (!entry) return;
    setQ(''); setMethod(/^[A-Z][A-Z0-9]{9}$/.test(entry.code) ? 'mpesa' : 'bank');
    const s = suggestOrdersFor(D, entry); setSel(s.length ? s[0].o.id : '');
  }, [entry && entry.code]);
  if (!entry) return null;
  const rows = balancesDue(D);
  const qq = q.trim().toLowerCase();
  const orders = rows.filter(r => !qq || r.name.toLowerCase().includes(qq) || String(r.phone).replace(/\s/g, '').includes(qq.replace(/\s/g, '')) || r.orders.some(x => orderNo(x.o.id).toLowerCase().includes(qq)))
    .flatMap(r => r.orders.map(x => ({ ...x, name: r.name, phone: r.phone, key: r.key })));
  const chosen = orders.find(x => x.o.id === sel) || rows.flatMap(r => r.orders.map(x => ({ ...x, name: r.name, key: r.key }))).find(x => x.o.id === sel);
  const amt = Math.round(Number(entry.amount) || 0);
  // More than this order owes: the rest goes to the same customer's other unpaid orders, oldest first.
  const plan = [];
  if (chosen) {
    const mine = (rows.find(r => r.key === chosen.key) || { orders: [] }).orders;
    const queue = [chosen, ...mine.filter(x => x.o.id !== chosen.o.id)];
    let left = amt;
    for (const x of queue) { if (left <= 0) break; const pay = Math.min(x.due, left); plan.push({ id: x.o.id, pay, rest: x.due - pay }); left -= pay; }
    if (left > 0) plan.push({ id: '', pay: left, rest: 0 });
  }
  function save() {
    if (!chosen) { toast('Pick the order this money was for', 'error'); return; }
    const S = window.SAFI_STORE;
    const cust = chosen.name;
    for (const p of plan) {
      if (!p.id || p.pay <= 0) continue;
      const pay = S.recordPayment({ orderId: p.id, method, amount: p.pay, txn: entry.code, customer: cust });
      if (pay && S.verifyPayment) S.verifyPayment(pay.id, { stmtAmount: amt });
    }
    const extra = plan.find(p => !p.id);
    S.audit('payment.fromStatement', chosen.o.id, `${entry.code} ${amt} recorded from statement${extra ? `; KES ${extra.pay} more than owed` : ''}`);
    toast(extra ? `Recorded. KES ${extra.pay.toLocaleString('en-KE')} is more than they owed: note it on the order.` : 'Recorded from statement', extra ? 'error' : 'success');
    onClose();
  }
  return (
    <Modal open={!!entry} onClose={onClose} title={`Record ${entry.code} · ${money(amt)}`} width={560}
      footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button kind="primary" icon="check" onClick={save}>Record payment</Button></>}>
      <div className="safi-form">
        {entry.details && <p className="safi-cell-sub" style={{ margin: 0 }}>Statement: {entry.details}</p>}
        <label>Method
          <div className="safi-seg safi-seg--full">
            {['mpesa', 'bank'].map(m => <button key={m} className={`safi-seg__btn ${method === m ? 'is-active' : ''}`} onClick={() => setMethod(m)}>{m === 'mpesa' ? 'M-Pesa' : 'Bank'}</button>)}
          </div>
        </label>
        <label>Which order was this for?
          <input className="safi-input" placeholder="Search name, phone or order no." value={q} onChange={e => setQ(e.target.value)}/>
        </label>
        <div className="safi-bd__orders" style={{ padding: 0, maxHeight: 240, overflow: 'auto' }}>
          {orders.slice(0, 40).map(x => (
            <button key={x.o.id} className={`safi-rb__u${sel === x.o.id ? ' is-here' : ''}`} onClick={() => setSel(x.o.id)}>
              <span className="safi-mono">{orderNo(x.o.id)}</span>
              <span className="safi-cell-sub">{x.name}</span>
              <span className="safi-cell-sub">{dm(x.o.in)}</span>
              <b className="safi-mono">{money(x.due)}</b>
            </button>
          ))}
          {!orders.length && <span className="safi-cell-sub">No unpaid orders match.</span>}
        </div>
        {plan.length > 0 && <div className="safi-rb__plan">
          {plan.map((p, i) => <div key={i} className="safi-rb__pr"><span className="safi-mono">{p.id ? orderNo(p.id) : 'Extra'}</span><span className="safi-mono">{money(p.pay)}</span><span className={p.id ? (p.rest ? 'safi-rb__owe' : 'safi-rb__ok') : 'safi-rb__owe'}>{p.id ? (p.rest ? `${money(p.rest)} left` : 'Cleared') : 'More than owed'}</span></div>)}
        </div>}
        <p className="safi-hint">Saved as verified from the statement, with code {entry.code}.</p>
      </div>
    </Modal>
  );
}

// ─── Same phone, more than one customer (Management) ──────────────────────
// Before 2.6.7 a number could be entered twice. Pick the customer to keep; the others'
// orders, payments and pickups move to them and the extra records are deleted.
function DuplicateCustomers({ money }) {
  const D = useStore();
  const [open, setOpen] = useStateFD(false);
  const [keep, setKeep] = useStateFD({});
  const [busy, setBusy] = useStateFD('');
  const groups = window.SAFI_STORE.duplicatePhones();
  if (!groups.length) return null;
  const ordersOf = (c) => D.orders.filter(o => o.customer === c.id && !o.rewashOf);
  const keyOf = (g) => g.map(c => c.id).sort().join('|');
  const defKeep = (g) => [...g].sort((a, b) => ordersOf(b).length - ordersOf(a).length || String(a.joined).localeCompare(String(b.joined)))[0].id;
  async function merge(g) {
    const k = keyOf(g); const keepId = keep[k] || defKeep(g);
    const others = g.filter(c => c.id !== keepId).map(c => c.id);
    const kc = g.find(c => c.id === keepId);
    setBusy(k);
    try {
      const n = window.SAFI_STORE.mergeCustomers(keepId, others);
      // Send the moved orders first, so the cloud lets the old records go.
      try { if (window.SAFI_CLOUD && window.SAFI_CLOUD.getConfig().url) await window.SAFI_CLOUD.pushNow(); } catch (e) {}
      window.SAFI_STORE.removeCustomers(others);
      try { if (window.SAFI_CLOUD && window.SAFI_CLOUD.getConfig().url) await window.SAFI_CLOUD.pushNow(); } catch (e) {}
      toast(`Merged into ${kc.name}: ${n} order${n === 1 ? '' : 's'} moved`, 'success');
    } finally { setBusy(''); }
  }
  return (
    <>
      <button className="safi-chip safi-chip--warn" onClick={() => setOpen(true)} title="Customers who share a phone number">Same phone · {groups.length}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Same phone number, more than one customer" width={760}
        footer={<Button kind="ghost" onClick={() => setOpen(false)}>Close</Button>}>
        <div className="safi-bd">
          <p className="safi-cell-sub" style={{ margin: 0 }}>One phone number is one customer. For each number, tick the record to keep and press <b>Merge</b>: the other records' orders, payments, pickups and messages move to it, their totals are added, and the extra records are deleted on every laptop.</p>
          <div className="safi-bd__list" style={{ maxHeight: '60vh' }}>
            {groups.map(g => {
              const k = keyOf(g); const sel = keep[k] || defKeep(g);
              return (
                <div key={k} className="safi-up">
                  <div className="safi-up__top"><b className="safi-mono">{g[0].prefix || '+254'} {g[0].phone}</b><span className="safi-cell-sub">{g.length} records</span></div>
                  {g.map(c => { const os = ordersOf(c); return (
                    <label key={c.id} className="safi-dup__row">
                      <input type="radio" name={k} checked={sel === c.id} onChange={() => setKeep({ ...keep, [k]: c.id })}/>
                      <span className="safi-dup__name"><b>{c.name}</b><span className="safi-cell-sub">{c.group} · joined {c.joined || '—'}{c.location ? ' · ' + c.location : ''}</span></span>
                      <span className="safi-cell-sub">{os.length} order{os.length === 1 ? '' : 's'}</span>
                      <span className="safi-mono">{money(os.reduce((s, o) => s + (Number(o.total) || 0), 0))}</span>
                      {sel === c.id && <span className="safi-pill safi-pill--green">Keep</span>}
                    </label>
                  ); })}
                  <div className="safi-up__act"><Button kind="primary" icon="check" disabled={busy === k} onClick={() => merge(g)}>{busy === k ? 'Merging…' : `Merge into ${(g.find(c => c.id === sel) || {}).name}`}</Button></div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
    </>
  );
}

function PaymentModal({ open, onClose, orderId, suggested = 0, customerName = '', onCollected }) {
  const D = useStore();
  const [method, setMethod] = useStateFD('mpesa');
  const [amount, setAmount] = useStateFD(suggested);
  const [txn, setTxn]       = useStateFD('');
  const [note, setNote]     = useStateFD('');
  const [where, setWhere]   = useStateFD(''); // '' | 'here' | 'shop' | 'rider'
  const [rider, setRider]   = useStateFD('');
  const partial = amount > 0 && amount < suggested;
  // A Ready order being paid in full: say where it is now. If a rider delivered it without
  // being assigned, the rider must be named here.
  const ord = D.orders.find(x => x.id === orderId);
  const ho = ord && ord.handover;
  const outWith = ho && ho.how === 'rider' && !ho.deliveredAt ? ho.by : '';
  const askWhere = !!ord && ord.status === 'ready' && !partial;
  const frozen = askWhere && !!outWith; // rider already assigned before it went out: no re-assigning here
  const staffOk = D.staff.filter(s => s.active !== false && !/director|manager|owner/i.test(s.role || ''));
  const riders = staffOk.filter(s => /rider/i.test(s.role || ''));
  const riderList = riders.length ? riders : staffOk;
  const sName = (id) => (D.staff.find(s => s.id === id) || {}).name || '—';

  useEffectFD(() => { if (open) { setAmount(suggested); setTxn(''); setMethod('mpesa'); setNote(''); setWhere(''); setRider(outWith || riderList[0]?.id || ''); } }, [open, suggested]);

  function submit() {
    if (amount <= 0) { toast('Enter amount', 'error'); return; }
    if (String(txn || '').trim().length < 5) { toast('Transaction code needs at least 5 characters (ideally the last 5)', 'error'); return; }
    if (partial && !note.trim()) { toast('Part payment: note what was collected / what is left', 'error'); return; }
    if (askWhere && !where) { toast(frozen ? 'Say whether it has been delivered' : 'Say where the order is: still at the shop, collected at the shop, or sent with a rider', 'error'); return; }
    if (askWhere && where === 'rider' && !rider && !frozen) { toast('Pick the rider taking it out', 'error'); return; }
    if (askWhere && !frozen && where === 'rider' && rider === window.SAFI_STORE.onDutyId()) { toast('The rider cannot be the attendant on duty who assigns them. Set the attendant on duty first.', 'error'); return; }
    if (askWhere && (where === 'rider' || where === 'shop') && !window.SAFI_STORE.onDutyId()) { toast('Set the attendant on duty first: they are recorded on the hand-over', 'error'); return; }
    const S = window.SAFI_STORE;
    S.recordPayment({ orderId, method, amount, txn, customer: customerName });
    if (askWhere && where === 'shop') { if (S.collectAtShop(orderId, S.onDutyId())) onCollected && onCollected(); }
    if (askWhere && where === 'rider') {
      // Already out with a rider: this payment confirms the delivery.
      if (frozen) { if (S.markDelivered(orderId)) onCollected && onCollected(); }
      // Not yet assigned: assign the rider now; the order goes Out for delivery and the
      // Hand-over card then asks Mark delivered / Not delivered.
      else { S.sendWithRider(orderId, rider); toast(`${sName(rider)} is taking ${orderNo(orderId)} out · mark delivered on the Hand-over card`, 'success'); }
    }
    if (partial) {
      const o = window.SAFI_STORE.get().orders.find(x => x.id === orderId);
      const line = `[${dm(SAFI_TIME.stamp())}] Part payment KES ${Math.round(amount).toLocaleString('en-KE')} (${String(txn).toUpperCase()}): ${note.trim()}`;
      window.SAFI_STORE.updateOrder(orderId, { notes: o && o.notes ? `${o.notes}\n${line}` : line });
    }
    toast(partial ? 'Part payment recorded' : 'Payment recorded', 'success');
    onClose();
  }

  const txnLabel = method === 'cash' ? 'Cash Deposit Reference'
                : method === 'mpesa' ? 'M-Pesa transaction code'
                : 'Bank reference';
  const txnPlaceholder = method === 'cash' ? 'e.g. internal slip #'
                       : method === 'mpesa' ? 'TGW8KL2M91'
                       : 'BNK-554210';

  return (
    <Modal open={open} onClose={onClose} title={`Record payment · ${orderNo(orderId)}`}
      footer={<>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="primary" icon="check" onClick={submit}>Record payment</Button>
      </>}>
      <div className="safi-form">
        <label>Method
          <div className="safi-seg safi-seg--full">
            {['mpesa', 'bank'].map(m => (
              <button key={m} className={`safi-seg__btn ${method === m ? 'is-active' : ''}`} onClick={() => setMethod(m)}>
                <Icon name={m === 'mpesa' ? 'mpesa' : 'wallet'} size={14}/>
                {m === 'mpesa' ? 'M-Pesa' : m === 'cash' ? 'Cash' : 'Bank'}
              </button>
            ))}
          </div>
        </label>
        <label>Amount (KES)<input type="number" className="safi-input safi-mono" value={amount} onChange={e => setAmount(parseFloat(e.target.value) || 0)}/></label>
        <label>{txnLabel} <span className="safi-cell-sub">(min. 5, ideally last 5)</span><input className={`safi-input safi-mono ${txn && txn.length < 5 ? 'is-error' : ''}`} maxLength={20} value={txn} onChange={e => setTxn(e.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="Last 5, e.g. KL2M9"/>
          {txn && txn.length < 5 && <span className="safi-hint safi-hint--err">Expecting at least 5 characters ({txn.length} entered)</span>}</label>
        {partial && (
          <label><span>Part payment note <span className="safi-req">required</span></span>
            <textarea className="safi-textarea" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Collected 3 shirts & 1 trouser, travelling. Duvet & coat to be collected and paid later."/>
            <span className="safi-hint">KES {Math.round(suggested - amount).toLocaleString('en-KE')} will still be owed. The rest can be paid later with another code.</span>
          </label>
        )}
        {frozen && (
          <label><span>Out with {sName(outWith)} <span className="safi-req">required</span></span>
            <div className="safi-ho__lock"><b>{sName(outWith)}</b><span>assigned by {sName(ho.assignedBy)} · {dm(ho.at)}</span></div>
            <div className="safi-seg safi-seg--full" style={{ marginTop: 8 }}>
              {[['rider', 'Delivered'], ['here', 'Not delivered yet (payment only)']].map(([k, l]) => (
                <button key={k} className={`safi-seg__btn ${where === k ? 'is-active' : ''}`} onClick={() => setWhere(k)}>{l}</button>))}
            </div>
          </label>
        )}
        {askWhere && !frozen && (
          <label><span>Where is the order now? <span className="safi-req">required</span></span>
            <div className="safi-seg safi-seg--full">
              {[['here', 'Still at the shop'], ['shop', 'Collected at the shop'], ['rider', 'Send with a rider']].map(([k, l]) => (
                <button key={k} className={`safi-seg__btn ${where === k ? 'is-active' : ''}`} onClick={() => setWhere(k)}>{l}</button>))}
            </div>
            {where === 'rider' && <>
              <span style={{ marginTop: 8 }}>Rider taking it out <span className="safi-req">required</span></span>
              <select className="safi-input" value={rider} onChange={e => setRider(e.target.value)}>
                {riderList.map(s => <option key={s.id} value={s.id}>{s.name}{s.role ? ` · ${s.role}` : ''}</option>)}
              </select>
            </>}
          </label>
        )}
      </div>
    </Modal>
  );
}

// Order search with autocomplete (order no. or customer name). Hides the laptop suffix.
window.OrderPicker = OrderPicker;
function OrderPicker({ D, value, onPick }) {
  const [q, setQ] = useStateFD('');
  const [open, setOpen] = useStateFD(false);
  const cur = value ? D.orders.find(o => o.id === value) : null;
  const cname = (o) => (D.customers.find(c => c.id === o.customer) || {}).name || '';
  const qq = q.trim().toUpperCase().replace(/^SF-?/, '');
  const hits = !q.trim() ? [] : D.orders.filter(o => orderNo(o.id).toUpperCase().replace(/^SF-?/, '').startsWith(qq) || cname(o).toUpperCase().includes(q.trim().toUpperCase())).slice(0, 8);
  if (cur) return <div className="safi-multi"><span className="safi-multi__chip safi-mono">{orderNo(cur.id)} · {cname(cur) || '—'}<button type="button" onClick={() => { onPick(null); setQ(''); }}>×</button></span></div>;
  return (
    <div className="safi-multi">
      <input className="safi-multi__input safi-mono" placeholder="Order no. or name" value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (hits[0]) { onPick(hits[0]); setQ(''); } } }}/>
      {open && hits.length > 0 && (
        <div className="safi-multi__menu">
          {hits.map(o => <button type="button" key={o.id} onMouseDown={() => { onPick(o); setQ(''); setOpen(false); }}><b className="safi-mono">{orderNo(o.id)}</b><span>{cname(o)}</span><span className="safi-cell-sub">bal {Math.max(0, (o.total || 0) - (o.paid || 0)).toLocaleString()}</span></button>)}
        </div>
      )}
    </div>
  );
}

// Overdue (past due, not collected), oldest first, red → amber. Second tab lists every
// uncollected order with name, number and days waiting — the month-end list (printable).
function OverdueCard({ D, setView, setActiveOrderId, money }) {
  const [tab, setTab] = useStateFD('overdue');
  const [more, setMore] = useStateFD(false);
  const [newest, setNewest] = useStateFD(true);
  const now = Date.now();
  const ts = (s) => { const t = new Date(String(s || '').replace(' ', 'T')).getTime(); return isNaN(t) ? now : t; };
  // Period by intake date: this month (default), last month, or custom.
  const [per, setPer] = useStateFD('this');
  const [pFrom, setPFrom] = useStateFD(SAFI_TIME.day().slice(0, 8) + '01');
  const [pTo, setPTo] = useStateFD(SAFI_TIME.day());
  const range = (() => { const d = new Date(); if ([1, 'yday', 7, 30].includes(per)) { const P = hoPeriod(per); return [P.from, P.to]; } if (per === 'last') { const x = new Date(d.getFullYear(), d.getMonth() - 1, 1); const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; return [k + '-01', k + '-' + String(new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()).padStart(2, '0')]; } if (per === 'custom') return [pFrom, pTo]; return [SAFI_TIME.day().slice(0, 8) + '01', SAFI_TIME.day()]; })();
  const open = D.orders.filter(o => o.status !== 'collected' && String(o.in || '').slice(0, 10) >= range[0] && String(o.in || '').slice(0, 10) <= range[1]);
  // Newest first by default so yesterday's late orders are visible straight away; Oldest puts the worst at the top.
  const dir = newest ? -1 : 1;
  const overdue = open.filter(o => o.due && ts(o.due) < now).sort((a, b) => dir * (ts(a.due) - ts(b.due)));
  const uncollected = [...open].sort((a, b) => dir * (ts(a.in) - ts(b.in)));
  const list = tab === 'overdue' ? overdue : uncollected;
  const cname = (o) => (D.customers.find(c => c.id === o.customer) || {}).name || '—';
  const due = (o) => Math.max(0, (o.total || 0) - (o.paid || 0));
  const outstanding = list.reduce((s, o) => s + due(o), 0);
  const fmt = (n) => (money ? money(n) : 'KES ' + Math.round(n).toLocaleString('en-KE'));
  const days = (o) => Math.max(0, Math.floor((now - ts(tab === 'overdue' ? o.due : o.in)) / 86400e3));
  // Uncollected: up to 7 days old is yellow, older is red. Overdue: red 7d+, orange 3-6d, green under 3d.
  const shade = (d) => tab === 'all' ? (d <= 7 ? 'is-new' : 'is-old') : (d >= 7 ? 'is-old' : d >= 3 ? 'is-mid' : 'is-fresh');
  const monthEnd = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() <= 2; })();
  const shown = more ? list.slice(0, 100) : list.slice(0, 12);
  function downloadPdf() {
    const title = tab === 'overdue' ? 'Overdue orders' : 'Uncollected orders';
    const tone = (d) => { const s = shade(d); return s === 'is-old' ? '#fee2e2' : s === 'is-mid' ? '#ffedd5' : s === 'is-fresh' ? '#dcfce7' : '#fef9c3'; };
    const rows = list.map(o => { const d = days(o); return `<tr style="background:${tone(d)}"><td>${orderNo(o.id)}</td><td>${cname(o)}</td><td>${String(o.in).slice(0, 10)}</td><td><b>${d === 0 ? (tab === 'overdue' ? 'today' : 'new') : d + ' days'}</b></td><td>${o.status}</td><td style="text-align:right">${fmt(due(o))}</td></tr>`; }).join('');
    const legend = tab === 'overdue' ? '<span style="background:#fee2e2">7+ days</span><span style="background:#ffedd5">3–6 days</span><span style="background:#dcfce7">under 3 days</span>' : '<span style="background:#fef9c3">up to 7 days</span><span style="background:#fee2e2">over 7 days</span>';
    const html = `<!doctype html><html><head><title>${title}</title><style>@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;color:#111}h2{margin:0 0 4px}p{margin:0 0 10px;font-size:13px}.lg span{display:inline-block;padding:2px 8px;margin-right:6px;border-radius:4px;font-size:11px}table{width:100%;border-collapse:collapse;margin-top:8px}td,th{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left;font-size:11.5px}th{background:#f3f4f6}tfoot td{font-weight:700;border-top:2px solid #111;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body><h2>${title} · ${new Date().toLocaleDateString('en-KE', { day: 'numeric', month: 'long', year: 'numeric' })}</h2><p>${list.length} orders · ${fmt(outstanding)} outstanding</p><div class="lg">${legend}</div><table><thead><tr><th>Order</th><th>Customer</th><th>In</th><th>${tab === 'overdue' ? 'Days late' : 'Days waiting'}</th><th>Stage</th><th style="text-align:right">Amount due</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="5">Total outstanding</td><td style="text-align:right">${fmt(outstanding)}</td></tr></tfoot></table></body></html>`;
    // Desktop: straight to Downloads as a PDF (browser: print window, Save as PDF).
    safiSavePdf(html, `${title} ${SAFI_TIME.day()}`);
  }

  return (
    <div id="safi-backlog-list">
    <Card title={tab === 'overdue' ? `Overdue · ${overdue.length}` : `Uncollected · ${uncollected.length}`} action={
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <div className="safi-seg">{[[1, 'Today'], ['yday', 'Yesterday'], [7, '7 days'], [30, '30 days'], ['this', monthTag(0)], ['last', monthTag(-1)], ['custom', 'Custom']].map(([k, l]) => <button key={k} className={`safi-seg__btn ${per === k ? 'is-active' : ''}`} onClick={() => { setPer(k); setMore(false); }}>{l}</button>)}</div>
      {per === 'custom' && <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="date" className="safi-input safi-input--inline" value={pFrom} max={pTo} onChange={e => setPFrom(e.target.value)}/><span className="safi-cell-sub">to</span><input type="date" className="safi-input safi-input--inline" value={pTo} min={pFrom} onChange={e => setPTo(e.target.value)}/></span>}
      <div className="safi-seg">
        <button className={`safi-seg__btn ${tab === 'overdue' ? 'is-active' : ''}`} onClick={() => { setTab('overdue'); setMore(false); }}>Overdue</button>
        <button className={`safi-seg__btn ${tab === 'all' ? 'is-active' : ''}`} onClick={() => { setTab('all'); setMore(false); }}>Uncollected{monthEnd ? ' · month end' : ''}</button>
      </div>
      </div>
    }>
      {!list.length ? <p className="safi-cell-sub">{tab === 'overdue' ? 'Nothing overdue in this period. 🎉' : 'No uncollected orders in this period.'}</p> : (
        <div className={more ? 'safi-overdue-scroll' : ''}>
          <ul className="safi-overdue">
            {shown.map(o => { const d = days(o); return (
              <li key={o.id} className={shade(d)} onClick={() => { setActiveOrderId(o.id); setView('order-detail'); }}>
                <b className="safi-mono">{orderNo(o.id)}</b>
                <span>{tab === 'all' ? cname(o) : String(cname(o)).split(' ')[0]}<small className="safi-mono">{fmt(due(o))}</small></span>
                <em>{d === 0 ? (tab === 'overdue' ? 'today' : 'new') : `${d}d`}</em>
              </li>
            ); })}
          </ul>
        </div>
      )}
      {list.length > 0 && (
        <div className="safi-overdue-foot">
          <span>Total outstanding <b className="safi-mono">{fmt(outstanding)}</b>{more && list.length > 100 ? ` · showing 100 of ${list.length}, download for all` : ''}</span>
          <span style={{ flex: 1 }}/>
          <div className="safi-seg"><button className={`safi-seg__btn ${newest ? 'is-active' : ''}`} onClick={() => setNewest(true)}>Newest first</button><button className={`safi-seg__btn ${!newest ? 'is-active' : ''}`} onClick={() => setNewest(false)}>Oldest first</button></div>
          {list.length > 12 && <Button kind="ghost" size="sm" onClick={() => setMore(!more)}>{more ? 'Show less' : `Show more (${Math.min(100, list.length)})`}</Button>}
          <Button kind="ghost" size="sm" icon="download" onClick={downloadPdf}>Download PDF</Button>
        </div>
      )}
    </Card>
    </div>
  );
}

// Banner + chime when the backlog passes the limits set in Settings (default 20 each).
function BacklogAlert({ D, setView }) {
  const now = Date.now();
  const ts = (s) => { const t = new Date(String(s || '').replace(' ', 'T')).getTime(); return isNaN(t) ? now : t; };
  const open = D.orders.filter(o => o.status !== 'collected');
  const nOver = open.filter(o => o.due && ts(o.due) < now).length;
  const nUnc = open.length;
  const lim = D.settings || {};
  const on = lim.backlogAlertOn !== false;
  const limOver = Number(lim.overdueAlert) || 20, limUnc = Number(lim.uncollectedAlert) || 20;
  const over = nOver > limOver, unc = nUnc > limUnc;
  const hit = on && (over || unc);
  const [flash, setFlash] = useStateFD(false);
  // Chime + flash on open, then every 2 hours while a list is over its limit.
  useEffectFD(() => {
    if (!hit) return;
    const ring = () => { try { window.safiChime && window.safiChime(true); } catch (e) {} setFlash(true); setTimeout(() => setFlash(false), 30000); };
    ring();
    const t = setInterval(ring, 2 * 60 * 60 * 1000);
    return () => clearInterval(t);
  }, [hit]);
  if (!hit) return null;
  const parts = [over && `${nOver} overdue orders`, unc && `${nUnc} uncollected orders`].filter(Boolean).join(' · ');
  return (
    <div className={`safi-backlog${flash ? ' is-flash' : ''}`}>
      <Icon name="alert" size={20}/>
      <div>
        <b>Action required</b>
        <span>{parts}. Team, let's make every effort to clear the backlog — call the customers and arrange collection or delivery.</span>
      </div>
      <Button kind="ghost" size="sm" onClick={() => { const el = document.getElementById('safi-backlog-list'); if (!el) return; const se = document.scrollingElement || document.documentElement; se.scrollTo({ top: se.scrollTop + el.getBoundingClientRect().top - 16, behavior: 'smooth' }); }}>View list</Button>
    </div>
  );
}

// ─── Order notes: running log on the order (who, when, what). Saved in the order's notes so it syncs.
function OrderNotes({ order }) {
  const [text, setText] = useStateFD('');
  const lines = String(order.notes || '').split('\n').map(s => s.trim()).filter(Boolean);
  function add() {
    const v = text.trim(); if (!v) return;
    const who = (window.SAFI_STORE.getCurrentStaff() || {}).name || 'Staff';
    const line = `[${dm(SAFI_TIME.stamp())} · ${who}] ${v}`;
    const cur = window.SAFI_STORE.get().orders.find(x => x.id === order.id);
    window.SAFI_STORE.updateOrder(order.id, { notes: cur && cur.notes ? `${cur.notes}\n${line}` : line });
    setText(''); toast('Note added');
  }
  return (
    <Card title="Order notes" action={<span className="safi-cell-sub">{lines.length ? `${lines.length} note${lines.length > 1 ? 's' : ''}` : ''}</span>}>
      {lines.length > 0 && (
        <ul className="safi-onotes">
          {lines.map((l, i) => { const m = l.match(/^\[([^\]]+)\]\s*(.*)$/); return <li key={i}>{m ? <><span className="safi-onotes__at">{m[1]}</span><span>{m[2]}</span></> : <span>{l}</span>}</li>; })}
        </ul>
      )}
      <div className="safi-onotes__add">
        <textarea className="safi-textarea" rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="Add a note — e.g. Dry cleaning will be ready on Monday. Client has been informed by phone."
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add(); } }}/>
        <Button kind="primary" size="sm" icon="plus" onClick={add} disabled={!text.trim()}>Add note</Button>
      </div>
      <p className="safi-hint" style={{ margin: '6px 0 0' }}>Enter adds the note · Shift+Enter for a new line. Saved with your name and the time.</p>
    </Card>
  );
}

// ─── Advance modal (advance + optional SMS) ───────────────────────────────
function AdvanceModal({ open, onClose, order, customer, stages, curIdx }) {
  const D = useStore();
  const nextStage = stages[curIdx + 1];
  // Allow skipping ironing if next stage is ironing
  // Only washed orders (coming from Drying) may skip ironing; ironing-only orders always iron.
  const canSkipIroning = stages[curIdx] === 'drying' && nextStage === 'ironing' && stages[curIdx + 2] === 'ready';
  // Default: SKIP ironing. Toggle ON = include ironing
  const [includeIroning, setIncludeIroning] = useStateFD(false);
  const targetStage = (canSkipIroning && !includeIroning) ? 'ready' : nextStage;
  // SMS is mandatory for washing & collected, optional for others
  const SMS_DEF = { washing: true, drying: false, ironing: false, drycleaning: true, ready: true, collected: true };
  const smsStageOn = ({ ...SMS_DEF, ...((D.settings && D.settings.smsStages) || {}) })[targetStage] !== false;
  const smsMandatory = smsStageOn;

  const [sendSms, setSendSms] = useStateFD(true);
  const [body, setBody]       = useStateFD('');
  const [whichKey, setWhich]  = useStateFD(targetStage);
  const [editing, setEditing] = useStateFD(false);

  // Build template list (built-in stages + custom)
  const templates = D.smsTemplates || {};
  const allKeys = Object.keys(templates);
  const customKeys = allKeys.filter(k => !['ready', 'washing', 'ironing', 'drying', 'collected', 'delivery'].includes(k));

  function renderTpl(key) {
    const tpl = templates[key] || '';
    if (!customer) return tpl;
    return window.safiTokens(tpl, order, customer)
      .replace(/\{name\}/g, firstName(customer.name))
      .replace(/\{id\}/g, orderNo(order.id))
      .replace(/\{balance\}/g, `KES ${Math.round(order.total - order.paid).toLocaleString('en-KE')}`)
      .replace(/\{due\}/g, dmy(order.due || ''))
      .replace(/\{rider\}/g, '—');
  }

  useEffectFD(() => {
    if (open) {
      setBody(renderTpl(targetStage));
      setSendSms(true);
      setIncludeIroning(false);
    }
  }, [open]);

  useEffectFD(() => {
    setBody(renderTpl(targetStage));
    if (smsMandatory) setSendSms(true);
  }, [includeIroning, targetStage]);

  function doAdvance(includeSms) {
    if (smsStageOn && includeSms && customer && customer.phone && !body.trim()) { toast('Write the SMS first; this stage always sends one', 'error'); return; }
    if (canSkipIroning && !includeIroning) {
      // Skip ironing: advance from drying directly to ready (advance twice)
      window.SAFI_STORE.setStatus(order.id, 'ready'); // drying → ready, ironing skipped
    } else {
      window.SAFI_STORE.advanceStatus(order.id);
    }
    toast(`Moved to ${targetStage}`);
    if (smsStageOn && includeSms && customer && customer.phone && body.trim()) {
      window.SAFI_STORE.logMessage({
        to: `${customer.prefix || ''} ${customer.phone}`.trim(),
        name: customer.name, body: body.trim(),
        orderId: order.id, stage: targetStage,
        method: 'sms',
      });
    }
    onClose();
  }

  if (!order || !nextStage) return null;

  return (
    <Modal open={open} onClose={onClose} title={`Advance order`} width={560}
      footer={<>
        <Button kind="primary" icon="check" onClick={() => doAdvance(smsStageOn)}>Advance{smsStageOn && customer && customer.phone ? ' & send SMS' : ''}</Button>
      </>}>
      <div className="safi-form">
        <div className="safi-callout">
          <Icon name="arrow" size={14}/>
          <span>Stage: <b>{stages[curIdx]}</b> → <b>{targetStage}</b></span>
        </div>

        {canSkipIroning && (
          <label className="safi-toggle">
            <input type="checkbox" checked={includeIroning} onChange={e => setIncludeIroning(e.target.checked)}/>
            <span/>
            <b>Include ironing for this order</b>
          </label>
        )}

        {!smsStageOn ? (
          <p className="safi-cell-sub">SMS for {t(targetStage, 'en')} is switched off in Settings → Stage SMS.</p>
        ) : customer && customer.phone ? (
          <>
            {smsMandatory ? (
              <div className="safi-callout" style={{ background: 'var(--green-bg)', color: 'var(--green)', borderLeft: '3px solid var(--green)' }}>
                <Icon name="sms" size={14}/>
                <span><b>SMS will be sent</b> — mandatory for {targetStage} stage</span>
              </div>
            ) : (
              <label className="safi-toggle">
                <input type="checkbox" checked={sendSms} onChange={e => setSendSms(e.target.checked)}/>
                <span/>
                <b>Send SMS notification to {customer.name} ({customer.prefix} {customer.phone})</b>
              </label>
            )}

            {(sendSms || smsMandatory) && (
              <label>SMS message
                <textarea className="safi-textarea" value={body} onChange={e => setBody(e.target.value)} style={{ minHeight: 100 }}/>
                <p className="safi-hint">Edit freely before sending. Logged to Messages screen.</p>
              </label>
            )}
          </>
        ) : (
          <p className="safi-cell-sub">No phone number on file for {customer?.name || 'this customer'}. {smsMandatory ? '⚠ SMS is mandatory for this stage — please add a phone number first.' : 'Add one in Customers to enable SMS.'}</p>
        )}
      </div>
    </Modal>
  );
}

// ─── Management PIN re-entry for edits and deletes ────────────────────────
function MgmtPinField({ value, onChange }) {
  if (!window.__safiOwnerPin) return null;
  return (
    <label className="safi-mgmt-pin">
      <span><Icon name="lock" size={13}/> Management PIN</span>
      <input className="safi-input safi-mono" type="password" inputMode="numeric" maxLength={6} autoComplete="off"
        value={value} onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••"/>
    </label>
  );
}

// ─── Rewash: what is being rewashed and why (required) ─────────────────────
function RewashModal({ open, onClose, order, isManagement, onDone }) {
  const [note, setNote] = useStateFD('');
  const [pin, setPin] = useStateFD('');
  useEffectFD(() => { if (open) { setNote(''); setPin(''); } }, [open]);
  function submit() {
    const n = note.trim();
    if (n.length < 8) { toast('Say what is being rewashed and why', 'error'); return; }
    if (isManagement) {
      if (window.__safiOwnerPin && pin !== window.__safiOwnerPin) { toast('Wrong Management PIN', 'error'); return; }
      const r = window.SAFI_STORE.createRewash(order.id, null, n);
      onClose(); onDone && onDone(r); return;
    }
    window.SAFI_STORE.requestApproval({ action: 'rewash_order', target: order.id, reason: n, payload: { note: n } });
    toast('Sent to Management for approval'); onClose();
  }
  return (
    <Modal open={open} onClose={onClose} title={`Rewash ${orderNo(order.id)} free of charge`} width={500}
      footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Button kind="primary" icon="check" onClick={submit}>{isManagement ? 'Create rewash' : 'Request approval'}</Button></>}>
      <div className="safi-form">
        <label>What is being rewashed, and why? <span style={{ color: 'var(--red)' }}>required</span>
          <textarea className="safi-textarea" rows="3" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Two white T-shirts had visible stains on the collars. / Whole lot smelt damp."/>
        </label>
        {isManagement ? <MgmtPinField value={pin} onChange={setPin}/> : <div className="safi-callout"><Icon name="lock" size={14}/><span>Management confirms this in Approvals.</span></div>}
      </div>
    </Modal>
  );
}

// ─── Approval request modal ───────────────────────────────────────────────
function ApprovalRequestModal({ open, onClose, action, target, title, description, confirmLabel, isManagement, danger, onDirectApprove }) {
  const [reason, setReason] = useStateFD('');
  const [pin, setPin] = useStateFD('');

  useEffectFD(() => { if (open) setReason(''); }, [open]);

  function submit() {
    if (isManagement) {
      if (window.__safiOwnerPin && pin !== window.__safiOwnerPin) { toast('Wrong Management PIN', 'error'); return; }
      onDirectApprove();
      setPin('');
      onClose();
      return;
    }
    if (!reason.trim()) { toast('Reason required', 'error'); return; }
    window.SAFI_STORE.requestApproval({ action, target, reason: reason.trim() });
    toast('Sent to Management for approval');
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={title} width={460}
      footer={<>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind={danger ? 'primary' : 'primary'} icon="check" onClick={submit}>{confirmLabel}</Button>
      </>}>
      <p className="safi-cell-sub" style={{ marginTop: 0 }}>{description}</p>
      {isManagement && <MgmtPinField value={pin} onChange={setPin}/>}
      {!isManagement && (
        <div className="safi-form">
          <div className="safi-callout">
            <Icon name="lock" size={14}/>
            <span>Only Management can confirm this. Your request will appear in their Approvals queue.</span>
          </div>
          <label>Reason / context<textarea className="safi-textarea" value={reason} onChange={e => setReason(e.target.value)} placeholder="Why is this needed? Customer complaint, mistake, duplicate…"/></label>
        </div>
      )}
    </Modal>
  );
}

// ─── Edit Order modal (with approval if not management) ──────────────────
function EditOrderModal({ open, onClose, order, isManagement }) {
  const D = useStore();
  const [pin, setPin] = useStateFD('');
  const [custId, setCustId] = useStateFD('');
  const [items, setItems]   = useStateFD([]);
  const [notes, setNotes]   = useStateFD('');
  const [reason, setReason] = useStateFD('');

  useEffectFD(() => {
    if (open && order) {
      setItems(order.items.map(it => ({ ...it })));
      setNotes(order.notes || '');
      setReason('');
      setCustId(order.customer || '');
    }
  }, [open, order]);

  if (!order) return null;
  const cust = D.customers.find(c => c.id === order.customer);
  const group = cust?.group || 'normal';
  window.SAFI_PRICING.setClient(cust ? cust.id : '');

  // Recompute total from items
  const newTotal = items.reduce((s, it) => s + (it.price || 0), 0);

  function changeQty(idx, qty) {
    const next = [...items];
    next[idx].qty = qty;
    const svc = D.services.find(s => s.id === next[idx].svc);
    if (svc && !next[idx].free) {
      next[idx].price = window.SAFI_PRICING.line(svc, qty, group, next[idx].customPrice);
    }
    setItems(next);
  }
  function removeItem(idx) { setItems(items.filter((_, i) => i !== idx)); }
  function addItem() {
    const svc = D.services[0];
    setItems([...items, { svc: svc.id, qty: 1, price: window.SAFI_PRICING.line(svc, 1, group), free: false }]);
  }

  function submit() {
    const payload = { items, total: newTotal, notes, customer: custId };
    if (isManagement) {
      if (window.__safiOwnerPin && pin !== window.__safiOwnerPin) { toast('Wrong Management PIN', 'error'); return; }
      setPin('');
      window.SAFI_STORE.updateOrder(order.id, payload);
      toast('Order updated', 'success');
      onClose();
    } else {
      if (!reason.trim()) { toast('Reason required', 'error'); return; }
      window.SAFI_STORE.requestApproval({
        action: 'edit_order', target: order.id, reason: reason.trim(), payload,
      });
      toast('Edit sent to Management for approval');
      onClose();
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Edit order ${orderNo(order.id)}`} width={680}
      footer={<>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="primary" icon="check" onClick={submit}>{isManagement ? 'Save changes' : 'Request approval'}</Button>
      </>}>
      <div className="safi-form">
        {isManagement && order.status === 'collected' && <div className="safi-callout"><Icon name="alert" size={14}/><span>This order has already been collected. Edit only to correct a mistake.</span></div>}
        <label>Customer
          <select className="safi-input" value={custId} onChange={e => setCustId(e.target.value)}>
            <option value="">— No customer —</option>
            {[...D.customers].sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
          </select>
        </label>
        {isManagement && <MgmtPinField value={pin} onChange={setPin}/>}
        {!isManagement && (
          <div className="safi-callout">
            <Icon name="lock" size={14}/>
            <span>Only Management can confirm an order edit. Your changes will appear in the Approvals queue.</span>
          </div>
        )}

        <h4 className="safi-section-h">Items</h4>
        <div className="safi-items" style={{ marginTop: 0 }}>
          <div className="safi-items__hd">
            <span>Service</span><span>Qty</span><span>Unit price</span><span>Line total</span><span></span>
          </div>
          {items.map((it, i) => {
            const svc = D.services.find(s => s.id === it.svc);
            const unit = it.customPrice ?? window.SAFI_PRICING.unitPrice(svc, group);
            const subs = (svc?.subtypes || []).map(x => typeof x === 'string' ? { name: x } : x);
            return (
              <div key={i} className="safi-items__row">
                <div className="safi-items__svc">
                <select value={it.svc} onChange={e => {
                  const next = [...items];
                  const newSvc = D.services.find(s => s.id === e.target.value);
                  const first = (newSvc?.subtypes || []).map(x => typeof x === 'string' ? { name: x } : x)[0];
                  next[i] = { ...next[i], svc: e.target.value, subtype: first ? first.name : '', customPrice: first ? window.SAFI_PRICING.subPrice(newSvc, first, group).price : undefined };
                  next[i].price = it.free ? 0 : window.SAFI_PRICING.line(newSvc, it.qty, group, next[i].customPrice);
                  setItems(next);
                }}>
                  {D.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {subs.length > 0 && (
                  <select className="safi-items__subtype" value={it.subtype || ''} onChange={e => {
                    const next = [...items];
                    const sub = subs.find(x => x.name === e.target.value);
                    next[i] = { ...next[i], subtype: e.target.value, customPrice: sub ? window.SAFI_PRICING.subPrice(svc, sub, group).price : undefined };
                    next[i].price = it.free ? 0 : window.SAFI_PRICING.line(svc, it.qty, group, next[i].customPrice);
                    setItems(next);
                  }}>
                    {!it.subtype && <option value="">— choose type —</option>}
                    {subs.map(x => <option key={x.name} value={x.name}>{x.name}{x.price != null ? ` · KES ${x.price}` : ''}</option>)}
                  </select>
                )}
                </div>
                <div className="safi-qty">
                  <button onClick={() => changeQty(i, qtyStep(it.unit ? { unit: it.unit } : svc, it.qty, -1))}>−</button>
                  <input type="number" step={(it.unit || svc?.unit) === 'kg' ? '0.1' : '1'} min="0" value={it.qty} onChange={e => changeQty(i, qtyClean(it.unit ? { unit: it.unit } : svc, e.target.value))}/>
                  <span className="safi-qty__unit">{it.unit || svc?.unit}</span>
                  <button onClick={() => changeQty(i, qtyStep(it.unit ? { unit: it.unit } : svc, it.qty, 1))}>+</button>
                </div>
                <span className="safi-mono">{it.free ? 'FREE' : `KES ${unit}`}</span>
                <span className="safi-mono safi-cell-strong">{it.free ? '—' : `KES ${(it.price || 0).toLocaleString()}`}</span>
                <button className="safi-items__del" onClick={() => removeItem(i)}>×</button>
              </div>
            );
          })}
        </div>
        <button className="safi-rowlink" onClick={addItem}>+ Add line</button>

        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px', background: 'var(--paper)', borderRadius: '10px', fontWeight: 700 }}>
          <span>New total</span>
          <span className="safi-mono">KES {newTotal.toLocaleString()}</span>
        </div>

        <label>Notes
          <textarea className="safi-textarea" value={notes} onChange={e => setNotes(e.target.value)}/>
        </label>

        {!isManagement && (
          <label>Reason for edit (required)
            <textarea className="safi-textarea" value={reason} onChange={e => setReason(e.target.value)} placeholder="Customer added items, wrong quantity, etc."/>
          </label>
        )}
      </div>
    </Modal>
  );
}

// One print per receipt. A second needs Management approval (Approvals queue); never more than two.
function ReceiptPrintButton({ D, o, lang }) {
  if (o.rewashOf) return <Button kind="ghost" icon="print" disabled title="Rewash orders are free and have no receipt">{t('print', lang)}</Button>;
  const used = window.SAFI_STORE.printCount('receipt', o.id);
  const allowed = window.SAFI_STORE.printsAllowed('receipt', o.id);
  const can = used < allowed;
  return <Button kind={can ? 'secondary' : 'ghost'} icon="print" disabled={!can}
    onClick={() => { if (can) window.printDoc('receipt', o.id); }}>{t('print', lang)}</Button>;
}

// Management only: allow one more print of this order's receipt or delivery note.
function PrintPermissions({ o }) {
  useStore();
  const [nx, setNx] = useStateFD({ receipt: 1, delivery: 1, jobcard: 1 });
  const row = (kind, label) => {
    const used = window.SAFI_STORE.printCount(kind, o.id);
    const allowed = window.SAFI_STORE.printsAllowed(kind, o.id);
    const n = nx[kind];
    return (
      <div className="safi-printperm__row">
        <span>{label}</span>
        <span className="safi-cell-sub">printed {used} · allowed {allowed}{used < allowed ? ` · ${allowed - used} left` : ' · max reached'}</span>
        <span className="safi-printperm__add">
          Allow
          <input type="number" min="1" max="20" className="safi-input safi-mono" value={n} onChange={e => setNx({ ...nx, [kind]: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })}/>
          more
          <Button kind="ghost" size="sm" onClick={() => { window.SAFI_STORE.grantPrint(kind, o.id, n); toast(`${n} more ${label.toLowerCase()} print${n === 1 ? '' : 's'} allowed`); }}>Allow</Button>
        </span>
      </div>
    );
  };
  return <Card title="Print permissions"><div className="safi-printperm">{row('receipt', 'Receipt')}{row('delivery', 'Delivery note')}{row('jobcard', 'Job card')}</div></Card>;
}

// ─── Receipt (printable) ──────────────────────────────────────────────────
function Receipt({ orderId, setView, lang, money, shop }) {
  const D = useStore();
  const o = D.orders.find(x => x.id === orderId) || D.orders[0];
  if (!o) return <div style={{ padding: 40 }}>No order.</div>;
  const c = D.customers.find(x => x.id === o.customer);

  return (
    <>
      <Topbar
        title="Receipt"
        subtitle="80mm thermal-printer optimized. Print this, then print the job card & delivery note."
        right={<>
          <Button kind="ghost" onClick={() => setView('order-detail')}><Icon name="arrow-l" size={14}/> Back</Button>
          <ReceiptPrintButton D={D} o={o} lang={lang}/>
          <Button kind="primary" icon="card" onClick={() => setView('job-card')}>Job card →</Button>
        </>}
      />

      <div className="safi-receipt-wrap">
        <div className="safi-receipt" id="safi-print-area">
          <div className="safi-receipt__hd">
            <div className="safi-receipt__logo">
              {window.VAZI_LOGO_PRINT && <img className="safi-receipt__logo-print" src={window.VAZI_LOGO_PRINT} alt=""/>}
              <img className="safi-receipt__letterhead" src={window.VAZI_LOGO_LETTERHEAD || window.VAZI_LOGO_LOCKUP} alt="Vazi Safi Laundry & Executive Dry Cleaners — We do laundry. You do life."/>
            </div>
            <div className="safi-receipt__addr">{shop?.address || ''}</div>
            <div className="safi-receipt__addr">{shop?.kra || ''}</div>
          </div>

          <div className="safi-receipt__rule"/>

          <div className="safi-receipt__meta">
            <div><span>Receipt #</span><b className="safi-mono">{orderNo(o.id)}</b></div>
            <div><span>Date</span><b>{(() => { const v = String(o.in || ''); return v.length >= 16 ? `${v.slice(8, 10)}-${v.slice(5, 7)}-${v.slice(2, 4)} ${v.slice(11, 16)}` : v; })()}</b></div>
            {o.queueNo && <div><span>Client #</span><b className="safi-mono">{String(o.queueNo).padStart(2, '0')}</b></div>}
            {o.tag && <div><span>Tag #</span><b className="safi-mono">{o.tag}</b></div>}
            <div><span>Attendant</span><b>{(D.staff.find(s => s.id === (o.cashier || ((D.settings || {}).currentStaffId) || D.currentStaffId)) || window.SAFI_STORE.getCurrentStaff())?.name || '—'}</b></div>
          </div>

          <div className="safi-receipt__rule"/>

          <div className="safi-receipt__cust">
            <span className="safi-receipt__cname">{firstName(c?.name || 'Walk-in customer')}</span><br/>
            {c?.phone || ''}<br/>
            {c && <span className="safi-receipt__tag">{c.group} tier</span>}
          </div>

          <div className="safi-receipt__rule safi-receipt__rule--dash"/>

          <table className="safi-receipt__items">
            <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
            <tbody>
              {(() => {
                // Group items by service id, preserving insertion order
                const groups = [];
                const seen = new Map();
                for (const it of o.items) {
                  if (!seen.has(it.svc)) { const idx = groups.length; seen.set(it.svc, idx); groups.push({ svc: it.svc, lines: [] }); }
                  groups[seen.get(it.svc)].lines.push(it);
                }
                return groups.flatMap((g, gi) => {
                  const s = D.services.find(x => x.id === g.svc);
                  const groupSubtotal = g.lines.reduce((sum, l) => sum + (l.price || 0), 0);
                  // If only one line and no subtype, render flat (no header / subtotal)
                  if (g.lines.length === 1 && !g.lines[0].subtype) {
                    const l = g.lines[0];
                    return [
                      <tr key={`g${gi}`}>
                        <td><b>{s?.name}</b>{l.free && ' (free)'}</td>
                        <td>{l.qty} {(l.unit || s?.unit) === 'piece' ? 'pc' : (l.unit || s?.unit)}</td>
                        <td className="safi-mono">{(v => Math.round(v || 0).toLocaleString('en-KE'))(l.qty ? l.price / l.qty : 0)}</td>
                        <td className="safi-mono">{money(l.price)}</td>
                      </tr>
                    ];
                  }
                  return [
                    <tr key={`gh${gi}`} className="safi-receipt__items-group">
                      <td colSpan="4"><b>{s?.name}</b></td>
                    </tr>,
                    ...g.lines.map((l, li) => (
                      <tr key={`g${gi}l${li}`} className="safi-receipt__items-sub">
                        <td>{l.subtype || s?.name}{l.free && ' (free)'}</td>
                        <td>{l.qty} {(l.unit || s?.unit) === 'piece' ? 'pc' : (l.unit || s?.unit)}</td>
                        <td className="safi-mono">{(v => Math.round(v || 0).toLocaleString('en-KE'))(l.qty ? l.price / l.qty : 0)}</td>
                        <td className="safi-mono">{money(l.price)}</td>
                      </tr>
                    )),
                    g.lines.length > 1 && (
                      <tr key={`gs${gi}`} className="safi-receipt__items-subtotal">
                        <td colSpan="3" style={{ textAlign: 'right' }}>Subtotal</td>
                        <td className="safi-mono"><b>{money(groupSubtotal)}</b></td>
                      </tr>
                    ),
                  ].filter(Boolean);
                });
              })()}
            </tbody>
          </table>

          <div className="safi-receipt__rule safi-receipt__rule--dash"/>

          <dl className="safi-receipt__totals">
            <div><dt>Subtotal</dt><dd className="safi-mono">{money(o.total + (o.discount || 0))}</dd></div>
            {(() => {
              const pts = Number(o.pointsRedeemed) || 0;
              const ptsKes = pts ? Math.round(pts * window.SAFI_POINTS.cfg().value) : 0;
              // First-order welcome offer (Karibu15, USIU Pageant…): its own line on the receipt.
              const wa = (window.SAFI_STORE.get().auditLog || []).find(a => a.action === 'offer.welcome' && a.target === o.id);
              const wm = (wa && wa.meta) || {};
              const wKes = wa ? Math.min(Math.max(0, (o.discount || 0) - ptsKes), Math.round(Number(wm.kes) || 0)) : 0;
              const wName = wa ? (window.SAFI_OFFER && window.SAFI_OFFER.nameOf ? window.SAFI_OFFER.nameOf(wm.campaign) : wm.campaign) : '';
              const wLaundry = wa && /laundry/i.test(wa.detail || '');
              const other = Math.max(0, (o.discount || 0) - ptsKes - wKes);
              return <>
                {wKes > 0 && <div className="safi-receipt__welcome"><dt>{wName} {wm.pct || 15}% off{wLaundry ? ' (laundry)' : ''} · first order</dt><dd className="safi-mono">— {money(wKes)}</dd></div>}
                {(other > 0 || (!pts && !wKes)) && <div><dt>Discount</dt><dd className="safi-mono">— {money(other)}</dd></div>}
                {pts > 0 && <div><dt>Points used ({pts} pts)</dt><dd className="safi-mono">— {money(ptsKes)}</dd></div>}
              </>;
            })()}
            <div className="safi-receipt__grand"><dt>TOTAL</dt><dd className="safi-mono">{money(o.total)}</dd></div>
            <div><dt>Paid ({(o.method || '—').toUpperCase()})</dt><dd className="safi-mono">{money(o.paid)}</dd></div>
            {o.txn && <div><dt>Txn code</dt><dd className="safi-mono">{o.txn}</dd></div>}
            <div><dt>Balance</dt><dd className="safi-mono">{money(o.total - o.paid)}</dd></div>
          </dl>
          {window.SAFI_TRACK.on() && o.track && (
            <div className="safi-receipt__pay-line safi-receipt__pay-line--sub" style={{ textAlign: 'center', marginTop: 4 }}>
              Track your order: <span className="safi-mono">{window.SAFI_TRACK.link(o).replace(/^https?:\/\//, '')}</span>
            </div>
          )}

          <div className="safi-receipt__rule"/>

          {(shop?.mpesaTill || shop?.bank) && (
            <div className="safi-receipt__pay">
              <div className="safi-receipt__pay-title">HOW TO PAY THE BALANCE</div>
              {shop?.mpesaTill && <div className="safi-receipt__pay-line">M-Pesa Paybill: {String(shop.mpesaTill).replace(/^.*?paybill\s*:?\s*/i, '')}</div>}
              {shop?.mpesaTill && shop?.bank && <div className="safi-receipt__pay-line safi-receipt__pay-line--sub">OR</div>}
              {shop?.bank && <div className="safi-receipt__pay-line">Send Money: {String(shop.bank).replace(/^.*?send money\s*:?\s*/i, '')}</div>}
            </div>
          )}

          {o.total - o.paid > 0 && (
            <div className="safi-receipt__balance">
              <div className="safi-receipt__balance-lbl">BALANCE DUE ON COLLECTION</div>
              <div className="safi-receipt__balance-amt safi-mono">KES {Math.round(o.total - o.paid).toLocaleString('en-KE')}</div>
            </div>
          )}

          <p className="safi-receipt__terms">
            {/* v2.7.7: words between **double stars** in Settings print in bold (e.g. **T&Cs apply.**) */}
            {String(shop?.terms || 'Any concerns about your order must be raised within 7 days of collection/delivery. Claims made after 7 days will not be accepted. Items uncollected after 30 days are donated. Keep this receipt - required for collection. **T&Cs apply.**')
              .split(/(\*\*[^*]+\*\*)/g).map((part, i) => /^\*\*[^*]+\*\*$/.test(part) ? <b key={i}>{part.slice(2, -2)}</b> : part)}
          </p>

          {(D.settings?.ownerPhone || D.settings?.payTo) && (
            <div className="safi-receipt__notice">
              {D.settings?.payTo && <div><b>Pay only to {D.settings.payTo}</b>{D.settings.payToName ? ` — ${D.settings.payToName}` : ''}. Never to a personal number.</div>}
              {D.settings?.ownerPhone && <div>No SMS from us within 10 minutes? Call {D.settings.ownerPhone}.</div>}
            </div>
          )}

          <div className="safi-receipt__foot">
            <b>{shop?.footerMsg || 'ASANTE — KARIBU TENA'}</b><br/>
            {shop?.web || 'vazisafi.co.ke'}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Customers ────────────────────────────────────────────────────────────
// Tier badge that doubles as a picker — e.g. a student who graduates becomes normal.
function TierCell({ customer, lang }) {
  const [open, setOpen] = useStateFD(false);
  const [pos, setPos] = useStateFD(null);
  const btnRef = useRefFD(null);
  const TIERS = ['normal', 'student', 'corporate'];
  // The table scrolls inside overflow:hidden ancestors, so the menu is fixed-
  // positioned off the button's rect and flips up when it would run off-screen.
  function toggle() {
    if (open) { setOpen(false); return; }
    const r = btnRef.current.getBoundingClientRect();
    const H = 120;
    const up = r.bottom + H > window.innerHeight;
    setPos({ left: Math.min(r.left, window.innerWidth - 160), top: up ? r.top - H - 6 : r.bottom + 6 });
    setOpen(true);
  }
  return (
    <div className="safi-tiercell">
      <button ref={btnRef} className="safi-tiercell__btn" title="Change tier" onClick={toggle}>
        <GroupBadge group={customer.group}/>
        <Icon name="chevron-down" size={12}/>
      </button>
      {open && (
        <>
          <div className="safi-tiercell__scrim" onClick={() => setOpen(false)} onWheel={() => setOpen(false)}/>
          <div className="safi-tiercell__menu" style={{ left: pos.left, top: pos.top }}>
            {TIERS.map(g => (
              <button key={g} className={`safi-tiercell__opt ${g === customer.group ? 'is-active' : ''}`}
                onClick={() => {
                  setOpen(false);
                  if (g === customer.group) return;
                  window.SAFI_STORE.updateCustomer(customer.id, { group: g });
                  toast(`${customer.name} moved to ${t(g, lang)}`, 'success');
                }}>
                <GroupBadge group={g}/>
                {g === customer.group && <Icon name="check" size={13}/>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function CustomersScreen({ lang, money, setView, role }) {
  const D = useStore();
  const [q, setQ] = useStateFD('');
  const [group, setGroup] = useStateFD('all');
  const [qrCamp, setQrCamp] = useStateFD(''); // one QR campaign picked from the QR sign-ups cards
  const [ncTier, setNcTier] = useStateFD(''); // v2.7.2: tier picked on the cards; filters "New clients"
  const [sort, setSort] = useStateFD(() => localStorage.getItem('safi_cust_sort') || 'name');
  const [showAdd, setShowAdd] = useStateFD(false);
  const [sel, setSel] = useStateFD([]);
  const [editC, setEditC] = useStateFD(null);
  const [ratesFor, setRatesFor] = useStateFD(null); // v2.7.5: agreed rates for a corporate client
  const fileRef = useRefFD(null);
  const owner = role === 'owner';
  // Opened from an order's Customer card: jump straight to that customer's edit form.
  useEffectFD(() => {
    const id = window.__safiOpenCustomer; if (!id) return;
    window.__safiOpenCustomer = null;
    const c = D.customers.find(x => x.id === id); if (!c) return;
    setQ(c.name || '');
    setEditC({ ...c, name: c.name || '', phone: c.phone || '', prefix: c.prefix || '+254', location: c.location || '', group: c.group || 'normal' });
  }, []);

  function saveEdit() {
    const e = editC;
    const name = e.name.trim(), phone = String(e.phone || '').replace(/\D/g, '').replace(/^0+/, '');
    if (!name) { toast('Name is required', 'error'); return; }
    if (phone.length < 9) { toast('Phone number looks too short', 'error'); return; }
    const clash = window.SAFI_STORE.findByPhone(e.prefix || '+254', phone, e.id);
    if (clash) { toast(`That number already belongs to ${clash.name}`, 'error'); return; }
    const before = D.customers.find(c => c.id === e.id) || {};
    const patch = { name, phone, prefix: e.prefix || '+254', location: e.location.trim(), group: e.group };
    const changed = Object.keys(patch).filter(k => String(before[k] ?? '') !== String(patch[k] ?? ''));
    if (!changed.length) { setEditC(null); return; }
    window.SAFI_STORE.updateCustomer(e.id, patch);
    window.SAFI_STORE.audit && window.SAFI_STORE.audit('customer.edit', e.id,
      changed.map(k => `${k}: ${before[k] ?? '—'} → ${patch[k] || '—'}`).join('; '));
    setEditC(null);
    toast('Customer updated', 'success');
  }

  function del(ids, label) {
    window.safiPinConfirm({
      title: `Delete ${label}?`,
      body: 'They are removed from this laptop and, when sync is on, from the cloud and the other laptops. Their past orders and payments stay in the books. This cannot be undone.',
      confirmLabel: 'Delete',
      onConfirm: () => { const n = window.SAFI_STORE.removeCustomers(ids); setSel([]); toast(`Deleted ${n} customer${n === 1 ? '' : 's'}`, 'success'); },
    });
  }

  // Joining time: recorded when the customer is added (joinedAt), or the time the record first
  // reached the cloud (joinedCloud) for customers added on another laptop. Shown only when it is
  // on the joining day itself (older imported customers have a date only).
  const joinedAtOf = c => { const t = c.joinedAt || c.joinedCloud || ''; return String(t).slice(0, 10) === String(c.joined || '') ? String(t).slice(0, 16) : ''; };
  const joinedTs = c => { const t = Date.parse(String(joinedAtOf(c) || c.joined).replace(' ', 'T')); return isNaN(t) ? 0 : t; };
  const ordersOf = c => Number(c.orders) || 0;
  const spendOf = c => Number(c.spend) || 0;
  // Loyalty column: points balance when points are on, the old visit count otherwise.
  const ptsOn = window.SAFI_POINTS.cfg().on;
  const ptsCache = new Map();
  const ptsOf = c => { if (!ptsCache.has(c.id)) ptsCache.set(c.id, window.SAFI_POINTS.eligible(c) ? window.SAFI_POINTS.balance(c.id) : -1); return ptsCache.get(c.id); };
  const loyOf = c => ptsOn ? ptsOf(c) : (c.loyalty || 0);
  const rows = D.customers.filter(c => {
    if (group === 'qr' ? (!c.source || (qrCamp && c.source !== qrCamp)) : (group !== 'all' && c.group !== group)) return false;
    if (q && !(c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q))) return false;
    return true;
  }).sort((a, b) =>
    sort === 'name-desc' ? b.name.localeCompare(a.name, undefined, { sensitivity: 'base' })
    : sort === 'joined-new' ? joinedTs(b) - joinedTs(a)
    : sort === 'joined-old' ? joinedTs(a) - joinedTs(b)
    : sort === 'orders-high' ? ordersOf(b) - ordersOf(a)
    : sort === 'orders-low' ? ordersOf(a) - ordersOf(b)
    : sort === 'spend-high' ? spendOf(b) - spendOf(a)
    : sort === 'spend-low' ? spendOf(a) - spendOf(b)
    : sort === 'loyalty-high' ? loyOf(b) - loyOf(a)
    : sort === 'loyalty-low' ? loyOf(a) - loyOf(b)
    : a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  function handleImport(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result;
      const rows = parseCSV(text);
      if (!rows.length) { toast('No rows parsed', 'error'); return; }
      const added = window.SAFI_STORE.importCustomers(rows);
      const skipped = window.SAFI_STORE.lastImportSkipped || 0;
      toast(`Imported ${added} customers${skipped ? ` · ${skipped} skipped (number already on file)` : ''}`, 'success');
    };
    reader.readAsText(file);
  }

  return (
    <>
      <Topbar
        title={t('nav_customers', lang)}
        subtitle={`${D.customers.length} customers · imported records saved locally`}
        right={<>
          <input ref={fileRef} type="file" accept=".csv,.txt" style={{ display: 'none' }} onChange={e => { if (e.target.files[0]) handleImport(e.target.files[0]); e.target.value = ''; }}/>
          {role === 'owner' && <Button kind="ghost" icon="box" onClick={() => fileRef.current?.click()}>Import CSV</Button>}
          {role === 'owner' && <Button kind="ghost" icon="print" onClick={() => exportCustomersCSV(D.customers)}>Export CSV</Button>}
          {owner && sel.length > 0 && <Button kind="danger" onClick={() => del(sel, `${sel.length} selected customer${sel.length === 1 ? '' : 's'}`)}>Delete selected ({sel.length})</Button>}
          
          <Button kind="ghost" icon="pickup" onClick={() => window.safiScheduleDispatch({ type: 'pickup' })}>Schedule pickup</Button>
          <Button kind="primary" icon="plus" onClick={() => setShowAdd(true)}>{t('add_customer', lang)}</Button>
        </>}
      />

      <div className="safi-grid safi-grid--4">
        <StatCard label="Total customers" value={D.customers.length} icon="users"/>
        {[['student', 'Students'], ['normal', 'Normal'], ['corporate', 'Corporate accounts']].map(([k, l]) => (
          <button key={k} type="button" className={`safi-stat-btn${ncTier === k ? ' is-on' : ''}`} onClick={() => setNcTier(ncTier === k ? '' : k)}
            title={ncTier === k ? 'Tap again for all new clients' : `Show new ${l.toLowerCase()} below`}>
            <StatCard label={l} value={D.customers.filter(c => c.group === k).length}/>
          </button>
        ))}
      </div>

      {(() => {
        // v2.7.2: new clients by the day they joined; the tier cards above filter it.
        const today = SAFI_TIME.day(); const now = new Date();
        const ymd = (d) => SAFI_TIME.day(d);
        const wk = new Date(now); wk.setDate(now.getDate() - ((now.getDay() + 6) % 7)); // Monday
        const mon = (off) => { const d = new Date(now.getFullYear(), now.getMonth() + off, 1); return { key: ymd(d).slice(0, 7), label: d.toLocaleDateString('en-GB', { month: 'long' }) }; };
        const qStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
        const qn = Math.floor(now.getMonth() / 3) + 1;
        const j = (c) => String(c.joined || '').slice(0, 10);
        const pool = D.customers.filter(c => !ncTier || c.group === ncTier);
        const cnt = (f) => pool.filter(c => { const d = j(c); return d && f(d); }).length;
        const m0 = mon(0), m1 = mon(-1);
        const tiles = [
          ['Today', cnt(d => d === today), 'hot'],
          ['This week', cnt(d => d >= ymd(wk) && d <= today), ''],
          [m0.label, cnt(d => d.slice(0, 7) === m0.key), ''],
          [m1.label, cnt(d => d.slice(0, 7) === m1.key), ''],
          [`Q${qn} ${now.getFullYear()}`, cnt(d => d >= ymd(qStart) && d <= today), ''],
          [`Year ${now.getFullYear()}`, cnt(d => d.slice(0, 4) === String(now.getFullYear())), ''],
        ];
        const tierName = { student: 'Students', normal: 'Normal', corporate: 'Corporate' }[ncTier];
        return (
          <div className="safi-newcli">
            <div className="safi-newcli__hd">
              <div className="safi-newcli__ico"><Icon name="users" size={20}/></div>
              <div>
                <div className="safi-newcli__ttl">New clients{tierName ? <span className="safi-newcli__pill">{tierName}<button type="button" onClick={() => setNcTier('')} aria-label="Show all">×</button></span> : null}</div>
                <div className="safi-newcli__sub">{tierName ? `${tierName} only · tap the card again for everyone` : 'By the day they joined · tap Students, Normal or Corporate to filter'}</div>
              </div>
            </div>
            <div className="safi-newcli__tiles">
              {tiles.map(([l, n, tone]) => <div key={l} className={`safi-newcli__t${tone ? ' is-' + tone : ''}${n === 0 ? ' is-zero' : ''}`}><span>{l}</span><b>{n}</b></div>)}
            </div>
          </div>
        );
      })()}

      {group === 'qr' && window.CampaignStats && <window.CampaignStats sel={qrCamp} onSel={setQrCamp}/>}

      <Card pad={false}>
        <div className="safi-toolbar">
          <div className="safi-cust-pick__search safi-cust-pick__search--inline">
            <Icon name="search" size={16}/>
            <input placeholder="Search name or phone…" value={q} onChange={e => setQ(e.target.value)}/>
          </div>
          <div className="safi-toolbar__filters">
            {['all', 'student', 'normal', 'corporate'].map(g => (
              <button key={g} className={`safi-chip ${group === g ? 'is-active' : ''}`} onClick={() => setGroup(g)}>{g === 'all' ? 'All' : t(g, lang)}</button>
            ))}
            {owner && <DuplicateCustomers money={money}/>}
            {D.customers.some(c => c.source) && (
              <button className={`safi-chip ${group === 'qr' ? 'is-active' : ''}`} onClick={() => { setGroup('qr'); setQrCamp(''); }}>QR sign-ups{group === 'qr' && qrCamp ? ` · ${window.SAFI_OFFER.nameOf(qrCamp)}` : ''}</button>
            )}
          </div>
          <label className="safi-sort">Sort
            <select className="safi-input" value={sort} onChange={e => { setSort(e.target.value); localStorage.setItem('safi_cust_sort', e.target.value); }}>
              <option value="name">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
              <option value="joined-new">Newest joined</option>
              <option value="joined-old">Oldest joined</option>
              <optgroup label="Orders">
                <option value="orders-high">Most orders</option>
                <option value="orders-low">Fewest orders</option>
              </optgroup>
              <optgroup label="Lifetime spend">
                <option value="spend-high">Highest spend</option>
                <option value="spend-low">Lowest spend</option>
              </optgroup>
              <optgroup label={ptsOn ? 'Points' : 'Loyalty'}>
                <option value="loyalty-high">{ptsOn ? 'Most points' : 'Most loyal'}</option>
                <option value="loyalty-low">{ptsOn ? 'Fewest points' : 'Least loyal'}</option>
              </optgroup>
            </select>
          </label>
        </div>
        <Table
          cols={[
            ...(owner ? [{ style: { width: 36 }, label: <input type="checkbox" aria-label="Select all shown"
                checked={rows.length > 0 && rows.every(r => sel.includes(r.id))}
                onChange={e => setSel(e.target.checked ? [...new Set([...sel, ...rows.map(r => r.id)])] : sel.filter(id => !rows.some(r => r.id === id)))}/>,
              render: r => <input type="checkbox" aria-label={`Select ${r.name}`} checked={sel.includes(r.id)}
                onChange={e => setSel(e.target.checked ? [...sel, r.id] : sel.filter(x => x !== r.id))}/> }] : []),
            { label: 'Name', render: r => (
              <div className="safi-cell-cust">
                <span className="safi-cust-pick__avatar">{r.name.split(' ').map(s => s[0]).slice(0, 2).join('')}</span>
                <div><div className="safi-cell-strong">{r.name}{r.source && (window.SAFI_OFFER.of(r) || {}).state === 'ok' ? <span className="safi-src-pill" title="Signed up by QR code">{window.SAFI_OFFER.nameOf(r.source)}</span> : null}</div><div className="safi-cell-sub">{r.phone}</div></div>
              </div>
            )},
            { label: 'Tier', render: r => <span className="safi-tiercell"><TierCell customer={r} lang={lang}/>{window.SAFI_PRICING.clientRates(r.id) && <span className="safi-agreed" title="This client pays agreed rates">Agreed rates</span>}</span> },
            { label: 'Joined', render: r => { const at = joinedAtOf(r); return <span className="safi-cell-sub">{r.joined}{at ? <span className="safi-mono"> · {at.slice(11, 16)}</span> : null}</span>; } },
            { label: 'Orders', render: r => <b>{r.orders}</b> },
            { label: 'Lifetime spend', render: r => <span className="safi-mono safi-cell-strong">{money(r.spend)}</span> },
            { label: ptsOn ? 'Points' : 'Loyalty', render: r => ptsOn ? (
              ptsOf(r) < 0 ? <span className="safi-cell-sub">—</span> : <span className="safi-mono">{ptsOf(r)} pts</span>
            ) : (
              <div className="safi-loy">
                <div className="safi-loy__bar"><div style={{ width: `${r.loyalty * 10}%` }}/></div>
                <span>{r.loyalty}/10</span>
              </div>
            )},
            { label: 'Residence', render: r => r.location ? <span className="safi-cell-sub">{r.location}</span> : <span className="safi-cell-sub">—</span> },
            { label: '', render: r => (
              <div className="safi-rowacts">
                {owner && r.group === 'corporate' && <button className="safi-rowlink" title="Prices agreed with this client" onClick={() => setRatesFor(r)}>Rates</button>}
                <button className="safi-rowlink" title="Schedule a pickup for this client" onClick={() => window.safiScheduleDispatch({ type: 'pickup', customerId: r.id })}>Pickup</button>
                <button className="safi-rowlink" onClick={() => setEditC({ id: r.id, name: r.name, prefix: r.prefix || '+254', phone: r.phone, location: r.location || '', group: r.group })}>Edit</button>
                {owner && <button className="safi-rowlink safi-rowlink--danger" onClick={() => del([r.id], r.name)}>Delete</button>}
              </div>
            )},
          ]}
          rows={rows}
          empty="No customers yet — tap Add Customer or Import CSV."
        />
      </Card>

      {ratesFor && <ClientRatesModal customer={ratesFor} onClose={() => setRatesFor(null)}/>}
      <AddCustomerModal open={showAdd} onClose={() => setShowAdd(false)} onCreated={() => setShowAdd(false)}/>

      <Modal open={!!editC} onClose={() => setEditC(null)} title="Edit customer" width={460}
        footer={<>
          <Button kind="ghost" onClick={() => setEditC(null)}>Cancel</Button>
          <Button kind="primary" icon="check" onClick={saveEdit}>Save changes</Button>
        </>}>
        {editC && (
          <div className="safi-form">
            <label>Name<input className="safi-input" autoFocus value={editC.name} onChange={e => setEditC({ ...editC, name: e.target.value })}/></label>
            <div className="safi-form__row safi-form__row--phone">
              <label>Code<input className="safi-input safi-mono" value={editC.prefix} onChange={e => setEditC({ ...editC, prefix: e.target.value })}/></label>
              <label>Phone<input className="safi-input safi-mono" inputMode="tel" placeholder="729 480 592" value={editC.phone} onChange={e => setEditC({ ...editC, phone: formatPhone(e.target.value, editC.prefix) })}/></label>
            </div>
            <label>Residence<input className="safi-input" placeholder="e.g. Qwetu, Ruaraka" value={editC.location} onChange={e => setEditC({ ...editC, location: e.target.value })}/></label>
            <div>
              <div className="safi-cell-sub" style={{ marginBottom: 6 }}>Tier</div>
              <div className="safi-seg">
                {['student', 'normal', 'corporate'].map(g => (
                  <button key={g} className={`safi-seg__btn ${editC.group === g ? 'is-active' : ''}`} onClick={() => setEditC({ ...editC, group: g })}>{t(g, lang)}</button>
                ))}
              </div>
            </div>
            <p className="safi-cell-sub" style={{ margin: 0 }}>Past orders and receipts keep their history. Changes are recorded in the audit log.</p>
          </div>
        )}
      </Modal>
    </>
  );
}

// CSV helpers
function parseCSV(text) {
  // Tiny CSV parser supporting quoted fields
  function parseLine(line) {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else {
        if (ch === ',') { out.push(cur); cur = ''; }
        else if (ch === '"') q = true;
        else cur += ch;
      }
    }
    out.push(cur);
    return out.map(c => c.trim());
  }
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const header = parseLine(lines[0]).map(h => h.toLowerCase());
  const nameIdx     = header.findIndex(h => /name/.test(h));
  const prefixIdx   = header.findIndex(h => /prefix|country/.test(h));
  const phoneIdx    = header.findIndex(h => /phone|mobile|tel/.test(h));
  const groupIdx    = header.findIndex(h => /group|tier|category/.test(h));
  const locationIdx = header.findIndex(h => /location|address|area|estate/.test(h));
  const useHeader = nameIdx >= 0;
  const start = useHeader ? 1 : 0;
  const rows = [];
  for (let i = start; i < lines.length; i++) {
    const cells = parseLine(lines[i]);
    const r = useHeader
      ? {
          name: cells[nameIdx] || '',
          prefix: (cells[prefixIdx] || '+254').trim(),
          phone: cells[phoneIdx] || '',
          group: cells[groupIdx] || 'normal',
          location: locationIdx >= 0 ? cells[locationIdx] || '' : '',
        }
      : { name: cells[0] || '', prefix: '+254', phone: cells[1] || '', group: cells[2] || 'normal', location: cells[3] || '' };
    if (r.name) rows.push(r);
  }
  return rows;
}
function exportCustomersCSV(customers) {
  const csv = ['name,prefix,phone,group,location,joined,orders,spend',
    ...customers.map(c => [c.name, c.prefix || '+254', c.phone, c.group, c.location || '', c.joined, c.orders, c.spend]
      .map(v => /[,"\n]/.test(String(v)) ? `"${String(v).replace(/"/g,'""')}"` : v).join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `vazi-safi-customers-${SAFI_TIME.day()}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Small 24-hour clock beside the date (this computer's time), ticks every second.
function LiveClock() {
  const [now, setNow] = useStateFD(new Date());
  useEffectFD(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const p = (n) => String(n).padStart(2, '0');
  return <span className="safi-liveclock">{p(now.getHours())}:{p(now.getMinutes())}<span className="safi-liveclock__s">:{p(now.getSeconds())}</span></span>;
}

// ─── Statement reconcile: upload an M-Pesa or bank statement, match codes, verify ───
// Reads PDF (pdf.js, loaded on first use) or CSV/TXT. A payment matches when its code's
// last 5 characters equal the last 5 of a code-like word in the statement (or the whole
// code, when staff typed the full code). Matched payments are verified automatically.
async function loadPdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the PDF reader (check the internet)')); document.head.appendChild(s); });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  return window.pdfjsLib;
}
// In-app PIN box (the desktop app has no browser prompt()).
function safiAskPin(message) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'safi-modal';
    wrap.innerHTML = '<div class="safi-modal__sheet" style="width:420px"><header class="safi-modal__hd"><h3>Statement PIN</h3></header>'
      + '<div class="safi-modal__body"><p class="safi-cell-sub" style="margin:0 0 10px"></p>'
      + '<input class="safi-input safi-mono" type="password" autocomplete="off" placeholder="PIN / password"/></div>'
      + '<footer class="safi-modal__ft"><button class="safi-btn safi-btn--ghost" data-x>Cancel</button><button class="safi-btn safi-btn--primary" data-ok>Open statement</button></footer></div>';
    wrap.querySelector('p').textContent = message;
    const inp = wrap.querySelector('input');
    const done = (v) => { wrap.remove(); resolve(v); };
    wrap.querySelector('[data-x]').onclick = () => done(null);
    wrap.querySelector('[data-ok]').onclick = () => done(inp.value.trim() || null);
    inp.onkeydown = (e) => { if (e.key === 'Enter') done(inp.value.trim() || null); if (e.key === 'Escape') done(null); };
    document.body.appendChild(wrap);
    setTimeout(() => inp.focus(), 30);
  });
}
async function statementText(file) {
  if (!/\.pdf$/i.test(file.name)) return await file.text();
  const lib = await loadPdfJs();
  // M-Pesa and some bank statements are locked with a PIN/password. Ask for it when needed;
  // the last one used in this session is tried first and is never saved to disk.
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let tried = 0;
  task.onPassword = (update, reason) => {
    if (reason === 1 && window.__safiStmtPin && tried === 0) { tried++; update(window.__safiStmtPin); return; }
    tried++;
    safiAskPin(reason === 1 ? `"${file.name}" is locked. Enter the document PIN / password. For M-Pesa statements Safaricom sends it by SMS.` : 'That PIN / password is not right. Try again.').then(pw => {
      if (!pw) { task.destroy(); return; }
      window.__safiStmtPin = pw;
      update(pw);
    });
  };
  let doc;
  try { doc = await task.promise; }
  catch (e) { if (/password/i.test(String(e && (e.name || e.message)))) throw new Error('Statement is locked: PIN not entered.'); throw e; }
  let t = '';
  for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); t += tc.items.map(x => x.str).join(' ') + '\n'; }
  return t;
}
// Pull "code + amount (+ date)" lines out of statement text, for month-end reconciliation.
// M-Pesa codes are 10 letters/digits; bank refs vary, so take any code-like word followed
// within ~160 characters by an amount like 1,050.00.
function parseStatementEntries(text) {
  const T = String(text || '').toUpperCase().replace(/\s+/g, ' ');
  const out = {};
  // Money like 1,302.00 or 1302.00, never part of a date such as 21.10.2026.
  const AMT = /(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?![\d.])/g;
  const DATE = /\b\d{2}[./-]\d{2}[./-]20\d{2}\b|\b20\d{2}-\d{2}-\d{2}\b/g;
  const amts = (str) => (str.match(AMT) || []).map(a => parseFloat(a.replace(/,/g, ''))).filter(n => n > 0);
  const re = /\b([A-Z0-9]{8,14})\b/g; let m;
  while ((m = re.exec(T))) {
    const code = m[1];
    if (!/\d/.test(code) || !/[A-Z]/.test(code)) continue;
    // M-Pesa statements: "Receipt No. | 2026-10-21 14:05:12 | Details | Completed | Paid In | Withdrawn | Balance".
    // The code is followed straight away by its date; read only that row's amounts (Paid In first).
    const rest = T.slice(m.index + code.length);
    if (/^ ?20\d{2}-\d{2}-\d{2}/.test(rest)) {
      const nx = rest.slice(1).search(/\b[A-Z0-9]{8,12} 20\d{2}-\d{2}-\d{2}/);
      const seg = rest.slice(0, nx > 0 ? nx + 1 : 400);
      const list = amts(seg);
      if (list.length && !out[code]) {
        const dd = seg.match(/(20\d{2})-(\d{2})-(\d{2})/);
        const det = seg.replace(/^ ?20\d{2}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?/, '').split(/ COMPLETED\b|(?<![\d.,])(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}/)[0].trim().slice(0, 140);
        out[code] = { code, amount: list[0], date: dd ? `${dd[1]}-${dd[2]}-${dd[3]}` : '', cands: list.slice(0, 2), details: det };
      }
      continue;
    }
    // Bank statements put the amounts BEFORE the code (… 21.10.2026 PAYBILL CREDIT 0.00 1,302.00 169,514.99 UJKQJB42CZ …).
    const back = T.slice(Math.max(0, m.index - 240), m.index);
    let lastDate = -1; let dm; DATE.lastIndex = 0; while ((dm = DATE.exec(back))) lastDate = dm.index + dm[0].length;
    const behind = lastDate >= 0 ? amts(back.slice(lastDate)) : [];
    // M-Pesa statements put them AFTER the code.
    const ahead = amts(T.slice(m.index + code.length, m.index + 160));
    let amount = 0;
    if (behind.length >= 2) amount = behind[0];
    else if (behind.length === 1 && !ahead.length) amount = behind[0];
    else if (ahead.length) amount = ahead[0];
    else if (behind.length) amount = behind[0];
    if (!amount) continue;
    const around = T.slice(Math.max(0, m.index - 240), m.index + 160);
    const d1 = around.match(/(20\d{2})-(\d{2})-(\d{2})/), d2 = around.match(/(\d{2})[\/.](\d{2})[\/.](20\d{2})/);
    const date = d1 ? `${d1[1]}-${d1[2]}-${d1[3]}` : d2 ? `${d2[3]}-${d2[2]}-${d2[1]}` : '';
    if (!out[code]) out[code] = { code, amount, date, cands: behind.length >= 2 ? behind : [...new Set([...behind, ...ahead])], details: (lastDate >= 0 ? back.slice(lastDate) : '').replace(/(?<![\d.,])(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}/g, '').replace(/\s+/g, ' ').trim().slice(0, 140) };
  }
  return out;
}
function saveStatementEntries(text, fileLabel) {
  const prev = (window.SAFI_STORE.get().settings || {}).statementEntries || {};
  const got = parseStatementEntries(text);
  const at = SAFI_TIME.stamp();
  const next = { ...prev };
  for (const [k, v] of Object.entries(got)) next[k] = { ...v, file: fileLabel, at };
  window.SAFI_STORE.setSetting('statementEntries', next);
}

// Month-end check: matched, money with no order, paid with no money. Cash is not part of it.
function ReconcilePeriod() {
  const D = useStore();
  const now = new Date();
  const [open, setOpen] = useStateFD(false);
  const [month, setMonth] = useStateFD(SAFI_TIME.day(new Date(now.getFullYear(), now.getMonth(), 1)).slice(0, 7));
  const st = D.settings || {};
  const entries = Object.values(st.statementEntries || {});
  const ignored = st.statementIgnored || {};
  const closed = (st.reconciled || {})[month];
  const tail = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-5);
  const pays = (D.payments || []).filter(p => String(p.date).startsWith(month) && (p.method === 'mpesa' || p.method === 'bank'));
  const matched = pays.filter(p => p.verified);
  const noMoney = pays.filter(p => !p.verified);
  const known = new Set([...(D.payments || []).map(p => tail(p.txn)), ...(D.expenses || []).map(e => tail(e.txn))].filter(Boolean));
  const noOrder = entries.filter(e => (!e.date || e.date.startsWith(month)) && !known.has(tail(e.code)) && !ignored[e.code]);
  const sum = (a) => a.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const byM = (m) => matched.filter(p => p.method === m);
  const label = new Date(month + '-01T00:00').toLocaleDateString('en-KE', { month: 'long', year: 'numeric' });
  const ignore = (code) => { window.SAFI_STORE.setSetting('statementIgnored', { ...ignored, [code]: true }); toast('Marked as not a customer payment'); };
  function closeMonth() {
    window.SAFI_STORE.setSetting('reconciled', { ...(st.reconciled || {}), [month]: { by: 'Management', at: SAFI_TIME.stamp(), matched: sum(matched), mpesa: sum(byM('mpesa')), bank: sum(byM('bank')), noMoney: noMoney.length, noOrder: noOrder.length } });
    toast(`${label} reconciled`, 'success');
  }
  function download() {
    const rows = [['Section', 'Order', 'Customer', 'Method', 'Code', 'Amount', 'Date']];
    matched.forEach(p => rows.push(['Matched', orderNo(p.order), p.customer || '', p.method, p.txn, p.amount, p.date]));
    noMoney.forEach(p => rows.push(['Paid, no money found', orderNo(p.order), p.customer || '', p.method, p.txn, p.amount, p.date]));
    noOrder.forEach(e => rows.push(['Money, no order', '', '', '', e.code, e.amount, e.date]));
    const csv = rows.map(r => r.map(v => /[,"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `vazi-safi-reconcile-${month}.csv`; a.click();
  }
  const T = ({ rows, cols }) => rows.length ? <table className="safi-approval-items"><thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>{rows}</tbody></table> : <p className="safi-cell-sub" style={{ margin: 0 }}>None.</p>;
  return (
    <>
      <Button kind="ghost" icon="check" onClick={() => setOpen(true)}>Reconcile period</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Reconcile ${label}`} width={820}
        footer={<>
          <Button kind="ghost" icon="box" onClick={download}>Download summary (CSV)</Button>
          <Button kind="ghost" onClick={() => setOpen(false)}>Close</Button>
          {!closed && <Button kind="primary" icon="check" onClick={closeMonth}>Mark {label} reconciled</Button>}
        </>}>
        <div className="safi-form">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>Month <input type="month" className="safi-input" style={{ width: 170 }} value={month} max={SAFI_TIME.day().slice(0, 7)} onChange={e => e.target.value && setMonth(e.target.value)}/></label>
            {closed && <span className="safi-pill safi-pill--green"><Icon name="check" size={10}/> Reconciled {closed.at} by {closed.by}</span>}
          </div>
          {!entries.length && <div className="safi-callout"><Icon name="alert" size={14}/><span>No statements uploaded yet. Use <b>Upload statement & verify</b> first, so the check can see what reached the accounts.</span></div>}
          <div className="safi-recon-sum">
            <div><span>Matched</span><b className="safi-mono">KES {sum(matched).toLocaleString()}</b><small>M-Pesa {sum(byM('mpesa')).toLocaleString()} · Bank {sum(byM('bank')).toLocaleString()}</small></div>
            <div className={noOrder.length ? 'is-warn' : ''}><span>Money with no order</span><b className="safi-mono">{noOrder.length} · KES {sum(noOrder).toLocaleString()}</b><small>On the statement, not recorded</small></div>
            <div className={noMoney.length ? 'is-warn' : ''}><span>Paid with no money</span><b className="safi-mono">{noMoney.length} · KES {sum(noMoney).toLocaleString()}</b><small>Recorded, not on a statement</small></div>
          </div>
          <h4 className="safi-section-h">1 · Matched ({matched.length})</h4>
          <T cols={['Order', 'Customer', 'Method', 'Code', 'Amount']} rows={matched.map(p => <tr key={p.id}><td className="safi-mono">{orderNo(p.order)}</td><td>{p.customer || '—'}</td><td>{p.method === 'mpesa' ? 'M-Pesa' : 'Bank'}</td><td className="safi-mono">{p.txn}</td><td className="safi-mono">KES {Number(p.amount).toLocaleString()}</td></tr>)}/>
          <h4 className="safi-section-h">2 · Money with no order ({noOrder.length})</h4>
          <p className="safi-cell-sub" style={{ margin: '0 0 4px' }}>Received in the account but no payment in the system has this code. Find the order and record the payment, or mark it as not a customer payment.</p>
          <T cols={['Code', 'Date', 'Amount', '']} rows={noOrder.map(e => <tr key={e.code}><td className="safi-mono">{e.code}</td><td>{e.date || '—'}</td><td className="safi-mono">KES {Number(e.amount).toLocaleString()}</td><td><button className="safi-rowlink" onClick={() => ignore(e.code)}>Not a customer payment</button></td></tr>)}/>
          <h4 className="safi-section-h">3 · Paid with no money ({noMoney.length})</h4>
          <p className="safi-cell-sub" style={{ margin: '0 0 4px' }}>Recorded at the till but the code was not found on any statement uploaded. Check the code, or upload the right statement.</p>
          <T cols={['Order', 'Customer', 'Method', 'Code', 'Amount', 'Date']} rows={noMoney.map(p => <tr key={p.id}><td className="safi-mono">{orderNo(p.order)}</td><td>{p.customer || '—'}</td><td>{p.method === 'mpesa' ? 'M-Pesa' : 'Bank'}</td><td className="safi-mono">{p.txn || '—'}</td><td className="safi-mono">KES {Number(p.amount).toLocaleString()}</td><td>{dmy(p.date)}</td></tr>)}/>
        </div>
      </Modal>
    </>
  );
}

function StatementReconcile() {
  const D = useStore();
  const ref = useRefFD(null);
  const [busy, setBusy] = useStateFD(false);
  const [report, setReport] = useStateFD(null);
  const [pinAsk, setPinAsk] = useStateFD(null);   // { files, text, seen } waiting for PIN
  const [rPin, setRPin] = useStateFD('');
  const fpOf = (t) => { let h = 5381; const s = String(t).replace(/\s+/g, ' '); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'st' + (h >>> 0).toString(36) + s.length.toString(36); };
  async function onFiles(files) {
    if (!files || !files.length) return;
    setBusy(true);
    try {
      let text = '';
      for (const fl of files) text += '\n' + await statementText(fl);
      // A statement that was already uploaded can be checked again only with the Management PIN.
      const fp = fpOf(text);
      const seen = ((D.settings || {}).stmtUploads || {})[fp];
      if (seen) { setBusy(false); setRPin(''); setPinAsk({ files: [...files].map(x => x.name), text, seen, fp }); return; }
      runCheck([...files].map(x => x.name), text, fp, false);
    } catch (e) { toast(e.message || 'Could not read the statement', 'error'); }
    setBusy(false);
  }
  function runCheck(fileNames, text, fp, again) {
    try {
      // Code-like words: 5+ letters/digits with at least one digit and one letter.
      const words = new Set((text.toUpperCase().match(/[A-Z0-9]{5,}/g) || []).filter(w => /\d/.test(w) && /[A-Z]/.test(w)));
      const tails = new Set([...words].map(w => w.slice(-5)));
      // Also re-check payments already verified from a statement, so a re-upload corrects their amount.
      const pending = (D.payments || []).filter(p => String(p.txn || '').replace(/\s/g, '').length >= 5);
      const matched = [], already = [], missed = [];
      const ents = parseStatementEntries(text);
      for (const p of pending) {
        const code = String(p.txn).toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (words.has(code) || tails.has(code.slice(-5))) {
          const hit = ents[code] || Object.values(ents).find(e => e.code.slice(-5) === code.slice(-5));
          // If the recorded amount appears in that statement row, it matches exactly.
          const amt = hit ? ((hit.cands || []).some(c => Math.round(c) === Math.round(p.amount)) ? p.amount : hit.amount) : null;
          if (p.verified) {
            // Already verified: keep it, refresh the statement amount (PIN given on a repeat upload).
            if (p.verifiedBy !== 'manual' && amt != null) window.SAFI_STORE.verifyPayment(p.id, { stmtAmount: amt });
            already.push({ ...p, stmtAmount: amt != null ? amt : p.stmtAmount });
          } else {
            window.SAFI_STORE.verifyPayment(p.id, { stmtAmount: amt });
            matched.push({ ...p, stmtAmount: amt });
          }
        } else if (!p.verified) missed.push(p);
      }
      saveStatementEntries(text, fileNames.join(', '));
      const ups = { ...((window.SAFI_STORE.get().settings || {}).stmtUploads || {}) };
      const prev = ups[fp];
      ups[fp] = { name: fileNames.join(', '), first: prev ? prev.first : SAFI_TIME.stamp(), last: SAFI_TIME.stamp(), times: (prev ? prev.times : 0) + 1 };
      window.SAFI_STORE.setSetting('stmtUploads', ups);
      setReport({ files: fileNames, words: words.size, matched, already, missed, again });
      toast(matched.length ? `${matched.length} payment${matched.length > 1 ? 's' : ''} verified` : already.length ? `${already.length} already verified` : 'No matching codes found', matched.length || already.length ? 'success' : 'error');
    } catch (e) { toast(e.message || 'Could not read the statement', 'error'); }
  }
  const diffCell = (p) => { if (p.stmtAmount == null) return <span className="safi-cell-sub">—</span>; const d = Math.round(p.stmtAmount - safiCodeTotal(p)); return d === 0 ? <span className="safi-tick safi-tick--full safi-vtick"><svg viewBox="0 0 12 12" width="10" height="10"><path d="M2.5 6.4l2.3 2.3 4.7-5" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg></span> : <span className={`safi-vres safi-vres--${d > 0 ? 'up' : 'down'}`}>{d > 0 ? '+' : '−'}{Math.abs(d).toLocaleString()}</span>; };
  const row = (p) => <tr key={p.id}><td className="safi-mono">{orderNo(p.order)}</td><td>{p.customer || '—'}</td><td>{p.method === 'mpesa' ? 'M-Pesa' : p.method === 'bank' ? 'Bank' : p.method}</td><td className="safi-mono">{p.txn}</td><td className="safi-mono">KES {Number(p.amount || 0).toLocaleString()}</td><td className="safi-mono">{p.stmtAmount != null ? Number(p.stmtAmount).toLocaleString() : '—'}</td><td>{diffCell(p)}</td></tr>;
  const TH = <thead><tr><th>Order</th><th>Customer</th><th>Method</th><th>Code</th><th>Amount</th><th>Statement</th><th></th></tr></thead>;
  return (
    <>
      <input ref={ref} type="file" accept=".pdf,.csv,.txt" multiple style={{ display: 'none' }} onChange={e => { onFiles(e.target.files); e.target.value = ''; }}/>
      <Button kind="primary" icon="check" onClick={() => ref.current && ref.current.click()} disabled={busy}>{busy ? 'Reading statement…' : 'Upload statement & verify'}</Button>
      <Modal open={!!pinAsk} onClose={() => setPinAsk(null)} title="This statement was uploaded before" width={440}
        footer={<><Button kind="ghost" onClick={() => setPinAsk(null)}>Cancel</Button><Button kind="primary" icon="lock" onClick={() => {
          if (window.__safiOwnerPin && String(rPin) !== String(window.__safiOwnerPin)) { toast('Wrong Management PIN', 'error'); return; }
          const a = pinAsk; setPinAsk(null); runCheck(a.files, a.text, a.fp, true);
        }}>Check again</Button></>}>
        {pinAsk && <div className="safi-form">
          <p className="safi-cell-sub" style={{ margin: 0 }}><b>{pinAsk.seen.name}</b> was first uploaded {pinAsk.seen.first}{pinAsk.seen.times > 1 ? ` and checked ${pinAsk.seen.times} times` : ''}. Checking it again refreshes the statement amounts on verified payments.</p>
          <MgmtPinField value={rPin} onChange={setRPin}/>
        </div>}
      </Modal>
      <Modal open={!!report} onClose={() => setReport(null)} title="Statement check" width={820}
        footer={<Button kind="primary" onClick={() => setReport(null)}>Done</Button>}>
        {report && <div className="safi-form">
          <p className="safi-cell-sub" style={{ margin: 0 }}>Read {report.files.join(', ')} · {report.words} codes found in the statement.</p>
          {report.again && <div className="safi-callout"><Icon name="lock" size={14}/><span>Repeat upload (approved with PIN). Statement amounts on already-verified payments were refreshed.</span></div>}
          <h4 className="safi-section-h">Verified now ({report.matched.length})</h4>
          {report.matched.length ? <table className="safi-approval-items">{TH}<tbody>{report.matched.map(row)}</tbody></table> : <p className="safi-cell-sub">None new.</p>}
          <h4 className="safi-section-h">Already verified · found on this statement ({report.already.length})</h4>
          {report.already.length ? <table className="safi-approval-items">{TH}<tbody>{report.already.map(row)}</tbody></table> : <p className="safi-cell-sub">None.</p>}
          <h4 className="safi-section-h">Still unverified ({report.missed.length})</h4>
          {report.missed.length ? <table className="safi-approval-items">{TH}<tbody>{report.missed.map(row)}</tbody></table> : <p className="safi-cell-sub">Everything with a code is verified.</p>}
          <p className="safi-hint">Not found usually means the payment is in a different month's statement, the code was typed wrongly, or it went to another account. Cash payments are checked by hand.</p>
        </div>}
      </Modal>
    </>
  );
}

// ─── Payments & Audit ─────────────────────────────────────────────────────
function PaymentsScreen({ lang, money, role }) {
  const D = useStore();
  const isManagement = role === 'owner';
  const [paySel, setPaySel] = useStateFD(new Set());
  const [tab, setTab] = useStateFD('all');
  const [diffF, setDiffF] = useStateFD(null); // 'short' | 'over' | 'exact' from the Statement differences cards
  const [form, setForm] = useStateFD({ order: '', method: 'mpesa', amount: '', txn: '', date: SAFI_TIME.day() });

  // From the dashboard's "Delivered / Collected today" card. With nothing collected yet today it
  // would show an empty ledger, so then the normal ledger (this month) shows instead.
  const [preset, setPreset] = useStateFD(() => { const p = window.__safiPreset; window.__safiPreset = null; return p && p.kind === 'collectedToday' && (p.ids || []).length ? p : null; });
  // Period: current month (default), last month, or a custom range. Search: name, order no. or txn code.
  const [per, setPer] = useStateFD('this');
  const [pFrom, setPFrom] = useStateFD(SAFI_TIME.day().slice(0, 8) + '01');
  const [pTo, setPTo] = useStateFD(SAFI_TIME.day());
  const [q, setQ] = useStateFD('');
  const range = (() => { const d = new Date(); const ym = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`; if (per === 'last') { const x = new Date(d.getFullYear(), d.getMonth() - 1, 1); const k = ym(x.getFullYear(), x.getMonth()); const end = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); return [k + '-01', k + '-' + String(end).padStart(2, '0')]; } if (per === 'custom') return [pFrom, pTo]; if (per === 'today') return [SAFI_TIME.day(), SAFI_TIME.day()]; if (per === 'yesterday') return [SAFI_TIME.daysAgo(1), SAFI_TIME.daysAgo(1)]; return [SAFI_TIME.day().slice(0, 8) + '01', SAFI_TIME.day()]; })();
  const inPer = (p) => { const d = String(p.date || '').slice(0, 10); return preset ? true : (d >= range[0] && d <= range[1]); };
  const qq = q.trim().toLowerCase();
  const hit = (p) => { if (!qq) return true; const o = D.orders.find(x => x.id === p.order); const c = o && D.customers.find(x => x.id === o.customer); return [p.customer, c && c.name, orderNo(p.order), p.order, p.txn].some(v => String(v || '').toLowerCase().includes(qq)); };
  const rows = D.payments.filter(p => (tab === 'all' || p.method === tab) && (!preset || (preset.ids || []).includes(p.order)) && inPer(p) && hit(p)).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const [pinFor, setPinFor] = useStateFD(null);
  const [vPin, setVPin] = useStateFD('');
  // Months Management has frozen for the Front Desk (synced). Management always sees everything.
  const frozen = ((D.settings || {}).frozenMonths) || [];
  const lastMonthKey = (() => { const d = new Date(); const x = new Date(d.getFullYear(), d.getMonth() - 1, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; })();
  const rangeMonths = (() => { const out2 = []; let [y, m] = range[0].slice(0, 7).split('-').map(Number); const [y2, m2] = range[1].slice(0, 7).split('-').map(Number); while (y < y2 || (y === y2 && m <= m2)) { out2.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } if (out2.length > 24) break; } return out2; })();
  const frozenHere = !isManagement && !preset && rangeMonths.some(k => frozen.includes(k));
  const monthName = (k) => { const [y, m] = k.split('-').map(Number); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sept','Oct','Nov','Dec'][m - 1] + ' ' + y; };
  // The desktop app can't show prompt() boxes, so the PIN is asked in our own window.
  const [frzAsk, setFrzAsk] = useStateFD(null); // { k, mode: 'freeze' | 'reopen' | 'reopenAll' }
  const [frzPin, setFrzPin] = useStateFD('');
  function toggleFreeze(k, mode) { setFrzPin(''); setFrzAsk({ k, mode: mode || (frozen.includes(k) ? 'reopen' : 'freeze') }); }
  function doFreeze() {
    const { k, mode } = frzAsk; const pin = frzPin;
    const on = mode !== 'freeze';
    const real = String(window.__safiOwnerPin || window.SAFI_OWNER_PIN || (D.settings || {}).ownerPin || '');
    if (!real || pin.trim() !== real) { toast('Wrong Management PIN', 'error'); setFrzPin(''); return; }
    // Freezing closes last month AND every earlier month (so Custom can't reach them). Reopening is per month.
    let next;
    if (mode === 'reopenAll') next = [];
    else if (on) next = frozen.filter(x => x !== k);
    else {
      const first = [...D.payments.map(p => String(p.date || '').slice(0, 7)), ...D.orders.map(o => String(o.in || '').slice(0, 7))].filter(Boolean).sort()[0] || k;
      const start = first < k ? first : k;
      const all = []; let [y, m] = start.split('-').map(Number); const [y2, m2] = k.split('-').map(Number);
      while (y < y2 || (y === y2 && m <= m2)) { all.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } if (all.length > 120) break; }
      next = [...new Set([...frozen, ...all, k])];
    }
    window.SAFI_STORE.setSetting('frozenMonths', next);
    setTimeout(() => { try { window.SAFI_CLOUD && window.SAFI_CLOUD.syncNow && window.SAFI_CLOUD.syncNow().catch(() => {}); } catch (e) {} }, 300);
    toast(mode === 'reopenAll' ? 'All months reopened for the Front Desk' : on ? `${monthName(k)} reopened for the Front Desk` : `${monthName(k)} and all earlier months closed for the Front Desk`, 'success');
    setFrzAsk(null); setFrzPin('');
  }

  // Totals and Unverified follow the chosen period (and search).
  const perRows = D.payments.filter(p => inPer(p) && hit(p) && (!preset || (preset.ids || []).includes(p.order)));
  const totalsByMethod = ['mpesa', 'bank'].map(m => ({
    m, total: perRows.filter(p => p.method === m).reduce((s, p) => s + p.amount, 0),
    count: perRows.filter(p => p.method === m).length,
  }));
  const unverifiedCount = perRows.filter(p => !p.verified).length;
  const unverifiedAll = D.payments.filter(p => !p.verified).length;

  function submit() {
    if (!form.order || !form.amount) { toast('Order # and amount required', 'error'); return; }
    if (String(form.txn || '').trim().length < 5) { toast('Transaction code needs at least 5 characters (ideally the last 5)', 'error'); return; }
    const order = D.orders.find(o => o.id === form.order) || D.orders.find(o => orderNo(o.id) === form.order);
    if (!order) { toast(`Order ${form.order} not found`, 'error'); return; }
    if (!isManagement && frozen.includes(String(order.in || '').slice(0, 7))) { toast(`${monthName(String(order.in).slice(0, 7))} is closed by Management. Ask Management to reopen it.`, 'error'); return; }
    const cust = D.customers.find(c => c.id === order.customer);
    window.SAFI_STORE.recordPayment({
      orderId: order.id, method: form.method,
      amount: parseFloat(form.amount), txn: form.txn,
      customer: cust?.name || form.order,
    });
    toast('Payment recorded', 'success');
    setForm({ order: '', method: 'mpesa', amount: '', txn: '', date: SAFI_TIME.day() });
  }

  const diffOf = (x) => (x.verified && x.stmtAmount != null) ? Math.round(x.stmtAmount - safiCodeTotal(x)) : null;
  const ledgerRows = (list) => !diffF ? list : list.filter(x => { const d = diffOf(x); return d != null && (diffF === 'short' ? d < 0 : diffF === 'over' ? d > 0 : d === 0); });
  function pickDiff(k) {
    setDiffF(v => v === k ? null : k);
    setTimeout(() => { const el = document.getElementById('safi-ledger'); const sc = el && el.closest('.safi-main'); if (el && sc) sc.scrollTo({ top: el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 16, behavior: 'smooth' }); }, 30);
  }
  function exportLedger(list, kind) {
    const head = ['Date', 'Order #', 'Customer', 'Method', 'Amount', 'Txn code', 'Status', 'Statement amount', 'Difference'];
    const body = list.map(x => { const d = diffOf(x); return [dm(x.date), orderNo(x.order), x.customer || '', x.method === 'mpesa' ? 'M-Pesa' : x.method === 'bank' ? 'Bank' : (x.method || ''), Math.round(x.amount || 0), x.txn || '', x.verified ? 'Verified' : 'Unverified', x.stmtAmount != null ? Math.round(x.stmtAmount) : '', d == null ? '' : d]; });
    const tag = diffF ? '-' + diffF : '';
    const name = `Vazi Safi - Payments & Audit${tag} - ${SAFI_TIME.day()}`;
    if (kind === 'xlsx') window.safiXlsx(name + '.xlsx', 'Payments', head, body);
    else {
      const esc = v => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const blob = new Blob(['\ufeff' + [head, ...body].map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    toast(`${list.length} payment${list.length === 1 ? '' : 's'} exported`, 'success');
  }

  return (
    <>
      <Topbar
        title={t('nav_payments', lang)}
        subtitle={isManagement
          ? "Verify staff entries against M-Pesa & bank statements. Reconciliation is a Management responsibility."
          : "Record payments and transaction codes. Management will verify them against statements."}
        right={<>
          {isManagement && <Button kind="ghost" icon="print" onClick={() => window.print()}>{t('print_summary', lang)}</Button>}
          {isManagement && (frozen.length ? <Button kind="primary" icon="lock" onClick={() => toggleFreeze(lastMonthKey, 'reopenAll')}>Past months closed · Tap to reopen</Button> : <Button kind="ghost" icon="lock" onClick={() => toggleFreeze(lastMonthKey, 'freeze')}>Close {monthName(lastMonthKey)} & earlier</Button>)}
          {isManagement && <UnrecordedPayments money={money}/>}
          {isManagement && <ReconcilePeriod/>}
          {isManagement && <StatementReconcile/>}
        </>}
      />
      <Modal open={!!frzAsk} onClose={() => setFrzAsk(null)} width={440}
        title={frzAsk ? (frzAsk.mode === 'freeze' ? `Close ${monthName(frzAsk.k)} & earlier for Front Desk` : frzAsk.mode === 'reopenAll' ? 'Reopen all past months' : `Reopen ${monthName(frzAsk.k)}`) : ''}
        footer={<><Button kind="ghost" onClick={() => setFrzAsk(null)}>Cancel</Button><Button kind="primary" icon="lock" onClick={doFreeze}>{frzAsk && frzAsk.mode === 'freeze' ? 'Close months' : 'Reopen'}</Button></>}>
        {frzAsk && <div className="safi-form">
          <p style={{ margin: 0 }}>{frzAsk.mode === 'freeze' ? `Front Desk won't see or record payments for ${monthName(frzAsk.k)} or any earlier month. Management still sees everything.` : frzAsk.mode === 'reopenAll' ? 'Front Desk will see every past month again.' : `Front Desk will see ${monthName(frzAsk.k)} again. Other closed months stay closed.`}</p>
          <label>Management PIN<input className="safi-input safi-mono" type="password" inputMode="numeric" autoFocus value={frzPin} onChange={e => setFrzPin(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') doFreeze(); }}/></label>
        </div>}
      </Modal>
      {isManagement && frozen.length > 0 && <div className="safi-frozen-bar"><Icon name="lock" size={14}/><span>Closed for Front Desk:</span>{[...frozen].sort().map(k => <button key={k} className="safi-frozen-chip" onClick={() => toggleFreeze(k)} title={`Reopen ${monthName(k)} (PIN)`}>{monthName(k)} ×</button>)}<span className="safi-cell-sub">Tap a month to reopen it.</span></div>}
      {preset && <div className="safi-preset"><Icon name="income" size={14}/><span>Showing: <b>{preset.label}</b> · {(preset.ids || []).length} order{(preset.ids || []).length === 1 ? '' : 's'} · {rows.length} payment{rows.length === 1 ? '' : 's'} · {money(rows.reduce((s, p) => s + (p.amount || 0), 0))}</span><button className="safi-rowlink" onClick={() => setPreset(null)}>Show all payments</button></div>}

      <div className="safi-grid safi-grid--4">
        {/* M-Pesa / bank totals: Management only, so the till doesn't show total takings. */}
        {isManagement && totalsByMethod.map(({ m, total, count }) => (
          <div key={m} className={`safi-stat safi-stat--method safi-stat--${m}`}>
            <div className="safi-stat__top">
              <div className="safi-stat__label">{m === 'mpesa' ? 'M-Pesa' : m === 'cash' ? 'Cash' : 'Bank transfer'}</div>
              <Icon name={m === 'mpesa' ? 'mpesa' : 'wallet'} size={16}/>
            </div>
            <div className="safi-stat__value">{money(total)}</div>
            <div className="safi-stat__delta">{count} transactions · {preset ? 'collected today' : per === 'today' ? 'today' : per === 'yesterday' ? 'yesterday' : per === 'last' ? 'last month' : per === 'custom' ? 'custom period' : 'this month'}</div>
          </div>
        ))}
        <div className="safi-stat safi-stat--accent">
          <div className="safi-stat__top"><div className="safi-stat__label">Unverified</div><Icon name="alert" size={16}/></div>
          <div className="safi-stat__value">{unverifiedCount}</div>
          <div className="safi-stat__delta safi-stat__delta--down">{unverifiedCount === 0 ? 'All good' : 'Needs audit'}{unverifiedAll !== unverifiedCount ? <span className="safi-cell-sub" style={{ color: 'rgba(255,255,255,.7)' }}> · {unverifiedAll} in all months</span> : null}</div>
        </div>
      </div>

      <Card title={isManagement ? 'Enter / verify transaction code' : 'Add transaction code'} action={<span className="safi-cell-sub">For monthly audit · {isManagement ? 'verifies on save' : 'awaits Management verification'}</span>}>
        <div className="safi-txn-form">
          <div className="safi-txn-form__group">
            <label>Order #</label>
            <OrderPicker D={D} value={form.order} onPick={(o) => setForm({ ...form, order: o ? o.id : '', amount: o && !form.amount ? String(Math.max(0, (o.total || 0) - (o.paid || 0))) : form.amount })}/>
          </div>
          <div className="safi-txn-form__group">
            <label>Method</label>
            <div className="safi-seg">
              {['mpesa', 'bank'].map(m => <button key={m} className={`safi-seg__btn ${form.method === m ? 'is-active' : ''}`} onClick={() => setForm({ ...form, method: m })}>{m === 'mpesa' ? 'M-Pesa' : m === 'bank' ? 'Bank' : 'Cash'}</button>)}
            </div>
          </div>
          <div className="safi-txn-form__group">
            <label>Transaction code (min. 5)</label>
            <input className={`safi-input safi-mono ${form.txn && form.txn.length < 5 ? 'is-error' : ''}`} maxLength={20} placeholder="Last 5, e.g. KL2M9" value={form.txn} onChange={e => setForm({ ...form, txn: e.target.value.toUpperCase().replace(/\s/g, '') })}/>
          </div>
          <div className="safi-txn-form__group">
            <label>Amount</label>
            <input className="safi-input safi-mono" placeholder="2,280" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })}/>
          </div>
          <div className="safi-txn-form__group">
            <label>Date received</label>
            <input type="date" className="safi-input" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })}/>
          </div>
          <Button kind="primary" icon="check" onClick={submit}>{t('verify', lang)} & save</Button>
        </div>
      </Card>

      <div className={`safi-frozen${frozenHere ? ' is-frozen' : ''}`}>
      <Card pad={false} title={<span id="safi-ledger">Transaction ledger{diffF && <span className={`safi-ledger-f safi-ledger-f--${diffF}`}>{diffF === 'short' ? 'Short-paid only' : diffF === 'over' ? 'Over-paid only' : 'Matched exactly'}<button onClick={() => setDiffF(null)} title="Show all">×</button></span>}</span>} action={
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <Button kind="ghost" size="sm" icon="box" onClick={() => exportLedger(ledgerRows(rows), 'csv')}>CSV</Button>
        <Button kind="ghost" size="sm" icon="box" onClick={() => exportLedger(ledgerRows(rows), 'xlsx')}>Excel</Button>
        <div className="safi-cust-pick__search safi-cust-pick__search--inline" style={{ minWidth: 240 }}><Icon name="search" size={15}/><input placeholder="Search name, order no. or txn code" value={q} onChange={e => setQ(e.target.value)}/>{q && <button className="safi-rowlink" onClick={() => setQ('')}>×</button>}</div>
        {!preset && <div className="safi-seg">{[['today', 'Today'], ['yesterday', 'Yesterday'], ['this', monthTag(0)], ['last', monthTag(-1)], ['custom', 'Custom']].map(([k, l]) => <button key={k} className={`safi-seg__btn ${per === k ? 'is-active' : ''}`} onClick={() => setPer(k)}>{l}</button>)}</div>}
        {!preset && per === 'custom' && <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="date" className="safi-input safi-input--inline" value={pFrom} max={pTo} onChange={e => setPFrom(e.target.value)}/><span className="safi-cell-sub">to</span><input type="date" className="safi-input safi-input--inline" value={pTo} min={pFrom} onChange={e => setPTo(e.target.value)}/></span>}
        <div className="safi-tabs">
          {['all', 'mpesa', 'bank'].map(x => (
            <button key={x} className={`safi-tabs__btn ${tab === x ? 'is-active' : ''}`} onClick={() => setTab(x)}>{x === 'all' ? 'All' : x === 'mpesa' ? 'M-Pesa' : x === 'cash' ? 'Cash' : 'Bank'}</button>
          ))}
        </div>
        </div>
      }>
        {isManagement && !preset && (() => {
          // v2.7.2: every payment received in the period (any order, delivered or not), by method.
          const all = D.payments.filter(p => inPer(p) && hit(p));
          const sum = (m) => all.filter(p => !m || p.method === m).reduce((a, p) => a + (Number(p.amount) || 0), 0);
          const cnt = (m) => all.filter(p => (!m || p.method === m) && (Number(p.amount) || 0) > 0).length;
          const lbl = per === 'today' ? 'today' : per === 'yesterday' ? 'yesterday' : per === 'this' ? 'in ' + monthTag(0) : per === 'last' ? 'in ' + monthTag(-1) : `${range[0].split('-').reverse().join('-')} – ${range[1].split('-').reverse().join('-')}`;
          return (
            <div className="safi-rcv">
              <div className="safi-rcv__t is-main"><span>Received {lbl}</span><b className="safi-mono">{money(sum())}</b><em>{cnt()} payment{cnt() === 1 ? '' : 's'}{qq ? ' · matching the search' : ''}</em></div>
              <div className="safi-rcv__t"><span>M-Pesa</span><b className="safi-mono">{money(sum('mpesa'))}</b><em>{cnt('mpesa')} payment{cnt('mpesa') === 1 ? '' : 's'}</em></div>
              <div className="safi-rcv__t"><span>Bank</span><b className="safi-mono">{money(sum('bank'))}</b><em>{cnt('bank')} payment{cnt('bank') === 1 ? '' : 's'}</em></div>
              <p className="safi-rcv__note">Every payment that came in, whether or not the order has gone out yet. "Collected today" on the dashboard counts only orders delivered / collected today.</p>
            </div>
          );
        })()}
        {isManagement && (
          <div className="safi-paysel">
            <label className="safi-cell-sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={ledgerRows(rows).length > 0 && ledgerRows(rows).every(r => paySel.has(r.id))} onChange={e => setPaySel(e.target.checked ? new Set(ledgerRows(rows).map(r => r.id)) : new Set())}/> Select all shown ({ledgerRows(rows).length})</label>
            {paySel.size > 0 && <span className="safi-cell-sub">{paySel.size} selected · KES {D.payments.filter(x => paySel.has(x.id)).reduce((a, x) => a + (Number(x.amount) || 0), 0).toLocaleString()}</span>}
            {paySel.size > 0 && <Button kind="ghost" size="sm" onClick={() => setPaySel(new Set())}>Clear</Button>}
            {paySel.size > 0 && <Button kind="ghost" size="sm" icon="alert" onClick={() => window.safiPinConfirm({ title: `Delete ${paySel.size} payment${paySel.size === 1 ? '' : 's'}?`, body: 'Use this for test data. Each order goes back to owing the deleted amount. Removed on every laptop at the next sync. This cannot be undone.', confirmLabel: 'Delete payments', onConfirm: () => { const n = window.SAFI_STORE.removePayments([...paySel]); setPaySel(new Set()); toast(`${n} payment${n === 1 ? '' : 's'} deleted`, 'success'); } })}><span style={{ color: 'var(--red)' }}>Delete selected</span></Button>}
          </div>
        )}
        <Table
          cols={[
            ...(isManagement ? [{ label: '', render: r => <input type="checkbox" checked={paySel.has(r.id)} onClick={e => e.stopPropagation()} onChange={e => { const n = new Set(paySel); e.target.checked ? n.add(r.id) : n.delete(r.id); setPaySel(n); }}/> }] : []),
            { label: 'Date', render: r => <span className="safi-cell-sub">{dm(r.date)}</span> },
            { label: 'Order #', render: r => <span className="safi-mono safi-cell-strong">{orderNo(r.order)}</span> },
            { label: 'Customer', render: r => r.customer || '—' },
            { label: 'Method', render: r => <MethodBadge method={r.method}/> },
            { label: 'Amount', render: r => <span className="safi-mono safi-cell-strong">{money(r.amount)}</span> },
            { label: 'Txn code', render: r => r.txn ? <span className="safi-mono">{r.txn}</span> : <span className="safi-cell-sub">—</span> },
            { label: 'Status', render: r => r.verified ? <span className="safi-pill safi-pill--green"><Icon name="check" size={10}/> {t('verified', lang)}</span> : <span className="safi-pill safi-pill--amber">⚠ {t('unverified', lang)}</span> },
            { label: '', render: r => {
                if (!r.verified) return isManagement
                  ? <button className="safi-rowlink" onClick={() => { setVPin(''); setPinFor(r); }}>{t('verify', lang)} →</button>
                  : <span className="safi-cell-sub" title="Only Management can verify payments">🔒 Mgmt</span>;
                if (r.stmtAmount == null) return <span title={r.verifiedBy === 'manual' ? 'Verified manually (PIN)' : 'Verified'}><span className="safi-tick safi-tick--full safi-vtick"><svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 6.4l2.3 2.3 4.7-5" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg></span></span>;
                const d = Math.round(r.stmtAmount - safiCodeTotal(r));
                if (d === 0) return <span title={`Statement KES ${r.stmtAmount.toLocaleString()}`}><span className="safi-tick safi-tick--full safi-vtick"><svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 6.4l2.3 2.3 4.7-5" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg></span></span>;
                return <span className={`safi-vres safi-vres--${d > 0 ? 'up' : 'down'}`} title={`Statement shows KES ${r.stmtAmount.toLocaleString()}`}>{d > 0 ? '+' : '−'}{Math.abs(d).toLocaleString()}</span>;
              } },
          ]}
          rows={ledgerRows(rows)}
          empty={diffF ? 'No payments of this kind in this period.' : qq ? `No payments match "${q.trim()}" in this period.` : D.payments.length ? 'No payments in this period.' : 'No payments yet.'}
        />
      </Card>
        {frozenHere && <div className="safi-frozen__veil"><span className="safi-frozen__ico"><Icon name="lock" size={22}/></span><b>{rangeMonths.filter(k => frozen.includes(k)).map(monthName).join(', ')} {rangeMonths.filter(k => frozen.includes(k)).length > 1 ? 'are' : 'is'} closed</b><span>Management has frozen this month. Ask Management to reopen it if you need to see or record something.</span><Button kind="primary" onClick={() => setPer('this')}>Back to {monthTag(0)}</Button></div>}
      </div>

      {preset ? (() => {
        const sum = (m) => rows.filter(r => !m || r.method === m).reduce((s, r) => s + (r.amount || 0), 0);
        const cnt = (m) => rows.filter(r => !m || r.method === m).length;
        return (
          <Card title="Collected today" action={<span className="safi-cell-sub">Payments on orders delivered / collected today</span>}>
            <div className="safi-diffsum">
              <div className="safi-diffsum__t is-up"><span>Total collected</span><b className="safi-mono">{money(sum())}</b><span className="safi-cell-sub">{cnt()} payment{cnt() === 1 ? '' : 's'}</span></div>
              <div className="safi-diffsum__t"><span>Bank</span><b className="safi-mono">{money(sum('bank'))}</b><span className="safi-cell-sub">{cnt('bank')} payment{cnt('bank') === 1 ? '' : 's'}</span></div>
              <div className="safi-diffsum__t"><span>M-Pesa</span><b className="safi-mono">{money(sum('mpesa'))}</b><span className="safi-cell-sub">{cnt('mpesa')} payment{cnt('mpesa') === 1 ? '' : 's'}</span></div>
            </div>
          </Card>
        );
      })() : (() => {
        const diffs = rows.filter(r => r.verified && r.stmtAmount != null).map(r => ({ r, d: Math.round(r.stmtAmount - safiCodeTotal(r)) }));
        const short = diffs.filter(x => x.d < 0), over = diffs.filter(x => x.d > 0), exact = diffs.filter(x => x.d === 0);
        const sumS = short.reduce((s, x) => s + x.d, 0), sumO = over.reduce((s, x) => s + x.d, 0);
        return (
          <Card title="Statement differences" action={<span className="safi-cell-sub">Verified payments in this list · statement minus recorded</span>}>
            <div className="safi-diffsum">
              <div className={`safi-diffsum__t is-down is-click${diffF === 'short' ? ' is-picked' : ''}`} onClick={() => pickDiff('short')} title="Show these payments"><span>Short-paid (−)</span><b className="safi-mono">−{Math.abs(sumS).toLocaleString()}</b><span className="safi-cell-sub">{short.length} payment{short.length === 1 ? '' : 's'}</span></div>
              <div className={`safi-diffsum__t is-up is-click${diffF === 'over' ? ' is-picked' : ''}`} onClick={() => pickDiff('over')} title="Show these payments"><span>Over-paid (+)</span><b className="safi-mono">+{sumO.toLocaleString()}</b><span className="safi-cell-sub">{over.length} payment{over.length === 1 ? '' : 's'}</span></div>
              <div className={`safi-diffsum__t is-click${diffF === 'exact' ? ' is-picked' : ''}`} onClick={() => pickDiff('exact')} title="Show payments that matched exactly"><span>Net difference</span><b className="safi-mono">{sumS + sumO > 0 ? '+' : sumS + sumO < 0 ? '−' : ''}{Math.abs(sumS + sumO).toLocaleString()}</b><span className="safi-cell-sub">{exact.length} matched exactly</span></div>
            </div>
          </Card>
        );
      })()}

      <Modal open={!!pinFor} onClose={() => setPinFor(null)} title={pinFor ? `Verify manually · ${orderNo(pinFor.order)}` : ''} width={420}
        footer={<>
          <Button kind="ghost" onClick={() => setPinFor(null)}>Cancel</Button>
          <Button kind="primary" icon="check" onClick={() => {
            if (String(vPin) !== String(window.__safiOwnerPin || '')) { toast('Wrong Management PIN', 'error'); return; }
            window.SAFI_STORE.verifyPayment(pinFor.id, { manual: true });
            toast('Verified'); setPinFor(null);
          }}>Verify</Button>
        </>}>
        {pinFor && <div className="safi-form">
          <p className="safi-cell-sub" style={{ margin: 0 }}>{pinFor.customer} · {pinFor.method === 'bank' ? 'Bank' : 'M-Pesa'} · KES {Number(pinFor.amount).toLocaleString()} · code {pinFor.txn}</p>
          <p className="safi-cell-sub" style={{ margin: 0 }}>Verifying without a statement. Confirm you have checked this code yourself.</p>
          <MgmtPinField value={vPin} onChange={setVPin}/>
        </div>}
      </Modal>
    </>
  );
}

// ─── Packages & Discounts ─────────────────────────────────────────────────
function PackagesScreen({ lang, money, role }) {
  const canEdit = role !== 'frontdesk';
  const D = useStore();
  const [showAdd, setShowAdd] = useStateFD(false);
  const [pkg, setPkg] = useStateFD({ name: '', target: 'normal', period: 'month', price: '', includes: '' });

  function submit() {
    if (!pkg.name || !pkg.price) { toast('Name and price required', 'error'); return; }
    window.SAFI_STORE.addPackage({ ...pkg, price: parseFloat(pkg.price) });
    toast(`${pkg.name} added`, 'success');
    setPkg({ name: '', target: 'normal', period: 'month', price: '', includes: '' });
    setShowAdd(false);
  }

  return (
    <>
      <Topbar
        title={t('nav_packages', lang)}
        subtitle={canEdit ? 'Subscription bundles for students, families, and corporate clients.' : 'Packages set by management. Ask management to add or change one.'}
        right={canEdit ? <>
          <Button kind="primary" icon="plus" onClick={() => setShowAdd(true)}>New package</Button>
        </> : null}
      />

      <div className="safi-grid safi-grid--3">
        {D.packages.filter(p => canEdit || p.active).map(p => (
          <div key={p.id} className={`safi-pkg ${!p.active ? 'is-inactive' : ''}`}>
            <div className="safi-pkg__hd">
              <span className={`safi-pkg__period safi-pkg__period--${p.period}`}>{p.period.toUpperCase()}</span>
              <GroupBadge group={p.target}/>
            </div>
            <h3 className="safi-pkg__name">{p.name}</h3>
            <div className="safi-pkg__price"><span className="safi-mono">{money(p.price)}</span><span className="safi-pkg__per">/ {p.period}</span></div>
            <p className="safi-pkg__inc">{p.includes}</p>
            <div className="safi-pkg__foot">
              <span>{p.subscribers || 0} subscribers</span>
              {canEdit && <button className="safi-pkg__edit" onClick={() => window.SAFI_STORE.updatePackage(p.id, { active: !p.active })}>{p.active ? 'Pause →' : 'Activate →'}</button>}
            </div>
          </div>
        ))}
        {canEdit && <div className="safi-pkg safi-pkg--add" onClick={() => setShowAdd(true)}>
          <Icon name="plus" size={28}/>
          <span>Create a new package</span>
          <p>Bundle services for repeat customers — monthly, weekly, or one-off.</p>
        </div>}
      </div>

      <Card title={canEdit ? "Discount codes" : "Active discount codes"} action={<span className="safi-cell-sub">{canEdit ? "Switch a code on to let Front Desk pick it in New Order" : "Pick a code in New Order → Summary → Discount"}</span>}>
        <Table
          cols={[
            { label: 'Name', render: r => <b>{r.name}</b> },
            { label: 'Code', render: r => <span className="safi-mono safi-tag safi-tag--blue">{r.code}</span> },
            { label: 'Value', render: r => <b>{r.type === 'pct' ? `-${r.value}%` : `-${money(r.value)}`}</b> },
            { label: 'Expires', render: r => r.expires },
            { label: 'Times used', render: r => r.uses || 0 },
            { label: 'Status', render: r => canEdit
              ? <label className="safi-toggle"><input type="checkbox" checked={r.active !== false} onChange={e => { window.SAFI_STORE.setDiscountActive(r.id, e.target.checked); toast(`${r.code} ${e.target.checked ? 'on' : 'off'}`); }}/><span/><b>{r.active !== false ? 'On' : 'Off'}</b></label>
              : <span className={`safi-pill safi-pill--${r.active !== false ? 'green' : 'gray'}`}>{r.active !== false ? 'On' : 'Off'}</span> },
          ]}
          rows={canEdit ? D.discounts : (D.discounts || []).filter(x => x.active !== false)}
          empty="No discounts."
        />
      </Card>

      <Modal open={canEdit && showAdd} onClose={() => setShowAdd(false)} title="New package"
        footer={<>
          <Button kind="ghost" onClick={() => setShowAdd(false)}>Cancel</Button>
          <Button kind="primary" icon="check" onClick={submit}>Create package</Button>
        </>}>
        <div className="safi-form">
          <label>Name<input className="safi-input" value={pkg.name} onChange={e => setPkg({ ...pkg, name: e.target.value })} placeholder="e.g. Hostel Weekly"/></label>
          <label>Target tier
            <div className="safi-seg">
              {['student', 'normal', 'corporate'].map(g => (
                <button key={g} className={`safi-seg__btn ${pkg.target === g ? 'is-active' : ''}`} onClick={() => setPkg({ ...pkg, target: g })}>{g[0].toUpperCase() + g.slice(1)}</button>
              ))}
            </div>
          </label>
          <label>Period
            <div className="safi-seg">
              {['week', 'month'].map(p => (
                <button key={p} className={`safi-seg__btn ${pkg.period === p ? 'is-active' : ''}`} onClick={() => setPkg({ ...pkg, period: p })}>{p[0].toUpperCase() + p.slice(1)}</button>
              ))}
            </div>
          </label>
          <label>Price (KES)<input type="number" className="safi-input safi-mono" value={pkg.price} onChange={e => setPkg({ ...pkg, price: e.target.value })}/></label>
          <label>What's included<input className="safi-input" value={pkg.includes} onChange={e => setPkg({ ...pkg, includes: e.target.value })} placeholder="e.g. 15 kg wash & fold"/></label>
        </div>
      </Modal>
    </>
  );
}

// ─── Issues board ─────────────────────────────────────────────────────────
function IssuesScreen({ lang }) {
  const D = useStore();
  const [tab, setTab] = useStateFD('all');
  const [form, setForm] = useStateFD({ subject: '', order: '', priority: 'medium', details: '' });

  const rows = D.issues.filter(i => tab === 'all' || i.status === tab);
  const counts = ['open', 'in-review', 'resolved'].map(s => ({ s, n: D.issues.filter(i => i.status === s).length }));

  function submit() {
    if (!form.subject.trim()) { toast('Subject required', 'error'); return; }
    window.SAFI_STORE.addIssue({ ...form, raisedBy: window.SAFI_STORE.getCurrentStaff().name });
    toast('Issue raised', 'success');
    setForm({ subject: '', order: '', priority: 'medium', details: '' });
  }

  return (
    <>
      <Topbar
        title={t('nav_issues', lang)}
        subtitle="Raise & track problems — customer complaints, equipment, missing items."
      />

      <div className="safi-grid safi-grid--3">
        {counts.map(({ s, n }) => (
          <div key={s} className={`safi-stat safi-stat--issue safi-stat--${s}`}>
            <div className="safi-stat__label">{s.replace('-', ' ')}</div>
            <div className="safi-stat__value">{n}</div>
          </div>
        ))}
      </div>

      <Card title="Raise an issue">
        <div className="safi-issue-form">
          <div className="safi-issue-form__group safi-issue-form__group--wide">
            <label>{t('subject', lang)}</label>
            <input className="safi-input" placeholder="What happened?" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })}/>
          </div>
          <div className="safi-issue-form__group">
            <label>Related order (optional)</label>
            <OrderPicker D={D} value={form.order} onPick={(o) => setForm({ ...form, order: o ? o.id : '', amount: o && !form.amount ? String(Math.max(0, (o.total || 0) - (o.paid || 0))) : form.amount })}/>
          </div>
          <div className="safi-issue-form__group">
            <label>{t('priority', lang)}</label>
            <div className="safi-seg">
              {['low', 'medium', 'high'].map(p => (
                <button key={p} className={`safi-seg__btn ${form.priority === p ? 'is-active' : ''}`} onClick={() => setForm({ ...form, priority: p })}>{p[0].toUpperCase() + p.slice(1)}</button>
              ))}
            </div>
          </div>
          <div className="safi-issue-form__group safi-issue-form__group--wide">
            <label>Details</label>
            <textarea className="safi-textarea" placeholder="Describe the issue, expected outcome, customer reaction…" value={form.details} onChange={e => setForm({ ...form, details: e.target.value })}/>
          </div>
          <Button kind="primary" icon="alert" onClick={submit}>Submit issue</Button>
        </div>
      </Card>

      <Card pad={false} title="All issues" action={
        <div className="safi-tabs">
          {['all', 'open', 'in-review', 'resolved'].map(x => (
            <button key={x} className={`safi-tabs__btn ${tab === x ? 'is-active' : ''}`} onClick={() => setTab(x)}>{x === 'all' ? 'All' : x}</button>
          ))}
        </div>
      }>
        <Table
          cols={[
            { label: 'Date', render: r => <span className="safi-cell-sub">{dmy(r.date)}</span> },
            { label: 'Subject', render: r => <b>{r.subject}</b> },
            { label: 'Raised by', render: r => r.raisedBy },
            { label: 'Order', render: r => r.order ? <span className="safi-mono">{orderNo(r.order)}</span> : <span className="safi-cell-sub">—</span> },
            { label: 'Priority', render: r => <span className={`safi-tag safi-tag--${r.priority === 'high' ? 'red' : r.priority === 'medium' ? 'amber' : 'gray'}`}>{r.priority}</span> },
            { label: 'Status', render: r => <span className={`safi-pill safi-pill--${r.status === 'open' ? 'red' : r.status === 'in-review' ? 'amber' : 'green'}`}><span className="safi-pill__dot"/>{r.status}</span> },
            { label: '', render: r => (
              <select className="safi-mini-select" value={r.status} onChange={e => { window.SAFI_STORE.updateIssue(r.id, { status: e.target.value }); toast('Status updated'); }}>
                <option value="open">Open</option>
                <option value="in-review">In review</option>
                <option value="resolved">Resolved</option>
              </select>
            )},
          ]}
          rows={rows}
          empty="No issues raised."
        />
      </Card>
    </>
  );
}

// ─── Shift open / close ────────────────────────────────────────
// Counting the drawer at a known moment is what makes cash checkable at all. Framed as
// handover, because that is what it is — the attendant signs for the float and signs it
// back out. The comparison against expected happens out of sight.
function ShiftModal({ open, onClose, money }) {
  const D = useStore();
  const sh = window.SAFI_STORE.getOpenShift();
  const [float_, setFloat] = useStateFD(0);
  const [counted, setCounted] = useStateFD('');
  const [note, setNote] = useStateFD('');

  useEffectFD(() => { if (open) { setFloat(0); setCounted(''); setNote(''); } }, [open]);

  const staff = window.SAFI_STORE.getCurrentStaff();

  if (sh) {
    return (
      <Modal open={open} onClose={onClose} title="Close shift" width={420}
        footer={<>
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button kind="primary" icon="check" disabled={counted === ''} onClick={() => {
            window.SAFI_STORE.closeShift({ declaredCash: Number(counted) || 0, note });
            toast('Shift closed', 'success');
            if ((window.SAFI_STORE.get().settings || {}).lockEnabled && window.safiLock) setTimeout(() => window.safiLock('Shift closed'), 600);
            onClose();
          }}>Close shift</Button>
        </>}>
        <div className="safi-form">
          <div className="safi-mini-cust__row"><span>Attendant</span><b>{(D.staff.find(s => s.id === sh.staff) || staff).name}</b></div>
          <div className="safi-mini-cust__row"><span>Opened</span><b>{sh.openedAtLabel}</b></div>
          {(() => { const day = SAFI_TIME.day(); const P = { from: day, to: day }; const T = hoRiderTotals(D, P.from, P.to);
            const shopN = D.orders.filter(o => o.handover && o.handover.how === 'shop' && String(o.handover.at || '').startsWith(day)).length;
            const del = T.reduce((a, r) => a + r.delivered, 0), outN = D.orders.filter(o => o.status === 'ready' && o.handover && o.handover.how === 'rider' && !o.handover.deliveredAt).length;
            const fail = T.reduce((a, r) => a + r.failed, 0), wait = D.orders.filter(o => o.status === 'ready' && hoOpen(o) && hoTracked(o)).length;
            return <div className="safi-ho__shift">
              <b>Hand-overs today</b>
              <div className="safi-mini-cust__row"><span>Delivered by riders · collected at shop</span><b>{del} · {shopN}</b></div>
              {fail > 0 && <div className="safi-mini-cust__row"><span>Failed deliveries</span><b>{fail}</b></div>}
              <div className="safi-mini-cust__row"><span>Still out with riders</span><b className={outN ? 'safi-rb__owe' : ''}>{outN}</b></div>
              <div className="safi-mini-cust__row"><span>Ready, hand-over not recorded</span><b className={wait ? 'safi-rb__owe' : ''}>{wait}</b></div>
            </div>; })()}
          <div className="safi-mini-cust__row"><span>Opening float</span><b className="safi-mono">{money(sh.openingFloat)}</b></div>
          <label>Cash counted in the drawer now
            <input className="safi-input safi-mono" inputMode="numeric" value={counted} placeholder="0"
              autoFocus onChange={e => setCounted(e.target.value.replace(/[^\d]/g, ''))}/>
          </label>
          <label>Note (optional)
            <input className="safi-input" value={note} placeholder="Anything unusual today"
              onChange={e => setNote(e.target.value)}/>
          </label>
          <p className="safi-hint">Count the notes and coins and enter the figure. Do not work it out from the orders.</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Open shift" width={400}
      footer={<>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="primary" icon="check" onClick={() => {
          window.SAFI_STORE.openShift({ openingFloat: Number(float_) || 0 });
          toast('Shift open — karibu', 'success');
          onClose();
        }}>Open shift</Button>
      </>}>
      <div className="safi-form">
        <div className="safi-mini-cust__row"><span>Attendant</span><b>{staff.name}</b></div>
        <label>Opening float in the drawer
          <input className="safi-input safi-mono" inputMode="numeric" value={float_} autoFocus
            onChange={e => setFloat(e.target.value.replace(/[^\d]/g, ''))}/>
        </label>
        <p className="safi-hint">Count the float before the first customer. You will count again at close.</p>
      </div>
    </Modal>
  );
}

Object.assign(window, { HandOversCard, FrontDeskDashboard, NewOrder, OrdersQueue, OrderDetail, Receipt, CustomersScreen, PaymentsScreen, PackagesScreen, IssuesScreen, AddCustomerModal, PaymentModal, ShiftModal });
