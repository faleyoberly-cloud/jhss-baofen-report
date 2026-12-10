const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function load(scope, name) {
  const code = fs.readFileSync(new URL("../static/" + name + ".js", "file://" + __filename), "utf8");
  vm.runInContext(code, scope);
}

test("confirmed non-numeric or nonpositive targets produce a stable do-not-guarantee label", () => {
  const scope = vm.createContext({
    STATE: {rules: {语文: {}, 数学: {}, 英语: {}}},
    values: ["不保分", " 不保分 ", 0, -1, "无效数值", "Infinity", 112],
  });
  load(scope, "expert-copy");
  const rows = JSON.parse(vm.runInContext(`JSON.stringify(values.map(value =>
    ExpertCopy.effectiveTarget({subject: "数学"}, {final_score: 101}, {value, confirmed: true})
  ))`, scope));
  for (const result of rows.slice(0, -1)) {
    assert.equal(result.eligible, false);
    assert.equal(result.displayMain, "先夯实基础");
    assert.equal(result.displayShort, "暂不保分");
    assert.equal(result.displayScore, null);
    assert.equal(result.aiNumeric, 101);
    assert.equal(result.hasOverride, true);
  }
  assert.equal(rows.at(-1).displayMain, "112 分");
});

test("the two diagnostics use the same competency title on all five subjects", () => {
  const scope = vm.createContext();
  load(scope, "knowledge-diagnosis");
  load(scope, "expert-copy");
  const labels = JSON.parse(vm.runInContext(
    'JSON.stringify(["语文", "数学", "英语", "物理", "化学"].flatMap(subject => [' +
    'ExpertCopy.radarTitle(subject), KnowledgeDiagnosis.radarTitle(subject)]))', scope));
  assert.equal(labels.length, 10);
  labels.forEach(label => assert.equal(label, "学科素养画像"));
});

test("older family snapshots render the current competency title", () => {
  const root = {innerHTML: "", querySelectorAll: () => [], querySelector: () => null};
  const scope = vm.createContext({
    URL, location: {href: "https://sample.test/share.html"},
    document: {getElementById: () => root},
    oldTitle: "数学六维核心素养画像",
  });
  load(scope, "share-view");
  vm.runInContext('ShareView.renderParentPage(ShareView.publicSnapshot({' +
    'student_name: "合成回归样例", subjects: [{subject: "数学", radar_title: oldTitle}]}))', scope);
  assert.match(root.innerHTML, /<h2>学科素养画像<\/h2>/);
  assert.doesNotMatch(root.innerHTML, /核心素养画像/);
});
