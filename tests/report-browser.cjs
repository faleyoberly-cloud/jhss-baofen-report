/*
 * 合成学生浏览器验收。运行 npm 环境提供的 Playwright，或通过 PLAYWRIGHT_MODULE 指定其路径。
 * 用法：node tests/report-browser.cjs [输出目录]。CHROME_PATH 可指定 Chromium 浏览器。
 * 只在 127.0.0.1 启动测试服务，读取正式课程和试题定义。所有学生均由本脚本构造。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const output = process.argv[2] ? path.resolve(process.argv[2]) : fs.mkdtempSync(path.join(os.tmpdir(), 'jh-reports-'));
const readAsset = name => fs.readFileSync(path.join(root, 'static', name));
const readCurriculum = name => JSON.parse(fs.readFileSync(path.join(root, 'data', `${name}.json`)));
const shellScripts = ['scoring.js', 'syllabus.js', 'knowledge-diagnosis.js', 'parent-copy.js', 'expert-copy.js', 'qr.js',
  'pdf-export.js', 'plan-print.js', 'share-view.js', 'plan.js'];
const shellStyles = ['styles.css', 'plan.css', 'plan-ui.css', 'share-view.css'];
const familyAssets = ['share-view.css', 'parent-copy.js', 'plan-print.js', 'share-view.js', 'share-boot.js', 'pdf-export.js', 'logo-dark.png'];
const testAssets = new Set([...shellScripts, ...shellStyles, ...familyAssets, 'logo-light.png']);
const token = 'jh'+'0'.repeat(32)+'.1900000000000.'+'a'.repeat(64);
const identityOptions = {strictIdentity: true, preferCurrent: true};

function contextData() {
  const papers = readCurriculum('papers');
  function paper(subject, id, name, date) {
    const template = papers.find(p => p.subject === subject);
    return {id, name, subject, term: date, full_mark: template.full_mark, questions: template.questions};
  }
  const tests = [
    paper('数学', 'source', '合成数学当前卷', '2026年9月'),
    paper('数学', 'more', '合成数学另一卷', '2026年11月'),
    paper('物理', 'other', '合成物理同名卷', '2026年10月')
  ];
  return {
    papers: tests,
    rules: readCurriculum('rules'),
    syllabuses: readCurriculum('syllabuses').filter(s => ['数学', '物理'].includes(s.subject) && s.grade === '高三')
  };
}

// 浏览器中运行真实算分与报告模块，替代工作台的身份数据接口。
function setUpRecords(data) {
  window.esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  window.toast = () => {};
  window.loaded = [];
  window.STATE = {
    rules: data.rules,
    bootstrap: {syllabuses: data.syllabuses, papers: data.papers.map(p => ({...p, student_count: 1}))}
  };
  const levels = ['①', '②', '③', '④'].map((code, i) => ({code, label: ['稳拿分', '中档提分', '攻坚', '压轴'][i]}));
  window.records = new Map(data.papers.map((p, i) => {
    const person = {id: `s${i}`, name: '合成学员甲', student_no: i === 2 ? 'S-OTHER' : 'S-TEST'};
    const scores = Object.fromEntries(p.questions.map((q, k) => {
      const ratio = i === 1 ? 0.8 : (k % 3 === 1 ? 0.4 : 0.7);
      return [q.id, Math.floor(q.score * ratio)];
    }));
    const calc = ScoreEngine.calculateStudent(p, scores, STATE.rules, null, levels);
    const row = {name: person.name, student_id: person.id, class_type: '合成班', calc};
    return [p.id, {paper: p, students: [person], cohort: {results: [row]}}];
  }));
  window.ensurePaperLoaded = async id => {
    loaded.push(id);
    return records.get(id);
  };
}

function fixturePage(data, offline = false) {
  const styles = shellStyles.map(name => offline ? `<style>${readAsset(name)}</style>` : `<link rel="stylesheet" href="./static/${name}">`);
  const logos = ['light', 'dark'].map(theme => {
    const src = offline ? `data:image/png;base64,${readAsset(`logo-${theme}.png`).toString('base64')}` : `./static/logo-${theme}.png`;
    return `<img class="logo-for-${theme}" width="32" src="${src}">`;
  });
  const scripts = shellScripts.map(name => {
    const tag = offline ? `<script>${readAsset(name)}</script>` : `<script src="./static/${name}"></script>`;
    return name === 'scoring.js' ? `${tag}<script>(${setUpRecords})(${JSON.stringify(data)})</script>` : tag;
  });
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles.join('')}</head>
    <body><div class="brand-box">${logos.join('')}</div>${scripts.join('')}</body></html>`;
}

function fixtureServer(data) {
  const state = {snapshot: null, requests: []};
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    state.requests.push({method: req.method, pathname: url.pathname});
    const pathname = url.pathname.replace(/^\/baofen\//, '/');
    function send(type, body) {
      res.writeHead(200, {'Content-Type': type, 'Cache-Control': 'no-store'});
      res.end(body);
    }
    if (pathname === '/') return send('text/html;charset=utf-8', fixturePage(data));
    if (pathname === '/share.html' || pathname === '/share') return send('text/html;charset=utf-8', readAsset('share.html'));
    if (pathname === '/api/share-plan' && req.method === 'POST') {
      let buffer = '';
      req.on('data', chunk => { buffer += chunk; });
      req.on('end', () => {
        state.snapshot = JSON.parse(buffer);
        send('application/json', JSON.stringify({ok: true, id: token, url: `./share.html?share=${token}`, expires_at: '2027-01-08T00:00:00Z'}));
      });
      return;
    }
    if (pathname === '/api/share-plan' && url.searchParams.get('id') === token) {
      return send('application/json', JSON.stringify({ok: true, plan: state.snapshot}));
    }
    const name = path.basename(pathname);
    if (pathname === `/static/${name}` && testAssets.has(name)) {
      const type = name.endsWith('.js') ? 'application/javascript' : (name.endsWith('.css') ? 'text/css' : 'image/png');
      return send(type, readAsset(name));
    }
    res.writeHead(404).end();
  });
  return {server, state};
}

async function download(page, selector, filename) {
  const [file] = await Promise.all([page.waitForEvent('download', {timeout: 30000}), page.locator(selector).click()]);
  const destination = path.join(output, filename);
  await file.saveAs(destination);
  assert.equal(await file.failure(), null);
  return fs.statSync(destination).size;
}

async function openReport(page, options = identityOptions) {
  await page.evaluate(opts => PlanStudio.open('source', 's0', opts), options);
  const status = await page.locator('#planStudio [role=status]').innerText();
  assert(status.includes('2 页'), status);
}

async function checkPrintedEditions(page) {
  const results = {};
  for (const [edition, count] of [['parent', 2], ['teacher', 3]]) {
    await page.locator(`[data-edition=${edition}]`).click();
    const frame = page.frameLocator('.studio-proof iframe');
    const pages = frame.locator('.bp-page');
    await pages.nth(count - 1).waitFor();
    assert.equal(await pages.count(), count);
    const body = await frame.locator('body').innerText();
    assert(body.includes('合成学员甲'));
    assert(body.includes('学科六维分析'));
    assert(!body.includes('素养画像'));
    assert.equal(body.includes('历史合同对照'), edition === 'teacher');
    await page.screenshot({path: path.join(output, `${edition}-studio.png`)});
    const htmlBytes = await download(page, '[data-action=download]', `${edition}.html`);
    const pdfBytes = await download(page, `[data-action=print-${edition}]`, `${edition}.pdf`);
    const pdf = fs.readFileSync(path.join(output, `${edition}.pdf`), 'latin1');
    assert.equal((pdf.match(/\/Type\s*\/Page\b/g) || []).length, count);
    assert.equal((pdf.match(/\/MediaBox\s*\[\s*0\s+0\s+595\.28\s+841\.89\s*\]/g) || []).length, count);
    results[edition] = {previewPages: count, pdfPages: count, mediaBoxPoints: [595.28, 841.89], htmlBytes, pdfBytes};
  }
  return results;
}

function assertPublicFields(snapshot) {
  const privateFields = new Set(['student_no', 'student_id', 'id', 'scores', 'qno', 'questions', 'tiers', 'rates',
    'contract_raw', 'school', 'class_type', 'final_raw', 'paper_name', 'full', 'earned', 'lost', 'recovery_rate']);
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      assert(!privateFields.has(key), key);
      visit(child);
    }
  }
  visit(snapshot);
  assert.deepEqual(Object.keys(snapshot).sort(), ['advisor', 'date', 'note', 'student_name', 'subjects']);
}

async function checkFamilyPage(page, url, prefix, capture) {
  const paths = new Set();
  const requests = request => { paths.add(new URL(request.url()).pathname); };
  page.on('request', requests);
  try {
    await page.goto(url);
    await page.locator('.ps-chart-card[data-chart-mode=radar]').waitFor();
    assert.equal(await page.locator('.ps-chart-card').count(), 1);
    assert.equal(await page.locator('.ps-chart-card h2').innerText(), '学科六维分析');
    assert.equal(await page.locator('.ps-radar-wrap svg').count(), 1);
    assert.equal(await page.locator('.ps-diagnosis, .ps-topic-grid').count(), 0);
    assert.equal(await page.locator('.ps-stage-item').count(), 6);
    const cards = await page.locator('.ps-card').count();
    const width = await page.evaluate(() => ({viewport: innerWidth, document: document.documentElement.scrollWidth,
      overflow: [...document.querySelectorAll('.ps-card')].some(e => e.getBoundingClientRect().right > innerWidth + 1)}));
    assert.equal(width.overflow, false);
    assert.equal(width.document, 390);
    let mobilePdfBytes;
    if (capture) {
      await page.screenshot({path: path.join(output, 'h5-mobile.png')});
      mobilePdfBytes = await download(page, '[data-ps-download]', 'h5-mobile.pdf');
    }
    const expected = new Set([new URL(url).pathname, `${prefix}/api/share-plan`, ...familyAssets.map(n => `${prefix}/static/${n}`)]);
    assert.deepEqual([...paths].sort(), [...expected].sort());
    return {cards, width, requests: [...paths].sort(), mobilePdfBytes};
  } finally {
    page.off('request', requests);
  }
}

async function checkIdentity(page) {
  await page.locator('[data-action=close]').click();
  await openReport(page, {});
  assert.equal(await page.locator('[data-record="数学"] option').count(), 2);
  assert.equal(await page.locator('[data-subject="物理"]').count(), 0);
  const selected = page.locator('[data-record="数学"] option:checked');
  assert((await selected.innerText()).includes('另一卷'));
  await page.locator('[data-action=close]').click();
  await openReport(page, true);
  assert((await selected.innerText()).includes('当前卷'));
  await page.locator('[data-action=close]').click();
  await page.evaluate(() => { records.get('source').students[0].student_no = ''; loaded.length = 0; });
  await openReport(page, {});
  assert.deepEqual(await page.evaluate(() => loaded), ['source']);
  return {strictLoadCalls: ['source'], sameAccountMatchingRecords: 2, unrelatedSameNameSubjects: 0, noAccountLoadsSourceOnly: true, manualUsesLatest: true, afterEntryUsesCurrent: true};
}

async function checkOffline(page, data) {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-fixture-'));
  const fixture = path.join(fixtureDir, 'staff.html');
  try {
    fs.writeFileSync(fixture, fixturePage(data, true));
    await page.goto(require('node:url').pathToFileURL(fixture).href);
    await openReport(page);
    await page.locator('[data-edition=teacher]').click();
    const name = 'offline-single-parent.html';
    const bytes = await download(page, '[data-action=share]', name);
    const html = fs.readFileSync(path.join(output, name), 'utf8');
    assert.equal((html.match(/<article class="bp-page/g) || []).length, 2);
    for (const marker of ['S-TEST', '合成数学另一卷', '历史合同对照', 'const STATE', 'ShareView', '/api/']) assert(!html.includes(marker), marker);
    return {bytes, parentOnlyFromTeacherEdition: true};
  } finally {
    fs.rmSync(fixtureDir, {force: true, recursive: true});
  }
}

async function checkPhysicsSyllabus(page) {
  const expected = await page.evaluate(async opts => {
    await PlanStudio.open('other', 's2', opts);
    const {paper, cohort: {results: [row]}} = records.get('other');
    return Syllabus.makePlan(STATE.bootstrap.syllabuses, paper, row).lessons.map(lesson => lesson.title);
  }, identityOptions);
  const status = await page.locator('#planStudio [role=status]').innerText();
  assert(status.includes('2 页'), status);
  const frame = page.frameLocator('.studio-proof iframe');
  await frame.locator('.bp-duplex-stage-table').waitFor({state: 'attached', timeout: 5000});
  assert.equal(await frame.locator('.bp-page').count(), 2);
  assert.equal(await frame.locator('.bp-duplex-stage-table thead th').count(), 4);
  assert.equal(await frame.locator('.bp-parent-chart h3').innerText(), '学科五维分析');
  const stages = await frame.locator('.bp-duplex-stage-table tbody tr').count();
  assert(stages >= 6);
  const text = await frame.locator('.bp-duplex-stage-table tbody').innerText();
  for (const title of expected) assert(text.includes(title), title);
  const pdfBytes = await download(page, '[data-action=print-parent]', 'parent-physics.pdf');
  const pdf = fs.readFileSync(path.join(output, 'parent-physics.pdf'), 'latin1');
  assert.equal((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 2);
  return {stages, lessons: expected.length, pdfBytes};
}

async function main() {
  fs.mkdirSync(output, {recursive: true});
  const data = contextData();
  const {server, state} = fixtureServer(data);
  let browser;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || undefined});
    const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true});
    const errors = [], external = [];
    ctx.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    await ctx.route(/^https?:/, route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push('blocked');
      return route.abort();
    });
    const page = await ctx.newPage();
    await page.goto(`${origin}/baofen/`);
    await openReport(page);
    assert.deepEqual(await page.evaluate(() => loaded), ['source']);
    assert.equal(await page.locator('[data-record] option').count(), 1);
    const preview = page.frameLocator('.studio-proof iframe');
    await preview.locator('.bp-parent-chart[data-chart-mode=radar] svg').waitFor();
    assert.equal(await page.locator('select[data-chart-mode]').count(), 0);
    assert.equal(await preview.locator('.bp-parent-chart svg').count(), 1);
    assert.equal(await preview.locator('.bp-recipe').count(), 3);
    assert.equal(await preview.locator('.bp-parent-diagnosis, .bp-topic-track').count(), 0);
    assert.equal(await preview.locator('.bp-duplex-stage-table thead th').count(), 4);
    assert.equal(await preview.locator('.bp-duplex-stage-table tbody tr').count(), 6);
    const primary = await checkPrintedEditions(page);
    await page.locator('[data-action=share]').click();
    await page.locator('#shareUrlInput').waitFor();
    const url = await page.locator('#shareUrlInput').inputValue();
    assert.equal(url, `${origin}/baofen/share.html?share=${token}`);
    assert(state.requests.some(req => req.method === 'POST' && req.pathname === '/baofen/api/share-plan'));
    assertPublicFields(state.snapshot);
    const mobile = await ctx.newPage();
    await mobile.setViewportSize({width: 390, height: 844});
    const h5 = {
      mounted: await checkFamilyPage(mobile, url, '/baofen', true),
      root: await checkFamilyPage(mobile, `${origin}/share?share=${token}`, '', false),
      legacyChartParameter: await checkFamilyPage(mobile, `${url}&chartMode=topics`, '/baofen', false)
    };
    await page.locator('.share-modal [data-close]').click();
    const strictIdentity = await checkIdentity(page);
    const physicsPage = await ctx.newPage();
    await physicsPage.goto(`${origin}/baofen/`);
    const detailedPhysics = await checkPhysicsSyllabus(physicsPage);
    await physicsPage.close();
    const offline = await checkOffline(page, data);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    const result = {synthetic: true, browser: browser.version(), primary, h5, strictIdentity, detailedPhysics, offline, javascriptErrors: 0, externalRequests: 0};
    fs.writeFileSync(path.join(output, 'report-evidence.json'), JSON.stringify(result, null, 2));
    console.log(`合成报告验收通过，证据位于 ${output}`);
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
