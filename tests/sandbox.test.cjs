const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

test("sandbox releases rerendered preset buttons and retains the calibrated grade cutoffs", async () => {
  const subject = "物理";
  const rule = n => ({has_grade:true, grades:[{min:n}], bands:[{max:n}]});
  const official = {[subject]:rule(90)};
  const ermo = {[subject]:rule(85)};
  const STATE = {view:"validation", sandboxOpen:true, rules:official,
    bootstrap:{default_rules:official, ermo_reference_rules:ermo}};
  let buttons = [{disabled:false}];
  const ctx = vm.createContext({
    document:{addEventListener(){}, querySelectorAll(){return buttons}},
    STATE, structuredClone, toast(){}, async runSandbox(){
      assert.ok(buttons[0].disabled);
      buttons = [{disabled:true}];
    }
  });
  const presets = vm.runInContext(fs.readFileSync(path.join(__dirname,"../static/rule-presets.js"),"utf8")+"\nRulePresets",ctx);
  for (const id of ["ermo","default"]) {
    await presets.applySubject(subject,id,"sandbox");
    assert.equal(buttons[0].disabled,false);
    assert.equal(presets.subjectMode(subject,STATE.sandboxRules),id);
    assert.equal(STATE.sandboxRules[subject].grades[0].min,90);
    assert.equal(official[subject].bands[0].max,90);
  }
});
