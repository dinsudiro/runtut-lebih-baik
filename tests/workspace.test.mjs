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
