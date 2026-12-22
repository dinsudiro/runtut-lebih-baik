import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";

test("workspace displays empty data, sanitizes links and reloads on conflict", async () => {
  const el = { addEventListener() {}, querySelector() { return null; }, replaceChildren() {}, dataset: {} };
  const workspace = fs.readFileSync(new URL("../dist/workspace.js", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../dist/app.js", import.meta.url), "utf8").replace("void openWorkspace();", "");
  const run = vm.runInNewContext(workspace + "\n" + app + `
    async ()=>{
      let writes=0, conflict=false;
      requestWorkspace=async(method="GET",body)=>{
        if(method==="GET")return {data:emptyWorkspace(),role:"editor",revision:2};
        assert.equal(body.revision,writes===0?0:1);
        writes++;
        if(conflict)throw Object.assign(new Error("conflict"),{status:409});
        return {data:body.data,role:"editor",revision:1};
      };
      applyWorkspace({data:emptyWorkspace(),role:"editor",revision:0});
      assert.match(pageTargets(),/Belum ada target/);
      await runChange(()=>{state.sources.push({id:"src-1",title:"Dokumen HTTPS",url:"https://example.org/ref"});flash("Tersimpan");});
      assert.equal(revision,1);
      assert.match(sourceLink("src-1"),/rel="noopener noreferrer"/);
      state.sources.push({id:"src-2",title:"sumber impor",url:"about:blank"});
      assert.doesNotMatch(sourceLink("src-2"),/href=/);
      state.sources.pop();
      conflict=true;
      await runChange(()=>{state.sources[0].title="Ubah";});
      assert.equal(revision,2);
      assert.equal(state.sources.length,0);
      assert.equal(writes,2);
    }
  `, { document: { getElementById: () => el, addEventListener() {} }, window: { addEventListener() {} },
    location: { hash: "#target" }, assert, URL, clearTimeout() {}, setTimeout() {} });
  await run();
});

test("Check accepts directional KPIs and opens Act only after Do and all indicators pass", () => {
  const el = { addEventListener() {}, querySelector() { return null; }, replaceChildren() {}, dataset: {} };
  const workspace = fs.readFileSync(new URL("../dist/workspace.js", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../dist/app.js", import.meta.url), "utf8").replace("void openWorkspace();", "");
  vm.runInNewContext(workspace + "\n" + app + `
    const t={id:"t",project:"p",title:"Kunjungan rawat jalan",period:"2027",actual:200,target:300,measureUnit:"pasien/hari"};
    const i={id:"i",title:"Uji antrean",cause:"Waktu tunggu",measure:"Rata-rata waktu tunggu",measureUnit:"menit",
      baseline:75,target:30,direction:"lt",startDate:"2027-01-01",endDate:"2027-06-30"};
    const p={id:"p",title:t.title,period:"2027-01",startDate:i.startDate,endDate:i.endDate,baseline:200,goal:300,
      stage:"study",status:"Berjalan",archives:[],customIdeas:[i],activities:[],decisions:{},updates:[]};
    state={...emptyWorkspace(),targets:[t],projects:[p]};
    assert.equal(meetsIndicator(0,0,"eq"),true);
    assert.equal(meetsIndicator(30,30,"lt"),false);
    assert.equal(meetsIndicator(30,30,"lte"),true);
    assert.equal(inRange("2027-06-30",cycleStart(p),cycleEnd(p)),true);
    assert.equal(inRange("2027-07-01",cycleStart(p),cycleEnd(p)),false);
    assert.match(pageTargets(),/Plan · Target Belum Tercapai/);
    p.updates.push({metric:"outcome",date:"2027-06-30",value:325},{metric:"i",date:"2027-06-30",value:29,unit:"menit"});
    p.activities.push({idea:"i",date:"2027-06-04",completion:"partial"});
    assert.equal(checkProgress(p).ready,false);
    assert.match(pageCheck(p,latest(p)),/Lanjut ke Siklus 2/);
    assert.doesNotMatch(pageAct(p,latest(p)),/data-cmd="standardize-cycle"/);
    p.activities.push({idea:"i",date:"2027-06-28",completion:"complete"});
    p.updates[1].value=30;
    assert.equal(checkProgress(p).ready,false);
    p.updates[1].value=29;
    assert.equal(checkProgress(p).ready,true);
    assert.match(pageCheck(p,latest(p)),/Lanjut ke Act/);
    assert.match(pageAct(p,latest(p)),/data-cmd="standardize-cycle"/);
    delete i.measureUnit;delete i.startDate;delete i.endDate;delete i.direction;
    i.target=80;
    p.updates[1]={metric:"i",date:"2027-06-30",num:8,den:10};
    assert.equal(checkProgress(p).ready,true);
    assert.equal(updateText(p.updates[1],p),"80%");
    delete p.activities[1].completion;
    assert.equal(checkProgress(p).ready,false);
  `, { document: { getElementById: () => el, addEventListener() {} }, window: { addEventListener() {} },
      location: { hash: "#target" }, assert, URL, clearTimeout() {}, setTimeout() {} });
});
