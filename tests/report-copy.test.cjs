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

test("radar titles distinguish math from the four five-axis subjects", () => {
  const scope = vm.createContext();
  load(scope, "knowledge-diagnosis");
  load(scope, "expert-copy");
  const labels = JSON.parse(vm.runInContext(
    'JSON.stringify(["语文", "数学", "英语", "物理", "化学"].flatMap(subject => [' +
    'ExpertCopy.radarTitle(subject), KnowledgeDiagnosis.radarTitle(subject)]))', scope));
  assert.equal(labels.length, 10);
  assert.deepEqual(labels, ["五","六","五","五","五"].flatMap(n => Array(2).fill("学科"+n+"维分析")));
});

test("older family snapshots use the subject to render the current analysis title", () => {
  const oldTitle = ["数学六维核心", "素养画像"].join("");
  const root = {innerHTML: "", querySelectorAll: () => [], querySelector: () => null};
  const scope = vm.createContext({
    URL, location: {href: "https://sample.test/share.html"},
    document: {getElementById: () => root},
    oldTitle,
  });
  load(scope, "parent-copy");
  load(scope, "share-view");
  vm.runInContext('ShareView.renderParentPage(ShareView.publicSnapshot({' +
    'student_name: "合成回归样例", subjects: [{subject: "数学", radar_title: oldTitle,' +
    'diagnosis_cards: [{title: "旧诊断标题", text: "旧诊断内容"}],' +
    'knowledge_topics: [{name: "旧专题标题", pct: 20}]}]}), {chartMode: "topics"})', scope);
  assert.match(root.innerHTML, /<h2>学科六维分析<\/h2>/);
  for (const subject of ["语文","英语","物理","化学"]) {
    scope.subject = subject;
    vm.runInContext('ShareView.renderParentPage({student_name: "样例", subjects:[{subject, radar_title: "学科素养画像"}]})', scope);
    assert.match(root.innerHTML, /<h2>学科五维分析<\/h2>/);
    assert.doesNotMatch(root.innerHTML, /素养画像/);
  }
  assert.ok(!root.innerHTML.includes(oldTitle));
  assert.doesNotMatch(root.innerHTML, /旧诊断内容|旧专题标题/);
});
