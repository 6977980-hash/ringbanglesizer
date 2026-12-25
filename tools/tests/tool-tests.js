const { chromium } = require('playwright');
const path = require('path');
const results = [];
function rec(tool, cse, expect, shown, pass) { results.push({ tool, cse, expect, shown, pass }); }
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem('rbs_system_v1', 'us'); } catch (e) {} });
  await page.goto('file://' + path.join(__dirname, 'tool.html'));
  const R = '#r', B = '#b', BR = '#br';
  // ring mm
  await page.click(`${R} .rbs-method[data-m="mm"]`);
  async function ringMm(v, t) {
    await page.selectOption(`${R} .rbs-mm-type`, t);
    await page.fill(`${R} .rbs-mm-val`, String(v));
    return (await page.textContent(`${R} .rbs-result`)).replace(/\s+/g, ' ');
  }
  const big = async (sel) => (await page.$(`${sel} .rbs-big`)) ? (await page.textContent(`${sel} .rbs-big`)).trim() : '';
  for (const [v, t, exp] of [[17.3,'d','US 7'],[16.5,'d','US 6'],[18.9,'d','US 9'],[17.5,'d','US 7.5'],[17.0,'d','US 6.5'],[49.3,'c','US 5'],[62.1,'c','US 10'],[0.75,'di','US 9']]) {
    const out = await ringMm(v, t); const b = await big(R);
    rec('Ring mm', `${t} ${v}`, exp, b, b === exp);
  }
  const india10 = await ringMm(19.8, 'd');
  rec('Ring mm', 'd 19.8 India size', 'India 22', (india10.match(/India \d+/)||[''])[0], /India 22/.test(india10));
  for (const [v, t] of [[0,'d'],[-5,'d'],[5,'d'],[100,'d'],[17.3,'c']]) {
    const out = await ringMm(v, t); const b = await big(R);
    rec('Ring mm', `${t} ${v}`, 'range warning, no size', b ? b : out.slice(0, 60), !b && /outside the normal range/.test(out));
  }
  await page.selectOption(`${R} .rbs-mm-type`, 'd'); await page.fill(`${R} .rbs-mm-val`, '');
  rec('Ring mm', 'empty', 'result cleared', await big(R), (await big(R)) === '');
  await page.fill(`${R} .rbs-mm-val`, '17.3');
  await page.selectOption(`${R} .rbs-mm-type`, 'c');
  const cv = await page.inputValue(`${R} .rbs-mm-val`);
  rec('Ring mm', 'unit d→c keeps the size', '54.3 / US 7', cv + ' / ' + await big(R), cv === '54.3' && (await big(R)) === 'US 7');
  await page.selectOption(`${R} .rbs-mm-type`, 'd'); await page.fill(`${R} .rbs-mm-val`, '17.3');

  // will it fit (compared with US 7 current)
  async function fit(root, val) {
    await page.fill(`${root} .rbs-fit-val`, val);
    return (await page.textContent(`${root} .rbs-fit-out`)).replace(/\s+/g, ' ').trim();
  }
  for (const [v, exp, re] of [
    ['EU 54','Fits',/^Fits/], ['7 1/2','US 7.5 (17.7)',/US 7½ \(17\.7/], ['N½','17.3 Fits',/UK N½ \(17\.3 mm\).*|^Fits/],
    ['IT 14','Fits ~17.2',/^Fits.*Italy \/ Spain \/ Switzerland 14 \(54\.0 mm around, 17\.2/], ['ES 14','Fits',/^Fits.*17\.2/], ['CH 14','Fits',/^Fits.*17\.2/], ['Swiss 14','Fits',/^Fits/],
    ['DE 17','17.0 mm',/German 17 \(17\.0 mm/], ['17.3','17.3 mm Fits',/^Fits.*17\.3 mm inner diameter/], ['6 3/4','US 6.75',/US 6¾/], ['6¾','US 6.75',/US 6¾/], ['6.75','US 6.75',/US 6¾/],
    ['India 22','vs US 7: India 22 = 19.7 mm',/India 22 \(62\.0 mm around, 19\.7/], ['UK I','15.3 mm',/UK I \(15\.3 mm\)/], ['14','asks US 14 or India 14 (US visitor)',/^Is that US 14 \(23\.0 mm\) or India\/Pakistan 14 \(17\.2 mm\)\?/],
    ['US 14','Too big',/^Too big/], ['India 14','Fits vs US 7',/^Fits: within about ¼ size.*India 14/], ['17.3','same size',/^Fits: same size/], ['17.5 mm','within ¼',/^Fits: within about ¼ size/],
  ]) { const o = await fit(R, v); rec('Will it fit (ring)', v, exp, o.slice(0, 140), re.test(o)); }
  // India 22 vs a US 10 ring: pick US 10 in mm mode
  await page.fill(`${R} .rbs-mm-val`, '19.8');
  { const o = await fit(R, 'India 22'); rec('Will it fit (ring)', 'India 22 vs US 10', 'Fits', o.slice(0, 80), /^Fits/.test(o)); }
  await page.fill(`${R} .rbs-mm-val`, '17.3');
  // India visitor: bare 14 → India 14
  await page.selectOption(`${R} .rbs-sys-sel`, 'in');
  { const o = await fit(R, '14'); rec('Will it fit (ring)', '14 (India visitor)', 'India 14', o.slice(0, 120), /India 14 /.test(o)); }
  { const b = await big(R); rec('Ring result', 'US 7 shown in India', 'India 14', b, b === 'India 14'); }
  await page.selectOption(`${R} .rbs-sys-sel`, 'us');

  // bangle
  await page.click(`${B} .rbs-method[data-m="hand"]`);
  async function hand(v, u) {
    await page.selectOption(`${B} .rbs-hand-unit`, u);
    await page.fill(`${B} .rbs-hand-val`, String(v));
    return (await page.textContent(`${B} .rbs-result`)).replace(/\s+/g, ' ');
  }
  for (const [v, u, exp] of [[18.4,'cm','Size 2.6'],[19.0,'cm','Size 2.8'],[7,'in','Size 2.4'],[7.1,'in','Size 2.6'],[17.9,'cm','Size 2.4'],[18.0,'cm','Size 2.6'],[16.9,'cm','Size 2.2'],[21.9,'cm','Size 2.12'],[22.0,'cm','Size 2.14'],[6.6,'in','Size 2.2'],[6.7,'in','Size 2.4'],[8.2,'in','Size 2.10'],[8.3,'in','Size 2.12']]) {
    await hand(v, u); const b = await big(B); rec('Bangle hand', `${v} ${u}`, exp, b, b === exp);
  }
  { const o = await hand(19.0, 'cm'); rec('Bangle hand', '19.0 cm chudi note', 'note: thin chudi 2.6, rigid 2.8', /chudi.*2\.6.*2\.8/.test(o) ? 'note shown' : 'missing', /chudi.*2\.6.*2\.8/.test(o)); }
  { const o = await hand(27, 'cm'); rec('Bangle hand', '27 cm', 'over 3.4 message', /larger than size 3\.4/.test(o) ? 'message' : o.slice(0,60), /larger than size 3\.4/.test(o)); }
  for (const [v, u] of [[-2,'in'],[4,'cm'],[0,'cm']]) {
    const o = await hand(v, u); const b = await big(B); rec('Bangle hand', `${v} ${u}`, 'range warning', b || o.slice(0, 60), !b && /outside the normal range/.test(o));
  }
  await hand(27, 'cm'); await page.selectOption(`${B} .rbs-hand-unit`, 'in');
  { const v = await page.inputValue(`${B} .rbs-hand-val`); rec('Bangle hand', 'unit cm→in converts 27', '10.6', v, v === '10.6'); }
  await page.selectOption(`${B} .rbs-hand-unit`, 'cm'); await page.fill(`${B} .rbs-hand-val`, '18.4');
  for (const [v, re, exp] of [['2/8',/2\.8 \(63\.5/,'2.8'],['2.10',/2\.10 \(66\.7/,'2.10'],['6.2 cm',/62\.0 mm/,'62 mm'],['190 mm',/190\.0 mm around/,'190 around'],
    ['2.1',/read as 2\.10/,'read as 2.10'],['2.9',/not a standard size/,'not standard note'],['2 1/4',/2 1\/4 in \(57\.[12]/,'2.25 in'],['2¼',/2 1\/4 in \(57\.[12]/,'2.25 in']]) {
    const o = await fit(B, v); rec('Will it fit (bangle)', v, exp, o.slice(0, 140), re.test(o));
  }
  // bracelet
  async function wrist(v, u, t) {
    await page.selectOption(`${BR} .rbs-wrist-type`, t); await page.selectOption(`${BR} .rbs-wrist-unit`, u);
    await page.fill(`${BR} .rbs-wrist-val`, String(v));
    return (await page.textContent(`${BR} .rbs-result`)).replace(/\s+/g, ' ');
  }
  { await wrist(6.5, 'in', 'chain'); const b = await big(BR); rec('Bracelet', '6.5 in chain', '7.25 in comfortable', b, /^7\.25 in/.test(b)); }
  { await wrist(16, 'cm', 'chain'); const b = await big(BR); rec('Bracelet', '16 cm chain', '7.05 in', b, /^7\.05 in/.test(b)); }
  { const o = await wrist(6.5, 'in', 'bangle'); rec('Bracelet', '6.5 in rigid bangle', 'sized by hand + link', /sized by the hand.*bangle calculator/.test(o) ? 'hand message + link' : o.slice(0,60), /sized by the hand.*bangle calculator/.test(o)); }
  for (const [v, u] of [[-5,'in'],[30,'in'],[2,'cm']]) { const o = await wrist(v, u, 'chain'); const b = await big(BR); rec('Bracelet', `${v} ${u}`, 'range warning', b || o.slice(0,60), !b && /outside the normal range/.test(o)); }
  // converter
  const opts = await page.$$eval('#c .rbs-conv-from option', o => o.map(x => x.value));
  async function conv(sys, label) {
    await page.selectOption('#c .rbs-conv-from', sys);
    const ok = await page.$$eval('#c .rbs-conv-size option', (o, l) => { const x = o.find(y => y.textContent === l); if (x) { x.selected = true; x.parentNode.dispatchEvent(new Event('change')); return true; } return false; }, label);
    return ok ? (await page.textContent('#c .rbs-conv-out')).replace(/\s+/g, ' ') : null;
  }
  for (const [sys, label, re, exp] of [['us','US 7',/US 7 = UK N½ = EU 54.*India \/ Pakistan\s*14.*Switzerland\s*14/,'N½, 54, India 14, CH 14'],['eu','EU 57',/US 8 =/,'US 8'],
    ['uk','UK N',/UK N is 17\.1 mm/,'selectable'],['uk','UK L',/UK L is/,'selectable'],['uk','UK P',/UK P is/,'selectable'],['eu','EU 55',/EU 55 is 17\.5/,'selectable'],
    ['india','India 22',/US 10 = UK T½.*India \/ Pakistan\s*22/,'US 10'],['india','India 11',/US 5\.5/,'US 5.5'],['us','US 6¾',/US 6¾ is/,'quarter selectable']]) {
    const o = await conv(sys, label); rec('Converter', label, exp, o ? o.slice(0, 120) : 'not in list', !!o && re.test(o));
  }
  await page.selectOption('#c .rbs-conv-from', 'mm'); await page.fill('#c .rbs-conv-num', '30');
  { const o = (await page.textContent('#c .rbs-conv-out')); rec('Converter', 'mm 30', 'warning', /outside the normal/.test(o) ? 'warning' : 'none', /outside the normal/.test(o)); }
  await page.fill('#c .rbs-conv-num', '17.5');
  { const o = (await page.textContent('#c .rbs-conv-out')); rec('Converter', 'mm 17.5 tie', 'US 7.5', o.slice(0, 30), /^US 7\.5 /.test(o.trim())); }
  // kids growth
  await page.selectOption('.rbs-g-age', '3'); await page.selectOption('.rbs-g-size', '');
  { const rows = await page.$$eval('.rbs-g-out tbody tr', t => t.map(r => r.textContent)); const last = rows[3]; rec('Kids growth', 'age 3 not sure, +3 yr', '2.0', last, /2\.0/.test(last)); }
  await page.selectOption('.rbs-g-age', '10'); await page.selectOption('.rbs-g-size', '2.4');
  { const rows = await page.$$eval('.rbs-g-out tbody tr td:nth-child(2)', t => t.map(r => r.textContent)); rec('Kids growth', 'age 10, now 2.4', '2.4,2.4,2.6,2.6', rows.join(','), rows.join(',') === '2.4,2.4,2.6,2.6'); }
  // coin list
  { const c = await page.$$eval(`${R} .rbs-coin-sel option`, o => o.map(x => x.textContent).join('|')); rec('Calibration', 'UK coin', '10p 24.5 mm, no £1', c.match(/UK[^|]*/)[0], /UK 10p coin – 24.5 mm/.test(c) && !/£1/.test(c)); }
  // saved sizes per finger
  await page.click(`${R} .rbs-method[data-m="mm"]`);
  await page.selectOption(`${R} .rbs-mm-type`, 'd'); await page.fill(`${R} .rbs-mm-val`, '17.3');
  await page.fill(`${R} .rbs-name`, 'Me');
  await page.selectOption(`${R} .rbs-finger`, 'L-ring'); await page.click(`${R} .rbs-save`);
  await page.fill(`${R} .rbs-mm-val`, '18.1');
  { const f = await page.inputValue(`${R} .rbs-finger`); rec('Saved sizes', 'finger kept on new result', 'R-index → L-ring kept', f, f === 'L-ring'); }
  await page.selectOption(`${R} .rbs-finger`, 'R-index'); await page.click(`${R} .rbs-save`);
  await page.selectOption(`${R} .rbs-finger`, ''); await page.click(`${R} .rbs-save`);
  { const chips = await page.$$eval(`${R} .rbs-chip-show`, c => c.map(x => x.textContent).join(' | '));
    rec('Saved sizes', '3 fingers for Me', 'Me · US 8 | Me · L ring · US 7 | Me · R index · US 8', chips, chips === 'Me · US 8 | Me · L ring · US 7 | Me · R index · US 8'); }
  await page.click(`${R} .rbs-chip-x[data-finger="L-ring"]`);
  { const chips = await page.$$eval(`${R} .rbs-chip-show`, c => c.map(x => x.textContent).join(' | '));
    rec('Saved sizes', 'forget one finger only', 'Me · US 8 | Me · R index · US 8', chips, chips === 'Me · US 8 | Me · R index · US 8'); }
  { const b = await page.$(`${B} .rbs-finger`); rec('Saved sizes', 'no finger picker on bangles', 'none', b ? 'shown' : 'none', !b); }
  // --- audit 2026-11-12 phase 1 ---
  // F-T14: bare 14 → two buttons that re-run the check
  await page.click(`${R} .rbs-method[data-m="mm"]`);
  await page.selectOption(`${R} .rbs-mm-type`, 'd'); await page.fill(`${R} .rbs-mm-val`, '17.3');
  await fit(R, '14');
  { const n = (await page.$$(`${R} .rbs-fit-pick`)).length; rec('Will it fit (ring)', 'bare 14 buttons', '2 buttons', String(n), n === 2); }
  await page.click(`${R} .rbs-fit-pick[data-v="India 14"]`);
  { const o = (await page.textContent(`${R} .rbs-fit-out`)).replace(/\s+/g, ' ').trim(); rec('Will it fit (ring)', 'bare 14 → India button', 'Fits US 7', o.slice(0, 80), /^Fits/.test(o) && /India 14/.test(o)); }
  await fit(R, '14'); await page.click(`${R} .rbs-fit-pick[data-v="US 14"]`);
  { const o = (await page.textContent(`${R} .rbs-fit-out`)).replace(/\s+/g, ' ').trim(); rec('Will it fit (ring)', 'bare 14 → US button', 'Too big', o.slice(0, 60), /^Too big/.test(o)); }
  { const o = await fit(R, '18'); rec('Will it fit (ring)', 'bare 18 (outside 8–16)', 'India 18, no question', o.slice(0, 80), /India 18/.test(o) && !/Is that/.test(o)); }
  await fit(R, '');
  // F-T12: outside the chart → warning, no size
  for (const [v, t, re] of [[12,'d',/smaller than the sizes on our chart \(US 3 to US 15\).*about US ½.*Kids/],[25,'d',/larger than the sizes on our chart.*about US 16½/],[40,'c',/smaller than.*about US 1½/]]) {
    const out = await ringMm(v, t); const b = await big(R);
    rec('Ring mm', `${t} ${v} outside chart`, 'chart warning, no size', b || out.slice(0, 90), !b && re.test(out));
  }
  for (const [v, exp] of [[14.1,'US 3'],[23.8,'US 15']]) { await ringMm(v, 'd'); const b = await big(R); rec('Ring mm', `d ${v} chart end`, exp, b, b === exp); }
  // F-T15: inch circumference
  { await ringMm(2.14, 'ci'); const b = await big(R); rec('Ring mm', 'ci 2.14 in around', 'US 7', b, b === 'US 7'); }
  await page.selectOption(`${R} .rbs-mm-type`, 'd'); await page.fill(`${R} .rbs-mm-val`, '17.3'); await page.selectOption(`${R} .rbs-mm-type`, 'ci');
  { const v = await page.inputValue(`${R} .rbs-mm-val`); rec('Ring mm', 'unit d→ci converts 17.3', '2.14', v, v === '2.14'); }
  await page.selectOption('#c .rbs-conv-from', 'cin');
  { const v = await page.inputValue('#c .rbs-conv-num'); const o = (await page.textContent('#c .rbs-conv-out')).trim(); rec('Converter', 'inch circumference default 2.14', 'US 7', v + ' / ' + o.slice(0, 12), v === '2.14' && /^US 7 =/.test(o)); }
  // F-T16: typed ring result has no calibration warning
  await ringMm(17.3, 'd');
  { const vis = !(await page.$eval(`${R} .rbs-approx`, e => e.classList.contains('rbs-hidden'))); const o = await page.textContent(`${R} .rbs-result`); rec('Ring mm', 'typed: no calibration notes', 'approx hidden, no ±¼ line', `approx ${vis ? 'shown' : 'hidden'}, ±¼ ${/card calibration the sizer/.test(o) ? 'shown' : 'hidden'}`, !vis && !/card calibration the sizer/.test(o)); }
  await page.click(`${R} .rbs-method[data-m="match"]`);
  { const vis = !(await page.$eval(`${R} .rbs-approx`, e => e.classList.contains('rbs-hidden'))); const o = await page.textContent(`${R} .rbs-result`); rec('Ring match', 'match: calibration notes', 'approx + ±¼ shown', `approx ${vis ? 'shown' : 'hidden'}`, vis && /card calibration the sizer/.test(o)); }
  await page.click(`${B} .rbs-method[data-m="hand"]`);
  { const vis = !(await page.$eval(`${B} .rbs-approx`, e => e.classList.contains('rbs-hidden'))); rec('Bangle hand', 'typed: no calibration warning', 'hidden', vis ? 'shown' : 'hidden', !vis); }
  // F-T19: unit hint per tool + decimal comma
  { const o = await hand(4, 'cm'); rec('Bangle hand', '4 cm unit hint', 'cm / inch', o.slice(0, 100), /Check the unit \(cm \/ inch\)/.test(o)); }
  { const o = await hand(184, 'cm'); rec('Bangle hand', '184 cm (comma lost)', 'dot hint', o.slice(0, 120), /Use a dot for decimals/.test(o)); }
  await page.click(`${R} .rbs-method[data-m="mm"]`);
  { const o = await ringMm(173, 'd'); rec('Ring mm', '173 mm (comma lost)', 'mm / inch + dot hint', o.slice(0, 160), /Check the unit \(mm \/ inch\)/.test(o) && /Use a dot for decimals \(17\.3\)/.test(o)); }
  await page.fill(`${R} .rbs-mm-val`, ''); await page.focus(`${R} .rbs-mm-val`); await page.keyboard.type('17,3');
  { const o = (await page.textContent(`${R} .rbs-result`)).replace(/\s+/g, ' '); const b = await big(R); rec('Ring mm', 'typed 17,3', 'dot hint, no size', b || o.slice(0, 80), !b && /Use a dot for decimals/.test(o)); }
  // --- ChatGPT audit 3 (2026-12-25), batch 1 ---
  // V-01: the converter shows no size outside the chart
  for (const [sys, v, want] of [['mm',1,''],['mm',13.6,''],['mm',13.7,'US 3'],['mm',17.3,'US 7'],['mm',24.2,'US 15'],['mm',24.3,''],['mm',100,''],['mm',-5,''],['circ',10,''],['circ',54.3,'US 7'],['in',9,''],['in',0.68,'US 7'],['cin',9,'']]) {
    await page.selectOption('#c .rbs-conv-from', sys); await page.fill('#c .rbs-conv-num', String(v));
    const o = (await page.textContent('#c .rbs-conv-out')).replace(/\s+/g, ' ').trim(); const table = !!(await page.$('#c .rbs-conv-out table'));
    rec('Converter range', `${sys} ${v}`, want || 'warning, no size', o.slice(0, 60), want ? table && o.startsWith(want + ' =') : !table && /^No size shown.*outside the normal/.test(o));
  }
  // V-02, V-03, N-01: the whole text must make sense (compared with US 7)
  await ringMm(17.3, 'd');
  const unread = /^Could not read/, range = /^That is outside the range/;
  for (const [v, re] of [
    ['-17.3 mm',unread],['-60 mm',unread],['US -7',unread],['−17.3 mm',unread],['US 7 garbage',unread],['2 99/1',unread],['US 7 9/1',unread],['US 7 4/4',unread],['1e5',unread],['7..5',unread],['XL',unread],['UK 14',unread],['17.3 mm 99',unread],
    ['US 100',range],['US 54',range],['India 54',range],['JP 99',range],['EU 100',range],['27 mm',range],['5 inch',range],
    ['US 7 (EU 54)',/^Fits: same size.*US 7 \(17\.3/],['EU 54 / US 7',/^Fits.*EU 54/],['US 7 / EU 54',/^Fits.*US 7/],['US 7, UK N½, EU 54',/^Fits.*US 7/],['US 7 EU 54',/^Fits.*US 7/],['UK N½ (US 7)',/^Fits.*N½/],['7 (17.3 mm)',/^Fits.*17\.3 mm inner/],['14 (17.2 mm)',/^Fits.*17\.2 mm inner/],['US 7 (EU 60)',/^These sizes do not match each other/],
    ['US7',/^Fits.*US 7/],['EU54',/^Fits.*EU 54/],['IT14',/^Fits.*Italy/],['US14',/^Too big.*US 14/],['India14',/^Fits.*India 14/],['IN 14',/^Fits.*India 14/],['14 in',/^Fits.*India 14/],['US-7',/^Fits.*US 7/],['7 US',/^Fits.*US 7/],['54 EU',/^Fits.*EU 54/],['India / Pakistan 14',/^Fits.*India 14/],['US / Canada 7',/^Fits.*US 7/],['U.S. 7',/^Fits.*US 7/],
    ['0.68 inch',/^Fits.*0\.68 in across \(17\.3/],['0.68"',/^Fits.*0\.68 in across/],['0.68 in',/^Fits.*0\.68 in across/],['2.14 in',/^Fits.*2\.14 in around/],['17,3',/^Fits.*17\.3 mm inner/],['17,3 mm',/^Fits.*17\.3 mm inner/],['17.3mm',/^Fits: same/],['1.73 cm',/^Fits: same/],['54 mm',/^Fits.*around/],['17.3 mm diameter',/^Fits: same/],['54.3 mm circumference',/^Fits: same/],
    ['7½',/US 7½/],['7 1/2',/US 7½/],['size 7',/^Fits.*US 7/],['N 1/2',/^Fits.*N½/],['UK Z+3',/^Too big.*Z\+3/],['Z',/UK Z /],['JP 14',/^Fits.*Japan 14/],['DE 54',/^Fits.*German 54/],['IT 54',/^Fits.*EU 54/],['ISO 54',/^Fits.*EU 54/],['FR 54',/^Fits.*EU 54/],
    ['EU 14',/^EU sizes run from about 41 to 76, so 14 is not an EU size/],['EU14',/^EU sizes run/],['EU 37',/^EU sizes run/],['EU 38',/^Too small.*EU 38/],
  ]) { const o = await fit(R, v); rec('Shop size reader (ring)', v, String(re), o.slice(0, 120), re.test(o)); }
  await fit(R, 'EU 14'); await page.click(`${R} .rbs-fit-pick[data-v="IT 14"]`);
  { const o = (await page.textContent(`${R} .rbs-fit-out`)).trim(); rec('Shop size reader (ring)', 'EU 14 → Italy button', 'Fits', o.slice(0, 60), /^Fits.*Italy/.test(o)); }
  await fit(R, '');
  await page.click(`${B} .rbs-method[data-m="hand"]`); await hand(18.4, 'cm');
  for (const [v, re] of [
    ['-60 mm',unread],['-2.6',unread],['2 99/1',unread],['2.6 garbage',unread],['2.6.8',unread],['26',unread],['2 0/5',unread],['105 mm',range],['20 inch',range],
    ['2.6',/^Fits.*2\.6 \(60\.3/],['2/6',/^Fits.*2\.6 \(60\.3/],['2-6',/^Fits.*2\.6/],['2 - 6',/^Fits.*2\.6/],['2:6',/^Fits.*2\.6/],['2 6',/^Fits.*2\.6/],['2,6',/^Fits.*2\.6/],['2 6/16',/^Fits.*60\.3/],['2 3/8',/^Fits.*60\.3/],['2⅜',/^Fits.*60\.3/],['2.375 in',/^Fits.*60\.3/],['6.2 cm',/^Fits.*62\.0/],['6.2',/^Fits.*62\.0/],['60 mm',/^Fits/],['19 cm',/190\.0 mm around/],['7.5 in',/^Fits.*7\.5 in around \(60\.6/],
    ['2.6 (60.3 mm)',/^Fits.*60\.3 mm inner/],['2.6 / 60 mm',/^Fits.*60\.0 mm inner/],['size 2.6 bangle',/^Fits.*2\.6/],['2.6 kangan',/^Fits.*2\.6/],['2.12',/2\.12 \(69\.9/],
  ]) { const o = await fit(B, v); rec('Shop size reader (bangle)', v, String(re), o.slice(0, 120), re.test(o)); }
  // V-04, N-02: no size (and nothing to save, share or compare) when no standard bangle fits
  for (const [v, want] of [[10,/about 1\.6 \(34\.9/],[11.9,/about 1\.8 \(38\.1/],[12.1,'Size 1.10'],[25.9,'Size 3.4'],[26.0,/larger than size 3\.4/],[30,/larger than size 3\.4.*at least 96 mm/]]) {
    const o = await hand(v, 'cm'); const b = await big(B); const btns = (await page.$$(`${B} .rbs-save, ${B} .rbs-share, ${B} .rbs-card-btn`)).length; const f = await fit(B, '3.4');
    rec('Bangle limits', `hand ${v} cm`, String(want), b || o.slice(0, 90), typeof want === 'string' ? b === want && btns === 3 : !b && btns === 0 && want.test(o) && /^Find your own size/.test(f));
  }
  await fit(B, '');
  // F-L01: ask link uses #ask=
  await page.click(`${R} details.rbs-ask summary`);
  await page.fill(`${R} .rbs-ask-name`, 'Test Name');
  await page.click(`${R} .rbs-ask-copy`);
  { const v = await page.inputValue(`${R} .rbs-ask-link`); rec('Ask link', 'link format', 'https://ringbanglesizer.com/#ask=Test%20Name', v, v === 'https://ringbanglesizer.com/#ask=Test%20Name'); }
  // F-T11: photo result needs the coin fitted first
  await page.click(`${B} .rbs-method[data-m="photo"]`);
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 800, 600); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.setInputFiles(`${B} .rbs-photo-file`, { name: 'p.png', mimeType: 'image/png', buffer: png });
  await page.waitForSelector(`${B} .rbs-photo-work:not(.rbs-hidden)`);
  await page.click(`${B} .rbs-photo-tabs [data-t="bangle"]`);
  await page.click(`${B} .rbs-m-photo .rbs-step[data-d="1"]`);
  { const o = (await page.textContent(`${B} .rbs-result`)).replace(/\s+/g, ' '); const b = await big(B); rec('Bangle photo', 'only bangle circle moved', 'no size, fit coin first', b || o.slice(0, 80), !b && /Fit the gold circle to the coin first/.test(o)); }
  await page.click(`${B} .rbs-photo-tabs [data-t="coin"]`);
  await page.click(`${B} .rbs-m-photo .rbs-step[data-d="1"]`);
  { const b = await big(B); rec('Bangle photo', 'coin + bangle fitted', 'a size', b, /^Size /.test(b)); }
  // V-04, N-02: photo limits. Coin circle = 100 px, so the bangle circle sets the measured mm.
  await page.selectOption(`${B} .rbs-photo-coin`, 'in10'); // 27 mm
  async function photo(mm) {
    for (const [t, px] of [['coin', 100], ['bangle', mm / 27 * 100]]) {
      await page.click(`${B} .rbs-photo-tabs [data-t="${t}"]`);
      await page.$eval(`${B} .rbs-photo-r`, (e, x) => { e.max = 5000; e.step = 'any'; e.value = x; e.dispatchEvent(new Event('input')); }, px);
    }
    return (await page.textContent(`${B} .rbs-result`)).replace(/\s+/g, ' ');
  }
  for (const [mm, want] of [[29.5,/outside normal bangle sizes/],[30.5,/below our chart.*about 1\.4 /],[38,/below our chart.*about 1\.8 /],[41.3,'Size 1.10'],[60.3,'Size 2.6'],[61,'Size 2.6'],[61.3,'Size 2.8'],[82.6,'Size 3.4'],[83.4,'Size 3.4'],[83.6,/larger than size 3\.4/],[89.9,/larger than size 3\.4/],[90.5,/outside normal bangle sizes/]]) {
    const o = await photo(mm); const b = await big(B); const btns = (await page.$$(`${B} .rbs-save, ${B} .rbs-share, ${B} .rbs-card-btn`)).length;
    rec('Bangle limits', `photo ${mm} mm`, String(want), b || o.slice(0, 90), typeof want === 'string' ? b === want && btns === 3 : !b && btns === 0 && want.test(o));
  }
  // --- ChatGPT final check (2026-12-25), 0.24.2 ---
  // Sizes that contradict each other: no verdict in either order, one button per size
  await page.click(`${R} .rbs-method[data-m="mm"]`); await ringMm(17.3, 'd');
  await page.click(`${B} .rbs-method[data-m="hand"]`); await hand(18.4, 'cm');
  const clash = /^These sizes do not match each other/;
  const picksOf = T => page.$$eval(`${T} .rbs-fit-pick`, l => l.map(b => b.dataset.v).join(' | '));
  for (const [T, v, want] of [
    [R,'US 7 (EU 70)','US 7 | EU 70'],[R,'EU 70 (US 7)','EU 70 | US 7'],[R,'US 7 / EU 70','US 7 | EU 70'],[R,'US 7 EU 70','US 7 | EU 70'],[R,'US 7 (UK Z)','US 7 | UK Z'],[R,'US 7 (20 mm)','US 7 | 20 mm'],[R,'US 7 (EU 57)','US 7 | EU 57'],[R,'US 7 (9)','US 7 | 9'],[R,'US 7, UK N½, EU 70','US 7 | UK N 1/2 | EU 70'],
    [B,'2.6 (50 mm)','2.6 | 50 mm'],[B,'50 mm (2.6)','50 mm | 2.6'],[B,'2.6, 2.8','2.6 | 2.8'],[B,'2.6 (63.5 mm)','2.6 | 63.5 mm'],[B,'2.6 (57 mm)','2.6 | 57 mm'],
  ]) { const o = await fit(T, v), p = await picksOf(T); rec('Sizes that clash', v, want, p + ' / ' + o.slice(0, 40), clash.test(o) && p === want && !/Fits|Too (big|small)|Loose|Tight/.test(o)); }
  for (const [T, v, pick, re] of [[R,'EU 70 (US 7)','US 7',/^Fits: same size/],[R,'EU 70 (US 7)','EU 70',/^Too big/],[R,'US 7, UK N½, EU 70','UK N 1/2',/^Fits/],[B,'2.6 (50 mm)','2.6',/^Fits/],[B,'2.6 (50 mm)','50 mm',/^Too small/]]) {
    await fit(T, v); await page.click(`${T} .rbs-fit-pick[data-v="${pick}"]`);
    const o = (await page.textContent(`${T} .rbs-fit-out`)).trim(); rec('Sizes that clash', `${v} → ${pick}`, String(re), o.slice(0, 60), re.test(o));
  }
  // The same size in several systems still gets a verdict, with no warning
  for (const [T, v] of [[R,'US 7 (EU 54)'],[R,'US 7 (EU 55)'],[R,'US 7 (17.3 mm)'],[R,'US 7 (54.3 mm)'],[R,'US 7 (UK N½) EU 54'],[R,'UK O (US 7)'],[R,'US 6 (EU 52)'],[R,'US 9 (EU 60)'],[R,'US 10 (EU 62)'],[R,'US 5 (EU 49)'],[R,'US 7 (14)'],[R,'17.3 mm (diameter)'],
    [B,'2.6 (60.3 mm)'],[B,'2.6 (60 mm)'],[B,'2.6 (61 mm)'],[B,'2.6 (59.5 mm)'],[B,'2.6 (6 cm)'],[B,'2.6 (189 mm)'],[B,'2.6 (190 mm)'],[B,'2.4 (57 mm)'],[B,'2.8 (2.5 in)']]) {
    const o = await fit(T, v); rec('Same size, two systems', v, 'verdict, no warning', o.slice(0, 80), /^(Fits|Too|Loose|Tight|A little)/.test(o) && !/do not match/.test(o));
  }
  // "diameter" and "circumference" decide how a bangle number is read; without them it is inferred
  for (const [v, re] of [
    ['diameter 190 mm',range],['190 mm diameter',range],['inner diameter 19 cm',range],['190 mm across',range],['190 mm (inner diameter)',range],['diameter 7.5 in',range],['7.5 in diameter',range],['diameter 7.5"',range],['circumference 60 mm',range],
    ['diameter 60.3 mm',/^Fits.*60\.3 mm inner/],['60 mm (inner diameter)',/^Fits.*60\.0 mm inner/],['diameter (60 mm)',/^Fits.*60\.0 mm inner/],['inner diameter 6 cm',/^Fits.*60\.0 mm inner/],['diameter 2.4 in',/^Fits.*2\.4 in/],['diameter 2 3/8 in',/^Fits.*60\.3/],['6.03 diameter',/^Fits.*60\.3/],['2.6 dia',/^Fits.*2\.6/],
    ['190 mm',/^Fits.*190\.0 mm around/],['7.5 in',/^Fits.*7\.5 in around/],['circumference 190 mm',/^Fits.*around/],['19 cm around',/^Fits.*around/],['190 mm (circumference)',/^Fits.*around/],['60 mm diameter (190 mm around)',/^Fits.*60\.0 mm inner/],
  ]) { const o = await fit(B, v); rec('Diameter / circumference (bangle)', v, String(re), o.slice(0, 100), re.test(o)); }
  for (const [v, re] of [['diameter 54 mm',range],['circumference 17.3 mm',range],['diameter 17.3 mm',/^Fits: same/],['circumference 54.3 mm',/^Fits: same/]]) { const o = await fit(R, v); rec('Diameter / circumference (ring)', v, String(re), o.slice(0, 100), re.test(o)); }
  await fit(R, ''); await fit(B, '');
  // The converter says so when the closest half size is smaller, and only then
  {
    const small = []; let seen = 0, wrong = '';
    for (const sys of await page.$$eval('#c .rbs-conv-from option', l => l.map(o => o.value))) {
      await page.selectOption('#c .rbs-conv-from', sys);
      if (!(await page.isVisible('#c .rbs-conv-size'))) { continue; }
      for (const [val, name] of await page.$$eval('#c .rbs-conv-size option', l => l.map(o => [o.value, o.textContent]))) {
        await page.selectOption('#c .rbs-conv-size', { label: name });
        const o = await page.textContent('#c .rbs-conv-out'); const m = o.match(/Closest standard half size: .*?\(([\d.]+) mm\)/); if (!m) { continue; }
        seen++; const says = /mm smaller, so it may feel tight/.test(o); if (says) { small.push(name); }
        if (says !== (+val - +m[1] > 0.1)) { wrong += name + ' '; }
      }
    }
    rec('Converter', 'closest half size is smaller', '5 sizes say so', small.join(', ') + (wrong ? ' WRONG ' + wrong : '') + ' of ' + seen, small.length === 5 && small.includes('EU 76') && !wrong);
    await page.selectOption('#c .rbs-conv-from', 'mm'); await page.fill('#c .rbs-conv-num', '24.2');
    const o = await page.textContent('#c .rbs-conv-out'); rec('Converter', '24.2 mm (above the last size)', 'no "next half size up"', o.slice(-150), /largest size in this chart/.test(o) && !/next half size up/.test(o));
  }
  rec('Console', 'all tools', 'no errors', errors.join(' | ') || 'none', errors.length === 0);
  // F-T18: India visitor → hand in cm, 20
  {
    const ctx = await browser.newContext({ locale: 'en-IN' });
    const p2 = await ctx.newPage();
    p2.on('pageerror', e => errors.push(String(e)));
    await p2.goto('file://' + path.join(__dirname, 'tool.html'));
    const u = await p2.inputValue(`${B} .rbs-hand-unit`), v = await p2.inputValue(`${B} .rbs-hand-val`);
    rec('Bangle hand', 'en-IN default unit', 'cm / 20', u + ' / ' + v, u === 'cm' && v === '20');
    // F-L01: ask landing from #ask= and from sessionStorage (where the head script moves ?ask=)
    await p2.goto('file://' + path.join(__dirname, 'tool.html') + '?x=1#ask=Test');
    { const t = await p2.textContent(`${R} .rbs-asked`).catch(() => ''); rec('Ask link', 'landing #ask=Test', 'greeting', t.slice(0, 40), /Test asked for your ring size/.test(t)); }
    await p2.evaluate(() => { sessionStorage.setItem('rbs_ask_landing_name', 'Ayesha'); });
    await p2.goto('file://' + path.join(__dirname, 'tool.html'));
    { const t = await p2.textContent(`${R} .rbs-asked`).catch(() => ''); rec('Ask link', 'landing from sessionStorage', 'greeting', t.slice(0, 40), /Ayesha asked for your ring size/.test(t)); }
    await ctx.close();
  }
  // --- ChatGPT audit 3, batch 3 ---
  // V-05: switching units never changes the size
  for (const v of [17.49, 17.1, 18.7]) {
    await ringMm(v, 'd'); const a = await big(R); const seen = [];
    for (const u of ['c', 'di', 'ci', 'd', 'ci', 'c', 'd']) { await page.selectOption(`${R} .rbs-mm-type`, u); seen.push(await big(R)); }
    rec('Unit switch', `ring ${v} mm, all units`, a, [...new Set(seen)].join(' / '), !!a && seen.every(x => x === a));
  }
  for (const v of [13, 14.9, 16.9, 17.9]) {
    await hand(v, 'cm'); const a = await big(B); const seen = [];
    for (const u of ['in', 'cm', 'in']) { await page.selectOption(`${B} .rbs-hand-unit`, u); seen.push(await big(B)); }
    rec('Unit switch', `hand ${v} cm, there and back`, a, [...new Set(seen)].join(' / '), !!a && seen.every(x => x === a));
  }
  { await ringMm(17.3, 'd'); await page.selectOption(`${R} .rbs-mm-type`, 'di'); await page.fill(`${R} .rbs-mm-val`, '0.75'); const b = await big(R); rec('Unit switch', 'new number after a switch is used', 'US 9', b, /US 9\b/.test(b)); }
  // V-06: the picked size first, the closest standard half size separately
  for (const [sys, label, head, std] of [['us', 'US 7', 'US 7 = UK N½ = EU 54', ''], ['us', 'US 7¼', 'US 7¼ = UK O = EU 55', 'US 7.5'], ['us', 'US 14¾', 'US 14¾ = ', 'US 15'],
    ['eu', 'EU 44', 'US 3 = UK F = EU 44', ''], ['eu', 'EU 54', 'US 7 = UK N½ = EU 54', ''], ['eu', 'EU 55', 'US 7¼ = UK O = EU 55', 'US 7.5'], ['eu', 'EU 76', 'US above 15 = UK above Z+5 = EU 76', 'US 15'],
    ['uk', 'UK N', 'US 6¾ = UK N = EU 54', 'US 7'], ['uk', 'UK N½', 'US 7 = UK N½ = EU 54', ''], ['uk', 'UK O', 'US 7¼ = UK O = EU 55', 'US 7.5'],
    ['india', 'India 14', 'US 7 = UK N½ = EU 54', ''], ['india', 'India 15', 'US 7¼ = UK O = EU 55', 'US 7.5']]) {
    const o = await conv(sys, label); const h = await page.textContent('#c .rbs-conv-big'); const m = /Closest standard half size: (US [\d.]+) =/.exec(o); const s = m ? m[1] : '';
    rec('Converter exact', label, head + ' | ' + (std || 'no note'), h + ' | ' + (s || 'no note'), h.startsWith(head) && s === std);
  }
  // V-07
  await ringMm(17.3, 'd');
  for (const [v, t] of [['US 7.99', 'US 8 ('], ['US 7.87', 'US 7¾ ('], ['US 7.88', 'US 8 ('], ['US 8', 'US 8 ('], ['US 7.25', 'US 7¼ (']]) { const o = await fit(R, v); rec('Fit label', v, t, o.slice(0, 110), o.includes('read as ' + t)); }
  { await page.click(`${B} .rbs-method[data-m="match"]`); const o = await fit(B, '2.8'); rec('Fit label', 'bangle note', 'no ¼ size', o, !/¼/.test(o) && /inside diameter in mm/.test(o)); }
  // N-04, N-06: nothing to save or share before the visitor has a result; widget shares the full tool
  for (const [w, kind, url] of [['', 'ring', 'https://ringbanglesizer.com/tool'], ['embed', 'ring', 'https://ringbanglesizer.com/'], ['embed', 'bangle', 'https://ringbanglesizer.com/bangle-size-calculator/']]) {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1200, height: 900 } });
    await ctx.route('**/*', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: require('fs').readFileSync(path.join(__dirname, 'tool.html')) }));
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)));
    await p.addInitScript(() => { navigator.share = d => { window.__s = d.url; return Promise.resolve(); }; });
    await p.goto(w ? `https://ringbanglesizer.com/embed/${kind}/` : url); const X = kind === 'ring' ? '#r' : '#b';
    const n0 = await p.locator(`${X} .rbs-save, ${X} .rbs-share, ${X} .rbs-card-btn`).count();
    await p.click(`${X} .rbs-confirm`); const n1 = await p.locator(`${X} .rbs-save, ${X} .rbs-share, ${X} .rbs-card-btn`).count();
    await p.click(`${X} .rbs-share`); const s = await p.evaluate(() => window.__s);
    rec('Save and share', `${w || 'site'} ${kind}`, `0 then 3 buttons, ${url}`, `${n0} then ${n1}, ${s}`, n0 === 0 && n1 === 3 && s === url);
    await ctx.close();
  }
  // --- ChatGPT audit 3, batch 2: analytics events (V-08, V-11). A fake clock skips the 6 s wait. ---
  {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1200, height: 900 } });
    await ctx.addInitScript(() => { window.__t = []; const st = window.setTimeout, ct = window.clearTimeout;
      window.setTimeout = (f, ms, ...a) => { if (ms === 6000) { window.__t.push(f); return -window.__t.length; } return st(f, ms, ...a); };
      window.clearTimeout = id => { if (id < 0) { window.__t[-id - 1] = null; } else { ct(id); } }; });
    async function events(fn) {
      const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e)));
      await p.goto('file://' + path.join(__dirname, 'tool.html'));
      const flush = () => p.evaluate(() => { const l = window.__t; window.__t = []; l.forEach(f => f && f()); });
      await fn(p, flush); await flush();
      const ev = await p.evaluate(() => (window.dataLayer || []).filter(x => x[1] === 'rbs_size_result').map(x => x[2]));
      await p.close(); return ev;
    }
    const mmTab = async (p, v) => { await p.click('#r .rbs-method[data-m="mm"]'); await p.fill('#r .rbs-mm-val', v); };
    const handTab = async (p, v) => { await p.click('#b .rbs-method[data-m="hand"]'); await p.selectOption('#b .rbs-hand-unit', 'cm'); await p.fill('#b .rbs-hand-val', v); };
    const sizes = ev => ev.map(e => e.rbs_kind + ' ' + e.rbs_size + ' ' + e.rbs_method).join(', ');
    for (const [name, want, fn] of [
      ['valid', 'ring US 8 mm', async p => { await mmTab(p, '18.1'); }],
      ['valid then invalid', '', async p => { await mmTab(p, '18.1'); await p.fill('#r .rbs-mm-val', '100'); }],
      ['valid then outside chart', '', async p => { await mmTab(p, '18.1'); await p.fill('#r .rbs-mm-val', '12'); }],
      ['valid then cleared', '', async p => { await mmTab(p, '18.1'); await p.fill('#r .rbs-mm-val', ''); }],
      ['only invalid', '', async p => { await mmTab(p, '100'); }],
      ['typed, then Match tab (starting size)', '', async p => { await mmTab(p, '18.1'); await p.click('#r .rbs-method[data-m="match"]'); }],
      ['A, B, A', 'ring US 8 mm, ring US 7 mm, ring US 8 mm', async (p, flush) => { await mmTab(p, '18.1'); await flush(); await p.fill('#r .rbs-mm-val', '17.3'); await flush(); await p.fill('#r .rbs-mm-val', '18.1'); }],
      ['same size twice', 'ring US 8 mm', async (p, flush) => { await mmTab(p, '18.1'); await flush(); await p.fill('#r .rbs-mm-val', '18.2'); }],
      ['ring and bangle on one page', 'ring US 8 mm, bangle 2.6 hand', async p => { await mmTab(p, '18.1'); await handTab(p, '18.4'); }],
      ['hand then too large', '', async p => { await handTab(p, '18.4'); await p.fill('#b .rbs-hand-val', '30'); }],
      ['tool closed (tab change)', '', async p => { await mmTab(p, '18.1'); await p.click('#r .rbs-tab[data-tab="bangle"]'); }],
    ]) { const ev = await events(fn); rec('Analytics', name, want || 'no event', sizes(ev) || 'no event', sizes(ev) === want); }
    const ev = await events(async p => { await mmTab(p, '18.1'); });
    rec('Analytics', 'event fields', 'kind, size, method, calibrated', Object.keys(ev[0]).join(','), Object.keys(ev[0]).join(',') === 'rbs_kind,rbs_size,rbs_method,rbs_calibrated');
    await ctx.close();
  }
  await browser.close();
  let pass = 0;
  for (const r of results) { if (r.pass) pass++; console.log(`${r.pass ? 'PASS' : 'FAIL'} | ${r.tool} | ${r.cse} | expected: ${r.expect} | shown: ${r.shown}`); }
  console.log(`\n${pass}/${results.length} pass`);
  process.exitCode = pass === results.length ? 0 : 1; // non-zero for CI (.github/workflows/checks.yml)
})();
