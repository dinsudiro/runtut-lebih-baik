
const criteria=[["patient","Dampak pasien"],["safety","Keselamatan"],["volume","Volume tinggi"],["cost","Biaya tinggi"],["capacity","Melampaui kapasitas"],["patientExperience","Ketidakpuasan pasien"],["supplier","Ketidakpuasan pemasok"],["staff","Ketidakpuasan staf"],["repeat","Masalah berulang"]];
const stages=[["plan","Plan","Rencana"],["do","Do","Pelaksanaan"],["study","Check","Evaluasi"],["act","Act","Tindak lanjut"]];
const problemCategories=["Akses & jadwal","Alur pelayanan","Rujukan & mitra","Kapasitas & sarana","Data & pelaporan","Lainnya"];
const problemSources=["Capaian KPI","Temuan lapangan","Keluhan","Audit data","Laporan operasional","Lainnya"];
const problemStages=["Baru","Verifikasi","Siap dinilai","Dalam proyek","Selesai"];
function today(){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
const problem=id=>state.problems.find(item=>item.id===id);
const problemUrl=item=>"#masalah/"+item.id;
const relatedProblems=p=>state.problems.filter(item=>item.project===p.id);
function logProblem(item,title,detail){item.logs.push({title,detail,date:today()});}
function problemPill(status){return pill(status,({Baru:"neutral",Verifikasi:"warm","Siap dinilai":"blue","Dalam proyek":"","Selesai":""})[status]??"neutral");}
function listOptions(values,placeholder){return '<option value="">'+esc(placeholder)+'</option>'+values.map(v=>'<option>'+esc(v)+'</option>').join("");}
function problemRows(items){
 return table(["Masalah / area","Status","PIC masalah","Langkah berikutnya","Tenggat"],items.map(item=>[
 '<a class="rowlink" href="'+problemUrl(item)+'">'+esc(item.title)+'</a><small>'+esc([item.unit,item.category].join(" · "))+'</small>',
 problemPill(item.status),item.owner?esc(item.owner):pill("Belum ditugaskan","warm"),
 esc(item.next||"Tetapkan PIC dan tindak lanjut"),
 item.due?'<span class="num">'+shortDate(item.due,true)+'</span>':"—"
 ]),"Tidak ada masalah yang cocok.");
}
function pageIssues(){
 const items=state.problems;
 const filters='<div class="filters"><input id="problem-search" type="search" placeholder="Cari masalah atau PIC" aria-label="Cari masalah atau PIC"><select id="problem-unit" aria-label="Filter unit masalah">'+listOptions([...new Set(items.map(x=>x.unit))],"Semua unit")+'</select><select id="problem-category" aria-label="Filter kategori masalah">'+listOptions(problemCategories,"Semua kategori")+'</select><select id="problem-owner" aria-label="Filter PIC masalah">'+listOptions(["Belum ditugaskan",...new Set(items.map(x=>x.owner).filter(Boolean))],"Semua PIC")+'</select></div>';
 return heading("Peta Masalah","Catat temuan, lihat siapa yang menangani, dan pantau tindak lanjutnya.",action("Catat masalah","new-problem"),"Perbaikan Kinerja")
 +'<nav class="pipeline" aria-label="Filter tahap masalah"><button type="button" data-stage="" aria-pressed="true"><strong>'+items.length+'</strong><span>Semua masalah</span></button>'+problemStages.map(stage=>'<button type="button" data-stage="'+esc(stage)+'" aria-pressed="false"><strong>'+items.filter(x=>x.status===stage).length+'</strong><span>'+stage+'</span></button>').join("")+'</nav>'
 +card("Daftar masalah",'<div id="problem-list">'+problemRows(items)+'</div>',filters,"","filter-head");
}
function pageIssue(item){
 const p=project(item.project), weighted=state.priorities.find(x=>x.id===item.priorityId);
 const canRate=["Siap dinilai","Dalam proyek","Selesai"].includes(item.status);
 const buttons=action("Tetapkan tindak lanjut","assign-problem",item.id)+(item.owner?action("Catat hasil pengecekan","note-problem",item.id,"secondary"):"")+(item.status==="Dalam proyek"&&p?.status==="Selesai"?action("Tutup masalah","close-problem",item.id,"secondary"):"");
 const stats=item.actual===null?'<div class="notice">Angka aktual dan target belum dicatat. Tambahkan angka dan bukti saat meninjau temuan.</div>':'<div class="metrics">'+metric("Capaian",n(item.actual),item.measureMonth?periodLabel(item.measureMonth):"Periode belum dicatat")+metric("Target",item.target===null?"—":n(item.target),item.indicator||"Indikator belum ditautkan")+metric("Selisih terhadap target",item.target===null?"—":n(item.actual-item.target),"Aktual dikurangi target")+'</div>';
 return heading(item.title,[item.unit,item.process,item.category].filter(Boolean).join(" · "),buttons,item.id.toUpperCase()+" · "+item.status)
 +stats+'<div class="split">'
 +card("Temuan dan bukti",'<div class="pad">'+dlist([["Apa yang terjadi",item.description],["Sumber temuan",item.source],["Bukti atau rujukan",item.evidence],["Pelapor",item.reporter],["Catatan verifikasi",item.validation||"Belum ada"]])+'</div>')
 +card("Penanggung jawab",'<div class="pad">'+dlist([["PIC masalah",item.owner||"Belum ditugaskan"],["Tim pendukung",item.support||"—"],["Langkah berikutnya",item.next||"Belum ditetapkan"],["Tenggat",item.due?shortDate(item.due,true):"Belum ditentukan"]])+'</div>')
 +'</div>'
 +card("Prioritas dan proyek perbaikan",'<div class="pad"><p>'+esc(weighted&&item.status!=="Baru"?weighted.choice:canRate?"Belum dinilai":"Menunggu verifikasi temuan")+'</p><div class="tagline">'+(canRate?action("Nilai prioritas","rate-problem",item.id,"secondary"):"")+(p?routeButton("Buka siklus",projectUrl(p),"soft"):"")+'</div></div>')
 +card("Riwayat tindak lanjut",item.logs.length?'<div class="pad history">'+[...item.logs].reverse().map(entry=>'<div class="history-item"><div><strong>'+esc(entry.title)+'</strong><p>'+esc(entry.detail)+'</p></div><small>'+shortDate(entry.date,true)+'</small></div>').join("")+'</div>':'<div class="empty">Belum ada catatan tindak lanjut.</div>');
}
function captureProblem(){
 const value="Marketing";
 showForm("Catat masalah",field("Temuan singkat","title",'required maxlength="110" placeholder="Contoh Jadwal pengganti belum ditawarkan saat sesi dokter berubah"')+area("Apa yang terjadi dan kapan?","description","",true)+field("Unit terdampak","unit",'required maxlength="65"')+field("Proses terdampak","process",'required maxlength="70" placeholder="Contoh Pendaftaran poliklinik"')+inputSelect("Kategori masalah","category",problemCategories.map(x=>[x,x]))+inputSelect("Sumber temuan","source",problemSources.map(x=>[x,x]))+sourcePicker("sourceId","",true,"Bukti atau rujukan")+field("Pelapor","reporter",'required maxlength="70" value="'+esc(value)+'"'),fd=>{
   const values=Object.fromEntries([...fd].map(([k,v])=>[k,String(v).trim()]));
   if(Object.values(values).some(v=>!v))return "Lengkapi semua informasi temuan.";
   const item={...values,evidence:sourceById(values.sourceId)?.title??"",id:"m-"+String(state.next++ + 4).padStart(3,"0"),status:"Baru",owner:"",support:"",next:"",due:"",created:today(),logs:[],indicator:"",measureMonth:"",actual:null,target:null,project:""};
   logProblem(item,"Masalah dicatat",item.reporter);state.problems.unshift(item);location.hash=problemUrl(item);flash("Masalah tercatat");
 });
}
function assignProblem(item){
 showForm("Tetapkan tindak lanjut",field("PIC masalah","owner",'required maxlength="75" value="'+esc(item.owner)+'"')+field("Tim pendukung","support",'maxlength="110" value="'+esc(item.support)+'"')+area("Langkah berikutnya","next",item.next,true)+field("Tenggat","due",'type="date" required value="'+esc(item.due)+'"'),fd=>{
   const values=Object.fromEntries([...fd].map(([k,v])=>[k,String(v).trim()]));
   if(!values.owner||!values.next)return "Isi PIC dan langkah berikutnya.";
   Object.assign(item,values);if(item.status==="Baru")item.status="Verifikasi";
   logProblem(item,"Tindak lanjut ditetapkan",values.owner+" · "+values.next+" · "+shortDate(values.due,true));flash("Tindak lanjut tersimpan");
 });
}
function noteProblem(item){
 if(!item.owner)return;
 const ready=item.status==="Verifikasi";
 showForm("Catat hasil pengecekan",area("Temuan dan buktinya","validation",item.validation??"",true)+sourcePicker("sourceId",item.sourceId)+field("Indikator terdampak","indicator",'maxlength="90" value="'+esc(item.indicator)+'"')+field("Periode pengukuran","measureMonth",'type="month" value="'+esc(item.measureMonth)+'"')+field("Capaian","actual",'type="number" step="any" min="0" value="'+esc(item.actual??"")+'"')+field("Target","target",'type="number" step="any" min="0" value="'+esc(item.target??"")+'"')+(ready?'<label style="display:flex;align-items:center"><input style="width:18px;min-height:18px" name="ready" type="checkbox"> Tandai siap dinilai prioritas</label>':""),fd=>{
   const validation=fd.get("validation").trim();if(!validation)return "Tulis hasil pengecekan dan sumber buktinya.";
   item.validation=validation;item.sourceId=fd.get("sourceId")||item.sourceId;if(item.sourceId)item.evidence=sourceById(item.sourceId)?.title??item.evidence;item.indicator=fd.get("indicator").trim();item.measureMonth=fd.get("measureMonth");
   item.actual=fd.get("actual")===""?null:Number(fd.get("actual"));item.target=fd.get("target")===""?null:Number(fd.get("target"));
   if(ready&&fd.has("ready"))item.status="Siap dinilai";
   const score=state.priorities.find(x=>x.id===item.priorityId);
   if(score){score.actual=item.actual;score.target=item.target;score.measureMonth=item.measureMonth;}
   logProblem(item,item.status==="Siap dinilai"?"Temuan siap dinilai":"Hasil verifikasi dicatat",validation);flash("Catatan verifikasi tersimpan");
 });
}
function rateProblem(item){
 if(!["Siap dinilai","Dalam proyek","Selesai"].includes(item.status))return;
 let entry=state.priorities.find(x=>x.id===item.priorityId);
 if(!entry){
   entry={id:"p-"+item.id,title:item.indicator||item.title,unit:item.unit,actual:item.actual,target:item.target,measureMonth:item.measureMonth,scores:{},note:item.validation||item.evidence,choice:"Ditinjau",project:item.project};
   item.priorityId=entry.id;state.priorities.push(entry);
 }
 priorityDetail(entry);
}
function closeProblem(item){
 if(item.status!=="Dalam proyek"||project(item.project)?.status!=="Selesai")return;
 showForm("Tutup masalah",area("Bukti penyelesaian dan pemantauan","reason","",true),fd=>{
   const reason=fd.get("reason").trim();if(!reason)return "Isi bukti penyelesaian.";
   item.status="Selesai";item.next="Pantau hasil perbaikan";item.due="";
   logProblem(item,"Masalah ditutup",reason);flash("Masalah ditutup");
 },"Tutup masalah");
}
function applyProblemFilters(){
 const list=document.getElementById("problem-list");if(!list)return;
 const stage=main.querySelector('[data-stage][aria-pressed="true"]').dataset.stage;
 const [query,unit,category,owner]=["problem-search","problem-unit","problem-category","problem-owner"].map(id=>document.getElementById(id).value.trim());
 list.innerHTML=problemRows(state.problems.filter(item=>
   (!stage||stage===item.status)&&(!unit||unit===item.unit)&&(!category||category===item.category)&&(!owner||owner===(item.owner||"Belum ditugaskan"))&&(!query||[item.title,item.owner,item.indicator].join(" ").toLowerCase().includes(query.toLowerCase()))
 ));
}

const fishboneOptions=["Manusia","Metode","Mesin / sistem","Material / informasi","Pengukuran","Lingkungan"];
const scoreCriteria=[
 ["impact","Dampak terhadap gap target","1 kecil · 2 sedang · 3 besar",2],
 ["frequency","Frekuensi kejadian","1 sesekali · 2 berulang · 3 sering",1],
 ["control","Kendali tim","1 bergantung pihak lain · 2 perlu koordinasi · 3 bisa ditangani tim",1]
];
function targetById(id){return state.targets.find(t=>t.id===id);}
function sourceById(id){return state.sources.find(x=>x.id===id);}
function rootById(id){return state.roots.find(x=>x.id===id);}
function targetRoots(t){return state.roots.filter(r=>r.targetId===t.id);}
function rootScore(r){return r.scores?scoreCriteria.reduce((sum,[key,label,detail,weight])=>sum+r.scores[key]*weight,0):null;}
function rootPriority(r){
 if(r.status==="Gugur")return "Gugur";
 if(!r.fishboneId&&r.status!=="Terverifikasi")return "Perlu verifikasi";
 if(r.fishbonePointId){
   const point=fishboneParent(r);
   return point?rootPriority(point):"Perlu verifikasi";
 }
 const score=rootScore(r);
 return score===null?"Belum dinilai":score>=9?"Prioritas":score>=7?"Cadangan":"Pantau";
}
const fishboneMethod="Fishbone / Ishikawa";
const isFishbone=r=>r.method===fishboneMethod;
function makeFishPoint(analysis,branch,title,id){
 return {id,fishboneId:analysis.id,targetId:analysis.targetId,method:fishboneMethod,branch,title,sourceId:""};
}
function migrateFishbonePoints(analysis){
 if(!isFishbone(analysis)||Array.isArray(analysis.points))return;
 const branches=analysis.bones??{[analysis.branch||"Metode"]:analysis.steps??[]};
 analysis.points=fishboneOptions.flatMap((branch,index)=>[...new Set((branches[branch]??[]).map(text=>text.trim()).filter(Boolean))]
   .map((title,position)=>makeFishPoint(analysis,branch,title,"fish-"+analysis.id+"-"+index+"-"+position)));
}
function assessmentEntries(){
 return state.roots.flatMap(r=>isFishbone(r)?r.points:[r]);
}
function assessmentById(id){return assessmentEntries().find(item=>item.id===id);}
function fishboneParent(r){
 const point=r.fishbonePointId&&assessmentById(r.fishbonePointId);
 return point?.fishboneId&&point.targetId===r.targetId?point:null;
}
function whyForPoint(point){
 return state.roots.find(r=>r.method==="5 Why"&&r.targetId===point.targetId&&r.fishbonePointId===point.id);
}
function readyForPlan(r){
 return r.method==="5 Why"&&!!fishboneParent(r)&&rootPriority(r)==="Prioritas";
}
function whyAction(point){
 const existing=whyForPoint(point);
 if(existing)return routeButton("Buka 5 Why",assessmentUrl(existing),"secondary");
 return !targetById(point.targetId).archived&&rootPriority(point)==="Prioritas"?
   action("Lanjut ke 5 Why","start-why",point.id,"secondary"):"";
}
const recordCode=(prefix,number)=>prefix+String(number).padStart(2,"0");
const codedName=(code,name)=>code?code+" · "+name:name;
const cycleLabel=number=>codedName(recordCode("S",number),"Siklus "+number);
function numberCauses(){
 const entries=assessmentEntries();
 for(const t of state.targets){
   const causes=entries.filter(item=>item.targetId===t.id);
   let next=1+Math.max(0,...causes.map(item=>Number(item.code?.slice(1))||0));
   for(const cause of causes)if(!cause.code)cause.code=recordCode("P",next++);
 }
}
const assessmentUrl=r=>targetUrl(targetById(r.targetId),"analisis",r.id);
function analysisRows(inputs){
 return table(["Analisis","Metode","Status",""],inputs.map(r=>{
   const priorityCount=isFishbone(r)?r.points.filter(p=>rootPriority(p)==="Prioritas").length:null;
   return [
    '<a class="rowlink" href="'+assessmentUrl(r)+'">'+esc(codedName(r.code,r.title))+'</a>',
    esc(r.method),
    isFishbone(r)?pill(r.points.length+" poin · "+priorityCount+" prioritas",priorityCount?"":"neutral"):statusPill(rootPriority(r)),
    routeButton("Buka",assessmentUrl(r),"secondary")
   ];
 }),"Belum ada analisis.");
}
function pageFishbone(r,t,embedded=false){
 const layout='<div class="pad fish-grid">'+fishboneOptions.map(branch=>{
   const points=r.points.filter(p=>p.branch===branch);
   return '<section class="fish-branch"><h3>'+esc(branch)+'</h3>'+(points.length?'<ul>'+points.map(p=>'<li>'+fishPointButton(p,codedName(p.code,p.title))+'</li>').join("")+'</ul>':'<small>Belum ada poin</small>')+'</section>';
 }).join("")+'</div>';
 const previous=r.scores||r.project||r.note||r.sourceId;
 const oldProject=project(r.project);
 const controls=(!t.archived?action("Edit ringkasan","edit-root",r.id,"secondary")+action("Kelola poin","open-fish-points",r.id):"")
   +helpInfo("Penilaian Fishbone","Pilih poin untuk mengisi bukti dan skor.");
 const back=routeButton(embedded?"Daftar analisis":"Detail target",targetUrl(t,embedded?"analisis":"target"),"secondary");
 return (embedded?'<div class="section-toolbar"><h2>Fishbone Ishikawa</h2><div class="actions">'+back+controls+'</div></div>':heading("Fishbone Ishikawa",t.title,back+controls))
 +card("Poin penyebab",rootTable(r.points,false,"fishbone"))
 +'<details class="card compact-disclosure"><summary>Diagram dan ringkasan</summary>'+layout+'<p class="pad">'+esc(r.title)+'</p></details>'
 +(previous?'<details class="card compact-disclosure"><summary>Riwayat Fishbone</summary><div class="pad">'+dlist([["Catatan",r.note||"—"],["Skor lama",r.scores?rootScore(r)+" / 12":"—"]])+'<div class="tagline">'+(r.sourceId?sourceLink(r.sourceId):"")+(oldProject?routeButton("Buka siklus terkait",projectUrl(oldProject),"secondary"):"")+'</div></div></details>':"");
}
function pageFishPoint(p,embedded=false){
 const r=rootById(p.fishboneId),t=targetById(p.targetId);
 const title=codedName(p.code,p.title);
 const controls=routeButton("Kembali ke Fishbone",assessmentUrl(r),"secondary")+
   (!t.archived?action("Edit poin","edit-fish-point",p.id,"secondary"):"")+whyAction(p);
 return (embedded?card(title,'<p class="pad">'+esc(p.branch)+'</p>',controls):heading(title,t.title+" · "+p.branch,controls))
   +assessmentDetails(p);
}
function editFishboneSummary(r){
 showForm("Edit ringkasan Fishbone",area("Ringkasan Fishbone","title",r.title,true)+
  '<div class="actions"><button type="button" class="btn secondary" id="summarize-fish-points">Buat ringkasan otomatis</button></div>',
 fd=>{const title=fd.get("title").trim();if(!title||title.length>rootDraftLimit)return "Isi ringkasan maksimal "+rootDraftLimit+" karakter.";r.title=title;flash("Ringkasan tersimpan");});
 dialog.querySelector("#summarize-fish-points").onclick=()=>{
   const selected=r.points.filter(p=>rootPriority(p)==="Prioritas");
   const draft=draftRootStatement(fishboneMethod,(selected.length?selected:r.points).map(p=>p.title));
   if(draft)dialog.querySelector('[name="title"]').value=draft;
 };
}
function scoreOptions(point){
 return scoreCriteria.map(([key,,help])=>{
   const options=[...new Set([point?.scores?.[key]??"", "",1,2,3])].map(v=>[String(v),v?help.split(" · ")[v-1]:"Pilih skor"]);
   const compact={impact:"Dampak ×2",frequency:"Frekuensi",control:"Kendali tim"};
   return inputSelect(compact[key],key,options,false);
 }).join("");
}
function fishPointForm(r,point,notice="",previousBranch){
 const t=targetById(r.targetId);
 const branch=point?.branch??previousBranch??fishboneOptions[0];
 const selection=fishboneOptions.map(category=>{
   const points=r.points.filter(p=>p.branch===category);
   return points.length?'<optgroup label="'+esc(category)+'">'+points.map(p=>
     '<option value="'+esc(p.id)+'" '+(p===point?"selected":"")+'>'+esc(codedName(p.code,p.title))+'</option>').join("")+'</optgroup>':"";
 }).join("");
 const picker='<label>Pilih poin<select id="fish-point-picker">'+selection+
   (!t.archived?'<option value="" '+(!point?"selected":"")+'>Tambah poin baru</option>':"")+'</select></label>';
 if(t.archived||!canEdit()){
   const detail=point?dlist([["Kategori",point.branch],["Skor",rootScore(point)===null?"Belum dinilai":rootScore(point)+" / 12"],["Prioritas",rootPriority(point)]])+
     (point.sourceId?'<p>'+sourceLink(point.sourceId)+'</p>':""):'<p>Belum ada poin.</p>';
   showForm("Fishbone",picker+detail,()=>{},"Selesai");
   dialog.querySelector("#fish-point-picker").onchange=e=>fishPointForm(r,r.points.find(p=>p.id===e.target.value));
   return;
 }
 const categories=[branch,...fishboneOptions.filter(category=>category!==branch)].map(category=>[category,category]);
 const category=point?'<p class="meta">Kategori · <strong>'+esc(branch)+'</strong></p>':inputSelect("Kategori","branch",categories);
 const scoring='<section class="fish-score"><div class="actions"><h3>Skor</h3>'+
   helpInfo("Cara hitung skor","(2 × dampak) + frekuensi + kendali tim. Skor 9–12 masuk Prioritas.")+
   '</div><fieldset><div class="fish-score-grid">'+scoreOptions(point)+'</div></fieldset><p class="meta" id="fish-score-message" aria-live="polite"></p></section>';
 showForm("Fishbone",picker+category+area("Penyebab","title",point?.title??"",true)+sourcePicker("sourceId",point?.sourceId,false,"Bukti")+scoring,fd=>{
   const title=fd.get("title").trim(), category=point?.branch??fd.get("branch"), sourceId=fd.get("sourceId");
   if(!title)return "Isi pernyataan penyebab.";
   if(r.points.some(p=>p!==point&&p.branch===category&&p.title.toLocaleLowerCase("id-ID")===title.toLocaleLowerCase("id-ID")))return "Poin ini sudah ada pada kategori yang sama.";
   const answers=scoreCriteria.map(([key])=>[key,fd.get(key)]);
   const hasScores=answers.some(([,value])=>value);
   if(hasScores&&answers.some(([,value])=>!["1","2","3"].includes(value)))return "Isi ketiga kriteria untuk menyimpan skor.";
   if(!point){point=makeFishPoint(r,category,title,"fish-point-"+state.next++);r.points.push(point);numberCauses();}
   Object.assign(point,{title,sourceId});
   if(hasScores){
     point.scores=Object.fromEntries(answers.map(([key,value])=>[key,Number(value)]));
     if(point.status==="Gugur")delete point.status;
   }else delete point.scores;
   return ()=>fishPointForm(r,point,"Poin tersimpan.");
 },"Simpan poin");
 const chooser=dialog.querySelector("#fish-point-picker"), form=dialog.querySelector("form");
 dialog.classList.add("fish-point-dialog");
 const snapshot=()=>JSON.stringify([...new FormData(form)]);
 const initial=snapshot();
 chooser.onchange=()=>{
   if(snapshot()!==initial){
     chooser.value=point?.id??"";
     dialog.querySelector(".form-error").textContent="Simpan perubahan sebelum berpindah poin.";
     return;
   }
   fishPointForm(r,r.points.find(p=>p.id===chooser.value),"",branch);
 };
 const fields=dialog.querySelector(".fish-score fieldset"), message=dialog.querySelector("#fish-score-message");
 function syncScore(){
   const answers=scoreCriteria.map(([key])=>[key,form.elements.namedItem(key).value]);
   const scores=answers.every(([,value])=>value)?Object.fromEntries(answers.map(([key,value])=>[key,Number(value)])):null;
   message.textContent=scores?rootScore({scores})+" / 12 · "+rootPriority({fishboneId:r.id,scores}):"";
 }
 fields.onchange=syncScore;
 syncScore();
 chooser.focus({preventScroll:true});
 if(notice)dialog.querySelector(".form-success").textContent=notice;
}

function sourceUrl(value){
 try{
   const url=new URL(value);
   return url.protocol==="https:"&&!url.username&&!url.password?url.href:"";
 }catch{return "";}
}
function sourceLink(id){
 const source=sourceById(id);
 if(!source)return "—";
 const url=sourceUrl(source.url);
 return url?'<a class="text-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+'</a>':
   esc(source.title)+' <span class="meta">· link belum ditambahkan</span>';
}
function sourcePicker(key,initial="",required=false,label="Sumber / bukti"){
 const selected=sourceById(initial);
 return '<div class="source-picker" data-picker="'+esc(key)+'"><label>'+esc(label)+'<input type="search" data-source-search placeholder="Ketik judul sumber" autocomplete="off"></label><input type="hidden" name="'+esc(key)+'" value="'+esc(selected?.id||"")+'" '+(required?'data-source-required="true"':"")+'><div class="source-options" hidden></div><div class="source-selected meta">'+(selected?sourceLink(selected.id)+' <button type="button" class="source-clear" data-source-clear aria-label="Hapus pilihan sumber">×</button>':"")+'</div></div>';
}
function fillSourceOptions(input){
 const picker=input.closest(".source-picker"), list=picker.querySelector(".source-options");
 const term=input.value.trim().toLowerCase();
 const results=state.sources.filter(x=>x.title.toLowerCase().includes(term)).slice(0,8);
 list.innerHTML=results.length?results.map(x=>'<button type="button" data-source-choice="'+esc(x.id)+'">'+esc(x.title)+(x.url?"":' <small>· belum ada link</small>')+'</button>').join(""):'<p class="meta">Judul belum ketemu. Coba kata lain.</p>';
 list.hidden=false;
}
function selectSource(picker,id){
 picker.querySelector('input[type="hidden"]').value=id;
 picker.querySelector('[data-source-search]').value="";
 picker.querySelector(".source-options").hidden=true;
 picker.querySelector(".source-selected").innerHTML=id?sourceLink(id)+' <button type="button" class="source-clear" data-source-clear aria-label="Hapus pilihan sumber">×</button>':"";
}
const targetViews={
 active:{title:"Plan · Target Belum Tercapai",label:"Belum tercapai"},
 achieved:{title:"Target Tercapai",label:"Tercapai"},
 archived:{title:"Arsip Target",label:"Arsip"}
};
const targetViewUrl=view=>view==="active"?"#target":"#target/"+view;
const indicatorDirections=[["gte","≥ Minimal"],["lte","≤ Maksimal"],["lt","< Di bawah"],["gt","> Di atas"],["eq","= Tepat"]];
const directionSign=direction=>(indicatorDirections.find(([key])=>key===direction)??indicatorDirections[0])[1].split(" ")[0];
function meetsIndicator(actual,goal,direction="gte"){
 if(!Number.isFinite(actual)||!Number.isFinite(goal))return false;
 return {gte:actual>=goal,lte:actual<=goal,lt:actual<goal,gt:actual>goal,eq:actual===goal}[direction]??false;
}
const studyReached=result=>!!result&&meetsIndicator(result.value,result.goal,result.direction);
const formattedMeasure=(amount,unit="")=>Number.isFinite(amount)?n(amount)+(unit==="%"?"%":unit?" "+unit:""):"—";
function directionField(direction="gte"){
 return inputSelect("Arah target","direction",[...indicatorDirections].sort(([a],[b])=>Number(b===direction)-Number(a===direction)));
}
const cycleStart=p=>p.startDate??p.period+"-01";
const cycleEnd=p=>p.endDate??new Date(Date.UTC(Number(p.period.slice(0,4)),Number(p.period.slice(5,7)),0)).toISOString().slice(0,10);
const inRange=(date,start,end)=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)&&date>=start&&date<=end;
const cyclePeriod=p=>p.startDate&&p.endDate?shortDate(p.startDate,true)+" – "+shortDate(p.endDate,true):periodLabel(p.period);
const cycleDirection=p=>p.status==="Selesai"?(p.direction??"gte"):(targetForProject(p)?.direction??p.direction??"gte");
const cycleUnit=p=>p.status==="Selesai"?(p.measureUnit??""):(targetForProject(p)?.measureUnit??p.measureUnit??"");
function indicatorLabel(goal,direction,unit){
 return directionSign(direction)+" "+formattedMeasure(goal,unit);
}
function rangeFields(start,end,min=""){
 return field("Awal periode","startDate",'type="date" required min="'+esc(min||"1900-01-01")+'" value="'+esc(start)+'"')
  +field("Akhir periode","endDate",'type="date" required value="'+esc(end)+'"');
}
function targetView(t,performance=targetPerformance(t)){
 if(t.archived)return "archived";
 return meetsIndicator(performance.actual,t.target,t.direction)?"achieved":"active";
}
const isAnnualPeriod=period=>/^\d{4}$/.test(period);
const isMonthlyPeriod=period=>/^\d{4}-(0[1-9]|1[0-2])$/.test(period);
const targetPeriodFilters=new Map();
function targetPeriodFields(period){
 const annual=isAnnualPeriod(period);
 const choices=[["monthly","Bulanan"],["annual","Sepanjang Tahun"]];
 if(annual)choices.reverse();
 return inputSelect("Jenis periode","periodType",choices)+'<div id="target-period-field"></div>';
}
function bindTargetPeriodFields(period){
 const type=dialog.querySelector('[name="periodType"]'), container=dialog.querySelector("#target-period-field");
 let year=period.slice(0,4), month=isMonthlyPeriod(period)?period.slice(5):today().slice(5,7);
 function draw(){
   container.innerHTML=type.value==="annual"?
     field("Tahun","period",'type="number" min="1900" max="9999" step="1" required value="'+esc(year)+'"'):
     field("Bulan","period",'type="month" min="1900-01" max="9999-12" required value="'+esc(year+"-"+month)+'"');
 }
 type.onchange=()=>{
   const current=container.querySelector("input").value;
   if(isAnnualPeriod(current)||isMonthlyPeriod(current))year=current.slice(0,4);
   if(isMonthlyPeriod(current))month=current.slice(5);
   draw();
 };
 draw();
}
function targetPerformance(t){
 const p=project(t.project);
 if(!p)return {actual:t.actual};
 const outcomes=p.archives.filter(a=>Number.isFinite(a.result)).map(a=>({
   value:a.result,date:a.resultDate,updatedOn:a.resultUpdatedOn,period:a.period,goal:a.goal,direction:a.direction,measureUnit:a.measureUnit,baseline:a.baseline??p.baseline,
   baselinePeriod:a.baselinePeriod,status:"Tercatat",
   href:cycleUrl(p,"study",a.number)
 }));
 outcomes.push(...sorted(p,"outcome").map(u=>({...u,period:p.period,goal:cycleGoal(p),direction:cycleDirection(p),measureUnit:cycleUnit(p),baseline:p.baseline,baselinePeriod:p.baselinePeriod,href:cycleUrl(p,"study")})));
 const matching=outcomes.findLast(u=>u.period===t.period||((p.startDate||isAnnualPeriod(t.period))&&u.date?.startsWith(t.period)));
 const latest=outcomes.at(-1);
 const previous=latest&&outcomes.findLast(u=>u.href===latest.href&&u.date<latest.date);
 return {actual:matching?.value??t.actual,matching,latest,previous};
}
function studySummary(result){
 if(!result)return '<span class="meta">Belum ada hasil</span>';
 const label=formattedMeasure(result.value,result.measureUnit)+" / "+indicatorLabel(result.goal,result.direction,result.measureUnit);
 return '<div class="study-summary">'+(result.href?'<a class="text-link" href="'+result.href+'">'+esc(label)+'</a>':numeric(label))+
   '<small>'+esc(periodLabel(result.period))+(result.date?' · s.d. '+esc(shortDate(result.date)):"")+'</small>'+
   pill(studyReached(result)?"Sasaran tercapai":"Sasaran belum tercapai",studyReached(result)?"":"neutral")+'</div>';
}
function targetAttainment(actual,goal,period,direction,unit){
 const pair='<strong>'+numeric(formattedMeasure(actual,unit)+" / "+indicatorLabel(goal,direction,unit))+'</strong>';
 return '<div class="attainment'+(meetsIndicator(actual,goal,direction)?' is-met':'')+'">'+pair+
   '<small class="kpi-period">'+esc(periodLabel(period))+'</small></div>';
}
function pageTargets(view="active"){
 const config=targetViews[view];
 const sections='<nav class="actions" aria-label="Status target">'+Object.entries(targetViews).map(([key,item])=>'<a class="btn '+(key===view?"soft":"secondary")+'" href="'+targetViewUrl(key)+'" '+(key===view?'aria-current="page"':"")+'>'+item.label+'</a>').join("")+'</nav>';
 const records=state.targets.map(t=>({t,progress:targetPerformance(t)}))
   .filter(({t,progress})=>targetView(t,progress)===view);
 const periods=[...new Set(records.map(({t})=>t.period))].sort((a,b)=>b.localeCompare(a));
 const selectedPeriod=targetPeriodFilters.get(view);
 const filter=periods.includes(selectedPeriod)?selectedPeriod:"";
 const periodFilter='<div class="filters"><select id="target-period-filter" data-view="'+esc(view)+'" aria-label="Filter periode target"><option value="">Semua periode</option>'+periods.map(period=>'<option value="'+esc(period)+'" '+(period===filter?"selected":"")+'>'+esc(periodLabel(period))+'</option>').join("")+'</select></div>';
 const rows=records.filter(({t})=>!filter||t.period===filter).map(({t,progress})=>{
    const p=project(t.project);
    const status=p?(p.status==="Selesai"?"Bakukan dan Pantau":stageName(p.stage)):targetRoots(t).length?"Plan · Analisis":"Plan · Identifikasi target";
    const tracked='<a class="rowlink" href="#target/'+esc(t.id)+'">'+esc(t.title)+'</a><small>'+esc(t.unit)+'</small>';
    const date=progress.latest&&(progress.latest.updatedOn||progress.latest.date);
    const row=[tracked,targetAttainment(progress.actual,t.target,t.period,t.direction,t.measureUnit),studySummary(progress.latest),
      date?esc(shortDate(date,true)):"—",pill(status,p?"blue":"neutral")];
    if(view==="archived")row.push(action("Hapus permanen","delete-target",t.id,"danger"));
    return row;
 });
 const headers=["Indikator","Capaian / target KPI","Hasil Check terakhir","Terakhir dicatat","Tahap"];
 if(view==="archived")headers.push("Aksi");
 return heading(config.title,"")
 +(canEdit()?'<div class="actions target-list-actions">'+action("Tambah target","new-target")+'</div>':"")
 +card("",'<div class="target-progress-table">'+table(headers,rows,"Belum ada target di periode ini.",true)+'</div>',sections+periodFilter,"","filter-head target-filters");
}
function targetUrl(t,tab="target",detail=""){
 return "#target/"+esc(t.id)+(tab==="target"?"":"/"+tab+(detail?"/"+esc(detail):""));
}
function targetStageUrl(t,stage,number){
 const path=stage==="plan"&&!number?targetUrl(t):targetUrl(t,"pdsa",stage);
 return number?path+"/"+esc(number):path;
}
function pageTarget(t,tab="target",detail="",cycleNumber){
 const p=project(t.project);
 const stage=tab==="pdsa"?(stages.find(([key])=>key===detail)?.[0]??p?.stage??"plan"):"plan";
 const archived=cycleNumber?p?.archives.find(item=>item.number===Number(cycleNumber)):null;
 const analytic=tab==="analisis"&&(targetRoots(t).find(r=>r.id===detail)||
   assessmentEntries().find(r=>r.fishboneId&&r.targetId===t.id&&r.id===detail));
 const tabs='<nav class="target-tabs" aria-label="Tahap PDCA">'+stages.map(([key,label])=>
   '<a href="'+targetStageUrl(t,key,archived?.number)+'" '+(stage===key?'aria-current="page"':"")+'>'+label+'</a>').join("")+'</nav>';
 const edit=stage==="plan"&&!cycleNumber&&!t.archived?action("Edit target","edit-target-record",t.id,"secondary"):"";
 const metadata=dlist([["PIC",t.owner||"Belum ditugaskan"],["Periode KPI",periodLabel(t.period)],["Unit",t.unit||"—"]]);
 const overview='<section class="card target-overview"><div class="target-overview-row">'+metadata+
   (edit?'<div class="target-overview-actions">'+edit+'</div>':"")+
   '</div>'+tabs+'</section>';
 const cycleHeader=p?'<div class="section-toolbar"><strong>Siklus '+esc(archived?.number??p.archives.length+1)+
   '</strong><div class="actions">'+(archived?routeButton("Kembali ke siklus aktif",targetStageUrl(t,stage),"secondary"):"")+
   '</div></div>'+cycleHistory(p,archived?.number):"";
 let content;
 if(p&&cycleNumber){
   content=(stage==="plan"&&archived?.ideas?archivedTargetPlan(archived):"")+cycleContent(p,stage,cycleNumber,true);
 }else if(stage==="plan"){
   content=targetSummary(t,targetPerformance(t))+targetAnalysis(t,analytic)+
     (p?cycleContent(p,stage,null,true):targetPlanEntry(t));
 }else{
   content=p?cycleContent(p,stage,null,true):card(stageName(stage),
     '<p class="pad">Siapkan rencana tindakan di Plan untuk memulai siklus.</p>',routeButton("Buka Plan",targetUrl(t)));
 }
 return heading(t.title,"")+overview+cycleHeader+content;
}
function targetSummary(t,performance){
 const {actual,matching,latest:progress,previous}=performance;
 const done=meetsIndicator(actual,t.target,t.direction);
 const archive=t.archived?action("Pulihkan","restore-target",t.id,"secondary")+action("Hapus permanen","delete-target",t.id,"danger"):
   action("Arsipkan","archive-target",t.id,"secondary");
 const attachment=t.archived&&!t.sourceId?"":action(t.sourceId?"Buka lampiran":"Tambah lampiran","target-attachment",t.id,"secondary");
 const kpiNote=periodLabel(t.period)+(matching?.date?" · s.d. "+shortDate(matching.date):"")+
   (done?" · KPI tercapai":" · KPI belum tercapai");
 const controls=t.archived?"":action(t.problem?"Edit masalah":"Catat masalah","edit-target",t.id,t.problem?"secondary":"");
 const details=progress?dlist([
   ["Terakhir dicatat",progress.updatedOn||progress.date?shortDate(progress.updatedOn||progress.date,true):"—"],
   ...(previous?[["Perubahan sejak "+shortDate(previous.date),n(progress.value-previous.value)]]:[]),
   ["Angka awal siklus",formattedMeasure(progress.baseline,progress.measureUnit)+(progress.baselinePeriod?" · "+periodLabel(progress.baselinePeriod):"")]
 ]):"";
 return card("Masalah",'<div class="pad"><p>'+esc(t.problem||"Masalah belum dicatat.")+'</p>'+
   metric("Capaian / target KPI",formattedMeasure(actual,t.measureUnit)+" / "+indicatorLabel(t.target,t.direction,t.measureUnit),kpiNote)+
   '<div class="actions">'+attachment+archive+'</div></div>',controls)+
   (progress?card("Hasil Check terakhir",'<div class="target-study-summary">'+studySummary(progress)+'</div><details class="target-study-details"><summary>Rincian Check</summary>'+details+'</details>'):"");
}
function archivedTargetPlan(archive){
 const analysis=archive.analysis;
 const analyses=analysis?.map(root=>{
   const causes=root.branches?.flatMap(branch=>branch.points.map(point=>branch.name+" · "+point.title+" · "+point.priority))??root.steps??[];
   return '<details class="card compact-disclosure"><summary>'+esc(root.method+" · "+root.title)+'</summary>'+
     '<ul class="pad">'+causes.map(cause=>'<li>'+esc(cause)+'</li>').join("")+'</ul>'+
     (root.note?'<p class="pad">'+esc(root.note)+'</p>':"")+'</details>';
 }).join("");
 return card("Masalah",'<p class="pad">'+esc(archive.problem||"Catatan masalah belum tersimpan di riwayat ini.")+'</p>')+
   card("Analisis",analyses?'<div class="pad">'+analyses+'</div>':'<p class="pad">Catatan analisis belum tersimpan di riwayat ini.</p>');
}
function targetAttachment(t){
 const existing=t.sourceId?'<p>'+sourceLink(t.sourceId)+'</p>':"";
 if(t.archived||!canEdit()){showForm("Lampiran",existing,()=>{},"Tutup");return;}
 showForm("Lampiran",existing+sourcePicker("sourceId",t.sourceId,false,"Sumber data"),fd=>{
   t.sourceId=fd.get("sourceId");
   flash("Lampiran diperbarui");
 });
}
function targetAnalysis(t,analytic){
 const list=targetRoots(t), fishbone=list.find(isFishbone);
 const primary=!t.archived&&t.problem&&!fishbone?action("Buat Fishbone","new-root",t.id):"";
 const instructions='<p class="pad">Petakan penyebab di Fishbone, beri skor, lalu lanjutkan ke 5 Why dari poin berstatus Prioritas.</p>';
 if(analytic)return '<section aria-label="Analisis">'+
   (analytic.fishboneId?pageFishPoint(analytic,true):pageRoot(analytic,true))+'</section>';
 return card("Analisis",instructions+analysisRows(list),primary);
}
function targetPlanEntry(t){
 const ready=targetRoots(t).some(readyForPlan);
 const message=ready?"Pilih akar masalah dari 5 Why untuk menyusun tindakan.":"Selesaikan dan verifikasi 5 Why dari poin Fishbone prioritas untuk menyusun tindakan.";
 return card("Rencana Tindakan",'<p class="pad">'+message+'</p>',!t.archived&&ready?action("Siapkan rencana tindakan","start-pdsa",t.id):"");
}
function changeTargetArchive(t,archive){
 if(!t||!!t.archived===archive)return;
 if(archive){
    showForm("Arsipkan target",'<p>'+esc(t.title)+'</p><p class="meta">Target akan masuk ke daftar Arsip. Riwayat analisis dan proyek tetap tercatat.</p>',()=>{
       t.archived=true;location.hash=targetViewUrl("archived");flash("Target diarsipkan");
    },"Arsipkan");
 }else{
    t.archived=false;location.hash=targetViewUrl(targetView(t));render();flash("Target dipulihkan");
 }
}
function targetDeletionImpact(t){
 const roots=targetRoots(t), assessments=assessmentEntries();
 const analysisIds=new Set([...roots,...assessments.filter(a=>a.targetId===t.id)].map(a=>a.id));
 const linkedProjects=new Set([t.project,...roots.map(r=>r.project),...assessments.filter(a=>a.targetId===t.id).map(a=>a.project)]);
 const sharedProjects=new Set([...state.targets,...state.roots,...assessments]
   .filter(record=>(record.targetId??record.id)!==t.id).map(record=>record.project));
 const projects=state.projects.filter(p=>(linkedProjects.has(p.id)||analysisIds.has(p.rootId))&&!sharedProjects.has(p.id));
 return {roots,analysisIds,projects};
}
function withoutProjectLinks(snapshot,projectIds){
 const unlink=item=>projectIds.has(item.project)?{...item,project:""}:item;
 return {
   ...snapshot,
   targets:snapshot.targets.map(unlink),
   roots:snapshot.roots.map(root=>{
     const updated=unlink(root);
     return isFishbone(root)?{...updated,points:root.points.map(unlink)}:updated;
   }),
   priorities:snapshot.priorities.map(unlink),
   problems:snapshot.problems.map(item=>projectIds.has(item.project)?{
     ...item,project:"",status:item.status==="Dalam proyek"?"Siap dinilai":item.status
   }:item)
 };
}
function deleteTarget(t){
 if(!t?.archived)return;
 const {roots,analysisIds,projects}=targetDeletionImpact(t);
 const projectIds=new Set(projects.map(p=>p.id));
 const history=[
   roots.length?roots.length+" analisis, termasuk poin dan skor akar masalah":"",
   projects.length?projects.reduce((count,p)=>count+1+p.archives.length,0)+" siklus PDCA, termasuk rencana tindakan, log pelaksanaan, hasil Check, dan keputusan Act":""
 ].filter(Boolean);
 const confirmation='<p><strong>'+esc(t.title)+'</strong> · '+esc(periodLabel(t.period))+'</p>'+
   (history.length?'<div class="notice warning"><p>Riwayat berikut ikut terhapus.</p><ul>'+history.map(text=>'<li>'+esc(text)+'</li>').join("")+'</ul></div>':"")+
   '<p>Target akan dihapus permanen. Penghapusan ini tidak bisa dibatalkan.</p>';
 showForm("Hapus target secara permanen",confirmation,()=>{
   if(!targetById(t.id)?.archived)return "Target sudah tidak ada di Arsip.";
   const next=withoutProjectLinks({
     ...state,
     targets:state.targets.filter(item=>item.id!==t.id),
     roots:state.roots.filter(r=>r.targetId!==t.id),
     projects:state.projects.filter(p=>!projectIds.has(p.id)).map(p=>{
       const updated={...p};
       if(analysisIds.has(p.rootId))delete updated.rootId;
       if(p.customIdeas)updated.customIdeas=p.customIdeas.map(i=>analysisIds.has(i.assessmentId)?{...i,assessmentId:""}:i);
       return updated;
     })
   },projectIds);
   state=next;
   location.hash=targetViewUrl("archived");
   flash("Target dihapus permanen");
 },"Hapus permanen","danger");
}
function deleteProject(p){
 if(!p)return;
 const cycleCount=p.archives.length+1;
 const details='<p><strong>'+esc(p.title)+'</strong> · '+esc(periodLabel(p.period))+'</p>'+
   '<div class="notice warning">Proyek dan '+cycleCount+' siklus PDCA akan dihapus, termasuk rencana tindakan, log pelaksanaan, hasil Check, dan keputusan Act. Penghapusan ini tidak bisa dibatalkan.</div>'+
   (targetForProject(p)?'<p class="meta">Target dan analisis akar masalah tetap tersimpan. Hasil Check dari proyek ini dilepas dari capaian Target.</p>':"");
 showForm("Hapus proyek secara permanen",details,()=>{
   if(!project(p.id))return "Proyek sudah dihapus.";
   const next=withoutProjectLinks({...state,projects:state.projects.filter(item=>item.id!==p.id)},new Set([p.id]));
   state=next;
   location.hash="#proyek";
   flash("Proyek dihapus permanen");
 },"Hapus permanen","danger");
}
function fishPointButton(point,label){
 return '<a class="text-link" href="'+assessmentUrl(point)+'">'+esc(label)+'</a>';
}
function assessmentControl(r,label){
 return r.fishboneId?fishPointButton(r,label):'<a class="text-link" href="'+assessmentUrl(r)+'">'+esc(label)+'</a>';
}
function planAction(r){
 const linked=project(r.project);
 if(linked)return routeButton("Buka Plan",cycleUrl(linked,"plan"),"secondary");
 const t=targetById(r.targetId);
 if(!readyForPlan(r)||t.archived||!project(t.project)||project(t.project).status==="Selesai")return "";
 return action("Masukkan ke Plan","root-project",r.id,"secondary");
}
function rankCauses(entries){
 return [...entries].sort((a,b)=>
   Number(rootPriority(b)==="Prioritas")-Number(rootPriority(a)==="Prioritas")||
   (rootScore(b)??-1)-(rootScore(a)??-1)||
   (b.scores?.impact??0)-(a.scores?.impact??0)||
   a.title.localeCompare(b.title,"id"));
}
function rootTable(entries,showTarget=false,mode=""){
 const rows=rankCauses(entries);
 const cells=rows.map(r=>{
   const score=rootScore(r);
   const details=[r.fishboneId?r.branch:r.method,showTarget?targetById(r.targetId)?.title:""].filter(Boolean).join(" · ");
   const t=targetById(r.targetId);
   const next=mode==="fishbone"?whyAction(r):"";
   const label=codedName(r.code,r.title);
   const cause=mode==="monitor"?'<a class="text-link" href="'+targetUrl(t,"analisis")+'">'+esc(label)+'</a>':assessmentControl(r,label);
   return [
     cause+'<small>'+esc(details)+'</small>',
     '<div class="assessment-result"><div class="assessment-outcome">'+(score===null?"":numeric(score+" / 12"))+statusPill(rootPriority(r))+'</div>'+(next?'<div class="assessment-action">'+next+'</div>':"")+'</div>'
   ];
 });
 return '<div class="assessment-list">'+table(["Penyebab","Hasil"],cells,"Belum ada poin.")+'</div>';
}
function pageRoot(r,embedded=false){
 const t=targetById(r.targetId);
 if(isFishbone(r))return pageFishbone(r,t,embedded);
 const detail='<div class="pad why-chain">'+r.steps.map((step,i)=>'<div><span class="pill blue">'+esc(r.code? r.code+"."+(i+1):"Mengapa "+(i+1))+'</span><p>'+esc(step)+'</p></div>').join("")+'</div>';
 const parent=fishboneParent(r);
 const actions=(parent?routeButton("Poin Fishbone",assessmentUrl(parent),"secondary"):routeButton("Daftar analisis",targetUrl(t,"analisis"),"secondary"))+
   (!t.archived?action("Edit analisis","edit-root",r.id,"secondary"):"")+
   (!t.archived&&!parent&&r.status==="Terverifikasi"?action("Beri skor","score-root",r.id):"")+
   planAction(r);
 return (embedded?'<div class="section-toolbar"><h2>'+esc(codedName(r.code,r.title))+'</h2><div class="actions">'+actions+'</div></div>':heading(codedName(r.code,r.title),t.title,actions))
 +card("5 Why",detail,helpInfo("Penyebab yang dianalisis",parent?.title??t.problem))+assessmentDetails(r);
}
function assessmentDetails(r){
 const priority=rootPriority(r), parent=fishboneParent(r);
 const evidence=r.fishboneId?card("Bukti",'<div class="pad">'+sourceLink(r.sourceId)+'</div>'):
   card("Verifikasi dan bukti",'<div class="pad">'+dlist([["Status",r.status],["Hasil verifikasi",r.note||"Belum dicatat"]])+'<div class="tagline">'+sourceLink(r.sourceId)+'</div></div>');
 return '<div class="split">'+evidence
 +card("Skor dan tindak lanjut",'<div class="pad">'+dlist([["Keputusan",priority],[parent?"Skor poin Fishbone":"Total skor",rootScore(parent??r)===null?"Belum dinilai":rootScore(parent??r)+" / 12"]])+(r.scores?'<p class="meta score-detail">Dampak '+r.scores.impact+' × 2 + frekuensi '+r.scores.frequency+' + kendali '+r.scores.control+'</p>'+(r.rationale?'<p class="meta">'+esc(r.rationale)+'</p>':""):"")+'</div>')+'</div>';
}
function pageRootPriority(){
 const active=assessmentEntries().filter(r=>!targetById(r.targetId).archived);
 const priority=active.filter(r=>rootPriority(r)==="Prioritas"||r.project);
 const remaining=active.filter(r=>!priority.includes(r));
 const others=remaining.filter(r=>["Cadangan","Pantau"].includes(rootPriority(r)));
 const unscored=remaining.filter(r=>rootPriority(r)==="Belum dinilai");
 const waiting=remaining.filter(r=>rootPriority(r)==="Perlu verifikasi"), dropped=remaining.filter(r=>rootPriority(r)==="Gugur");
 const formula=helpInfo("Cara hitung skor","(2 × dampak) + frekuensi + kendali tim. Skor 9–12 Prioritas, 7–8 Cadangan, 4–6 Pantau. Jika seri, dahulukan dampak yang lebih besar.");
 const collapse=(label,entries)=>entries.length?'<details class="card compact-disclosure"><summary>'+label+' · '+entries.length+'</summary>'+rootTable(entries,true,"monitor")+'</details>':"";
 return heading("Prioritas","",formula)
 +card("Penyebab prioritas",rootTable(priority,true,"monitor"))
 +collapse("Penilaian lain",others)+collapse("Belum dinilai",unscored)+collapse("Menunggu verifikasi",waiting)+collapse("Gugur",dropped);
}
function pageSources(){
 const items=state.sources;
 return card("Lampiran",'<div id="source-register">'+sourceRows(items)+'</div>',
   '<div class="actions"><div class="filters"><input type="search" id="source-filter" placeholder="Cari judul lampiran" aria-label="Cari judul lampiran"></div>'+
   action("Tambah lampiran","new-source")+helpInfo("Cara pakai lampiran","Simpan judul dan link sekali. Cari judulnya saat butuh bukti di Analisis atau PDCA.")+'</div>');
}
function pageAccount(attachments){
 const links=[["#saya","Data saya",!attachments],["#saya/lampiran","Lampiran",attachments]];
 if(activeOrganization?.pic)links.push(["#organisasi","Konfirmasi Organisasi"]);
 if(isSuperadmin)links.push(["#superadmin","Konfirmasi Superadmin"]);
 const nav='<nav class="account-tabs" aria-label="Menu Saya">'+links.map(([url,label,active])=>
   '<a class="btn '+(active?"soft":"secondary")+'" href="'+url+'"'+(active?' aria-current="page"':'')+'>'+label+'</a>').join("")+'</nav>';
 const profile='<form id="account-profile" class="account-profile">'+
   '<fieldset disabled>'+field("Nama","display_name",'autocomplete="name" maxlength="100"')+
   field("Jabatan","job_title",'autocomplete="organization-title" maxlength="100"')+
   field("Direktorat","directorate",'maxlength="100"')+
   '<button class="btn" type="submit">Simpan</button></fieldset>'+
   '<p class="meta" role="status" aria-atomic="true"></p><button class="btn secondary" type="button" data-profile-retry hidden>Coba lagi</button></form>';
 return heading("Saya",activeOrganization?.name||"")+'<div class="account-toolbar">'+nav+
   '<button class="btn secondary" type="button" data-sign-out>Keluar</button></div>'+
   (attachments?pageSources():card("Data saya",profile));
}
function sourceRows(items){return table(["Judul dokumen","Link dokumen","Catatan","Aksi"],items.map(x=>[
 '<strong>'+esc(x.title)+'</strong>',sourceUrl(x.url)?'<a class="text-link" href="'+esc(sourceUrl(x.url))+'" target="_blank" rel="noopener noreferrer">Buka link</a>':pill("Belum ada link","neutral"),esc(x.notes||"—"),action("Edit","edit-source",x.id,"secondary")
 ]),"Sumber tidak ditemukan.",true);}
function editSource(x){
 showForm(x?"Edit sumber":"Tambah lampiran",field("Judul dokumen","title",'required maxlength="125" value="'+esc(x?.title||"")+'"')+field("Tautan akses tim","url",'type="url" required placeholder="https://" value="'+esc(x?.url||"")+'"')+area("Catatan","notes",x?.notes||""),fd=>{
  const title=fd.get("title").trim(),raw=fd.get("url").trim();let url;
  try{url=new URL(raw);}catch{return "Masukkan URL yang valid.";}
  if(!sourceUrl(url.href))return "Gunakan URL HTTPS tanpa kredensial.";
  if(!title||state.sources.some(s=>s.id!==x?.id&&s.title.toLowerCase()===title.toLowerCase()))return "Gunakan judul sumber yang unik.";
  const entry={title,url:url.href,notes:fd.get("notes").trim()};
  if(x)Object.assign(x,entry);else state.sources.push({...entry,id:"src-"+state.next++});
  flash("Lampiran tersimpan");
 });
}
function targetForm(t,editRecord=false){
 const edit=!!t, hasMeasures=!edit||editRecord;
 if(t?.archived)return;
 const measureFields=hasMeasures?
   field("Nama indikator","title",'required maxlength="90" value="'+esc(t?.title??"")+'"')
   +field("Unit","unit",'required maxlength="65" value="'+esc(t?.unit??"")+'"')
   +targetPeriodFields(t?.period??today().slice(0,7))
   +field("Capaian","actual",'type="number" required min="0" step="any" value="'+esc(t?.actual??"")+'"')
   +field("Target","target",'type="number" required step="any" value="'+esc(t?.target??"")+'"')
   +field("Satuan pengukuran","measureUnit",'maxlength="45" required value="'+esc(t?.measureUnit??"")+'" placeholder="Contoh pasien/hari"')
   +directionField(t?.direction):"";
 const caption=edit?(editRecord?"Edit target":"Catat pernyataan masalah"):"Tambah target";
 const extras=area("Pernyataan masalah","problem",t?.problem||"",!hasMeasures)+field("PIC identifikasi","owner",'maxlength="75" value="'+esc(t?.owner||"")+'"')+sourcePicker("sourceId",t?.sourceId,false,"Sumber data");
 const content=edit?extras:'<details class="form-extras"><summary>Detail tambahan</summary>'+extras+'</details>';
 showForm(caption,measureFields+content,fd=>{
    const problem=fd.get("problem").trim(),owner=fd.get("owner").trim(),sourceId=fd.get("sourceId");
    if(!hasMeasures&&!problem)return "Isi pernyataan masalah.";
    const values={problem,owner,sourceId};
    if(hasMeasures){
      const title=fd.get("title").trim(),unit=fd.get("unit").trim(),actual=Number(fd.get("actual")),target=Number(fd.get("target"));
      const period=fd.get("period"),annual=fd.get("periodType")==="annual";
      if(!title||!unit)return "Isi nama indikator dan unit.";
      if(annual?!isAnnualPeriod(period):!isMonthlyPeriod(period))return annual?"Pilih tahun yang valid.":"Pilih bulan dan tahun yang valid.";
      const measureUnit=fd.get("measureUnit").trim(),direction=fd.get("direction");
      if(!measureUnit)return "Isi satuan pengukuran.";
      if(!edit&&meetsIndicator(actual,target,direction))return "Capaian awal sudah memenuhi arah dan target KPI.";
      Object.assign(values,{title,unit,actual,target,period,measureUnit,direction});
    }
    if(edit)Object.assign(t,values);
    else {
      t={id:"t-"+state.next++,...values};state.targets.push(t);location.hash="#target/"+t.id;
    }
    flash(hasMeasures?"Target tersimpan":"Pernyataan masalah tersimpan");
 });
 if(hasMeasures)bindTargetPeriodFields(t?.period??today().slice(0,7));
}
const rootDraftLimit=320;
function draftRootStatement(method,entries){
 const clauses=entries.map(value=>value.trim().replace(/^(?:[-•–]\s*|\d+[.)]\s*)/u,"").replace(/^karena\s+/i,"").replace(/\s+/g," ").replace(/[.!?]+$/,"").trim()).filter(Boolean);
 const parts=method==="5 Why"?clauses.slice(-1):[...new Set(clauses)];
 const draft=parts.map(part=>part.charAt(0).toLocaleUpperCase("id-ID")+part.slice(1)).join(". ");
 if(draft.length<=rootDraftLimit)return draft;
 const clipped=draft.slice(0,rootDraftLimit-1);
 const lastSpace=clipped.lastIndexOf(" ");
 return (lastSpace>0?clipped.slice(0,lastSpace):clipped).trimEnd()+"…";
}
function starterAnalysis(t){
 return {
   why:[
    "Tahapan yang menghasilkan capaian "+t.title+" mungkin belum memenuhi volume yang direncanakan.",
    "Sebagian proses mungkin tertunda atau berhenti sebelum hasil tercatat.",
    "Penundaan atau proses yang berhenti mungkin belum terlihat per tahap.",
    "Setiap tahap mungkin belum mempunyai catatan status dan tenggat yang konsisten.",
    "Alur pemantauan mungkin belum menetapkan PIC dan tindak lanjut ketika proses tertunda."
   ],
   fish:[
    "Perlu cek penugasan PIC dan koordinasi antarpetugas di "+t.unit+".",
    "Perlu petakan tahapan proses dan lihat di mana pekerjaan tertunda.",
    "Perlu cek apakah sistem mencatat status di tiap tahapan.",
    "Perlu cek kelengkapan dokumen, informasi, atau sarana pendukung proses.",
    "Perlu cocokan definisi indikator, periode, dan kelengkapan data sumber.",
    "Perlu cek perubahan permintaan, jadwal, dan kapasitas layanan."
   ],
   check:"Telaah sumber indikator untuk "+periodLabel(t.period)+". Bandingkan tahapan proses dengan hasil aktual, lalu periksa dugaan bersama PIC "+t.unit+"."
 };
}

function rootForm(t,r,point){
 if(!t||t.archived)return;
 if(r&&isFishbone(r)){editFishboneSummary(r);return;}
 if(point){
   const existing=whyForPoint(point);
   if(existing){location.hash=assessmentUrl(existing);return;}
   if(point.targetId!==t.id||rootPriority(point)!=="Prioritas")return;
 }
 const method=r?.method??(point?"5 Why":fishboneMethod);
 if(!r&&!point&&(!t.problem||targetRoots(t).some(isFishbone)))return;
 const parent=point??(r&&fishboneParent(r));
 const context=parent?'<div class="hint">'+dlist([["Poin Fishbone",codedName(parent.code,parent.title)]])+'</div>':"";
 let autoDraft=!r?.title||r.generatedTitle===r.title;
 const statusControl=inputSelect("Status verifikasi","status",[...new Set([r?.status??"Dugaan","Dugaan","Terverifikasi","Gugur"])].map(x=>[x,x]));
 showForm(r?"Edit "+method:method,context+'<section class="ai-fill"><div class="actions"><button type="button" class="btn soft" id="fill-analysis">Bantu isi draf</button><span class="pill neutral">Draf otomatis</span>'+helpInfo("Cara kerja Bantu isi draf","Mengisi kolom kosong dengan contoh dugaan. Cek dengan bukti sebelum verifikasi.")+'</div><p id="fill-analysis-note" class="meta" aria-live="polite"></p></section><div id="method-fields"></div>'+area("Rumusan akar masalah","title",r?.title||"",true)+'<div class="actions"><button type="button" class="btn secondary" id="root-draft">Buat ringkasan otomatis</button><span id="root-draft-hint" class="meta" aria-live="polite"></span></div>'+'<div id="root-verification">'+sourcePicker("sourceId",r?.sourceId??point?.sourceId)+area("Hasil verifikasi atau rencana pengecekan","note",r?.note||"")+statusControl+'</div>',fd=>{
   const status=method==="5 Why"?fd.get("status"):"Dugaan",title=fd.get("title").trim(),note=fd.get("note").trim(),sourceId=fd.get("sourceId");
   if(!title)return "Tulis rumusan akar masalah.";
   if(status==="Terverifikasi"&&(!sourceById(sourceId)?.url||!note))return "Pilih lampiran yang punya link, lalu catat hasil pengecekan.";
   let steps=[],branch="",bones={};
   if(method==="5 Why"){
      const answers=Array.from({length:5},(_,i)=>fd.get("why"+i).trim());
      steps=answers.filter(Boolean);
      if(steps.length<2||steps.some((step,i)=>step!==answers[i]))return "Isi minimal dua jawaban Mengapa secara berurutan.";
   }else{
      branch=fd.get("branch");
      bones=Object.fromEntries(fishboneOptions.map((label,i)=>[label,fd.get("fish"+i).split("\n").map(x=>x.trim()).filter(Boolean)]));
      if(!bones[branch]?.length)return "Isi dugaan penyebab pada kategori akar yang dipilih.";
      steps=bones[branch];
   }
   if(title.length>rootDraftLimit)return "Ringkas rumusan hingga "+rootDraftLimit+" karakter.";
   if(method===fishboneMethod){
     const existing=targetRoots(t).find(isFishbone);
     if(existing)return "Fishbone sudah ada untuk masalah ini. Buka analisis yang tersimpan untuk menambahkan poin.";
     const analysis={id:"root-user-"+state.next++,targetId:t.id,method,title};
     analysis.points=fishboneOptions.flatMap(category=>[...new Set(bones[category])].map(cause=>makeFishPoint(analysis,category,cause,"fish-point-"+state.next++)));
     state.roots.push(analysis);
     numberCauses();
     location.hash=targetUrl(t,"analisis",analysis.id);
     flash("Fishbone tersimpan");
     return;
   }
   const result={method,status,title,note,sourceId,steps,branch,bones,generatedTitle:autoDraft?title:null};
   if(r){
     const significant=["status","title","sourceId","note","steps","branch","bones"].some(key=>JSON.stringify(result[key])!==JSON.stringify(r[key]));
     Object.assign(r,result);
     if(significant&&!r.project){delete r.scores;}
   }else{
     if(whyForPoint(point)||rootPriority(point)!=="Prioritas")return "Buka poin Fishbone prioritas untuk melanjutkan.";
     r={id:"root-user-"+state.next++,targetId:t.id,fishbonePointId:point.id,...result};
     state.roots.push(r);
     numberCauses();
   }
   location.hash=targetUrl(t,"analisis",r.id);flash("Analisis tersimpan");
 });
 function renderMethod(){
   dialog.querySelector("#root-verification").hidden=method!== "5 Why";
   const html=method==="5 Why"?Array.from({length:5},(_,i)=>area("Mengapa "+(i+1),"why"+i,r?.steps[i]??"",i<2)).join("")
     :'<div class="actions"><span class="meta">Satu poin per baris</span>'+helpInfo("Cara isi Fishbone","Isi kategori yang relevan, lalu simpan. Setelah simpan, beri skor dan tambahkan bukti pada poin yang perlu ditindaklanjuti.")+'</div>'+fishboneOptions.map((label,i)=>area(label,"fish"+i,(r?.bones?.[label]??(r?.branch===label?r?.steps:[])??[]).join("\n"))).join("")+inputSelect("Kategori akar yang ditelusuri","branch",[...new Set([r?.branch||fishboneOptions[0],...fishboneOptions])].map(x=>[x,x]));
   dialog.querySelector("#method-fields").innerHTML=html;
 }
 const title=dialog.querySelector('[name="title"]');
 const analysis=dialog.querySelector("#method-fields"), hint=dialog.querySelector("#root-draft-hint");
 title.maxLength=rootDraftLimit;
 function refreshDraft(force=false){
   const branch=method==="5 Why"?null:analysis.querySelector('[name="branch"]').value;
   const entries=method==="5 Why"?
     [...analysis.querySelectorAll("textarea")].map(el=>el.value):
     analysis.querySelector('[name="fish'+fishboneOptions.indexOf(branch)+'"]').value.split("\n");
   const draft=draftRootStatement(method,entries);
   if(!draft){
     if(autoDraft)title.value="";
     hint.textContent=method==="5 Why"?"Isi jawaban Mengapa untuk menyusun draf.":"Isi dugaan pada kategori akar yang dipilih.";
     return;
   }
   if(force||autoDraft){
     title.value=draft;
     autoDraft=true;
     hint.textContent=method==="5 Why"?"Draf dari jawaban terakhir. Rumusan bisa diedit.":"Draf dari kategori "+branch+". Rumusan bisa diedit.";
   }else{
     hint.textContent="Rumusan manual. Gunakan tombol untuk menggantinya dengan draf.";
   }
 }
 title.oninput=()=>{autoDraft=!title.value.trim();if(!autoDraft)hint.textContent="Rumusan manual. Perubahan analisis tidak menimpa tulisan ini.";};
 analysis.oninput=()=>refreshDraft();
 analysis.onchange=()=>refreshDraft();
 dialog.querySelector("#root-draft").onclick=()=>refreshDraft(true);
 const fillNote=dialog.querySelector("#fill-analysis-note");
 dialog.querySelector("#fill-analysis").onclick=()=>{
   const example=starterAnalysis(parent?{...t,problem:parent.title}:t);
   const content=method==="5 Why"?example.why:example.fish;
   const fields=[...analysis.querySelectorAll("textarea")];
   const empty=fields.map((field,index)=>[field,index]).filter(([field])=>!field.value.trim());
   if(!empty.length){fillNote.textContent="Semua kolom analisis sudah terisi. Lo bisa mengedit isinya langsung.";return;}
   for(const [field,index] of empty)field.value=content[index];
   if(method!=="5 Why"&&empty.length===fields.length)analysis.querySelector('[name="branch"]').value="Metode";
   const note=dialog.querySelector('[name="note"]');
   if(!note.value.trim())note.value=example.check;
   const status=dialog.querySelector('[name="status"]');
   if(status)status.value="Dugaan";
   refreshDraft();
   fillNote.textContent="Draf dugaan terisi. Cek tiap penyebab dengan bukti sebelum mengubah status.";
 };
 renderMethod();
 refreshDraft();
}
function scoreRoot(r){
 if(r.status!=="Terverifikasi"||targetById(r.targetId).archived)return;
 showForm(r.fishboneId?"Beri skor poin Fishbone":"Beri skor akar masalah",'<p>'+esc(r.title)+'</p><div class="hint">Skor 9–12 Prioritas · 7–8 Cadangan · 4–6 Pantau</div>'+scoreCriteria.map(([key,label,help,weight])=>inputSelect(label+(weight>1?" · bobot 2":""),key,[r.scores?.[key]??"",1,2,3].filter((x,i,a)=>a.indexOf(x)===i).map(v=>[String(v),v?help.split(" · ")[v-1]:"Pilih skor"]))).join("")+area("Alasan penilaian","rationale",r.rationale||"",true),fd=>{
  const reason=fd.get("rationale").trim();if(!reason)return "Catat alasan penilaian.";
  r.scores=Object.fromEntries(scoreCriteria.map(([key])=>[key,Number(fd.get(key))]));r.rationale=reason;flash("Skor tersimpan · "+rootPriority(r));
 });
}
function projectFromRoot(r){
 const t=r&&targetById(r.targetId);
 const existing=t&&project(t.project);
 if(!existing||existing.status==="Selesai"||t.archived||!readyForPlan(r)||r.project)return;
 r.project=existing.id;
 location.hash=cycleUrl(existing,"plan");
 flash("Poin prioritas masuk Plan");
}
function startProject(t){
 if(!t||t.archived||project(t.project))return;
 const eligible=rankCauses(targetRoots(t).filter(readyForPlan));
 if(!eligible.length)return;
 const source=sourceById(t.sourceId);
 const start=new Date(today().slice(0,7)+"-01T00:00:00Z");
 start.setUTCMonth(start.getUTCMonth()+1);
 const month=start.toISOString().slice(0,7);
 const cause=eligible.length>1?inputSelect("Penyebab prioritas","assessmentId",[
   ["","Pilih penyebab"],...eligible.map(r=>[r.id,codedName(r.code,r.title)])
 ]):dlist([["Penyebab prioritas",esc(codedName(eligible[0].code,eligible[0].title))]]);
 const context='<div class="hint"><strong>'+esc(t.title)+'</strong>'+dlist([["Angka awal",n(t.actual)+" · "+periodLabel(t.period)]])+
   (source?'<p class="meta">'+sourceLink(source.id)+'</p>':"")+'</div>';
 showForm("Siapkan rencana tindakan",context+cause+field("PIC siklus","owner",'required maxlength="70" value="'+esc(t.owner||"")+'"')
 +rangeFields(month+"-01",cycleEnd({period:month}))
 +cycleGoalSummary(t)
 +(source?"":sourcePicker("sourceId","",true,"Sumber angka awal")),fd=>{
   const assessment=eligible.length===1?eligible[0]:eligible.find(r=>r.id===fd.get("assessmentId"));
   if(!assessment)return "Pilih penyebab prioritas.";
   if(source)fd.set("sourceId",source.id);
   return addProject(fd,assessment);
 },"Simpan rencana");
}

function clone(value){return JSON.parse(JSON.stringify(value));}
function emptyWorkspace(){return {next:1,projects:[],priorities:[],problems:[],targets:[],roots:[],sources:[]};}
let state=emptyWorkspace(), revision=0, access=null, working=false, pendingNotice=null;
function applyWorkspace(payload){
 state=payload.data;
 revision=payload.revision;
 access=payload.role;
 if(payload.summary)return;
 state.roots.forEach(migrateFishbonePoints);
 numberCauses();
 for(const p of state.projects){
   p.customIdeas??=[];
   numberProjectIdeas(p);
 }
}
const main=document.getElementById("main"), dialog=document.getElementById("dialog");
const fmt=new Intl.NumberFormat("id-ID",{maximumFractionDigits:1});
const n=v=>fmt.format(v);
function esc(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
const shortDateFormat=new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",timeZone:"UTC"});
const dateWithYearFormat=new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const periodFormat=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"UTC"});
const shortDate=(date,year=false)=>(year?dateWithYearFormat:shortDateFormat).format(new Date(date+"T00:00:00Z"));
const periodLabel=period=>isAnnualPeriod(period)?"Sepanjang "+period:periodFormat.format(new Date(period+"-01T00:00:00Z"));
const ideas=p=>p.customIdeas??[];
function numberProjectIdeas(p){
 const entries=p.archives.flatMap(archive=>archive.ideas??[]).concat(ideas(p));
 const ideaCodes=new Map(entries.filter(i=>i.code).map(i=>[i.id,i.code]));
 const manualKey=text=>String(text??"").trim().toLocaleLowerCase("id-ID");
 const manualCodes=new Map(entries.filter(i=>i.causeCode?.startsWith("M")).map(i=>[manualKey(i.cause),i.causeCode]));
 let nextIdea=1+Math.max(0,...Array.from(ideaCodes.values(),code=>Number(code.slice(1))||0));
 let nextManual=Math.max(p.nextManualCause??1,1+Math.max(0,...Array.from(manualCodes.values(),code=>Number(code.slice(1))||0)));
 const target=targetForProject(p);
 const causes=target?assessmentEntries().filter(a=>a.targetId===target.id):[];
 for(const idea of entries){
   if(!ideaCodes.has(idea.id))ideaCodes.set(idea.id,recordCode("I",nextIdea++));
   idea.code=ideaCodes.get(idea.id);
   if(idea.causeCode)continue;
   const key=manualKey(idea.cause);
   const exact=causes.filter(a=>manualKey(a.title)===key);
   const match=idea.assessmentId?causes.find(a=>a.id===idea.assessmentId):exact.length===1?exact[0]:null;
   if(match){
     idea.assessmentId=match.id;
     idea.causeCode=match.code;
   }else{
     if(!manualCodes.has(key))manualCodes.set(key,recordCode("M",nextManual++));
     idea.causeCode=manualCodes.get(key);
   }
 }
 p.nextManualCause=nextManual;
}
const project=id=>state.projects.find(p=>p.id===id);
const targetForProject=p=>state.targets.find(t=>t.project===p.id);
function cycleGoal(p){
 return p.status==="Selesai"?p.goal:targetForProject(p)?.target??p.goal;
}
function cycleGoalSummary(t){
 return '<div class="hint">'+dlist([["Sasaran siklus",indicatorLabel(t.target,t.direction,t.measureUnit)+" · Target KPI "+periodLabel(t.period)]])+'</div>';
}
const cycleUrl=(p,stage=p.stage,number)=>{
 const t=targetForProject(p);
 if(t)return targetStageUrl(t,stage,number);
 const path="#siklus/"+esc(p.id)+"/"+stage;
 return number?path+"/"+esc(number):path;
};
const projectUrl=p=>targetForProject(p)?cycleUrl(p):"#proyek/"+p.id;
function sorted(p,metric){return p.updates.filter(u=>u.status!=="Digantikan"&&(!metric||u.metric===metric)).sort((a,b)=>a.date.localeCompare(b.date));}
const latest=(p,metric="outcome")=>sorted(p,metric).at(-1);
const value=u=>Number.isFinite(u.value)?u.value:(u.num/u.den)*100;
const updateText=(u,p)=>formattedMeasure(value(u),u.metric==="outcome"?(p?cycleUnit(p):""):(u.unit??"%"));
function ideaName(p,id){
 const idea=ideas(p).find(item=>item.id===id);
 return idea?codedName(idea.code,idea.title):"Indikator utama";
}
const stageName=s=>stages.find(([id])=>id===s)?.[1]??"Plan";
const pill=(label,tone="")=>'<span class="pill '+tone+'">'+esc(label)+'</span>';
const statusPill=status=>pill(status,["Berjalan","Tercatat","Terverifikasi","Prioritas","Adopsi","Selesai"].includes(status)?"":(["Perlu verifikasi","Adaptasi"].includes(status)?"warm":"neutral"));
function helpInfo(label,message,warning=false){
 if(!message)return "";
 return '<span class="help"><button type="button" class="help-button '+(warning?"warning":"")+'" data-help aria-expanded="false" aria-label="'+esc(label)+'">'+(warning?"!":"i")+'</button><span class="help-copy" role="note">'+esc(message)+'</span></span>';
}
const routeButton=(text,href,tone="")=>'<a class="btn '+tone+'" href="'+href+'">'+esc(text)+'</a>';
const action=(text,cmd,id="",tone="")=>'<button type="button" class="btn '+tone+'" data-cmd="'+cmd+'" data-id="'+esc(id)+'">'+esc(text)+'</button>';
const heading=(title,subtitle,actions="",eyebrow="")=>'<section class="head"><div>'+(eyebrow?'<div class="eyebrow">'+esc(eyebrow)+'</div>':"")+'<h1>'+esc(title)+'</h1>'+(subtitle?'<p>'+esc(subtitle)+'</p>':"")+'</div>'+(actions?'<div class="head-actions">'+actions+'</div>':"")+'</section>';
const metric=(label,val,detail)=>'<div class="metric"><span class="metric-label">'+esc(label)+'</span><b>'+esc(val)+'</b><span class="meta">'+esc(detail)+'</span></div>';
const card=(title,body,extra="",description="",cls="")=>{
 const heading=title?'<div><h2>'+esc(title)+'</h2>'+(description?'<p class="meta">'+esc(description)+'</p>':"")+'</div>':"";
 return '<section class="card">'+(heading||extra?'<div class="card-top '+cls+'">'+heading+extra+'</div>':"")+body+'</section>';
};
function table(headers,rows,empty="Belum ada data.",responsive=false){
 if(!rows.length)return '<div class="empty">'+esc(empty)+'</div>';
 return '<div class="table-wrap'+(responsive?' responsive-table':'')+'" tabindex="0"><table role="table"><thead role="rowgroup"><tr role="row">'+
   headers.map(h=>'<th scope="col" role="columnheader">'+esc(h)+'</th>').join("")+'</tr></thead><tbody role="rowgroup">'+
   rows.map(row=>'<tr role="row">'+row.map((cell,i)=>'<td role="cell">'+(responsive?
     '<span class="mobile-cell-label" aria-hidden="true">'+esc(headers[i])+'</span><div>'+cell+'</div>':cell)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
}
const dlist=rows=>'<dl class="detail-list">'+rows.map(([key,val])=>'<div><dt>'+esc(key)+'</dt><dd>'+esc(val)+'</dd></div>').join("")+'</dl>';
const numeric=v=>'<span class="num">'+esc(v)+'</span>';
function canEdit(){return access==="editor";}

function flash(message){if(working&&pendingNotice!==null){pendingNotice=message;return;}const toast=document.getElementById("toast");toast.textContent=message;toast.hidden=false;clearTimeout(flash.timer);flash.timer=setTimeout(()=>toast.hidden=true,3200);}
function barChart(points,goal,label){if(!points.length)return '<div class="empty">Belum ada titik pengukuran.</div>';const max=Math.max(...points.map(x=>x.value),goal??0)*1.2||1;
return '<div class="chart" role="img" aria-label="'+esc(label+" "+points.map(x=>x.label+" "+x.value).join(", "))+'"><div class="bars">'+points.map((point,i)=>'<div class="bar-slot"><div class="bar '+(i===points.length-1?"last":"")+'" style="--value:'+Math.max(0,point.value/max*100)+'%"><b>'+n(point.value)+'</b></div></div>').join("")+'</div><div class="chart-labels">'+points.map(x=>'<span>'+esc(x.label)+'</span>').join("")+'</div></div>';}
function history(p){const updates=[...p.updates].reverse();return updates.length?'<div class="pad history">'+updates.map(u=>'<div class="history-item"><div><strong>'+esc(ideaName(p,u.metric))+' · '+updateText(u,p)+'</strong><small>'+shortDate(u.date,true)+' · '+(u.sourceId?sourceLink(u.sourceId):esc(u.source))+'</small>'+(u.note?'<p>'+esc(u.note)+'</p>':"")+'</div><div>'+statusPill(u.status)+'</div></div>').join("")+'</div>':'<div class="empty">Belum ada hasil progres.</div>';}
function pageProjects(){
 const filters='<div class="filters"><input id="search" type="search" placeholder="Cari proyek" aria-label="Cari proyek"><select id="unit-filter" aria-label="Filter unit"><option value="">Semua unit</option>'+[...new Set(state.projects.map(p=>p.unit))].map(v=>'<option>'+esc(v)+'</option>').join("")+'</select><select id="status-filter" aria-label="Filter status"><option value="">Semua status</option><option>Berjalan</option><option>Draf</option><option>Selesai</option></select></div>';
 return heading("Siklus","",helpInfo("Alur siklus PDCA","Mulai dari target yang belum tercapai. Telusuri akar masalah di Analisis, beri skor, lalu pilih penyebab prioritas untuk memulai PDCA. Hasil Check tampil kembali di Target yang terhubung."))
 +card("",'<div id="project-list">'+renderProjectRows(state.projects)+'</div>',filters,"","filter-head");
}
function renderProjectRows(projects){
 const assessments=assessmentEntries();
 const rows=projects.map(p=>{
   const t=targetForProject(p), u=latest(p);
   const related=t?assessments.filter(a=>a.targetId===t.id&&a.project===p.id):[];
   const origin=t?'<a class="text-link" href="'+targetUrl(t)+'">'+esc(t.title)+'</a><small>'+esc(periodLabel(t.period))+'</small>'+
      (related.length?'<small><a class="text-link" href="'+targetUrl(t,"analisis")+'">'+related.length+' penyebab terkait</a></small>':"")
      :pill("Belum tertaut ke target","neutral");
   return ['<a class="rowlink" href="'+(t?cycleUrl(p):projectUrl(p))+'">'+esc(p.title)+'</a><small>'+esc(p.unit)+' · '+esc(p.owner)+'</small>',
     origin,esc(cycleLabel(p.archives.length+1))+'<small>'+esc(periodLabel(p.period))+'</small>',
     stageName(p.stage),statusPill(p.status),u?numeric(updateText(u,p))+'<small>'+shortDate(u.updatedOn||u.date,true)+'</small>':"—",
     action("Hapus proyek","delete-project",p.id,"danger")];
 });
 return table(["Indikator","Target asal","Siklus","Tahap","Status","Terakhir dicatat","Aksi"],rows,"Tidak ada proyek yang cocok.",true);
}
function pagePriority(){return heading("Prioritas","Nilai masalah berdasarkan bukti, lalu tentukan indikator yang akan ditangani.","","Penilaian indikator")
  +'<div class="notice">Skor usulan · 1 poin per kriteria dengan bukti. Buka setiap indikator untuk melihat seluruh kriteria dan catat hasil penilaian.</div>'
  +card("Tabel Identifikasi Prioritas",table(["Indikator","Capaian / target","Kriteria dengan bukti","Total poin","Keputusan",""],state.priorities.map(p=>['<strong>'+esc(p.title)+'</strong><small>'+esc(p.unit)+'</small>',numeric((p.actual===null?"—":n(p.actual))+" / "+(p.target===null?"—":n(p.target)))+(p.measureMonth?'<small>'+esc(periodLabel(p.measureMonth))+'</small>':""),esc(criteria.filter(([id])=>p.scores[id]).map(([,label])=>label).join(", ")||"Belum dinilai"),numeric(Object.values(p.scores).filter(Boolean).length),statusPill(p.choice),action("Nilai","priority",p.id,"secondary")])));}
function fishboneProjectHistory(p){
 const links=state.roots.filter(r=>isFishbone(r)&&r.project===p.id);
 return links.length?card("Riwayat Fishbone terkait",'<div class="pad actions">'+links.map(r=>routeButton(r.title,"#akar/"+esc(r.id),"secondary")).join("")+'</div>'):"";
}
function pageProject(p){const active=latest(p), roots=assessmentEntries().filter(r=>r.project===p.id);return heading(p.title,p.unit+" · PIC siklus "+p.owner,routeButton("Siklus","#proyek","secondary")+routeButton("Buka siklus aktif",cycleUrl(p)), "Info siklus")
  +(roots.length?card("Akar atau poin yang ditangani",rootTable(roots)):"")
  +fishboneProjectHistory(p)
  +'<div class="metrics">'+metric("Angka awal",n(p.baseline),periodLabel(p.baselinePeriod??"2026-11"))+metric("Sasaran siklus",n(cycleGoal(p)),periodLabel(p.period))+metric("Capaian siklus",active?n(active.value):"—",active?shortDate(active.date,true):"Belum ada hasil")+'</div>'
    +cycleHistory(p);}
function cycleHistory(p,selected){
 const current=latest(p);
 const rows=[[esc(cycleLabel(p.archives.length+1)),esc(cyclePeriod(p)),
   numeric((current?n(current.value):"—")+" / "+n(cycleGoal(p))),statusPill(p.status),routeButton("Buka",cycleUrl(p),"secondary")],
   ...[...p.archives].reverse().map(a=>[esc(cycleLabel(a.number)),esc(cyclePeriod(a)),
   numeric((a.result==null?"—":n(a.result))+" / "+n(a.goal)),statusPill("Selesai"),
   routeButton(a.ideas?"Buka":"Ringkasan",cycleUrl(p,a.ideas?"plan":"act",a.number),"secondary")])];
 return '<details class="card compact-disclosure"'+(selected?" open":"")+'><summary>Riwayat Siklus</summary>'+
   table(["Siklus","Periode","Hasil / target","Status","Aksi"],rows,undefined,true)+'</details>';
}
function pageCycle(p,stage,cycleNumber){
 return heading(stageName(stage)+" · "+p.title,"",routeButton("Siklus","#proyek","secondary")+routeButton("Info siklus",projectUrl(p),"secondary"))
   +cycleContent(p,stage,cycleNumber)+cycleHistory(p,cycleNumber);
}
function targetAnalysisSnapshot(target){
 return target?targetRoots(target).map(root=>{
   const common={title:codedName(root.code,root.title),method:root.method,sourceId:root.sourceId};
   if(isFishbone(root)){
     return {...common,branches:fishboneOptions.map(name=>({name,points:root.points.filter(point=>point.branch===name)
       .map(point=>({title:codedName(point.code,point.title),score:rootScore(point),priority:rootPriority(point),sourceId:point.sourceId}))}))};
   }
   return {...common,steps:root.steps??[],note:root.note,score:rootScore(root),priority:rootPriority(root)};
 }):[];
}
function cycleDeckData(project, requestedNumber){
 const archived=requestedNumber?project.archives.find(item=>item.number===Number(requestedNumber)):null;
 if(requestedNumber&&!archived)return null;
 const p=archived?{...project,...archived,startDate:archived.startDate,endDate:archived.endDate,
   direction:archived.direction,measureUnit:archived.measureUnit,customIdeas:archived.ideas??[],activities:archived.activities??[],
   updates:archived.updates??[],decisions:archived.decisions??{},status:"Selesai",standardization:null}:project;
 const target=targetForProject(project), number=archived?.number??project.archives.length+1;
 const goal=cycleGoal(p), result=latest(p), actual=result?.value??archived?.result;
 const points=sorted(p,"outcome").map(u=>({label:shortDate(u.date),value:u.value})).filter(u=>Number.isFinite(u.value));
 const issue=archived?.problem??target?.problem;
 const analysis=archived?.analysis??targetAnalysisSnapshot(target);
 const analysisNote=archived&&!archived.analysis?"Analisis target saat ekspor. Riwayat ini belum menyimpan salinan analisis.":"";
 const plan=ideas(p).map(i=>({title:codedName(i.code,i.title),lines:[
   ["Dugaan penyebab",codedName(i.causeCode,i.cause)],["Ukuran keberhasilan",i.measure],
   ["Baseline",formattedMeasure(i.baseline,i.measureUnit??"%")],
   ["Target rencana",indicatorLabel(i.target,i.direction,i.measureUnit??"%")],["Periode",i.startDate?cyclePeriod(i):cyclePeriod(p)],["PIC",i.pic],
   ["Tenggat",i.deadline?shortDate(i.deadline,true):""],
 ]}));
 const activities=p.activities.map(a=>({title:ideaName(p,a.idea),lines:[
   ["Tanggal",a.date?shortDate(a.date,true):""],["Kegiatan",a.detail],["Realisasi",completionLabel(a.completion)],
   ["Bukti",sourceById(a.sourceId)?.title||a.proof],["Kendala",a.note],
 ]}));
 const study=sorted(p).map(u=>({title:ideaName(p,u.metric)+" · "+updateText(u,p),lines:[
   ["Tanggal data",u.date?shortDate(u.date,true):""],["Jumlah memenuhi / jumlah diukur",Number.isFinite(u.num)&&Number.isFinite(u.den)?n(u.num)+" / "+n(u.den):""],
   ["Sumber",sourceById(u.sourceId)?.title||u.source],["Catatan",u.note],
 ]}));
 const tested=new Set(testedIdeas(p).map(i=>i.id));
 const decisions=ideas(p).map(i=>({title:ideaName(p,i.id),lines:[
   ["Keputusan",p.decisions[i.id]?.choice||(tested.has(i.id)?"Belum diputuskan":"Belum diuji")],
   ["Alasan dan tindak lanjut",p.decisions[i.id]?.note],
 ]}));
 const resultLabel=Number.isFinite(actual)&&Number.isFinite(goal)
   ?meetsIndicator(actual,goal,cycleDirection(p))?"Sasaran tercapai":"Sasaran belum tercapai":"Belum ada hasil";
 const standard=p.standardization;
 const nextTitle=standard?"Bakukan dan Pantau":archived?.ideas?"Lanjut ke Siklus "+(number+1):"Tindak lanjut siklus";
 const next=[["Hasil",resultLabel],
   ["Yang dipelajari",standard?.standard||p.summary],["PIC pemantauan",standard?.owner],
   ["Jadwal pemantauan",standard?.frequency],["Kapan perlu dicek lagi",standard?.trigger],
   ["Status keputusan",standard||archived?"":"Belum ada keputusan akhir siklus."],
 ];
 const analysisSources=analysis.flatMap(root=>[root.sourceId,...(root.branches??[]).flatMap(branch=>branch.points.map(point=>point.sourceId))]);
 const sourceIds=new Set([...(archived?[]:[p.sourceId,target?.sourceId]),...analysisSources,...p.activities.map(a=>a.sourceId),...p.updates.map(u=>u.sourceId)].filter(Boolean));
 const sources=[...sourceIds].map(sourceById).filter(Boolean).map(s=>({title:s.title,lines:[["Link",sourceUrl(s.url)],["Catatan",s.notes]]}));
 const date=result?.date??archived?.resultDate;
 return {title:p.title,unit:p.unit,owner:p.owner,cycle:cycleLabel(number),period:cyclePeriod(p),
   status:archived&&!archived.ideas?"Riwayat ringkas":p.status,problem:issue,analysis,analysisNote,baseline:p.baseline,
   baselinePeriod:p.baselinePeriod?periodLabel(p.baselinePeriod):"",goal,actual,actualDate:date?shortDate(date,true):"",
   resultLabel,points,plan,activities,study,nextTitle,next,decisions,sources,measureUnit:cycleUnit(p),direction:cycleDirection(p),standardized:!!standard};
}
function pageDownloads(){
 if(!state.targets.length)return heading("Unduh","")+card("PowerPoint",'<p class="pad">Belum ada target yang bisa diunduh.</p>');
 const targets=state.targets.map(t=>[t.id,t.title+" · "+periodLabel(t.period)+(t.archived?" · Arsip":"")]);
 return heading("Unduh","")+card("PowerPoint PDCA",'<form id="download-form" class="form-body download-form">'+
   inputSelect("Cakupan","scope",[["one","Satu target"],["all","Semua target"]])+
   '<div id="download-target">'+inputSelect("Target","target",targets)+'</div>'+
   '<div id="download-cycle"></div><p class="meta" id="download-note"></p>'+
   '<button class="btn" type="submit">Unduh PowerPoint</button></form>');
}
function setupDownloads(form){
 const scope=form.elements.scope;
 const target=form.elements.target;
 const cycle=document.getElementById("download-cycle");
 const note=document.getElementById("download-note");
 function sync(){
   const all=scope.value==="all";
   document.getElementById("download-target").hidden=target.disabled=all;
   const p=all?null:project(targetById(target.value)?.project);
   cycle.innerHTML=p?inputSelect("Siklus","cycle",[
     ["all","Semua siklus"],["active",cycleLabel(p.archives.length+1)+" · "+periodLabel(p.period)],
     ...p.archives.map(a=>[String(a.number),cycleLabel(a.number)+" · "+periodLabel(a.period)]),
   ]):"";
   note.textContent=all?"Satu file berisi semua target, termasuk arsip, dan siklus yang tercatat.":
     p?"File berisi analisis dan tahap PDCA dari pilihan kamu.":"Target ini belum punya siklus. File berisi ringkasan dan analisis yang sudah dicatat.";
 }
 scope.onchange=target.onchange=sync;
 form.onsubmit=event=>{
   event.preventDefault();
   void exportTargetPpt(form);
 };
 sync();
}
function targetDeckData(target, choice){
 const p=project(target.project);
 if(!p){
   const analysis=targetAnalysisSnapshot(target);
   const sourceIds=new Set([target.sourceId,...analysis.flatMap(root=>[root.sourceId,...(root.branches??[]).flatMap(branch=>branch.points.map(point=>point.sourceId))])]);
   return [{title:target.title,unit:target.unit,owner:target.owner,cycle:"Target",period:periodLabel(target.period),
     status:"PDCA belum dimulai",hasCycle:false,problem:target.problem,analysis,baseline:target.actual,goal:target.target,
     actual:targetPerformance(target).actual,actualDate:"Periode target",sources:[...sourceIds].map(sourceById).filter(Boolean)
       .map(s=>({title:s.title,lines:[["Link",sourceUrl(s.url)],["Catatan",s.notes]]}))}];
 }
 const numbers=choice==="all"?[...p.archives.map(a=>a.number).sort((a,b)=>a-b),""]:
   [choice==="active"?"":choice];
 return numbers.map(number=>cycleDeckData(p,number)).filter(Boolean);
}
async function exportTargetPpt(form){
 const button=form.querySelector('[type="submit"]');
 if(!access||button.disabled)return;
 const all=form.elements.scope.value==="all";
 const targets=all?state.targets:[targetById(form.elements.target.value)].filter(Boolean);
 const choice=all?"all":form.elements.cycle?.value??"all";
 button.disabled=true;
 button.textContent="Menyiapkan PowerPoint…";
 try{
   const reports=targets.flatMap(t=>targetDeckData(t,choice));
   if(!reports.length){flash("Belum ada data yang bisa diunduh.");return;}
   const exporter=await import("./cycle-ppt.mjs");
   await exporter.downloadCycleDeck(reports,all?"Semua target":targets[0].title,targets.length);
   flash("PowerPoint siap diunduh.");
 }catch{
   flash("PowerPoint belum bisa dibuat. Coba unduh lagi.");
 }finally{
   button.disabled=false;
   button.textContent="Unduh PowerPoint";
 }
}
function cycleContent(project,stage,cycleNumber,embedded=false){
 const archived=cycleNumber?project.archives.find(item=>item.number===Number(cycleNumber)):null;
 const currentLink=routeButton("Kembali ke siklus aktif",cycleUrl(project),"secondary");
 if(cycleNumber&&!archived)return card("Siklus tidak ditemukan",'<div class="pad">'+currentLink+'</div>');
 if(archived&&!archived.ideas)return card("Ringkasan "+cycleLabel(archived.number),'<div class="pad">'+dlist([
   ["Periode",periodLabel(archived.period)],["Hasil / target",(archived.result??"—")+" / "+archived.goal],
   ["Yang dipelajari",archived.summary||"—"]
 ])+'<p class="meta score-detail">Riwayat ini tersimpan sebagai ringkasan.</p></div>',currentLink);
 const p=archived?{...project,...archived,startDate:archived.startDate,endDate:archived.endDate,
   direction:archived.direction,measureUnit:archived.measureUnit,customIdeas:archived.ideas,status:"Selesai",standardization:null}:project;
 const u=latest(p), label=stages.find(([key])=>key===stage)[2];
 const tabs='<nav class="cycle-tabs" aria-label="Tahap PDCA">'+stages.filter(([id])=>id!=="act"||p.standardization||(!archived&&checkProgress(p).ready)).map(([id,name])=>'<a href="'+cycleUrl(project,id,archived?.number)+'" data-stage="'+id+'" '+(stage===id?'aria-current="page"':'')+'>'+name+'</a>').join("")+'</nav>';
 const headerAction=archived?currentLink:!targetForProject(p)||p.status==="Selesai"?"":stage==="study"?action("Catat hasil Check","new-update",p.id):stage==="do"?action("Catat pelaksanaan","new-do",p.id):"";
 const number=archived?.number??(p.archives.length+1);
 if(embedded)return (headerAction&&!archived&&stage!=="plan"?'<div class="section-toolbar"><div class="actions">'+headerAction+'</div></div>':"")+
   ({plan:pagePlan,do:pageDo,study:pageCheck,act:pageAct}[stage])(p,u,!!archived);
 return '<div class="section-toolbar"><div class="meta">'+esc(cycleLabel(number))+' · '+esc(periodLabel(p.period))+' · '+esc(p.owner)+(archived?" · Riwayat":"")+'</div><div class="actions">'+tabs+headerAction+helpInfo("Tahap "+stageName(stage),label)+'</div></div>'
 +({plan:pagePlan,do:pageDo,study:pageCheck,act:pageAct}[stage])(p,u,!!archived);
}
function pagePlan(p){
 const editable=!!targetForProject(p)&&p.status!=="Selesai";
 const headers=["Masalah","Rencana","Tenggat","Ukuran keberhasilan","PIC"];
 if(editable)headers.push("Aksi");
 const rows=ideas(p).map(i=>{
   const carry=i.actDecision?'<small>'+esc(i.actDecision.choice+' · '+cycleLabel(i.actDecision.number))+'</small>'+
     (i.actDecision.note?'<small>'+esc(i.actDecision.note)+'</small>':""):"";
   const cause=esc(codedName(i.causeCode,i.cause));
   const linked=i.assessmentId?assessmentById(i.assessmentId):null;
   const causeCell=editable&&linked?'<a class="text-link" href="'+assessmentUrl(linked)+'">'+cause+'</a>':cause;
   const row=[causeCell,'<strong>'+esc(codedName(i.code,i.title))+'</strong>'+carry,i.deadline?shortDate(i.deadline,true):'<span class="meta">Belum diisi</span>',
     esc(i.measure)+'<small>Baseline '+esc(formattedMeasure(i.baseline,i.measureUnit??'%'))+' → '+esc(indicatorLabel(i.target,i.direction,i.measureUnit??'%'))+'</small><small>'+esc(i.startDate?cyclePeriod(i):cyclePeriod(p))+'</small>',esc(i.pic)];
   if(editable)row.push(action("Edit","edit-idea",p.id+"|"+i.id,"secondary"));
   return row;
 });
 const context="Angka awal "+n(p.baseline)+" ("+periodLabel(p.baselinePeriod??"2026-11")+") · Sasaran siklus "+n(cycleGoal(p))+" ("+cyclePeriod(p)+"). ";
 const unit=cycleUnit(p);
 const kpi=card("KPI utama",'<div class="pad">'+dlist([
   ["Indikator",p.title],["Baseline",formattedMeasure(p.baseline,unit)],
   ["Target",indicatorLabel(cycleGoal(p),cycleDirection(p),unit)],["Periode",cyclePeriod(p)]
 ])+'</div>');
 return kpi+card("Rencana Tindakan",'<div class="plan-table">'+table(headers,rows,"Tambahkan rencana tindakan.",true)+'</div>',
   (editable?action("Tambah rencana","new-idea",p.id):"")+helpInfo("Panduan SMART",context+"Kode P menandai penyebab dari Analisis, M penyebab yang diisi di Plan, I rencana, dan S siklus. Tulis apa yang akan dicoba, cara mengukurnya, targetnya, siapa PIC-nya, dan kapan selesai."));
}
function pageDo(p){
 const editable=!!targetForProject(p)&&p.status!=="Selesai";
 const headers=["Tanggal","Rencana / kegiatan","Realisasi","Bukti","Kendala"];
 if(editable)headers.push("Aksi");
 const rows=p.activities.map((a,index)=>{
   const row=[shortDate(a.date,true),'<strong>'+esc(ideaName(p,a.idea))+'</strong><small>'+esc(a.detail)+'</small>',esc(completionLabel(a.completion)),
     a.sourceId?sourceLink(a.sourceId):esc(a.proof||"—"),esc(a.note||"—")];
   if(editable)row.push(action("Edit","edit-do",p.id+"|"+index,"secondary"));
   return row;
 });
 return card("Log pelaksanaan",table(headers,rows,"Belum ada kegiatan yang dicatat di Do.",true),
   helpInfo("Catatan Do","Catat tanggal pelaksanaan, bukti, dan kendala per rencana."));
}
function completionLabel(status){
 return {pending:"Belum terlaksana",partial:"Terlaksana sebagian",complete:"Selesai"}[status]??"Belum dikonfirmasi";
}
function ideaProgress(p,i){
 const log=p.activities.filter(a=>a.idea===i.id).toSorted((a,b)=>a.date.localeCompare(b.date)).at(-1);
 const results=sorted(p,i.id).filter(u=>!i.startDate||inRange(u.date,i.startDate,i.endDate));
 const result=results.at(-1);
 return {completion:log?.completion,result,reached:!!result&&meetsIndicator(value(result),i.target,i.direction)};
}
function checkProgress(p){
 const outcome=latest(p);
 const items=ideas(p).map(i=>({idea:i,...ideaProgress(p,i)}));
 const reached=!!outcome&&meetsIndicator(outcome.value,cycleGoal(p),cycleDirection(p));
 const ready=reached&&items.length>0&&items.every(i=>i.completion==="complete"&&i.reached);
 return {outcome,items,reached,ready};
}
function testedIdeas(p){
 return ideas(p).filter(i=>latest(p,i.id)||p.activities.some(a=>a.idea===i.id));
}
function pageCheck(p,current,archived=false){
 const points=sorted(p,"outcome").slice(-6).map(u=>({label:shortDate(u.date),value:u.value}));
 const goal=cycleGoal(p), unit=cycleUnit(p), direction=cycleDirection(p);
 const review=checkProgress(p);
 const editable=!archived&&p.status!=="Selesai"&&!!targetForProject(p);
 const next=!editable?"":review.ready?routeButton("Lanjut ke Act",cycleUrl(p,"act")):
   (review.outcome||p.activities.length||p.updates.length)?action("Lanjut ke Siklus "+(p.archives.length+2),"next-cycle",p.id):"";
 const rows=review.items.map(({idea:i,completion,result,reached})=>{
   const unit=i.measureUnit??"%";
   const decision=p.decisions[i.id];
   const assessment=decision?'<small>'+esc(decision.choice+" · "+decision.note)+'</small>':"";
   const edit=editable&&!review.ready?action(decision?"Edit tindak lanjut":"Catat tindak lanjut","decide",p.id+"|"+i.id,"secondary"):"";
   return ['<strong>'+esc(ideaName(p,i.id))+'</strong><small>'+esc(i.measure)+'</small>'+assessment,esc(completionLabel(completion)),
     numeric(formattedMeasure(i.baseline,unit)),numeric(indicatorLabel(i.target,i.direction,unit)),
     numeric(result?formattedMeasure(value(result),unit):"—"),esc(i.startDate?cyclePeriod(i):cyclePeriod(p)),
     pill(!result?"Belum diukur":reached?"Tercapai":"Belum tercapai",reached?"":"neutral")+edit];
 });
 return '<div class="metrics">'+metric("Baseline",formattedMeasure(p.baseline,unit),p.baselinePeriod?periodLabel(p.baselinePeriod):"")+
  metric("Capaian terakhir",formattedMeasure(current?.value,unit),current?shortDate(current.date,true):"Belum ada hasil")+
  metric("Target utama",indicatorLabel(goal,direction,unit),review.reached?"Tercapai":"Belum tercapai")+'</div>'+
  '<div class="split">'+card("Perkembangan KPI",barChart(points,goal,"Perkembangan KPI"),"","","stack")+card("Riwayat hasil",history(p))+'</div>'+
  card("Realisasi dan hasil tindakan",table(["Tindakan","Realisasi","Baseline","Target","Hasil","Periode","Status KPI"],rows,"Belum ada tindakan di Plan.",true),next)+
  (editable&&!review.ready?'<p class="meta pad">'+((review.outcome||p.activities.length||p.updates.length)?"Act terbuka setelah semua tindakan selesai dan KPI utama serta KPI tiap tindakan tercapai.":"Catat KPI utama untuk menilai apakah siklus perlu dilanjutkan.")+'</p>':"");
}
function pageAct(p,u,archived=false){
 const review=checkProgress(p);
 if(!p.standardization){
   if(archived)return card("Tindak lanjut",'<div class="pad">'+dlist([["Keputusan","Lanjut ke "+cycleLabel(p.number+1)],["Yang dipelajari",p.summary||"—"]])+'</div>');
   if(!review.ready)return card("Check belum tuntas",'<p class="pad">Tuntaskan tindakan dan target KPI di Check sebelum pembakuan.</p>',routeButton("Buka Check",cycleUrl(p,"study")));
   return card("Pembakuan",'<p class="pad">Semua tindakan selesai dan KPI tercapai. Catat standar dan jadwal pemantauannya.</p>',
    action("Bakukan dan Pantau","standardize-cycle",p.id));
 }
 const m=p.standardization;
 const unit=cycleUnit(p);
 const logs=(m.monitoring??[]).map(item=>[esc(shortDate(item.date,true)),numeric(formattedMeasure(item.value,unit)),
   pill(meetsIndicator(item.value,cycleGoal(p),cycleDirection(p))?"Tercapai":"Belum tercapai"),
   item.sourceId?sourceLink(item.sourceId):"—",esc(item.note||"—")]);
 return card("Bakukan dan Pantau",'<div class="pad">'+dlist([
   ["Pembakuan",m.standard],["PIC",m.owner],["Jadwal pemantauan",m.frequency],["Kapan perlu dicek lagi",m.trigger||"—"]
 ])+'</div>')+card("Log pemantauan",table(["Tanggal","Hasil KPI","Status","Bukti","Catatan"],logs,"Belum ada pemantauan.",true),
   !archived&&canEdit()?action("Catat pemantauan","monitor-cycle",p.id):"");
}
function render(){
 if(!access)return;
 main.dataset.access=access;
 const parts=location.hash.slice(1).split("/"), page=adminOnly?"superadmin":parts[0]==="workspace"?"target":parts[0]||"target";
 const p=project(parts[1]), item=problem(parts[1]), target=targetById(parts[1]), root=rootById(parts[1]), point=page==="poin"?assessmentById(parts[1]):null;
 const stage=stages.some(([id])=>id===parts[2])?parts[2]:p?.stage;
 const navs=adminOnly?[["superadmin","Superadmin"]]:[["target","Plan"],["prioritas","Prioritas"],["proyek","Siklus"],["unduh","Unduh"],["saya","Saya"]];
 const selected=["siklus","proyek"].includes(page)?"proyek":
   ["akar","poin","masalah"].includes(page)?"target":["sumber","organisasi","superadmin"].includes(page)&&!adminOnly?"saya":page;
 document.getElementById("nav").innerHTML=navs.map(([id,label])=>'<a href="#'+id+'" '+(selected===id?'aria-current="page"':'')+'><span class="nav-icon '+id+'" aria-hidden="true"></span>'+label+'</a>').join("");
 const projectTarget=p&&targetForProject(p);
 main.innerHTML=page==="superadmin"&&isSuperadmin?orgPage(true):
  page==="organisasi"&&activeOrganization?.pic?orgPage(false):
  ["organisasi","superadmin"].includes(page)?pageAccount(false):page==="target"?(target?pageTarget(target,parts[2],parts[3],parts[4]):pageTargets(Object.hasOwn(targetViews,parts[1])?parts[1]:"active")):
  page==="akar"?(root?pageTarget(targetById(root.targetId),"analisis",root.id):pageTargets()):
  page==="poin"&&point?.fishboneId?pageTarget(targetById(point.targetId),"analisis",point.id):
  page==="unduh"?pageDownloads():page==="saya"||page==="sumber"?pageAccount(page==="sumber"||parts[1]==="lampiran"):page==="masalah"?(item?pageIssue(item):pageIssues()):page==="prioritas"?pageRootPriority():
  page==="siklus"&&p?(projectTarget?pageTarget(projectTarget,"pdsa",stage,parts[3]):pageCycle(p,stage,parts[3])):
  page==="proyek"&&p?(projectTarget?pageTarget(projectTarget,"pdsa",p.stage):pageProject(p)):pageProjects();
 const title=main.querySelector(".head h1");
 const header=document.getElementById("crumbs");
 if(title){
   const group=title.parentElement;
   const section=group.parentElement;
   header.replaceChildren(title);
   document.title=title.textContent+" · runtut";
   if(!group.childElementCount)group.remove();
   if(!section.childElementCount)section.remove();
 }else header.replaceChildren();
 const organizationSite=main.querySelector("#runtut-org-settings");
 if(organizationSite)void loadOrganization(organizationSite);
 const superadminForm=main.querySelector("#runtut-superadmin");
 if(superadminForm)bindSuperadmin(superadminForm);
 const profile=main.querySelector("#account-profile");
 if(profile)void loadProfile(profile);
 const download=main.querySelector("#download-form");
 if(download)setupDownloads(download);
}
function field(label,key,attributes=""){return '<label>'+esc(label)+'<input name="'+key+'" '+attributes+'></label>';}
function inputSelect(label,key,choices,required=true){return '<label>'+esc(label)+'<select name="'+key+'"'+(required?" required":"")+'>'+choices.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join("")+'</select></label>';}
function area(label,key,initial="",required=false){return '<label>'+esc(label)+'<textarea name="'+key+'" '+(required?"required":"")+'>'+esc(initial)+'</textarea></label>';}
function showForm(title,fields,onSubmit,buttonLabel="Simpan",buttonTone=""){
 dialog.classList.remove("fish-point-dialog");
 dialog.innerHTML='<form><div class="form-head"><h2 id="dialog-title">'+esc(title)+'</h2><button class="icon-btn" type="button" aria-label="Tutup" data-dismiss>×</button></div><div class="form-body"><div class="form-fields">'+fields+'</div><div class="form-error" role="alert"></div><div class="form-success meta" role="status"></div></div><div class="form-footer"><button type="button" class="btn secondary" data-dismiss>Batal</button><button type="submit" class="btn '+esc(buttonTone)+'">'+esc(buttonLabel)+'</button></div></form>';
 dialog.querySelectorAll("[data-dismiss]").forEach(b=>b.onclick=()=>dialog.close());
 dialog.querySelector("form").onsubmit=async e=>{
   e.preventDefault();
   const requiredSources=[...dialog.querySelectorAll("[data-source-required]")];
   if(requiredSources.some(field=>!sourceById(field.value)?.url)){dialog.querySelector(".form-error").textContent="Pilih lampiran yang sudah punya link dari hasil pencarian.";return;}
   const fields=new FormData(e.target);

   await runChange(()=>onSubmit(fields),{form:true});
 };
 if(!dialog.open)dialog.showModal();
}
function addProject(fd,assessment){
 const t=targetById(assessment.targetId);
 if(!t||t.archived||project(t.project)||!readyForPlan(assessment))return "Buka Analisis di Plan untuk melanjutkan.";
 const p={id:"proyek-"+state.next,title:t.title,unit:t.unit,owner:fd.get("owner").trim(),stage:"plan",status:"Draf",period:fd.get("startDate").slice(0,7),startDate:fd.get("startDate"),endDate:fd.get("endDate"),direction:t.direction,measureUnit:t.measureUnit,baseline:t.actual,goal:t.target,bsc:t.target,source:sourceById(fd.get("sourceId"))?.title||"",sourceId:fd.get("sourceId"),kind:"Volume",updates:[],activities:[],decisions:{},archives:[],rootId:assessment.id,baselinePeriod:t.period};
 if(!p.owner||!p.source)return "Lengkapi PIC dan sumber.";
 if(!inRange(p.startDate,p.startDate,p.endDate))return "Pilih rentang periode siklus yang valid.";
 state.next++;
 state.projects.push(p);
 assessment.project=p.id;
 t.project=p.id;
 location.hash=cycleUrl(p,"plan");
 flash("Siklus PDCA dimulai");
}
function newUpdate(p){
 if(p.status==="Selesai"){flash("Siklus sudah ditutup");return;}
 const all=ideas(p);
 showForm("Catat hasil Check",
  inputSelect("Indikator","metric",[["outcome","Indikator utama · "+p.title],...all.map(i=>[i.id,ideaName(p,i.id)])])
  +field("Tanggal pengukuran","date",'type="date" required value="'+esc(latest(p)?.date??cycleStart(p))+'"')
  +'<div id="update-fields"></div>'
  +sourcePicker("sourceId","",true,"Sumber atau bukti pengukuran")
  +area("Catatan PIC","note"),fd=>{
    const key=fd.get("metric"),date=fd.get("date"),idea=all.find(i=>i.id===key);
    const unit=idea?(idea.measureUnit??"%"):cycleUnit(p);
    if(!inRange(date,idea?.startDate??cycleStart(p),idea?.endDate??cycleEnd(p)))return "Tanggal pengukuran harus berada di periode indikator.";
    const sourceId=fd.get("sourceId"),source=sourceById(sourceId)?.title;if(!source)return "Pilih sumber pengukuran.";
    const measured=Number(fd.get("value"));
    if(!Number.isFinite(measured))return "Isi hasil pengukuran yang valid.";
    const prior=p.updates.find(u=>u.metric===key&&u.date===date&&u.status!=="Digantikan");
    if(prior)prior.status="Digantikan";
    p.updates.push({date,updatedOn:today(),metric:key,value:measured,unit,source,sourceId,note:fd.get("note"),status:"Tercatat"});
    p.stage="study";p.status="Berjalan";location.hash=cycleUrl(p,"study");flash("Hasil Check tersimpan");
 });
 const select=dialog.querySelector('[name="metric"]'),date=dialog.querySelector('[name="date"]');
 function sync(){
   const i=all.find(idea=>idea.id===select.value),unit=i?(i.measureUnit??"%"):cycleUnit(p);
   date.min=i?.startDate??cycleStart(p);date.max=i?.endDate??cycleEnd(p);
   if(!inRange(date.value,date.min,date.max))date.value=date.min;
   const baseline=i?i.baseline:p.baseline,goal=i?i.target:cycleGoal(p),direction=i?i.direction:cycleDirection(p);
   dialog.querySelector("#update-fields").innerHTML='<p class="meta">'+esc("Baseline "+formattedMeasure(baseline,unit)+" · Target "+indicatorLabel(goal,direction,unit))+'</p>'+
     field(unit?"Hasil ("+unit+")":"Hasil","value",'type="number" step="any" required');
 }
 select.onchange=sync;sync();
}
function priorityDetail(item){
 const linkedIssue=state.problems.find(x=>x.priorityId===item.id);
 const writable=(!linkedIssue||!["Baru","Verifikasi"].includes(linkedIssue.status));
 const checks='<div class="hint" style="display:grid;gap:7px">'+criteria.map(([id,label])=>'<label style="display:flex;align-items:center"><input style="width:18px;min-height:18px" type="checkbox" name="score-'+id+'" '+(item.scores[id]?"checked ":"")+(writable?"":" disabled")+'> '+esc(label)+'</label>').join("")+'</div>';
 if(!writable){showForm(item.title,checks+'<p>'+esc(item.note)+'</p>'+(linkedIssue?'<a class="text-link" href="'+problemUrl(linkedIssue)+'" data-dismiss>Buka detail masalah</a>':""),()=>{},"Tutup");return;}
 showForm(item.title,checks+area("Bukti dan catatan","note",item.note)+inputSelect("Keputusan","choice",[item.choice,...["Prioritas","Cadangan","Ditinjau"].filter(x=>x!==item.choice)].map(x=>[x,x]))+(item.project?'<a class="text-link" href="#proyek/'+esc(item.project)+'" data-dismiss>Buka siklus terkait</a>':""),
 fd=>{
   item.scores=Object.fromEntries(criteria.map(([id])=>[id,fd.has("score-"+id)]));item.note=fd.get("note");item.choice=fd.get("choice");
   const linked=state.problems.find(x=>x.priorityId===item.id);if(linked)logProblem(linked,"Prioritas dinilai",item.choice+" · "+Object.values(item.scores).filter(Boolean).length+" poin");
   flash("Penilaian tersimpan");
 });
}
function recordDo(p,entry){
 if(p.status==="Selesai"){flash("Siklus sudah ditutup");return;}
 const options=ideas(p).map(i=>[i.id,ideaName(p,i.id)]);
 if(entry?.idea&&!options.some(([id])=>id===entry.idea))options.push([entry.idea,ideaName(p,entry.idea)]);
 if(!options.length){flash("Tambahkan rencana di Plan terlebih dahulu");return;}
 showForm(entry?"Edit log pelaksanaan":"Catat kegiatan Do",
   inputSelect("Rencana","idea",options)+field("Tanggal pelaksanaan","date",'type="date" required value="'+esc(entry?.date??cycleStart(p))+'"')
   +area("Kegiatan terlaksana","detail",entry?.detail??"",true)
   +inputSelect("Realisasi tindakan","completion",[
     ["partial","Terlaksana sebagian"],["complete","Selesai"],["pending","Belum terlaksana"]
   ].sort(([a],[b])=>Number(b===entry?.completion)-Number(a===entry?.completion)))
   +sourcePicker("sourceId",entry?.sourceId??"",!entry?.proof,"Bukti pelaksanaan")
   +(entry?.proof?field("Catatan bukti","proof",'value="'+esc(entry.proof)+'"'):"")
   +area("Kendala","note",entry?.note??""),fd=>{
     const values=Object.fromEntries(fd);
     if(!inRange(values.date,cycleStart(p),cycleEnd(p)))return "Gunakan tanggal di periode siklus.";
     values.detail=values.detail.trim();
     if(!values.detail)return "Isi kegiatan yang terlaksana.";
     if(!values.sourceId&&!values.proof?.trim())return "Isi catatan bukti atau pilih sumber pelaksanaan.";
     if(entry)Object.assign(entry,values);
     else{
       p.activities.push(values);
       if(p.stage==="plan")p.stage="do";
       p.status="Berjalan";
     }
     flash(entry?"Log pelaksanaan diperbarui":"Kegiatan tersimpan");
   });
 if(entry?.idea)dialog.querySelector('[name="idea"]').value=entry.idea;
}
function ideaForm(p,idea){
 if(p.status==="Selesai")return;
 const linked=assessmentEntries().filter(r=>(r.project===p.id&&rootPriority(r)==="Prioritas")||r.id===idea?.assessmentId);
 const initial=idea?linked.find(r=>r.id===idea.assessmentId):linked.length===1?linked[0]:null;
 const choices=[["","Isi manual"],...linked.map(r=>[r.id,codedName(r.code,r.title)])];
 const picker=linked.length?inputSelect("Ambil masalah dari Analisis","assessmentId",choices,false):"";
 const evidence=(idea?.evidence?'<p class="meta">'+esc(idea.evidence)+'</p>':"")+sourcePicker("sourceId",idea?.sourceId??initial?.sourceId??"",false,"Sumber / bukti");
 showForm(idea?"Edit rencana "+idea.code:"Tambah rencana",
   picker+area("Masalah","cause",idea?.cause??initial?.title??"",true)
   +field("Rencana","title",'required maxlength="110" value="'+esc(idea?.title)+'" placeholder="Contoh Buat rekap kunjungan harian"')
   +field("Tenggat","deadline",'type="date" required value="'+esc(idea?.deadline)+'"')
   +field("Ukuran keberhasilan","measure",'required maxlength="110" value="'+esc(idea?.measure)+'" placeholder="Contoh Hari kerja dengan rekap terisi"')
   +field("Baseline indikator","baseline",'type="number" step="any" required value="'+esc(idea?.baseline??"")+'"')
   +field("Target indikator","target",'type="number" step="any" required value="'+esc(idea?.target)+'"')
   +field("Satuan pengukuran","measureUnit",'maxlength="45" required value="'+esc(idea?.measureUnit??(idea?"%":""))+'" placeholder="Contoh menit, orang, %"')
   +directionField(idea?.direction)
   +rangeFields(idea?.startDate||cycleStart(p),idea?.endDate||cycleEnd(p),cycleStart(p))
   +field("PIC","pic",'required maxlength="80" value="'+esc(idea?.pic??p.owner)+'"')
   +'<details class="form-extras"><summary>Sumber / bukti</summary>'+evidence+'</details>',fd=>{
   const data=Object.fromEntries(fd);
   for(const key of ["cause","title","measure","pic"])data[key]=data[key].trim();
   if(!data.cause||!data.title||!data.measure||!data.pic)return "Lengkapi masalah, rencana, ukuran keberhasilan, dan PIC.";
   const selected=linked.find(r=>r.id===data.assessmentId);
   const assessmentId=selected?.id??(fd.has("assessmentId")?"":idea?.assessmentId??"");
   if(!data.measureUnit.trim()||!inRange(data.startDate,cycleStart(p),cycleEnd(p))||
      !inRange(data.endDate,data.startDate,cycleEnd(p)))return "Isi satuan dan rentang pengukuran di dalam periode siklus.";
   const saved={...idea,...data,measureUnit:data.measureUnit.trim(),baseline:Number(data.baseline),assessmentId,id:idea?.id??"ide-"+state.next++,target:Number(data.target),
     status:selected?"Terverifikasi":idea&&assessmentId===(idea.assessmentId??"")?idea.status:"Perlu verifikasi"};
   if(assessmentId!==(idea?.assessmentId??"")||data.cause!==idea?.cause)delete saved.causeCode;
   p.customIdeas=idea?ideas(p).map(item=>item.id===idea.id?saved:item):[...ideas(p),saved];
   numberProjectIdeas(p);
   flash(idea?"Perubahan rencana tersimpan":"Rencana tersimpan");
 });
 const select=dialog.querySelector('[name="assessmentId"]');
 if(!select)return;
 select.value=initial?.id??"";
 select.onchange=()=>{
   const chosen=linked.find(r=>r.id===select.value);
   if(!chosen)return;
   dialog.querySelector('[name="cause"]').value=chosen.title;
   selectSource(dialog.querySelector('[data-picker="sourceId"]'),chosen.sourceId??"");
 };
}
function recordDecision(p,id){
 if(p.status==="Selesai")return;
 const current=p.decisions[id];
 showForm("Tindak lanjut Check",'<p>'+esc(ideaName(p,id))+'</p>'+inputSelect("Keputusan","choice",[...new Set([current?.choice??"Adopsi","Adopsi","Adaptasi","Hentikan"])].map(x=>[x,x]))+area("Alasan dan tindak lanjut","note",current?.note??"",true),
 fd=>{p.decisions[id]={choice:fd.get("choice"),note:fd.get("note")};p.stage="study";flash("Keputusan tersimpan");});
}
function persistCycleChange(p,changes){
 const updated={...p,...changes};
 const next={...state,projects:state.projects.map(item=>item.id===p.id?updated:item)};
 state=next;
 return true;
}
function standardizeCycle(p){
 if(!p||!targetForProject(p)||!checkProgress(p).ready||p.standardization)return;
 const adopted=ideas(p);
 const context=adopted.length?'<div class="hint"><strong>Rencana yang diadopsi</strong><ul>'+
   adopted.map(i=>'<li>'+esc(ideaName(p,i.id))+'</li>').join("")+'</ul></div>':"";
 showForm("Bakukan dan Pantau",context+area("Pembakuan yang dilakukan","standard","",true)+
   field("PIC pemantauan","owner",'required maxlength="90" value="'+esc(p.owner)+'"')+
   field("Jadwal pemantauan","frequency",'required maxlength="90" value="Bulanan"')+
   area("Kapan perlu dicek lagi","trigger"),fd=>{
   const standardization=Object.fromEntries(["standard","owner","frequency","trigger"].map(key=>[key,fd.get(key).trim()]));
   if(!standardization.standard||!standardization.owner||!standardization.frequency)return "Isi pembakuan, PIC, dan jadwal pemantauan.";
   if(!persistCycleChange(p,{standardization,summary:standardization.standard,stage:"act",status:"Selesai",goal:cycleGoal(p),direction:cycleDirection(p),measureUnit:cycleUnit(p)}))return "Perubahan belum tersimpan. Coba lagi.";
   flash("Pembakuan dan pemantauan tersimpan");
 },"Bakukan dan Pantau");
}
function recordMonitoring(p){
 if(!p?.standardization||!canEdit())return;
 showForm("Catat pemantauan",field("Tanggal pemantauan","date",'type="date" required value="'+today()+'"')+
   field(cycleUnit(p)?"Hasil KPI ("+cycleUnit(p)+")":"Hasil KPI","value",'type="number" step="any" required')+
   sourcePicker("sourceId","",true,"Bukti pemantauan")+area("Catatan","note"),fd=>{
   const sourceId=fd.get("sourceId"),date=fd.get("date"),measured=Number(fd.get("value"));
   if(!sourceById(sourceId)?.url||!Number.isFinite(measured)||!date)return "Lengkapi tanggal, hasil, dan bukti.";
   const standardization={...p.standardization,monitoring:[...(p.standardization.monitoring??[]),
     {date,value:measured,sourceId,note:fd.get("note").trim()}]};
   persistCycleChange(p,{standardization});
   flash("Pemantauan tersimpan");
 });
}
function nextCycle(p){
 const t=p&&targetForProject(p);
 if(!t||p.standardization)return;
 const review=checkProgress(p), result=review.outcome;
 if(review.ready||(!result&&!p.activities.length&&!p.updates.length))return;
 const d=new Date(cycleEnd(p)+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+1);
 const min=d.toISOString().slice(0,10);
 const number=p.archives.length+1;
 showForm("Plan Siklus "+(number+1),rangeFields(min,cycleEnd({period:min.slice(0,7)}),min)+
   cycleGoalSummary(t)+area("Pembelajaran dari Check","summary","",true),fd=>{
   const startDate=fd.get("startDate"),endDate=fd.get("endDate"),summary=fd.get("summary").trim();
   if(!inRange(startDate,min,endDate))return "Pilih periode setelah siklus sebelumnya.";
   if(!summary)return "Isi pembelajaran untuk siklus berikutnya.";
   const carry=review.items.filter(item=>p.decisions[item.idea.id]?.choice!=="Hentikan"&&
     (item.completion!=="complete"||!item.reached||p.decisions[item.idea.id]?.choice==="Adaptasi")).map(({idea,result})=>({
     ...clone(idea),startDate,endDate,baseline:result?value(result):idea.baseline,deadline:"",
     actDecision:{number,choice:p.decisions[idea.id]?.choice??"Tindak lanjut Check",note:p.decisions[idea.id]?.note??""}
   }));
   const archive={
     number,period:p.period,startDate:p.startDate,endDate:p.endDate,direction:cycleDirection(p),measureUnit:cycleUnit(p),
     goal:cycleGoal(p),baseline:p.baseline,baselinePeriod:p.baselinePeriod??"2026-11",
     problem:t.problem,analysis:targetAnalysisSnapshot(t),
     result:result?.value??null,resultDate:result?.date,resultUpdatedOn:result?.updatedOn,summary,
     ideas:clone(ideas(p)),activities:clone(p.activities),updates:clone(p.updates),decisions:clone(p.decisions)
   };
   persistCycleChange(p,{archives:[...p.archives,archive],customIdeas:carry,startDate,endDate,
     period:startDate.slice(0,7),goal:t.target,baseline:result?.value??p.baseline,baselinePeriod:result?.date.slice(0,7)??p.baselinePeriod,
     updates:[],activities:[],decisions:{},summary:"",stage:"plan",status:"Draf"});
   location.hash=cycleUrl(p,"plan");
   flash("Plan Siklus "+(number+1)+" siap diisi");
 },"Buka Plan Siklus "+(number+1));
}
const commands={
 "monitor-cycle":id=>recordMonitoring(project(id)),
 "new-target":()=>targetForm(),
 "edit-target":id=>targetForm(targetById(id)),
 "target-attachment":id=>targetAttachment(targetById(id)),
 "edit-target-record":id=>targetForm(targetById(id),true),
 "archive-target":id=>changeTargetArchive(targetById(id),true),
 "restore-target":id=>changeTargetArchive(targetById(id),false),
 "delete-target":id=>deleteTarget(targetById(id)),
 "delete-project":id=>deleteProject(project(id)),
 "new-root":id=>rootForm(targetById(id)),
 "start-why":id=>{
   const point=assessmentById(id);
   if(point?.fishboneId)rootForm(targetById(point.targetId),null,point);
 },
 "edit-root":id=>{const r=rootById(id);rootForm(targetById(r.targetId),r);},
 "open-fish-points":id=>{const r=rootById(id);fishPointForm(r,r.points[0]);},
 "edit-fish-point":id=>{const point=assessmentById(id);fishPointForm(rootById(point.fishboneId),point);},
 "score-root":id=>{const p=assessmentById(id);if(p.fishboneId)fishPointForm(rootById(p.fishboneId),p);else scoreRoot(p);},
 "root-project":id=>projectFromRoot(assessmentById(id)),
 "start-pdsa":id=>startProject(targetById(id)),
 "new-source":()=>editSource(),
 "edit-source":id=>editSource(sourceById(id)),
 "new-problem":captureProblem,
 "assign-problem":id=>assignProblem(problem(id)),
 "note-problem":id=>noteProblem(problem(id)),
 "rate-problem":id=>rateProblem(problem(id)),
 "close-problem":id=>closeProblem(problem(id)),
 "priority":id=>{const x=state.priorities.find(item=>item.id===id);if(x)priorityDetail(x);},
 "new-update":id=>newUpdate(project(id)),
 "new-do":id=>recordDo(project(id)),
 "edit-do":id=>{
   const [projectId,index]=id.split("|");
   const p=project(projectId), entry=p?.activities[Number(index)];
   if(entry)recordDo(p,entry);
 },
 "new-idea":id=>ideaForm(project(id)),
 "edit-idea":id=>{const [p,i]=id.split("|");const cycle=project(p);const idea=cycle&&ideas(cycle).find(item=>item.id===i);if(idea)ideaForm(cycle,idea);},
 "decide":id=>{const [p,i]=id.split("|");recordDecision(project(p),i);},
 "standardize-cycle":id=>standardizeCycle(project(id)),
 "next-cycle":id=>nextCycle(project(id))
};
dialog.addEventListener("input",event=>{if(event.target.matches("[data-source-search]"))fillSourceOptions(event.target);});
dialog.addEventListener("focusin",event=>{if(event.target.matches("[data-source-search]"))fillSourceOptions(event.target);});
dialog.addEventListener("click",event=>{const choice=event.target.closest("[data-source-choice]"),clear=event.target.closest("[data-source-clear]");if(choice)selectSource(choice.closest(".source-picker"),choice.dataset.sourceChoice);if(clear)selectSource(clear.closest(".source-picker"),"");});
function applyFilters(){
 const list=document.getElementById("project-list");if(!list)return;
 const term=document.getElementById("search").value.toLowerCase().trim();
 const unit=document.getElementById("unit-filter").value,status=document.getElementById("status-filter").value;
 list.innerHTML=renderProjectRows(state.projects.filter(p=>(p.title+" "+p.owner).toLowerCase().includes(term)&&(!unit||p.unit===unit)&&(!status||p.status===status)));
}
main.addEventListener("click",event=>{
 const signOutButton=event.target.closest("button[data-sign-out]");
 if(signOutButton){void signOut(signOutButton);return;}
 const retry=event.target.closest("button[data-profile-retry]");
 if(retry){void loadProfile(retry.form);return;}
 const trigger=event.target.closest("button[data-cmd]");
 if(trigger){
   const command=trigger.dataset.cmd;
   if(canEdit()||["target-attachment","edit-fish-point","open-fish-points"].includes(command)){
     void runChange(()=>commands[command]?.(trigger.dataset.id));
   }
 }
 const stage=event.target.closest("button[data-stage]");if(stage){main.querySelectorAll("button[data-stage]").forEach(button=>button.setAttribute("aria-pressed",String(button===stage)));applyProblemFilters();}});
main.addEventListener("input",event=>{if(event.target.id==="search")applyFilters();if(event.target.id==="problem-search")applyProblemFilters();if(event.target.id==="source-filter"){const term=event.target.value.trim().toLowerCase();document.getElementById("source-register").innerHTML=sourceRows(state.sources.filter(x=>x.title.toLowerCase().includes(term)));}});
main.addEventListener("change",event=>{if(event.target.id==="target-period-filter"){targetPeriodFilters.set(event.target.dataset.view,event.target.value);render();document.getElementById("target-period-filter")?.focus();}if(["unit-filter","status-filter"].includes(event.target.id))applyFilters();if(["problem-unit","problem-category","problem-owner"].includes(event.target.id))applyProblemFilters();});
document.addEventListener("click",event=>{
 const clicked=event.target.closest("[data-help]");
 for(const button of document.querySelectorAll("[data-help][aria-expanded=true]"))if(button!==clicked)button.setAttribute("aria-expanded","false");
 if(clicked)clicked.setAttribute("aria-expanded",String(clicked.getAttribute("aria-expanded")!=="true"));
});
document.addEventListener("keydown",event=>{
 if(event.key==="Escape")for(const button of document.querySelectorAll("[data-help][aria-expanded=true]"))button.setAttribute("aria-expanded","false");
});
window.addEventListener("hashchange",()=>{if(!working)void renderWorkspaceRoute();window.scrollTo(0,0);});
void openWorkspace();
