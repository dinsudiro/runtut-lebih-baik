const palette = {
  ink: "241D39", muted: "625A72", purple: "563899", lavender: "EDE4FA",
  paper: "F8F5FC", white: "FFFFFF", border: "E0D7EE", green: "216648",
  mint: "E4F3EC", blue: "E5EFFA", peach: "FAEBDD",
};
const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const display = value => Number.isFinite(value) ? number.format(value) : "—";

export function buildCycleDeck(PptxGenJS, data) {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Runtut Lebih Baik";
  pptx.title = data.cycle + " · " + data.title;
  pptx.subject = "Ringkasan proyek PDSA";
  pptx.theme = { headFontFace: "Aptos Display", bodyFontFace: "Aptos", lang: "id-ID" };
  let count = 0;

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
    } else if (stage === "Study") {
      [[12.29,.09],[12.41,.16],[12.53,.24]].forEach(([x,height]) => line(x, 1.27-height, 0, height));
    } else {
      line(12.27, 1.15, .29, 0, { endArrowType: "triangle" });
    }
  }
  function frame(stage, title, accent = palette.lavender) {
    const slide = pptx.addSlide();
    slide.background = { color: palette.paper };
    count++;
    box(slide, .65, .38, 1.75, .37, accent);
    text(slide, stage, .77, .43, 1.52, .24, { fontSize: 11, bold: true, color: palette.purple });
    const withIcon = ["Plan", "Do", "Study", "Act"].includes(stage);
    if (withIcon) stageIcon(slide, stage, accent);
    text(slide, title, .65, .93, withIcon ? 11.22 : 12.03, .73, { fontSize: 31, bold: true, fontFace: "Aptos Display" });
    slide.addShape(pptx.ShapeType.line, { x: .65, y: 6.94, w: 12.02, h: 0, line: { color: palette.border, width: 1 } });
    text(slide, "Runtut Lebih Baik  /  " + data.cycle + "  /  " + data.period, .65, 7.06, 11, .18,
      { fontSize: 9, color: palette.muted });
    text(slide, String(count).padStart(2, "0"), 12.11, 7.03, .55, .24, { fontSize: 10, color: palette.muted, align: "right" });
    return slide;
  }
  function metric(slide, x, label, amount, note, color) {
    box(slide, x, 1.9, 3.87, 1.2, color);
    text(slide, label, x + .2, 2.02, 3.45, .21, { fontSize: 12, bold: true, color: palette.muted });
    text(slide, display(amount), x + .2, 2.28, 3.45, .41, { fontSize: 31, bold: true, color: palette.purple });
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

  const cover = frame("Laporan PDSA", "");
  box(cover, .65, 1.02, 12.03, 5.53, palette.purple);
  cover.addShape(pptx.ShapeType.ellipse, { x: 10.45, y: 1.46, w: 1.68, h: 1.68,
    fill: { color: "7957B7" }, line: { color: "7957B7" } });
  text(cover, "PDSA", 10.52, 1.99, 1.53, .52, { bold: true, align: "center", fontSize: 23, color: palette.white });
  text(cover, data.cycle + "  /  " + data.period, 1.08, 1.61, 8.65, .25, { bold: true, color: "E9DAFF" });
  text(cover, data.title, 1.08, 2.12, 8.65, 1.59, { bold: true, fontSize: 40, color: palette.white, fontFace: "Aptos Display" });
  text(cover, [data.unit, data.owner && "PIC · " + data.owner].filter(Boolean).join("   /   "), 1.1, 4.17, 10.8, .38,
    { color: "E9DAFF", fontSize: 15 });
  text(cover, data.status, 1.1, 5.53, 10.7, .25, { bold: true, color: palette.white });

  const context = frame("Ringkasan", "Target dan konteks siklus");
  metric(context, .65, "Angka awal", data.baseline, data.baselinePeriod, palette.lavender);
  metric(context, 4.73, "Sasaran siklus", data.goal, data.period, palette.blue);
  metric(context, 8.8, "Capaian terakhir", data.actual, data.actualDate || "Belum ada hasil Study", palette.mint);
  if (data.problem && data.problem.length <= 420) {
    box(context, .65, 3.38, 12.03, 1.35, palette.white, palette.border);
    text(context, "Rumusan masalah", .88, 3.59, 11.55, .26, { bold: true, color: palette.purple });
    text(context, data.problem, .88, 3.95, 11.55, .57, { fontSize: 14 });
  } else blank(context, data.problem ? "Rumusan masalah ada di slide berikutnya."
    : "Rumusan masalah belum tersedia pada catatan siklus ini.", 3.38);
  text(context, "Plan   →   Do   →   Study   →   Act", .85, 5.42, 11.43, .38,
    { fontSize: 20, bold: true, color: palette.purple });
  if (data.problem?.length > 420) records("Ringkasan", "Rumusan masalah",
    [{ title: data.title, lines: [["Masalah", data.problem]] }], "");

  records("Plan", "Rencana uji perbaikan", data.plan, "Belum ada ide uji yang dicatat.");
  records("Do", "Apa yang sudah dijalankan?", data.activities, "Belum ada kegiatan yang dicatat di Do.", palette.peach);

  const study = frame("Study", "Perkembangan capaian", palette.mint);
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
  if (data.study.length) records("Study", "Catatan pengukuran", data.study, "", palette.mint);

  records("Act", "Keputusan dan langkah berikutnya",
    [{ title: data.nextTitle, lines: data.next }, ...data.decisions],
    "Keputusan Act belum dicatat.", palette.blue);
  if (data.sources.length) records("Lampiran", "Bukti dan sumber data", data.sources, "", palette.blue);

  return pptx;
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

export async function downloadCycleDeck(data) {
  const pptx = buildCycleDeck(await loadWriter(), data);
  const name = (data.title || "Siklus PDSA").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").trim().slice(0, 75) || "PDSA";
  await pptx.writeFile({ fileName: name + " - " + data.cycle + ".pptx", compression: true });
}
