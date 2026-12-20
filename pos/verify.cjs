const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const url = require('node:url').pathToFileURL(require('node:path').join(__dirname, 'index.html')).href;
async function check(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 768 ? 1024 : width === 390 ? 844 : 768 },
    hasTouch: width < 1100,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(3200);
  await page.goto(url);
  const click = (s) => page.locator(s).click();
  const text = (t) => page.getByText(t, { exact: true }).first().click();
  const fill = (s, v) => page.fill('#' + s, v);
  const confirm = () => click('#fbaDialog [data-choice=ok]');
  const editSave = () => click('#fbaEditForm .fba-dialog-ok');
  const review = async () => {
    if (width < 900) await click('.sale-live-view');
  };
  const go = async (n) => {
    if (width < 1100) await click('.sidebar-toggle');
    await page.locator('#nav button').filter({ hasText: n }).click();
    await page.waitForFunction((n) => document.querySelector('h1').textContent === n, n);
  };
  const checkText = async (s, t) => assert.ok((await page.innerText(s)).includes(t), s + ' missing ' + t);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('fba_pos_data_v2')));
  try {
    const tests = await page.evaluate(() => runPosUnitTests());
    assert.equal(tests.failed, 0);
    await page.keyboard.press('Tab');
    if (width < 1100)
      assert.equal(await page.evaluate(() => document.activeElement.className), 'sidebar-toggle');
    await go('New Sale');
    await text('Manicure');
    await review();
    await click('#clientBox summary');
    await fill('custName', 'Example Client');
    await fill('custPhone', '00000000000');
    await click('#clientBox summary');
    await fill('received', '5000');
    await click('[aria-label="Increase quantity"]');
    assert.equal(await page.inputValue('#received'), '5000');
    if (width < 900) await click('.back');
    await go('Clients');
    await go('New Sale');
    await page.reload();
    await review();
    assert.equal(await page.inputValue('#received'), '5000');
    assert.equal(await page.inputValue('#custName'), 'Example Client');
    await page.selectOption('#method', 'Cash + Digital');
    await fill('cashReceived', '100');
    await fill('digitalReceived', '0');
    await click('#finishSale');
    await checkText('#fbaDialog', '2,900');
    await confirm();
    await checkText('#receipt', 'Part paid');
    await checkText('#receipt', 'Rs 2,900');
    assert.ok(!(await page.innerText('#receipt')).includes('Easypaisa'));
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.service-management').isVisible(), false);
    await page.emulateMedia({ media: 'screen' });
    await go('Reports');
    await text('View unpaid bills');
    await click('.record');
    await text('Collect Rs 2,900');
    await page.selectOption('#fbaEdit_channel', 'JazzCash');
    await editSave();
    await confirm();
    await checkText('#receipt', 'JazzCash');
    assert.equal((await db()).sales[0].due, 0);
    await go('Clients');
    await click('.record');
    await text('Start sale');
    await text('Pedicure');
    await review();
    await checkText('#clientTitle', 'Example Client');
    await fill('received', '3000');
    await click('#finishSale');
    await checkText('#receipt', 'Change returned');
    await go('Dashboard');
    await checkText('.stats', 'Rs 2,100');
    await go('Expenses');
    await text('＋ Add expense');
    await fill('fbaEdit_name', 'Sample');
    await fill('fbaEdit_amount', '250');
    await fill('fbaEdit_date', '2020-01-01');
    await editSave();
    await checkText('.record', 'Sample');
    await page.selectOption('.bar select', 'Daily');
    await checkText('#view', 'No expenses');
    await go('Services');
    await fill('serviceSearch', 'manicure');
    await text('Edit');
    await editSave();
    await go('Settings');
    await text('Receipt');
    await fill('invoiceReceiptTerms', 'Sample terms');
    await checkText('#slipPreview', 'Sample terms');
    await text('Save receipt terms');
    await go('Deals');
    await text('＋ Create deal');
    await fill('dealName', 'Test offer');
    await text('Select services & products');
    await page.locator('#dealSelector').getByText('Manicure', { exact: true }).click();
    await page.locator('#dealSelector').getByText('Pedicure', { exact: true }).click();
    await text('Add selected items');
    await checkText('#dealComponents', '3,150');
    await text('Save deal');
    await confirm();
    await go('New Sale');
    await click('[data-kind=Deals]');
    await text('Test offer');
    await review();
    await checkText('#grand', '3,150');
    await click('#finishSale');
    await checkText('#receipt', 'Test offer');
    await page.locator('button:has-text("Mark as DUE")').first().click();
    await confirm();
    await go('Dashboard');
    assert.equal((await db()).sales[2].items[1].serviceFulfillment.status, 'ACTIVE');
    await page.locator('.record').first().click();
    await text('Close visit');
    await confirm();
    assert.equal((await db()).sales[2].items[1].serviceFulfillment.status, 'REDEEMED');
    await go('Products & Stock');
    for (const [tab, action, name] of [
      [0, 'addProduct', 'Test cleanser'],
      [1, 'addStockItem', 'Test facial kit'],
      [2, 'addSharedConsumable', 'Test cream'],
    ]) {
      await page.locator('.switches button').nth(tab).click();
      await click('[onclick="' + action + '()"]');
      await fill('fbaEdit_name', name);
      await fill('fbaEdit_qty', '2');
      if (tab === 0) await fill('fbaEdit_sell', '500');
      await editSave();
      await checkText('.panel:visible', name);
      assert.ok(
        await page.evaluate(() =>
          [...document.querySelectorAll('.panel,.tablewrap')].every(
            (e) => e.scrollWidth <= e.clientWidth + 1,
          ),
        ),
      );
    }
    await go('New Sale');
    await click('[data-kind=Products]');
    await text('Test cleanser');
    await text('Test cleanser');
    await review();
    assert.equal(await page.locator('#billlines .bill-qty').count(), 1);
    await checkText('#grand', '1,000');
    await click('#finishSale');
    await checkText('#receipt', 'Test cleanser');
    assert.equal((await db()).products[0].qty, 0);
    await text('CANCEL BILL');
    await confirm();
    await confirm();
    assert.equal((await db()).products[0].qty, 2);
    await go('New Sale');
    await click('[data-kind=Services]');
    await click('.tile:has-text("Manicure")');
    await click('.tile:has-text("Manicure")');
    await review();
    await checkText('#grand', '3,000');
    await click('#discard');
    await confirm();
    await page.reload();
    assert.equal(await page.locator('.sale-live-view').isVisible(), false);

    assert.deepEqual(errors, []);
    console.log(width, 'passed', tests.passed, 'unit tests plus browser flows');
  } catch (e) {
    console.log(
      width,
      errors,
      e.message.slice(0, 420),
      e.stack.split('\n').filter((x) => x.includes('check (')),
    );
    await page.screenshot({ path: `failure-${width}.png` });
    process.exitCode = 1;
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await Promise.all([390, 768, 1366].map((w) => check(browser, w)));
  } finally {
    await browser.close();
  }
})();
