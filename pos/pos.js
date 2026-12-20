'use strict';
const field = (id) => document.getElementById(id);
const narrow = matchMedia('(max-width: 899px)');
const drawer = matchMedia('(max-width: 1099px)');
const draftKey = KEY + '_draft';
const billFields = [
  'custName',
  'custPhone',
  'discount',
  'method',
  'channel',
  'splitChannel',
  'cashReceived',
  'digitalReceived',
  'received',
];
let draft = null,
  manualTender = false;
const localDay = (d = new Date()) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join(
    '-',
  );
function labelFields(root) {
  for (const label of root.querySelectorAll('.field > label')) {
    const input = label.parentElement.querySelector('input,select,textarea');
    if (input?.id) label.htmlFor = input.id;
  }
  for (const input of root.querySelectorAll('input[placeholder]:not([aria-label])'))
    if (!input.labels.length) input.setAttribute('aria-label', input.placeholder);
}
function syncDrawer() {
  const side = field('sideMenu'),
    open = drawer.matches && side.classList.contains('open');
  side.inert = drawer.matches ? !open : side.parentNode.classList.contains('sidebar-hidden');
  document.querySelector('.sidebar-toggle').setAttribute('aria-expanded', String(!side.inert));
  document.querySelector('.main').inert = open;
  if (open) side.querySelector('button.active')?.focus();
}
function initializePOS() {
  try {
    draft = JSON.parse(localStorage.getItem(draftKey));
    if (draft) cart = draft.cart;
  } catch {
    draft = null;
  }
  const side = field('sideMenu');
  new MutationObserver(syncDrawer).observe(side.parentNode, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  drawer.onchange = () => {
    closeMenu();
    side.parentNode.classList.remove('sidebar-hidden');
    syncDrawer();
  };
  narrow.onchange = () => document.body.classList.remove('reviewing');
  document.addEventListener('keydown', handleKeys);
  const focusStack = new Map();
  new MutationObserver((records) => {
    for (const r of records) {
      for (const el of r.addedNodes)
        if (el.matches?.('#fbaDialog,#fbaEditForm,#customerPicker,#dealSelector')) {
          focusStack.set(el, lastFocus);
          const title = el.querySelector('h3');
          if (title) {
            title.id = el.id + 'Title';
            el.querySelector('[role=dialog]')?.setAttribute('aria-labelledby', title.id);
          }
          if (!el.contains(document.activeElement)) el.querySelector('input,select,button')?.focus();
        }
      for (const el of r.removedNodes)
        if (focusStack.has(el)) {
          if (document.activeElement === document.body) focusStack.get(el)?.focus();
          focusStack.delete(el);
        }
    }
  }).observe(document.body, { childList: true });
  let lastFocus = null;
  document.addEventListener('focusin', (e) => {
    if (e.target.closest('.app')) lastFocus = e.target;
  });
  nav();
  render();
  syncDrawer();
  if (new URLSearchParams(location.search).get('runPosTests') === '1') runPosUnitTests();
}
function handleKeys(e) {
  const dialog =
    field('fbaDialog') || field('fbaEditForm') || field('customerPicker') || field('dealSelector');
  const side = field('sideMenu');
  const panel =
    dialog ||
    (side.classList.contains('open') ? side : null) ||
    (document.body.classList.contains('reviewing') ? field('customerDetailsPanel') : null);
  if (e.key === 'Escape') {
    if (field('fbaDialog')) field('fbaDialog').querySelector('[data-choice=cancel],button').click();
    else if (field('fbaEditForm')) closeEditForm();
    else if (field('customerPicker')) closeCustomerPicker();
    else if (field('dealSelector')) closeDealSelector();
    else if (side.classList.contains('open')) {
      closeMenu();
      syncDrawer();
      document.querySelector('.sidebar-toggle').focus();
    } else if (panel) backToCatalog();
  }
  if (e.key === 'Tab' && panel) {
    const all = [...panel.querySelectorAll('input,select,textarea,summary,button:not(:disabled)')].filter(
      (x) => x.offsetWidth,
    );
    if (!all.length) return;
    if (!panel.contains(e.target) || e.target === (e.shiftKey ? all[0] : all.at(-1))) {
      e.preventDefault();
      (e.shiftKey ? all.at(-1) : all[0]).focus();
    }
  }
}
function storeDraft() {
  if (!field('finishSale')) return;
  const values = Object.fromEntries(billFields.map((k) => [k, field(k).value]));
  draft =
    cart.length || values.custName || values.custPhone
      ? { values, cart, manualTender, selectedCustomerId }
      : null;
  field('clientTitle').textContent = values.custName || values.custPhone || 'Walk-in';
  const total = billTotals().total;
  const received =
    values.method === 'Cash + Digital'
      ? Number(values.cashReceived) + Number(values.digitalReceived)
      : Number(values.received);
  const due = Math.max(0, total - received);
  field('finishSale').textContent = due ? 'Review · ' + money(due) + ' due' : 'Save bill · ' + money(total);
  field('saleLiveSelection').hidden = !draft;
  field('saleLiveSelection').querySelector('button').textContent = cart.length
    ? 'Review & pay'
    : 'View draft';
  if (!cart.length) field('saleLiveCount').textContent = values.custName || 'Draft';
  document.body.classList.toggle('has-sale-live-selection', !!draft);
  field('discard').hidden = !draft;
  field('exact').hidden = values.method === 'Cash + Digital';
  field('exact').textContent = values.method === 'Cash' ? 'Exact cash' : 'Exact amount';
  try {
    if (draft) localStorage.setItem(draftKey, JSON.stringify(draft));
    else localStorage.removeItem(draftKey);
  } catch {
    field('draftState').textContent = 'Draft could not be saved. Keep this tab open.';
  }
}
function clearDraft() {
  draft = null;
  cart = [];
  manualTender = false;
  selectedCustomerId = null;
  localStorage.removeItem(draftKey);
}
async function discardDraft() {
  if (!(await uiConfirm('Remove the items, client and payment from this draft?', 'Discard sale', 'Discard')))
    return;
  clearDraft();
  document.body.classList.remove('reviewing', 'has-sale-live-selection');
  render();
}
function prepareSale(v) {
  const panel = field('customerDetailsPanel');
  panel.setAttribute('aria-label', 'Current bill');
  const summary = field('billlines').previousElementSibling;
  const box = document.createElement('details');
  box.id = 'clientBox';
  box.innerHTML = '<summary><b id="clientTitle">Walk-in</b><span>Client details</span></summary>';
  panel.querySelector('h3').remove();
  panel.querySelector('.notice').remove();
  while (panel.firstElementChild !== summary) box.append(panel.firstElementChild);
  panel.insertBefore(box, summary);
  summary.remove();
  panel.insertAdjacentHTML(
    'afterbegin',
    `<div class="bar billHead"><button class="secondary back" onclick="backToCatalog()">‹ Items</button><h3>Current bill</h3><button class="quiet" id="discard" onclick="discardDraft()">Discard</button></div>`,
  );
  panel.querySelector('[onclick="completeSale()"]').id = 'finishSale';
  const scroll = document.createElement('div');
  scroll.className = 'billBody';
  while (panel.children[1] !== field('finishSale')) scroll.append(panel.children[1]);
  field('finishSale').before(scroll);
  field('singlePaymentChangeSummary').setAttribute('aria-live', 'polite');
  field('splitPaymentChangeSummary').setAttribute('aria-live', 'polite');
  const discount = field('discount').closest('.field');
  discount.querySelector('small').remove();
  discount.querySelector('label').textContent = 'Bill discount (%)';
  field('received').inputMode = 'decimal';
  field('received').insertAdjacentHTML(
    'afterend',
    '<button id="exact" class="secondary">Exact cash</button>',
  );
  field('exact').onclick = () => {
    manualTender = false;
    drawBill();
  };
  field('received').oninput = () => {
    manualTender = true;
    updatePaymentSummary();
  };
  panel.addEventListener('input', storeDraft);
  panel.addEventListener('change', storeDraft);
  field('saleLiveSelection').setAttribute('aria-live', 'polite');
  v.querySelector('.sale-hint').id = 'draftState';
  manualTender = draft?.manualTender || false;
  if (draft) {
    cart = draft.cart;
    selectedCustomerId = draft.selectedCustomerId;
    for (const k of billFields) field(k).value = draft.values[k];
    renderSelectedCustomer();
    field('draftState').textContent = 'Draft restored · Continue adding items or review your bill.';
    field('discard').textContent = 'Discard draft';
  }
  labelFields(panel);
}
function goToBillSummary() {
  if (narrow.matches) document.body.classList.add('reviewing');
  const panel = field('customerDetailsPanel');
  panel.querySelector('.billBody').scrollTop = 0;
  panel.querySelector('.back').focus();
}
function backToCatalog() {
  document.body.classList.remove('reviewing');
  document.querySelector('.sale-live-view')?.focus();
}
function nextReceiptNumber() {
  db.lastNumber =
    db.sales.reduce((n, s) => Math.max(n, Number(s.receipt?.split('-').pop()) || 0), db.lastNumber || 0) + 1;
  return db.lastNumber;
}
function paid(s) {
  return s.status === 'CANCELLED' ? 0 : Math.min(s.total, Number(s.received ?? s.total - s.due) || 0);
}
function owing(s) {
  return s.status === 'CANCELLED' ? 0 : Math.max(0, s.total - paid(s));
}
function paymentState(s) {
  return s.status === 'CANCELLED' ? 'Cancelled' : owing(s) ? (paid(s) ? 'Part paid' : 'Unpaid') : 'Paid';
}
function tenderName(s) {
  if (!paid(s)) return paymentState(s);
  const digital = s.digitalReceived ?? (s.method === 'Digital' ? s.received : 0);
  return digital ? (s.cashReceived ? 'Cash + ' : '') + (s.channel || 'Digital') : 'Cash';
}
function paymentSlip(s) {
  const row = (label, value) => `<div><span>${esc(label)}</span><b>${money(value)}</b></div>`;
  return `<div class="receipt-grand"><b>Bill total</b><strong>${money(s.total)}</strong></div>
 <div class="receipt-total-lines receipt-payment-footer">
 ${s.cashReceived ? row('Cash received', s.cashReceived) : ''}
 ${s.digitalReceived ? row(s.channel || 'Digital', s.digitalReceived) : ''}
 ${s.change ? row('Change returned', s.change) : ''}
 ${s.status === 'CANCELLED' ? '<b>CANCELLED</b>' : row('Amount paid', paid(s)) + row('Balance due', owing(s)) + `<strong>${paymentState(s)}</strong>`}
 </div>`;
}
function prepareReceipt(s) {
  document.body.classList.remove('reviewing', 'has-sale-live-selection');
  document.body.dataset.screen = 'Receipt';
  const v = field('view'),
    actions = v.querySelector('.actions');
  v.prepend(actions);
  if (owing(s)) {
    const b = document.createElement('button');
    b.textContent = 'Collect ' + money(owing(s));
    b.onclick = () => collectBalance(s);
    actions.prepend(b);
  }
  if (s.status === 'CANCELLED') actions.querySelector('[onclick^=editGeneratedSale]')?.remove();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function collectBalance(s) {
  const channels = [
    'Cash',
    ...(s.digitalReceived ? [s.channel || 'Digital'] : ['Easypaisa', 'JazzCash', 'Bank Transfer']),
  ];
  openEditForm(
    'Collect balance · ' + money(owing(s)),
    [
      { key: 'amount', label: 'Amount received (PKR)', type: 'number', min: 0, step: 'any', value: owing(s) },
      { key: 'channel', label: 'Received via', options: channels.map((value) => ({ value, label: value })) },
    ],
    async (v) => {
      const amount = Number(v.amount);
      if (!(amount > 0 && amount <= owing(s))) {
        await uiAlert('Enter an amount up to ' + money(owing(s)));
        return false;
      }
      if (
        !(await uiConfirm(
          'Received ' + money(amount) + ' via ' + v.channel + '?',
          'Confirm payment',
          'Yes, received',
        ))
      )
        return false;
      const digital = v.channel !== 'Cash';
      s.cashReceived =
        Number(s.cashReceived ?? (s.method === 'Cash' ? s.received : 0)) + (digital ? 0 : amount);
      s.digitalReceived =
        Number(s.digitalReceived ?? (s.method === 'Digital' ? s.received : 0)) + (digital ? amount : 0);
      s.received = s.cashReceived + s.digitalReceived;
      s.method = s.digitalReceived ? (s.cashReceived ? 'Cash + Digital' : 'Digital') : 'Cash';
      if (digital) s.channel = v.channel;
      s.due = owing(s);
      (s.collections ??= []).push({ amount, channel: v.channel, dateKey: new Date().toLocaleDateString() });
      save();
      renderReceipt(s);
    },
  );
}
const activeLines = (s) =>
  s.items.filter((x) => x.itemType === 'Service' && serviceLineState(x) === 'ACTIVE');
function siblingNotice(s) {
  return activeLines(s).length
    ? ' This also completes ' +
        activeLines(s)
          .map((x) => x.name)
          .join(', ') +
        '.'
    : '';
}
function visitActions(s) {
  if (!s.items.some((x) => x.itemType === 'Service')) return '';
  return (
    '<h3>Service status</h3>' +
    (s.status !== 'CANCELLED' && activeLines(s).length
      ? `<button class="secondary" onclick="closeVisit(${s.id})">Close visit</button>`
      : '')
  );
}
async function closeVisit(i) {
  const s = db.sales.find((x) => x.id === i);
  if (
    !s ||
    s.status === 'CANCELLED' ||
    !(await uiConfirm(
      'Mark these services complete? ' +
        activeLines(s)
          .map((x) => x.name)
          .join(', ') +
        '. Pending services remain due.',
      'Close visit',
      'Complete visit',
    ))
  )
    return;
  for (const line of activeLines(s)) line.serviceFulfillment = { status: 'REDEEMED', redeemedAt: Date.now() };
  s.serviceVisitClosed = true;
  save();
  renderReceipt(s);
}

function stats(entries) {
  return `<div class="stats">${entries.map(([label, value]) => `<div class="panel stat"><small>${label}</small><strong>${value}</strong></div>`).join('')}</div>`;
}
const totalOf = (rows, get) => rows.reduce((sum, x) => sum + Number(get(x) || 0), 0);
function receiptsByChannel(sales, todayOnly = false) {
  let cash = 0,
    digital = 0;
  const todayKey = new Date().toLocaleDateString();
  for (const s of sales) {
    const payments = s.collections || [];
    const d = Number(s.digitalReceived ?? (s.method === 'Digital' ? s.received : 0));
    if (!todayOnly || s.dateKey === todayKey) {
      cash += paid(s) - d - totalOf(payments, (x) => (x.channel === 'Cash' ? x.amount : 0));
      digital += d - totalOf(payments, (x) => (x.channel !== 'Cash' ? x.amount : 0));
    }
    for (const p of payments)
      if (!todayOnly || p.dateKey === todayKey) {
        if (p.channel === 'Cash') cash += p.amount;
        else digital += p.amount;
      }
  }
  return [cash, digital];
}
function dashboardContent(v, todaySales, sales, sum) {
  const [cash, digital] = receiptsByChannel(sales, true);
  v.innerHTML = `<div class="bar"><h2>Today</h2><button onclick="go('New Sale')">${draft ? 'Resume sale' : '＋ New sale'}</button></div>
 ${stats([
   ['Billed', money(sum(todaySales))],
   ['Transactions', todaySales.length],
   ['Cash collected', money(cash)],
   ['Digital collected', money(digital)],
 ])}
 <div class="grid2"><section class="panel"><div class="bar"><h3>Recent sales</h3><button class="quiet" onclick="go('Sales History')">View all ›</button></div>
 ${saleRows(sales.slice(-6).reverse())}</section>
 <section class="panel"><h3>Outstanding · All time</h3><h2>${money(totalOf(sales, owing))}</h2>
 <button class="secondary" onclick="openUnpaid()">View unpaid bills</button>
 <hr><div class="actions"><button class="secondary" onclick="go('Clients')">Clients</button><button class="secondary" onclick="go('Reports')">Reports</button></div></section></div>`;
}
function reportTotals(sales, total, ex) {
  const [cash, digital] = receiptsByChannel(sales);
  return `<div class="bar"><h2>All time</h2><button class="secondary" onclick="openUnpaid()">View unpaid bills</button></div>
 ${stats([
   ['Billed', money(total)],
   ['Collected', money(totalOf(sales, paid))],
   ['Outstanding', money(totalOf(sales, owing))],
   ['Expenses', money(ex)],
 ])}
 <p>Cash ${money(cash)} · Digital ${money(digital)} · Profit uses billed revenue, including unpaid balances.</p>`;
}
function saleRows(rows, detail = false) {
  return (
    rows
      .map((s) => {
        const states = s.items.filter((x) => x.itemType === 'Service').map(serviceLineState);
        const status = states.includes('DUE')
          ? 'Service due'
          : states.includes('EXPIRED')
            ? 'Expired'
            : states.includes('ACTIVE')
              ? 'Active'
              : states.length
                ? 'Completed'
                : '';
        return `<button class="record" onclick="renderReceiptById(${s.id})">
  <span><b>${esc(s.customer || 'Walk-in')}</b><small>${esc(s.receipt)} · ${esc(s.date)}</small>${detail ? `<small>${esc(s.phone)} ${s.status === 'CANCELLED' ? '' : status}</small>` : ''}</span>
  <span>${money(s.total)}<small class="${owing(s) ? 'owed' : ''}">${paymentState(s)}${owing(s) ? ' · ' + money(owing(s)) + ' due' : ''}</small></span></button>`;
      })
      .join('') || '<div class="empty">No sales found</div>'
  );
}
function openUnpaid() {
  go('Sales History');
  field('historyFilter').value = 'Unpaid';
  drawHistory();
}
function saleHistory(v) {
  v.innerHTML = `<section class="panel"><div class="tools"><input class="search" id="receiptSearch" placeholder="Search receipt, client or mobile" oninput="drawHistory()"><select aria-label="Filter sales" id="historyFilter" onchange="drawHistory()"><option>All sales</option><option>Unpaid</option><option>Service due</option><option>Cancelled</option></select></div><div id="histrows"></div></section>`;
  drawHistory();
}
function drawHistory() {
  const q = field('receiptSearch').value.trim().toLowerCase(),
    filter = field('historyFilter').value;
  field('histrows').innerHTML = saleRows(
    db.sales
      .filter((s) => {
        if (![s.receipt, s.customer || 'Walk-in', s.phone].join(' ').toLowerCase().includes(q)) return false;
        if (filter === 'Unpaid') return owing(s) > 0;
        if (filter === 'Cancelled') return s.status === 'CANCELLED';
        if (filter === 'Service due')
          return (
            s.status !== 'CANCELLED' &&
            s.items.some((x) => x.itemType === 'Service' && serviceLineState(x) === 'DUE')
          );
        return true;
      })
      .reverse(),
    true,
  );
}
function customers(v) {
  v.innerHTML = `<section class="panel"><div class="tools"><input class="search" placeholder="Search name or mobile" oninput="drawClients(this.value)"><button onclick="addCustomer()">＋ Add client</button></div><div id="custrows"></div></section>`;
  drawClients('');
}
const clientSales = (c) => db.sales.filter((s) => s.customerId === c.id && s.status !== 'CANCELLED');
function drawClients(q) {
  field('custrows').innerHTML =
    clientMatches(q)
      .map(
        (c) =>
          `<button class="record" onclick="clientDetails(${c.id})"><span>${esc(c.name)}<small>${esc(c.phone)}</small></span><span>${c.visits} visits · ${money(c.spent)} billed<small>Last visit ${esc(c.lastVisit)}</small></span></button>`,
      )
      .join('') || '<div class="empty">No clients found</div>';
}
function clientDetails(i) {
  const c = db.customers.find((x) => x.id === i),
    sales = clientSales(c);
  field('view').innerHTML =
    `<div class="bar"><button class="secondary" onclick="render()">‹ Clients</button><button onclick="clientSale(${i})">${draft ? 'Link to draft' : 'Start sale'}</button></div>
 <h2>${esc(c.name)}</h2><p>${esc(c.phone)} · Last visit ${esc(c.lastVisit)}</p>
 ${stats([
   ['Visits', c.visits],
   ['Billed', money(c.spent)],
   ['Paid', money(totalOf(sales, paid))],
   ['Outstanding', money(totalOf(sales, owing))],
 ])}
 <section class="panel"><h3>Sales</h3>${saleRows(sales.reverse(), true)}</section>`;
}
async function clientSale(i) {
  if (draft && !(await uiConfirm('Use this client for the current draft?', 'Link client', 'Link'))) return;
  go('New Sale');
  selectExistingCustomer(i);
}
function addCustomer() {
  openEditForm(
    'Add client',
    [
      { key: 'name', label: 'Client name' },
      { key: 'phone', type: 'tel', label: 'Mobile number' },
    ],
    async (v) => {
      const name = v.name.trim(),
        phone = v.phone.trim(),
        existing = match();
      if (!name || !normalizeCustomerPhone(phone) || existing) {
        await uiAlert(
          existing ? 'This number belongs to ' + existing.name : 'Enter a name and mobile number.',
        );
        return false;
      }
      db.customers.push({ id: id(), name, phone, visits: 0, spent: 0, lastVisit: '—' });
      save();
      render();
    },
  );
  const phone = field('fbaEdit_phone');
  const match = () =>
    db.customers.find((c) => normalizeCustomerPhone(c.phone) === normalizeCustomerPhone(phone.value));
  const hint = document.createElement('small');
  phone.after(hint);
  phone.oninput = () => {
    hint.textContent = match() ? 'Already registered · ' + match().name : '';
  };
}
function prepareDeals(v) {
  const [editor, list] = v.querySelectorAll(':scope > .panel');
  editor.id = 'dealEditor';
  editor.hidden = true;
  v.prepend(list);
  list.querySelector('h3').outerHTML =
    `<div class="bar"><h3>Saved deals</h3><button onclick="deals(field('view'));field('dealEditor').hidden=false;field('dealName').focus()">＋ Create deal</button></div>`;
  field('dealDiscountMode').closest('.field').before(editor.querySelector('.deal-select-summary'));
  editor
    .querySelector('[onclick="saveDeal()"]')
    .insertAdjacentHTML('afterend', ' <button class="secondary" onclick="render()">Cancel</button>');
  labelFields(editor);
}
function services(v) {
  ensureFacialKitStock();
  const categories = [...new Set(db.services.map((x) => x.category))];
  v.innerHTML = `<section class="panel"><div class="tools"><input class="search" placeholder="Search services" id="serviceSearch" oninput="serviceList()"><select aria-label="Service category" id="serviceCategory" onchange="serviceList()"><option value="">All categories</option>${categories.map((x) => `<option>${esc(x)}</option>`).join('')}</select><button onclick="addService()">＋ Add service</button></div><div id="servicesList"></div></section>`;
  serviceList();
}
function serviceList() {
  const q = field('serviceSearch').value.toLowerCase(),
    category = field('serviceCategory').value;
  field('servicesList').innerHTML =
    db.services
      .filter(
        (s) =>
          !s.hiddenPolisherVariant &&
          s.name.toLowerCase().includes(q) &&
          (!category || category === s.category),
      )
      .map((s) => {
        const kit = db.stockItems.find((k) => String(k.id) === String(s.kitId));
        return `<div class="itemRow"><div><b>${esc(s.name)}</b><small>${esc(s.category)} · ${s.active ? 'Active' : 'Inactive'} · ${esc(kit?.name || 'No kit')}</small></div><div>${s.pricingType === 'variable' ? 'Variable' : money(s.price)}${s.polisherEnabled && s.price !== s.polisherPrice ? `<small>With polisher ${money(s.polisherPrice)}</small>` : ''}</div><button class="secondary" onclick="editService(${s.id})">Edit</button></div>`;
      })
      .join('') || '<div class="empty">No services found</div>';
}
let stockTab = 0;
function prepareStock(v, groups) {
  const panels = [...v.querySelectorAll(':scope > section')];
  const names = ['Retail', 'Supplies', 'Shared'];
  v.insertAdjacentHTML(
    'afterbegin',
    `<div class="switches">${groups.map((g, i) => `<button>${names[i]} (${g.length})</button>`).join('')}</div><div class="tools"><input type="search" class="search" placeholder="Search inventory"><label><input type="checkbox"> Low stock</label></div>`,
  );
  const tabs = [...v.querySelectorAll('.switches button')],
    search = v.querySelector('input[type=search]'),
    low = v.querySelector('input[type=checkbox]');
  function update() {
    panels.forEach((p, i) => {
      tabs[i].setAttribute('aria-pressed', i === stockTab);
      p.hidden = i !== stockTab;
      const rows = [...p.querySelectorAll('tbody tr')];
      const headings = [...p.querySelectorAll('th')];
      rows.forEach((row, j) => {
        const item = groups[i][j];
        if (!item) return;
        for (const [index, cell] of [...row.cells].entries())
          cell.dataset.label = headings[index].textContent;
        const qty = i === 2 ? (item.details?.[0]?.qty ?? item.qty) : item.qty;
        row.cells[1].textContent = qty + ' ' + (i === 2 ? item.details?.[0]?.unit || 'units' : 'units');
        row.hidden =
          !item.name.toLowerCase().includes(search.value.toLowerCase()) ||
          (low.checked && qty > (i === 0 ? 5 : 2));
      });
      p.querySelector('.noMatches').hidden = rows.some((r) => !r.hidden);
    });
  }
  panels.forEach((p, i) => {
    p.insertAdjacentHTML('beforeend', '<div class="empty noMatches">No matching items</div>');
    tabs[i].onclick = () => {
      stockTab = i;
      update();
    };
  });
  search.oninput = low.onchange = update;
  update();
}
let expensePeriod = 'All time';
function expenses(v) {
  const list = db.expenses
    .filter((e) => expensePeriod === 'All time' || dateForRecord(e) >= periodStart(expensePeriod))
    .sort((a, b) => dateForRecord(b) - dateForRecord(a));
  v.innerHTML = `<section class="panel"><div class="bar"><select aria-label="Expense period" onchange="expensePeriod=this.value;render()">${['Daily', 'Monthly', 'All time'].map((x, i) => `<option value="${x}" ${expensePeriod === x ? 'selected' : ''}>${['Today', 'This month', 'All time'][i]}</option>`).join('')}</select><button onclick="editExpense()">＋ Add expense</button></div><h2>${money(totalOf(list, (e) => e.amount))}</h2>
 ${list.map((e) => `<button class="record" onclick="editExpense(${e.id})"><span>${esc(e.name)}<small>${esc(e.category || 'General')} · ${esc(e.date)}</small></span><span>${money(e.amount)}<small>Edit ›</small></span></button>`).join('') || '<div class="empty">No expenses in this period</div>'}</section>`;
}
function editExpense(i) {
  const e = db.expenses.find((x) => x.id === i);
  openEditForm(
    e ? 'Edit expense' : 'Add expense',
    [
      { key: 'name', label: 'Description', value: e?.name },
      { key: 'amount', label: 'Amount (PKR)', type: 'number', min: 0, step: 'any', value: e?.amount },
      { key: 'category', label: 'Category', value: e?.category || 'General' },
      { key: 'date', label: 'Date', type: 'date', value: localDay((e && dateForRecord(e)) || new Date()) },
    ],
    async (v) => {
      if (!v.name.trim() || !(Number(v.amount) > 0) || !v.date || v.date > localDay()) {
        await uiAlert('Enter a description, positive amount and a date no later than today.');
        return false;
      }
      const row = e || { id: id() };
      Object.assign(row, {
        name: v.name.trim(),
        amount: Number(v.amount),
        category: v.category.trim(),
        profitDateKey: v.date,
        date: new Date(v.date + 'T12:00:00').toLocaleDateString('en-PK', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      });
      if (!e) db.expenses.push(row);
      save();
      render();
    },
  );
}

function prepareSettings(v) {
  const profile = v.firstElementChild;
  const receipt = document.createElement('section'),
    data = document.createElement('section');
  receipt.className = data.className = 'panel';
  const groups = [profile, receipt, data];
  const title = field('invoiceReceiptTerms').closest('.field').previousElementSibling.previousElementSibling;
  const saveButton = profile.querySelector('[onclick="saveSettings()"]');
  while (saveButton.nextElementSibling) data.append(saveButton.nextElementSibling);
  while (title.nextElementSibling) receipt.append(title.nextElementSibling);
  receipt.prepend(title);
  title.textContent = 'Receipt template';
  profile.insertAdjacentHTML('beforeend', '<button onclick="saveSettings()">Save business profile</button>');
  saveButton.textContent = 'Save receipt terms';
  saveButton.onclick = () => {
    db.settings.businessProfile.receiptTerms = field('invoiceReceiptTerms').value;
    save();
    showSuccessToast('Receipt terms saved');
  };
  receipt.insertAdjacentHTML(
    'beforeend',
    '<hr><h3>Preview · Saved business details</h3><div id="slipPreview"></div>',
  );
  const reset = data.querySelector('.danger');
  data.append(reset);
  const tests = data.querySelector('h3');
  const advanced = document.createElement('details');
  advanced.innerHTML = '<summary>Developer checks</summary>';
  while (tests.nextElementSibling !== reset) advanced.append(tests.nextElementSibling);
  tests.replaceWith(advanced);
  data.insertBefore(document.createElement('hr'), reset);
  v.append(receipt, data);
  v.insertAdjacentHTML(
    'afterbegin',
    '<div class="switches"><button>Business</button><button>Receipt</button><button>Data</button></div>',
  );
  const buttons = v.querySelectorAll('.switches button');
  function preview() {
    const p = { ...db.settings.businessProfile, receiptTerms: field('invoiceReceiptTerms').value };
    const sample = {
      receipt: 'SAMPLE',
      date: today(),
      time: '12:00 pm',
      method: 'Cash',
      items: [{ name: 'Manicure', qty: 1, price: 1500, itemType: 'Service' }],
      subtotal: 1500,
      total: 1500,
      cashReceived: 1500,
      received: 1500,
    };
    field('slipPreview').innerHTML = receiptMarkup(sample, p).split('<div class="actions no-print"')[0];
  }
  field('invoiceReceiptTerms').oninput = preview;
  buttons.forEach(
    (button, i) =>
      (button.onclick = () => {
        groups.forEach((group, j) => {
          group.hidden = i !== j;
          buttons[j].setAttribute('aria-pressed', i === j);
        });
        if (i === 1) preview();
      }),
  );
  buttons[0].click();
}

// Count retail units across individual lines and every bundle.
function productCount(id) {
  return totalOf(cart, (x) => (x.itemType === 'Product' && x.id === id ? x.qty : 0));
}
function adjustLine(index, delta) {
  const item = cart[index];
  if (!item || item.dealId != null) return;
  if (delta > 0 && item.itemType === 'Product') {
    const available = db.products.find((p) => p.id === item.id)?.qty || 0;
    if (productCount(item.id) >= available) return uiAlert('Only ' + available + ' in stock.', 'Stock limit');
  }
  if (!delta || item.qty + delta <= 0) cart.splice(index, 1);
  else item.qty += delta;
  drawBill();
}
