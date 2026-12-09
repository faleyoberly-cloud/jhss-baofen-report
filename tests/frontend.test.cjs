const {readFileSync} = require("node:fs");
const assert = require("node:assert/strict");
const {test} = require("node:test");
const vm = require("node:vm");

const load = file => readFileSync(new URL("../" + file, "file://" + __filename), "utf8");

test("subpath routes keep API traffic on the same gateway", async () => {
  for (const baseURI of ["https://school.test/", "https://school.test/baofen/", "file:///tmp/index.html"]) {
    const location = new URL(baseURI);
    const traffic = [];
    const window = {fetch: async input => traffic.push(input)};
    const context = vm.createContext({URL, window, location, document: {baseURI}});
    vm.runInContext(load("static/api-path.js"), context);
    const expected = location.pathname === "/baofen/" ? "/baofen" : "";
    await window.fetch("/api/bootstrap?example=1");
    await window.fetch("https://public.invalid/report");
    const exportPath = vm.runInContext('baofenApiHref("/api/export/cc-cr")', context);
    assert.deepEqual(traffic, [expected + "/api/bootstrap?example=1", "https://public.invalid/report"]);
    assert.equal(exportPath, expected + "/api/export/cc-cr");
  }
});

test("embed accepts context only from the trusted parent", () => {
  const code = load("static/app.js");
  const bridge = code.slice(code.indexOf("window.__MP_CONTEXT__ ="), code.indexOf("// App Init"));
  const handlers = {};
  const source = {};
  const window = {parent: source, addEventListener: (name, handler) => {handlers[name] = handler;}};
  const context = vm.createContext({
    window, URLSearchParams, location: new URL("https://reports.test/?embed=middle-platform"),
    document: {body: {classList: {add() {}}}}, applyTheme() {}
  });
  vm.runInContext(bridge + "\ninitMiddlePlatformBridge()", context);
  const accepted = {type: "JH_MP_CONTEXT", teacherName: "测试教师"};
  handlers.message({origin: "https://untrusted.invalid", source, data: accepted});
  handlers.message({origin: "https://new-admin-teach.jhpy.com", source: {}, data: accepted});
  assert.equal(window.__MP_CONTEXT__.teacherName, "");
  handlers.message({origin: "https://new-admin-teach.jhpy.com", source, data: accepted});
  assert.equal(window.__MP_CONTEXT__.teacherName, "测试教师");
});

test("the report opens the lookup record and skips the manual grading workflow", async () => {
  const code = load("static/app.js");
  const bridge = code.slice(code.indexOf("window.__MP_CONTEXT__ ="), code.indexOf("// App Init"));
  const calls = [];
  const context = vm.createContext({
    window: {}, URLSearchParams, location: new URL("https://reports.test/?workOrderId=DEMO-42&action=report"),
    fetch: async input => {
      calls.push(input);
      return {ok: true, json: async () => ({found: true, paper_id: "mp_demo", student_id: "s-demo"})};
    },
    STATE: {bootstrap: {papers: [{id: "mp_demo"}]}}, ensurePaperLoaded: async () => {},
    resetDraftForPaper() {}, renderCurrentView() {}, toast() {},
    PlanStudio: {open: async (paper, student, options) => {calls.push([paper, student, options.strictIdentity]);}}
  });
  assert.equal(await vm.runInContext(bridge + "\nhandleMiddlePlatformDeepLink()", context), true);
  assert.deepEqual(calls, ["/api/middle-platform/lookup?workOrderId=DEMO-42", ["mp_demo", "s-demo", true]]);
});
