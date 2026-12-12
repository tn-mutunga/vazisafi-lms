// Note numbers are built from the order id (SF-2431-YG-02); hide the laptop code on screen and paper.
const serialNo = (s) => String(s || '').replace(/-[A-Z]{2}(-\d+)$/, '$1').replace(/-[A-Z]{2}$/, '');
// Vazi Safi — job card + delivery note
//
// One A4 sheet, tear line across the middle:
//
//   TOP  — job card. Stays with the garments through the shop. Order number, client
//          number for the day, tag, item list with a blank notes column, stage sign-off
//          boxes, and a DUE BACK line filled in by hand.
//   FOOT — delivery note. Leaves with the rider, comes back to the office. Same serial
//          (order number + client number), the amount to collect, and hand-written fields
//          for what was actually received. Rider pay settles against returned notes.
const { useState: useStateDC, useMemo: useMemoDC } = React;

const STAGES_JC = ['Washing', 'Drying', 'Ironing', 'Folding', 'Ready', 'Delivery'];
const nowStamp = () => new Date().toLocaleString('en-KE', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});
const clientNo = (o) => o.queueNo ? String(o.queueNo).padStart(2, '0') : '—';

// ─── Job card (top half) ──────────────────────────────────────────────────
function JobCard({ order, card, D, shop }) {
  const c = D.customers.find(x => x.id === order.customer);
  const svcName = (id) => D.services.find(s => s.id === id)?.name || id;
  const rider = D.staff.find(s => s.id === card?.rider);

  return (
    <section className="safi-jc">
      <header className="safi-jc__hd">
        <div>
          <div className="safi-jc__shop">{shop?.name || 'VAZI SAFI LAUNDRY'}</div>
          <div className="safi-jc__kind">Job card — stays with the garments</div>
        </div>
        <div className="safi-jc__ids">
          <div><span>Order · Client no.</span><b className="safi-mono">{card?.serial ? serialNo(card.serial) : orderNo(order.id)}</b></div>
          <div><span>Tag no.</span><b className="safi-mono">{order.tag || '—'}</b></div>
        </div>
      </header>

      <div className="safi-jc__row">
        <div className="safi-jc__f safi-jc__f--wide">
          <span>Customer</span>
          <b>{c?.name || 'Walk-in customer'}</b>
        </div>
        <div className="safi-jc__f"><span>Client no. today</span><b className="safi-mono">{clientNo(order)}</b></div>
        <div className="safi-jc__f"><span>Phone</span><b className="safi-mono">{c ? (window.SAFI_PHONE ? SAFI_PHONE(c.prefix || '+254', c.phone) : c.phone) : '—'}</b></div>
      </div>
      <div className="safi-jc__row">
        <div className="safi-jc__f"><span>Taken in</span><b>{(() => { const v = String(order.in || ''); return v.length >= 16 ? `${v.slice(8, 10)}-${v.slice(5, 7)}-${v.slice(2, 4)} ${v.slice(11, 16)}` : v; })()}</b></div>
        <div className="safi-jc__f"><span>Due back</span><b>{(() => { let v = String(order.due || ''); if (!v && order.in) { const d = new Date(String(order.in).replace(' ', 'T')); d.setHours(d.getHours() + 24); v = SAFI_TIME.stamp(d); } return v.length >= 16 ? `${v.slice(8, 10)}-${v.slice(5, 7)}-${v.slice(2, 4)} ${v.slice(11, 16)}` : (v || '—'); })()}</b></div>
        <div className="safi-jc__f"><span>Attendant</span><b>{(D.staff.find(s => s.id === (order.cashier || D.currentStaffId)) || D.staff[0])?.name || '—'}</b></div>
        <div className="safi-jc__f"><span>Total</span><b className="safi-mono">KES {Math.round(order.total).toLocaleString('en-KE')}</b></div>
      </div>

      <table className="safi-jc__items">
        <thead><tr><th>Item</th><th>Qty</th><th>Notes</th></tr></thead>
        <tbody>
          {order.items.map((it, i) => (
            <tr key={i}>
              <td>{it.subtype || svcName(it.svc)}{it.free ? ' (free)' : ''}</td>
              <td className="safi-mono">{it.qty}</td>
              <td className="safi-jc__blank"/>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="safi-jc__stages">
        <div className="safi-jc__stages-t">Sign off each stage</div>
        <div className="safi-jc__stages-grid">
          {STAGES_JC.map(s => (
            <div key={s}><span>{s}</span><i/></div>
          ))}
        </div>
      </div>

      {order.notes && <div className="safi-jc__note"><span>Special instructions</span>{order.notes}</div>}

      <footer className="safi-jc__ft">
        <span>{rider ? `For delivery by ${rider.name}.` : 'For collection at the shop.'}</span>
        <span>Printed {(() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${String(d.getFullYear()).slice(2)} ${p(d.getHours())}:${p(d.getMinutes())}`; })()}</span>
      </footer>
    </section>
  );
}

// ─── Delivery note (bottom half) ──────────────────────────────────────────
function DeliveryNote({ order, card, D, shop }) {
  const c = D.customers.find(x => x.id === order.customer);
  const d = card?.dispatch ? D.dispatch.find(x => x.id === card.dispatch) : null;
  const rider = D.staff.find(s => s.id === card?.rider);
  const payTo = D.settings?.payTo || '';
  const due = card ? card.amountDue : Math.max(0, (order.total || 0) - (order.paid || 0));

  return (
    <section className="safi-dn">
      <header className="safi-dn__hd">
        <div>
          <div className="safi-dn__shop">{shop?.name || 'VAZI SAFI LAUNDRY'}</div>
          <div className="safi-dn__kind">Delivery note — rider returns this to the office</div>
        </div>
        <div className="safi-dn__serial">
          <span>Note no.</span>
          <b>{card?.serial ? serialNo(card.serial) : orderNo(order.id)}</b>
        </div>
      </header>

      <div className="safi-dn__grid">
        <div><span>Order / receipt</span><b className="safi-mono">{orderNo(order.id)}</b></div>
        <div><span>Client no. today</span><b className="safi-mono">{clientNo(order)}</b></div>
        <div><span>Tag no.</span><b className="safi-mono">{order.tag || '—'}</b></div>
        <div><span>Rider</span><b>{rider?.name || '—'}</b></div>
      </div>

      <div className="safi-dn__cust">
        <div className="safi-dn__cust-name">{c?.name || 'Walk-in customer'}</div>
        <div className="safi-mono">{c ? (window.SAFI_PHONE ? SAFI_PHONE(c.prefix || '+254', c.phone) : c.phone) : ''}</div>
        <div>{d?.address || c?.residence || '—'}{d?.area ? ` · ${d.area}` : ''}</div>
        {d?.slotStart && <div className="safi-dn__slot">Slot {d.slotStart} – {d.slotEnd}</div>}
      </div>

      {due > 0 ? (
        <div className="safi-dn__due">
          <span>COLLECT ON DELIVERY</span>
          <b className="safi-mono">KES {Math.round(due).toLocaleString('en-KE')}</b>
        </div>
      ) : (
        <div className="safi-dn__due safi-dn__due--paid">
          <span>ALREADY PAID IN FULL</span>
          <b>COLLECT NOTHING</b>
        </div>
      )}

      {payTo && (
        <div className="safi-dn__payto">
          M-Pesa goes to <b className="safi-mono">{payTo}</b>{D.settings?.payToName ? ` · ${D.settings.payToName}` : ''} only. Never to a personal number.
        </div>
      )}

      <div className="safi-dn__fill">
        <div className="safi-dn__fill-t">Rider completes on delivery</div>
        <div className="safi-dn__fill-grid">
          <label>Amount received<i/></label>
          <label className="safi-dn__method">Paid by <span><i/>Cash</span><span><i/>M-Pesa</span><span><i/>Bank</span></label>
          <label>M-Pesa / bank code<i/></label>
          <label>Date &amp; time delivered<i/></label>
          <label className="safi-dn__fill-wide">Received by — name &amp; signature<i/></label>
        </div>
      </div>

      <footer className="safi-dn__ft">
        <span>Surrender this note to the office on return. Rider payment is made against returned notes only.
        {D.settings?.ownerPhone ? ` Queries: ${D.settings.ownerPhone}.` : ''}</span>
        <span>Printed {(() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${String(d.getFullYear()).slice(2)} ${p(d.getHours())}:${p(d.getMinutes())}`; })()}</span>
      </footer>
    </section>
  );
}

// ─── The printable sheet ──────────────────────────────────────────────────
function JobCardSheet({ orderId, setView, shop, lang }) {
  const D = useStore();
  const order = D.orders.find(o => o.id === orderId) || D.orders[0];
  if (!order) return <Topbar title="Job card" subtitle="No order selected."/>;

  const card = window.SAFI_STORE.getCardForOrder(order.id)
    || window.SAFI_STORE.issueDeliveryCard(order.id);
  // Paper size is per laptop: the shop's thermal printer uses the 80mm roll.
  const [paper, setPaper] = useStateDC('80') /* always opens on the 80mm roll; A4 only for this one print */;
  const pick = (p) => setPaper(p);
  // Job card: up to 10 prints (plus any Management allows). Delivery note: once only (it is the rider's cash record).
  const jcUsed = window.SAFI_STORE.printCount('jobcard', order.id);
  const jcMax = window.SAFI_STORE.printsAllowed('jobcard', order.id);
  const dnDone = window.SAFI_STORE.printCount('delivery', order.id) >= window.SAFI_STORE.printsAllowed('delivery', order.id);

  return (
    <>
      <Topbar
        title="Job card & delivery note"
        subtitle={paper === '80' ? '80mm roll: job card first, cut at the line, then the delivery note. Job card stays with the garments, delivery note goes with the rider.' : 'One A4 sheet, tear along the dashed line. Job card stays with the garments, delivery note goes with the rider.'}
        right={<>
          <div className="safi-seg">{[['80', '80mm roll'], ['a4', 'A4 sheet']].map(([k, l]) => <button key={k} className={`safi-seg__btn ${paper === k ? 'is-active' : ''}`} onClick={() => pick(k)}>{l}</button>)}</div>
          <Button kind="ghost" onClick={() => setView('receipt')}>← Receipt</Button>
          <Button kind="ghost" onClick={() => setView('order-detail')}>Order</Button>
          {jcUsed >= jcMax
            ? <Button kind="ghost" icon="lock" onClick={() => toast(`The job card has been printed ${jcUsed} times, the maximum. Management can allow more on the order page (Print permissions).`, 'error')}>Printed {jcUsed} of {jcMax}</Button>
            : <Button kind="primary" icon="print" onClick={() => { window.SAFI_STORE.logPrint('jobcard', order.id); if (!dnDone) window.SAFI_STORE.logPrint('delivery', order.id); if (paper === '80') window.fitRollPages(); else { const o = document.getElementById('safi-roll-pages'); if (o) o.remove(); } window.print(); }}>Print {jcUsed ? `(${jcUsed + 1} of ${jcMax})` : ''}</Button>}
        </>}
      />
      <div className={`safi-jcsheet ${paper === '80' ? 'safi-jcsheet--roll' : ''}`} id="safi-print-area">
        <JobCard order={order} card={card} D={D} shop={shop}/>
        {!dnDone && <div className="safi-tear"><span>{paper === '80' ? '✂ cut here' : 'tear here'}</span></div>}
        {!dnDone ? <DeliveryNote order={order} card={card} D={D} shop={shop}/> : <p className="safi-cell-sub safi-noprint" style={{ textAlign: 'center', marginTop: 12 }}>Delivery note already printed once. This copy is the job card only.</p>}
      </div>
    </>
  );
}

// ─── Settlement (Management) ──────────────────────────────────────────────
// v2.7.1 — "Riders" (was Rider notes). Built from the hand-over record on each order
// (who took it out, delivered or not) and the order's own balance, so a payment or a
// delivery shows here at once. The old paper delivery notes only cleared when someone
// pressed "Note returned", which nobody did, so every note stayed "not returned" at the
// amount printed on it, even after the order was delivered and paid.
function RiderCardsScreen({ setView, setActiveOrderId, money }) {
  const D = useStore();
  const [tab, setTab] = useStateDC('out');
  const month = SAFI_TIME.day().slice(0, 7);
  const staffName = (id) => D.staff.find(s => s.id === id)?.name || '—';
  const custName = (id) => D.customers.find(c => c.id === id)?.name || 'No name';
  const bal = (o) => Math.max(0, Math.round((Number(o.total) || 0) - (Number(o.paid) || 0)));
  const when = (v) => { v = String(v || ''); return v.length >= 16 ? `${v.slice(8, 10)}-${v.slice(5, 7)} ${v.slice(11, 16)}` : v || '—'; };

  const riderOrders = (D.orders || []).filter(o => o.handover && o.handover.how === 'rider' && o.handover.by && !o.refunded && !o.rewashOf);
  const isOut = (o) => !o.handover.deliveredAt && o.status !== 'collected';
  const outList = riderOrders.filter(isOut).sort((a, b) => String(b.handover.at || '').localeCompare(String(a.handover.at || '')));
  const unpaidList = riderOrders.filter(o => !isOut(o) && bal(o) > 0).sort((a, b) => String(b.handover.deliveredAt || '').localeCompare(String(a.handover.deliveredAt || '')));

  const byRider = useMemoDC(() => {
    const ids = [...new Set(riderOrders.map(o => o.handover.by))];
    return ids.map(r => {
      const mine = riderOrders.filter(o => o.handover.by === r);
      const out = mine.filter(isOut);
      const unpaid = mine.filter(o => !isOut(o) && bal(o) > 0);
      return {
        rider: r, name: staffName(r),
        taken: mine.filter(o => String(o.handover.at || '').slice(0, 7) === month).length,
        delivered: mine.filter(o => !isOut(o) && String(o.handover.deliveredAt || o.handover.at || '').slice(0, 7) === month).length,
        out: out.length, outBal: out.reduce((n, o) => n + bal(o), 0),
        unpaid: unpaid.length, unpaidBal: unpaid.reduce((n, o) => n + bal(o), 0),
      };
    }).sort((a, b) => b.out - a.out || b.taken - a.taken);
  }, [D.orders, D.staff]);

  const openOrder = (id) => { setActiveOrderId(id); setView('order-detail'); };
  const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' });

  return (
    <>
      <Topbar title="Riders" subtitle="Orders taken out by each rider: still out, delivered, and what is still owed on them."/>

      <div className="safi-stat-row">
        <StatCard label="Orders out with riders" value={outList.length} icon="truck"/>
        <StatCard label="Balance on orders out" value={money(outList.reduce((n, o) => n + bal(o), 0))} icon="wallet"/>
        <StatCard label="Delivered, still unpaid" value={unpaidList.length} icon="alert"/>
        <StatCard label="Unpaid on delivered orders" value={money(unpaidList.reduce((n, o) => n + bal(o), 0))} icon="wallet"/>
      </div>

      {window.HandOversCard ? <window.HandOversCard setView={setView} setActiveOrderId={setActiveOrderId}/> : null}

      <Card title="Rider position" action={<span className="safi-hint">Taken out and delivered: {monthName}. Still out and unpaid: any date.</span>} pad={false}>
        <Table
          cols={[
            { label: 'Rider', render: r => <b>{r.name}</b> },
            { label: 'Orders taken out', render: r => r.taken },
            { label: 'Delivered', render: r => r.delivered },
            { label: 'Still out', render: r => r.out ? <span className="safi-neg"><b>{r.out}</b></span> : '—' },
            { label: 'Balance on orders out', render: r => <span className="safi-mono">{money(r.outBal)}</span> },
            { label: 'Delivered, unpaid', render: r => r.unpaidBal > 0
              ? <span className="safi-mono safi-neg">{money(r.unpaidBal)} · {r.unpaid}</span>
              : <span className="safi-mono">{money(0)}</span> },
            { label: 'All settled?', render: r => r.out === 0 && r.unpaidBal === 0
              ? <span className="safi-pill safi-pill--green">Yes</span>
              : <span className="safi-pill safi-pill--red">Not yet</span> },
          ]}
          rows={byRider}
          empty="No orders sent with a rider yet."
        />
      </Card>

      <div className="safi-tabs">
        {[['out', `Out with riders (${outList.length})`], ['unpaid', `Delivered, unpaid (${unpaidList.length})`]].map(([k, l]) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      <Card title={tab === 'out' ? 'Orders out with riders' : 'Delivered, still unpaid'} pad={false}>
        <Table
          cols={[
            { label: 'Order', render: o => <b className="safi-mono">{orderNo(o.id)}</b> },
            { label: 'Customer', render: o => custName(o.customer) },
            { label: 'Rider', render: o => staffName(o.handover.by) },
            { label: tab === 'out' ? 'Sent out' : 'Delivered', render: o => when(tab === 'out' ? o.handover.at : o.handover.deliveredAt) },
            { label: 'Total', render: o => <span className="safi-mono">{money(o.total)}</span> },
            { label: 'Balance', render: o => bal(o) > 0 ? <span className="safi-mono safi-neg">{money(bal(o))}</span> : <span className="safi-pill safi-pill--green">Paid</span> },
            { label: '', render: o => <button className="safi-rowlink" onClick={() => openOrder(o.id)}>Open</button> },
          ]}
          rows={tab === 'out' ? outList : unpaidList}
          empty={tab === 'out' ? 'No orders are out with riders.' : 'Every delivered order is paid.'}
        />
      </Card>
    </>
  );
}

Object.assign(window, { RiderCardsScreen, JobCardSheet, JobCard, DeliveryNote });
