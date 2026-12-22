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

test("target Plan opens 5 Why from prioritized Fishbone points and keeps old cycles read-only", () => {
  const el = { addEventListener() {}, querySelector() { return null; }, dataset: {} };
  const workspace = fs.readFileSync(new URL("../dist/workspace.js", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../dist/app.js", import.meta.url), "utf8").replace("void openWorkspace();", "");
  vm.runInNewContext(workspace + "\n" + app + `
    const t={id:"t",title:"Kunjungan",period:"2027",target:50,actual:25,problem:"Masalah aktif"};
    const fish={id:"fish",targetId:"t",method:fishboneMethod,title:"Peta penyebab",points:[]};
    const high={...makeFishPoint(fish,"Metode","Prioritas uji","high"),scores:{impact:3,frequency:3,control:2}};
    const low={...makeFishPoint(fish,"Manusia","Pantau uji","low"),scores:{impact:1,frequency:1,control:1}};
    fish.points.push(high,low);
    const why={id:"why",targetId:"t",method:"5 Why",title:"Akar terverifikasi",steps:[],status:"Terverifikasi",fishbonePointId:"high"};
    const legacy={...why,id:"legacy",fishbonePointId:undefined,scores:high.scores};
    state={...emptyWorkspace(),targets:[t],roots:[fish,legacy]};
    access="editor";
    const plan=pageTarget(t);
    assert.equal((plan.match(/aria-label="Tahap PDCA"/g)??[]).length,1);
    assert.match(plan,/>Plan<.*>Do<.*>Check<.*>Act</);
    assert.match(plan,/>Masalah<.*>Analisis<.*>Rencana Tindakan</);
    assert.doesNotMatch(plan,/data-cmd="start-pdsa"/);
    assert.match(whyAction(high),/data-cmd="start-why"/);
    assert.equal(whyAction(low),"");
    assert.equal(readyForPlan(legacy),false);
    state.roots.push(why);
    assert.match(whyAction(high),/Buka 5 Why/);
    assert.equal(readyForPlan(why),true);
    high.scores=low.scores;
    assert.equal(readyForPlan(why),false);
    high.scores=legacy.scores;
    assert.match(pageTarget(t),/data-cmd="start-pdsa"/);

    const archive={number:1,period:"2027-01",goal:50,baseline:25,ideas:[],problem:"Masalah lama",analysis:[],updates:[],activities:[],decisions:{}};
    const cycle={id:"p",stage:"plan",period:"2027-02",goal:50,baseline:30,archives:[archive],updates:[],activities:[],decisions:{}};
    t.project=cycle.id;
    state.projects.push(cycle);
    const pastPlan=pageTarget(t,"pdsa","plan",1);
    assert.match(pastPlan,/Riwayat Siklus/);
    assert.match(pastPlan,/Masalah lama/);
    assert.doesNotMatch(pastPlan,/Masalah aktif|data-cmd="edit-target"|data-cmd="new-idea"/);
    assert.match(pageTarget(t,"pdsa","act"),/Check belum tuntas/);
  `, { document: { getElementById: () => el, addEventListener() {} }, window: { addEventListener() {} }, assert });
});
