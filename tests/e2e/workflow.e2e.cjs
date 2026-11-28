const { chromium, devices } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = require('path').join(__dirname, '..', 'output');
require('fs').mkdirSync(OUT, { recursive: true });
const shot = (p, n) => p.screenshot({ path: require('path').join(OUT, n + '.png'), fullPage: true });
const errors = [];
async function login(browser, user, mobile) {
  const ctx = await browser.newContext(mobile ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`[${user}] ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`[${user} console] ${m.text()}`); });
  page.on('dialog', d => d.accept());
  await page.goto(BASE + '/login');
  await page.fill('#email', `${user}@demo.sherrysplanthire.co.za`);
  await page.fill('#password', 'SherryDemo2026!');
  await Promise.all([page.waitForURL(u => !u.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  return page;
}
async function sign(page, sectionTitle) {
  const section = page.locator('section', { has: page.locator('h2', { hasText: sectionTitle }) });
  const canvas = section.locator('canvas');
  await canvas.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const b = await canvas.boundingBox();
  await page.mouse.move(b.x + 20, b.y + b.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(b.x + 20 + i * (b.width - 40) / 20, b.y + b.height * (0.4 + 0.3 * Math.sin(i)), { steps: 2 });
  await page.mouse.up();
  await section.getByRole('button', { name: /signs$/ }).click();
  await page.waitForLoadState('networkidle');
  await section.getByText(/^Signed /).waitFor({ timeout: 20000 });
}
(async () => {
  const browser = await chromium.launch();
  // 1-2. Office creates a job, assigns equipment + operator
  const nadia = await login(browser, 'nadia');
  await nadia.goto(BASE + '/jobs/new');
  await nadia.selectOption('#customer_id', { label: 'Highveld Build & Construct' });
  await nadia.selectOption('#site_id', { label: 'Edenvale Clinic Extension' });
  await nadia.fill('#description', 'Bulk excavation for clinic parking area');
  await nadia.getByRole('button', { name: 'Add the first machine' }).click();
  const eqSelect = nadia.getByLabel('Equipment');
  const opt = await eqSelect.locator('option', { hasText: 'SPH-EXC-02' }).getAttribute('value');
  await eqSelect.selectOption(opt);
  await nadia.selectOption('#operator_id', { label: 'Sipho Ndlovu' });
  const today = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  await nadia.fill('#start_date', today);
  await nadia.fill('#purchase_order_number', 'HBC-PO-9001');
  const rate = await nadia.getByLabel('Rate', { exact: true }).inputValue();
  console.log('1. rate auto-filled:', rate, 'transport:', await nadia.inputValue('#transport_charge'));
  await Promise.all([nadia.waitForURL(/\/jobs\/[0-9a-f-]{36}$/), nadia.getByRole('button', { name: /Confirm booking/ }).click()]);
  const jobUrl = nadia.url();
  const jobNumber = await nadia.locator('h1').textContent();
  console.log('2. job created', jobNumber, await nadia.locator('main').getByText('Scheduled').first().textContent());
  await shot(nadia, '01_job');

  // 3-6. Operator on mobile
  const sipho = await login(browser, 'sipho', true);
  await sipho.goto(BASE + '/my-jobs');
  const card = sipho.locator('section', { hasText: jobNumber });
  await card.getByRole('button', { name: /Start today's job card/ }).click();
  await sipho.waitForURL(/\/job-cards\//);
  console.log('3. operator opened card', await sipho.locator('h1').textContent());
  await sipho.fill('#arrival_time', '06:50');
  await sipho.fill('#start_time', '07:00');
  await sipho.fill('#finish_time', '16:30');
  await sipho.getByRole('button', { name: '30', exact: true }).first().click();
  const meterStart = await sipho.getByLabel('Meter start').inputValue().catch(() => null);
  const ms = sipho.locator('input[inputmode=decimal]').nth(0);
  const mf = sipho.locator('input[inputmode=decimal]').nth(1);
  const startVal = Number(await ms.inputValue());
  await mf.fill(String((startVal + 9.2).toFixed(1)));
  await sipho.getByRole('button', { name: /Labour hours/ }).click();
  await sipho.locator('textarea').first().fill('Parking area excavated to level, spoil stockpiled');
  await sipho.getByRole('button', { name: /Save progress/ }).click();
  await sipho.getByText(/Job card saved/).waitFor();
  console.log('4. saved; total hours shown:', await sipho.locator('text=Total working hours').locator('..').textContent());
  await sign(sipho, 'Customer sign-off');
  console.log('5. customer signed; locked banner:', await sipho.getByText('Customer has signed').count());
  await sign(sipho, 'Operator sign-off');
  await sipho.getByLabel(/Last day/).check();
  await sipho.getByRole('button', { name: /Submit Job Card/ }).click();
  await sipho.getByText(/Submitted — thank you/).waitFor({ timeout: 20000 });
  console.log('6. submitted');
  await shot(sipho, '02_card_submitted');

  // 7-9. Management reviews, system calculates, invoice draft generated
  await nadia.goto(BASE + '/dashboard');
  const awaitingRow = nadia.locator('#awaiting-invoice tr', { hasText: jobNumber });
  console.log('7. dashboard awaiting-invoice row present:', await awaitingRow.count());
  await awaitingRow.getByRole('link', { name: /Create invoice/ }).click();
  await nadia.waitForURL(/\/review$/);
  console.log('8. preview total:', await nadia.locator('text=Total').locator('..').last().textContent());
  const ack = nadia.getByText(/reviewed these warnings/);
  if (await ack.count()) await ack.click();
  await shot(nadia, '03_review');
  await nadia.getByRole('button', { name: /generate invoice draft/ }).click();
  await nadia.waitForURL(/\/invoices\/.*generated=1/, { timeout: 30000 });
  const invUrl = nadia.url().split('?')[0];
  console.log('9. invoice draft generated:', await nadia.getByText('Invoice draft generated from the job cards').count());
  await nadia.getByRole('button', { name: /Submit for approval/ }).click();
  await nadia.getByText('Awaiting Approval').first().waitFor();
  await shot(nadia, '04_invoice_draft');

  // 10-12. Admin approves, PDF, email, export
  const ahmed = await login(browser, 'ahmed');
  await ahmed.goto(invUrl);
  await ahmed.getByRole('button', { name: /Review & Approve Invoice/ }).click();
  await ahmed.getByRole('button', { name: 'Approve invoice' }).click();
  await ahmed.waitForFunction(() => /INV-\d+/.test(document.querySelector('h1')?.textContent ?? ''), null, { timeout: 20000 });
  const invNo = await ahmed.locator('h1').textContent();
  console.log('10. approved as', invNo);
  const pdf = await ahmed.request.get(invUrl.replace('/invoices/', '/api/invoices/') + '/pdf');
  console.log('11. PDF', pdf.status(), pdf.headers()['content-type'], (await pdf.body()).length, 'bytes');
  require('fs').writeFileSync(OUT + '/invoice.pdf', await pdf.body());
  await ahmed.getByRole('button', { name: /Email invoice/ }).click();
  await ahmed.getByRole('button', { name: 'Send email' }).click();
  await ahmed.getByText(/Sent|Email is not configured/).first().waitFor({ timeout: 20000 });
  console.log('12a. email result:', (await ahmed.getByText(/Email is not configured/).count()) ? 'not configured in production (logged as failed) -> marking sent manually' : 'sent');
  if (await ahmed.getByText(/Email is not configured/).count()) { await ahmed.keyboard.press('Escape'); await ahmed.getByRole('button', { name: /Mark as sent/ }).click(); await ahmed.getByText('Sent', { exact: true }).first().waitFor(); }
  const csv = await ahmed.request.get(BASE + '/api/accounting/export?type=invoices&format=csv');
  const csvText = (await csv.body()).toString();
  console.log('12b. CSV export', csv.status(), 'contains invoice:', csvText.includes(invNo.trim()));
  await shot(ahmed, '05_invoice_sent');

  // 13. Dashboard updated
  await ahmed.goto(BASE + '/dashboard');
  console.log('13. job gone from awaiting invoice:', (await ahmed.locator('#awaiting-invoice tr', { hasText: jobNumber }).count()) === 0);
  await shot(ahmed, '06_dashboard');

  // Permissions: operator cannot reach finance
  for (const p of ['/dashboard', '/invoices', '/settings', '/users', '/reports']) {
    await sipho.goto(BASE + p);
    console.log(`perm: operator ${p} ->`, new URL(sipho.url()).pathname);
  }
  const r = await sipho.request.get(invUrl.replace('/invoices/', '/api/invoices/') + '/pdf');
  console.log('perm: operator invoice PDF ->', r.status());
  await nadia.goto(BASE + '/settings');
  console.log('perm: office /settings ->', new URL(nadia.url()).pathname);
  console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].join('\n') : 'No browser errors');
  await browser.close();
})().catch(e => { console.error('FAILED', e.message); console.log([...new Set(errors)].join('\n')); process.exit(1); });
