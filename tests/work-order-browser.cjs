/* Full FastAPI workflow against a temporary SQLite store and a test browser. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {spawn} = require("node:child_process");
const {randomBytes, createHmac} = require("node:crypto");
const assert = require("node:assert/strict");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = path.resolve(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "baofen-work-order-"));
const seeds = path.join(temp, "seeds");
fs.mkdirSync(seeds);
for (const file of ["papers.json", "rules.json", "syllabuses.json", "tags.json"]) {
  fs.copyFileSync(path.join(root, "data", file), path.join(seeds, file));
}
const staffKey = randomBytes(24).toString("hex");
const secret = randomBytes(24).toString("hex");
const startup = [
  "import os, socket, uvicorn, server",
  "server.DATA_DIR = os.environ['JHSS_TEST_SEEDS']",
  "sock = socket.socket()",
  "sock.bind(('127.0.0.1', 0))",
  "print(sock.getsockname()[1], flush=True)",
  "uvicorn.Server(uvicorn.Config(server.app, log_level='error')).run(sockets=[sock])"
].join("\n");
const app = spawn(process.env.PYTHON || "python3", ["-B", "-c", startup], {
  cwd: root, stdio: ["ignore", "pipe", "inherit"],
  env: {...process.env, JHSS_RUNTIME_DIR: path.join(temp, "runtime"), JHSS_TEST_SEEDS: seeds, JHSS_STAFF_PROXY_SECRET: staffKey,
    JHSS_MP_WEBHOOK_SECRET: secret, JHSS_MP_API_TOKEN: "", JHSS_LOCAL_DEMO: "0",
    JHSS_PUBLIC_BASE_URL: "", JHSS_SHARE_BASE_URL: ""}
});
const origin = new Promise((resolve, reject) => {
  app.once("error", reject);
  app.once("exit", code => reject(new Error("测试服务退出 " + code)));
  app.stdout.once("data", chunk => resolve("http://127.0.0.1:" + String(chunk).trim()));
});

(async () => {
  let browser;
  try {
    const base = await origin;
    let ready = false;
    for (let retry = 0; retry < 40 && !ready; retry += 1) {
      ready = await fetch(base + "/healthz").then(r => r.ok, () => false);
      if (!ready) await new Promise(resolve => setTimeout(resolve, 75));
    }
    assert(ready, "FastAPI test service did not start");
    const fixtures = JSON.parse(fs.readFileSync(path.join(root, "middle_platform_kit/samples/test_payloads.json"), "utf8"));
    const order = fixtures.case_1_december_math_admitted;
    order.student.studentNo = "SYNTHETIC-BROWSER-STUDENT";
    const payload = JSON.stringify(order);
    const second = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", secret).update(second + "." + payload).digest("hex");
    const posted = await fetch(base + "/api/middle-platform/work-order-graded", {method: "POST",
      body: payload, headers: {"Content-Type": "application/json", "X-JHSS-Timestamp": second, "X-JHSS-Signature": signature}});
    const pushed = await posted.json();
    assert.equal(posted.status, 200, JSON.stringify(pushed));
    assert.equal(pushed.status, "imported");

    browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined, headless: true});
    const errors = [];
    const staff = await browser.newContext({extraHTTPHeaders: {"X-JHSS-Staff-Key": staffKey}, acceptDownloads: true});
    const page = await staff.newPage();
    page.on("pageerror", err => errors.push(err.message));
    const requests = [];
    page.on("response", response => {
      if (new URL(response.url()).pathname.startsWith("/api/")) requests.push([response.status(), new URL(response.url()).pathname]);
    });
    await page.goto(new URL(pushed.report_preview_url, base).href);
    const frame = page.frameLocator(".studio-proof iframe");
    try {
      await frame.locator(".bp-page").first().waitFor({timeout: 8000});
    } catch {
      throw new Error(JSON.stringify({requests, errors, body: (await page.locator("body").innerText()).slice(-400)}));
    }
    assert((await frame.locator("body").innerText()).includes(order.student.studentName));
    assert.equal(await frame.locator(".bp-page").count(), 2);
    for (const [edition, count] of [["parent", 2], ["teacher", 3]]) {
      const [file] = await Promise.all([page.waitForEvent("download"), page.locator(`[data-action=print-${edition}]`).click()]);
      await file.saveAs(path.join(temp, edition + ".pdf"));
      const pdf = fs.readFileSync(path.join(temp, edition + ".pdf"), "latin1");
      assert.equal((pdf.match(/\/Type\s*\/Page\b/g) || []).length, count, edition);
    }
    const [shareResponse] = await Promise.all([page.waitForResponse(r => r.url().endsWith("/api/share-plan") && r.request().method() === "POST"),
      page.locator("[data-action=share]").click()]);
    const share = await shareResponse.json();
    assert.equal(shareResponse.status(), 200, JSON.stringify(share));
    const family = await browser.newPage({viewport: {width: 390, height: 844}});
    family.on("pageerror", err => errors.push(err.message));
    await family.goto(new URL(share.url, base).href);
    await family.locator(".ps-radar-wrap svg").waitFor();
    assert.equal((await family.request.get(base + "/api/bootstrap")).status(), 401);
    assert.equal(await family.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({machineHmac: true, isolatedSqlite: true, clickedWorkOrderStudent: true,
      parentA4Pages: 2, teacherA4Pages: 3, anonymousFamilyH5: true, anonymousWorkspaceDenied: true, errors}));
  } finally {
    if (browser) await browser.close();
    const exited = new Promise(resolve => app.once("exit", resolve));
    if (app.exitCode === null) {app.kill("SIGTERM"); await exited;}
    fs.rmSync(temp, {recursive: true, force: true});
  }
})().catch(err => {console.error(err); process.exitCode = 1;});
