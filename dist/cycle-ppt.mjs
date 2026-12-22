const palette = {
  ink: "241D39", muted: "625A72", purple: "563899", lavender: "EDE4FA",
  paper: "F8F5FC", white: "FFFFFF", border: "E0D7EE", green: "216648",
  mint: "E4F3EC", blue: "E5EFFA", peach: "FAEBDD",
};
const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const display = value => Number.isFinite(value) ? number.format(value) : "—";

export function buildCycleDeck(PptxGenJS, data, title, targetCount = 1) {
  const reports = Array.isArray(data) ? data : [data];
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Runtut Lebih Baik";
  pptx.title = title || reports[0].cycle + " · " + reports[0].title;
  pptx.subject = "Ringkasan proyek PDCA";
  pptx.theme = { headFontFace: "Aptos Display", bodyFontFace: "Aptos", lang: "id-ID" };
  const sequence = { count: 0 };
  if (reports.length > 1 && targetCount > 1) {
    const index = pptx.addSlide();
    index.background = { color: palette.purple };
    index.addText("RUNTUT LEBIH BAIK", { x: .9, y: .75, w: 11.4, h: .4, margin: 0, bold: true, fontSize: 15, color: "E9DAFF" });
    index.addText("Laporan semua target", { x: .9, y: 2.25, w: 11.4, h: 1.1, margin: 0, bold: true, fontSize: 42, color: palette.white });
    index.addText(targetCount + " target · " + reports.filter(report => report.hasCycle !== false).length + " siklus PDCA",
      { x: .93, y: 3.75, w: 11.4, h: .45, margin: 0, fontSize: 20, color: "E9DAFF" });
    sequence.count++;
  }
  for (const report of reports) renderReport(pptx, report, sequence);
  return pptx;
}

function renderReport(pptx, data, sequence) {
  function text(slide, content, x, y, w, h, options = {}) {
    slide.addText(String(content ?? ""), { x, y, w, h, margin: 0, fontFace: "Aptos", fontSize: 15,
      color: palette.ink, valign: "mid", breakLine: false, fit: "shrink", ...options });
  }
  function box(slide, x, y, w, h, fill, border = fill) {
    slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, radius: .15, rectRadius: .15,
      fill: { color: fill }, line: { color: border, width: .7 } });
  }
  function stageIcon(slide, stage, accent) {
    box(slide, 12.16, .89, .52, .52, accent);
    const stroke = { color: palette.purple, width: 1.5, beginArrowType: "none" };
    const line = (x, y, w, h, extra = {}) => {
      slide.addShape(pptx.ShapeType.line, { x, y, w, h, line: { ...stroke, ...extra } });
    };
    if (stage === "Plan") {
      for (const y of [1.03, 1.14, 1.25]) {
        line(12.28, y, .04, 0);
        line(12.37, y, .18, 0);
      }
    } else if (stage === "Do") {
      line(12.28, 1.15, .09, .09);
      slide.addShape(pptx.ShapeType.line, { x: 12.37, y: 1.08, w: .17, h: .16, flipV: true, line: stroke });
    } else if (stage === "Check") {
      [[12.29,.09],[12.41,.16],[12.53,.24]].forEach(([x,height]) => line(x, 1.27-height, 0, height));
    } else {
      line(12.27, 1.15, .29, 0, { endArrowType: "triangle" });
    }
  }
  function frame(stage, title, accent = palette.lavender) {
    const slide = pptx.addSlide();
    slide.background = { color: palette.paper };
    sequence.count++;
    box(slide, .65, .38, 1.75, .37, accent);
    text(slide, stage, .77, .43, 1.52, .24, { fontSize: 11, bold: true, color: palette.purple });
    const withIcon = ["Plan", "Do", "Check", "Act"].includes(stage);
    if (withIcon) stageIcon(slide, stage, accent);
    text(slide, title, .65, .93, withIcon ? 11.22 : 12.03, .73, { fontSize: 31, bold: true, fontFace: "Aptos Display" });
    slide.addShape(pptx.ShapeType.line, { x: .65, y: 6.94, w: 12.02, h: 0, line: { color: palette.border, width: 1 } });
    text(slide, "Runtut Lebih Baik  /  " + data.cycle + "  /  " + data.period, .65, 7.06, 11, .18,
      { fontSize: 9, color: palette.muted });
    text(slide, String(sequence.count).padStart(2, "0"), 12.11, 7.03, .55, .24, { fontSize: 10, color: palette.muted, align: "right" });
    return slide;
  }
  function metric(slide, x, label, amount, note, color) {
    box(slide, x, 1.9, 3.87, 1.2, color);
    text(slide, label, x + .2, 2.02, 3.45, .21, { fontSize: 12, bold: true, color: palette.muted });
    const amountLabel=Number.isFinite(amount)&&data.measureUnit
      ? display(amount)+(data.measureUnit==="%"?"%":" "+data.measureUnit) : display(amount);
    text(slide, amountLabel, x + .2, 2.28, 3.45, .41,
      { fontSize: amountLabel.length>11?22:31, bold: true, color: palette.purple });
    text(slide, note, x + .2, 2.76, 3.45, .2, { fontSize: 10, color: palette.muted });
  }
  function blank(slide, message, y = 2.1) {
    box(slide, .65, y, 12.03, .9, palette.white, palette.border);
    text(slide, message, .9, y + .19, 11.5, .52, { color: palette.muted });
  }
  function chunks(value, max) {
    const result = [];
    for (let rest = String(value ?? "").trim(); rest;) {
      let end = rest.length;
      if (end > max) {
        const space = rest.lastIndexOf(" ", max);
        end = space > max / 2 ? space : max;
      }
      result.push(rest.slice(0, end).trim());
      rest = rest.slice(end).trimStart();
    }
    return result;
  }
  function records(stage, title, records, empty, accent = palette.lavender) {
    if (!records.length) return blank(frame(stage, title, accent), empty);
    const cards = records.flatMap(record => {
      const lines = record.lines.flatMap(([label, value]) => chunks(value, 180)
        .map((part, i) => [i ? "" : label, part]));
      const parts = [];
      for (let offset = 0; offset < Math.max(1, lines.length); offset += 5) {
        parts.push({ title: record.title + (offset ? " · lanjutan" : ""), lines: lines.slice(offset, offset + 5) });
      }
      return parts;
    });
    for (let index = 0; index < cards.length; index += 2) {
      const slide = frame(stage, title + (index ? " · lanjutan" : ""), accent);
      const pair = cards.slice(index, index + 2);
      pair.forEach((card, column) => {
        const x = .65 + column * 6.12;
        const width = pair.length === 1 ? 12.03 : 5.9;
        box(slide, x, 1.93, width, 4.68, palette.white, palette.border);
        box(slide, x + .24, 2.2, .44, .44, accent);
        text(slide, String(index + column + 1).padStart(2, "0"), x + .25, 2.27, .42, .23,
          { align: "center", bold: true, fontSize: 10, color: palette.purple });
        text(slide, card.title, x + .83, 2.1, width - 1.11, .65, { fontSize: 19, bold: true });
        card.lines.forEach(([label, value], row) => {
          const y = 2.88 + row * .71;
          text(slide, label, x + .24, y, width - .52, .16, { bold: true, fontSize: 10, color: palette.purple });
          text(slide, value, x + .24, y + .2, width - .52, .44, { fontSize: 13 });
        });
      });
    }
  }
  function analysisLine(slide, x, y, w, h, { flipV = false, arrow = false, width = 2 } = {}) {
    slide.addShape(pptx.ShapeType.line, { x, y, w, h, flipV,
      line: { color: palette.purple, width, endArrowType: arrow ? "triangle" : "none" } });
  }
  function fishbone(root) {
    const slide = frame("Analisis", "Fishbone · Peta penyebab");
    text(slide, data.analysisNote, .65, 1.67, 12, .25, { fontSize: 10, color: palette.muted });
    analysisLine(slide, 1.48, 4.02, 8.25, 0, { arrow: true, width: 3 });
    analysisLine(slide, .83, 3.65, .65, .37, { width: 2.4 });
    analysisLine(slide, .83, 4.02, .65, .37, { flipV: true, width: 2.4 });
    box(slide, 9.84, 3.4, 2.83, 1.23, palette.lavender, palette.border);
    text(slide, "Efek / masalah", 10.02, 3.54, 2.44, .22, { bold: true, fontSize: 11, color: palette.purple });
    text(slide, chunks(data.problem || data.title, 125)[0], 10.02, 3.83, 2.44, .55, { bold: true, fontSize: 13 });
    root.branches.forEach((branch, index) => {
      const upper = index < 3;
      const x = .7 + (index % 3) * 2.92;
      const y = upper ? 2.02 : 5.17;
      const ribX = x + .88;
      analysisLine(slide, ribX, upper ? y + .86 : 4.02, 1.18, upper ? 1.14 : 1.15, { flipV: !upper });
      box(slide, x, y, 2.72, .85, palette.white, palette.border);
      text(slide, branch.name, x + .13, y + .1, 2.42, .23, { bold: true, fontSize: 13, color: palette.purple });
      const count = branch.points.length;
      const first = branch.points.find(point => point.priority === "Prioritas") ?? branch.points[0];
      const preview = first?.title.length > 58 ? first.title.slice(0,55) + "…" : first?.title;
      text(slide, count ? preview + (count > 1 ? "  (+" + (count - 1) + ")" : "") : "Belum ada poin",
        x + .13, y + .36, 2.42, .38, { fontSize: 10, color: palette.muted });
    });
    records("Analisis", "Fishbone · Rincian penyebab", [
      {title:"Rumusan Fishbone",lines:[["Ringkasan",root.title]]},
      ...root.branches.filter(branch=>branch.points.length).map(branch=>({title:branch.name,
        lines:branch.points.map(point=>[Number.isFinite(point.score)?point.score+" / 12 · "+point.priority:point.priority,
          point.title])})),
    ], "");
  }
  function fiveWhy(root) {
    const slide = frame("Analisis", "5 Why · Telusuri penyebab");
    text(slide, data.analysisNote, .65, 1.65, 12, .25, { fontSize: 10, color: palette.muted });
    analysisLine(slide, 1.02, 2.28, 0, Math.max(0,root.steps.length-1)*.69);
    root.steps.forEach((step, i) => {
      const y=2.02+i*.69;
      slide.addShape(pptx.ShapeType.ellipse,{x:.78,y,w:.48,h:.48,fill:{color:palette.lavender},line:{color:palette.border}});
      text(slide,i+1,.78,y+.075,.48,.3,{align:"center",bold:true,fontSize:14,color:palette.purple});
      text(slide,chunks(step,155)[0],1.5,y,10.95,.5,{fontSize:15});
    });
    if (!root.steps.length) blank(slide,"Belum ada jawaban Mengapa.");
    records("Analisis", "5 Why · Rumusan dan bukti", [{title:root.title,lines:[
      ["Penilaian",[Number.isFinite(root.score)?root.score+" / 12":"",root.priority].filter(Boolean).join(" · ")],
      ["Hasil pengecekan",root.note],
      ...root.steps.flatMap((step,i)=>step.length>155?[["Mengapa "+(i+1),step]]:[]),
    ]}], "");
  }

  const cover = frame(data.hasCycle===false?"Laporan target":"Laporan PDCA", "");
  box(cover, .65, 1.02, 12.03, 5.53, palette.purple);
  cover.addShape(pptx.ShapeType.ellipse, { x: 10.45, y: 1.46, w: 1.68, h: 1.68,
    fill: { color: "7957B7" }, line: { color: "7957B7" } });
  text(cover, data.hasCycle===false?"KPI":"PDCA", 10.52, 1.99, 1.53, .52, { bold: true, align: "center", fontSize: 23, color: palette.white });
  text(cover, data.cycle + "  /  " + data.period, 1.08, 1.61, 8.65, .25, { bold: true, color: "E9DAFF" });
  text(cover, data.title, 1.08, 2.12, 8.65, 1.59, { bold: true, fontSize: 40, color: palette.white, fontFace: "Aptos Display" });
  text(cover, [data.unit, data.owner && "PIC · " + data.owner].filter(Boolean).join("   /   "), 1.1, 4.17, 10.8, .38,
    { color: "E9DAFF", fontSize: 15 });
  text(cover, data.status, 1.1, 5.53, 10.7, .25, { bold: true, color: palette.white });

  const context = frame("Ringkasan",data.hasCycle===false?"Ringkasan target":"Target dan konteks siklus");
  metric(context, .65, "Angka awal", data.baseline, data.baselinePeriod, palette.lavender);
  metric(context, 4.73, data.hasCycle===false?"Target KPI":"Sasaran siklus", data.goal, data.period, palette.blue);
  metric(context, 8.8, "Capaian terakhir", data.actual, data.actualDate || "Belum ada hasil Check", palette.mint);
  if (data.problem && data.problem.length <= 420) {
    box(context, .65, 3.38, 12.03, 1.35, palette.white, palette.border);
    text(context, "Rumusan masalah", .88, 3.59, 11.55, .26, { bold: true, color: palette.purple });
    text(context, data.problem, .88, 3.95, 11.55, .57, { fontSize: 14 });
  } else blank(context, data.problem ? "Rumusan masalah ada di slide berikutnya."
    : "Rumusan masalah belum tersedia pada catatan siklus ini.", 3.38);
  if (data.hasCycle!==false) text(context, "Plan   →   Do   →   Check   →   Act", .85, 5.42, 11.43, .38,
    { fontSize: 20, bold: true, color: palette.purple });
  if (data.problem?.length > 420) records("Ringkasan", "Rumusan masalah",
    [{ title: data.title, lines: [["Masalah", data.problem]] }], "");

  if (data.analysis?.length) {
    for (const root of data.analysis) {
      if (root.branches) fishbone(root);
      else fiveWhy(root);
    }
  } else {
    blank(frame("Analisis", "Analisis akar masalah"), data.analysisNote || "Belum ada analisis yang dicatat.");
  }
  if (data.hasCycle===false) {
    if (data.sources.length) records("Lampiran", "Bukti dan sumber data", data.sources, "", palette.blue);
    return;
  }

  records("Plan", "Rencana uji perbaikan", data.plan, "Belum ada ide uji yang dicatat.");
  records("Do", "Apa yang sudah dijalankan?", data.activities, "Belum ada kegiatan yang dicatat di Do.", palette.peach);

  const study = frame("Check", "Perkembangan capaian", palette.mint);
  const points = data.points.slice(-6);
  metric(study, .65, "Angka awal", data.baseline, data.baselinePeriod, palette.lavender);
  metric(study, 4.73, "Sasaran", data.goal, data.period, palette.blue);
  metric(study, 8.8, "Capaian terakhir", data.actual, data.resultLabel, palette.mint);
  if (!points.length) blank(study, "Belum ada titik pengukuran KPI untuk grafik.", 3.49);
  else {
    const labels = points.map(point => point.label);
    const series = [{ name: "Capaian", labels, values: points.map(point => point.value) }];
    if (Number.isFinite(data.goal)) series.push({ name: "Sasaran", labels, values: points.map(() => data.goal) });
    study.addChart(pptx.ChartType.line, series, {
      x: .7, y: 3.45, w: 11.94, h: 2.95, showLegend: true, legendPos: "b",
      chartColors: [palette.purple, "417D72"], lineDataSymbol: "circle", lineDataSymbolSize: 5, lineSize: 2.6,
      showValue: false, valAxisMinVal: 0, showBorder: false,
      catAxisLabelFontSize: 10, valAxisLabelFontSize: 10,
      legendFontSize: 10, showCatName: false, showTitle: false,
    });
  }
  if (data.study.length) records("Check", "Catatan pengukuran", data.study, "", palette.mint);

  records(data.standardized===false?"Check":"Act", "Keputusan dan langkah berikutnya",
    [{ title: data.nextTitle, lines: data.next }, ...data.decisions],
    "Keputusan Act belum dicatat.", palette.blue);
  if (data.sources.length) records("Lampiran", "Bukti dan sumber data", data.sources, "", palette.blue);

}

let writer;
function loadWriter() {
  if (!writer) {
    writer = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("pptxgen.bundle.js", import.meta.url).href;
      script.onload = () => {
        if (typeof window.PptxGenJS === "function") resolve(window.PptxGenJS);
        else reject(new Error("Penulis PowerPoint tidak tersedia."));
      };
      script.onerror = () => reject(new Error("Penulis PowerPoint gagal dimuat."));
      document.head.append(script);
    }).catch(error => { writer = undefined; throw error; });
  }
  return writer;
}

export async function downloadCycleDeck(reports, title, targetCount) {
  const pptx = buildCycleDeck(await loadWriter(), reports, title, targetCount);
  const name = (title || "Laporan PDCA").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").trim().slice(0, 75) || "PDCA";
  const suffix = reports.length === 1 ? reports[0].cycle : "Laporan PDCA";
  await pptx.writeFile({ fileName: name + " - " + suffix + ".pptx", compression: true });
}
