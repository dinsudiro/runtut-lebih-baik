import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import PptxGenJS from "pptxgenjs";
import { buildCycleDeck } from "../dist/cycle-ppt.mjs";

const JSZip = createRequire(new URL(import.meta.resolve("pptxgenjs")))("jszip");
const base = {
  title: "Kunjungan poliklinik", cycle: "S01 · Siklus 1", period: "Januari 2027",
  unit: "Poliklinik", owner: "Koordinator poli", status: "Selesai", baseline: 40, goal: 50,
  baselinePeriod: "Desember 2026", problem: "Capaian kunjungan di bawah target",
  plan: [], activities: [], study: [], decisions: [], points: [], next: [], sources: [], nextTitle: "Tindak lanjut siklus",
};

async function slidesFor(data) {
  const zip = await JSZip.loadAsync(await buildCycleDeck(PptxGenJS, data).write({ outputType: "nodebuffer" }));
  const paths = Object.keys(zip.files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  const slides = await Promise.all(paths.map(name => zip.file(name).async("string")));
  return { zip, slides };
}

test("PowerPoint orders all phases and embeds editable chart data and paginated notes", async () => {
  const notes = "Catatan pengukuran. ".repeat(65) + "Penutup catatan yang tidak boleh hilang";
  const { zip, slides } = await slidesFor({
    ...base, actual: 52, actualDate: "28 Jan 2027", resultLabel: "Sasaran tercapai",
    points: [{ label: "08 Jan", value: 44 }, { label: "28 Jan", value: 52 }],
    plan: [{ title: "I01 · Uji pengingat", lines: [["PIC", "Tim poli"], ["Tenggat", "28 Januari"]] }],
    activities: [{ title: "I01 · Uji pengingat", lines: [["Kegiatan", "Pengingat dikirim"]] }],
    study: [{ title: "Capaian 52 kunjungan", lines: [["Catatan", notes]] }],
    decisions: [{ title: "I01 · Uji pengingat", lines: [["Keputusan", "Adopsi"]] }],
    nextTitle: "Bakukan dan Pantau",
    sources: [{ title: "Rekap kunjungan", lines: [["Link", "https://example.org/rekap"]] }],
  });
  const locate = value => slides.findIndex(slide => slide.includes(value));
  const order = ["Target dan konteks siklus","Rencana uji perbaikan","Apa yang sudah dijalankan?",
    "Perkembangan capaian","Catatan pengukuran","Keputusan dan langkah berikutnya","Bukti dan sumber data"].map(locate);
  assert.ok(order.every((index, i) => index >= 0 && (i === 0 || index > order[i - 1])));
  assert.ok(slides.some(slide => slide.includes("Penutup catatan yang tidak boleh hilang")));
  const chart = await zip.file("ppt/charts/chart1.xml").async("string");
  assert.match(chart, /Capaian/);
  assert.match(chart, /Sasaran/);
  assert.match(chart, /<c:v>52<\/c:v>/);
  assert.ok(Object.keys(zip.files).some(name => name.endsWith(".xlsx")));
});

test("A legacy summary never invents activity, study history, or an empty chart", async () => {
  const { zip, slides } = await slidesFor({ ...base, status: "Riwayat ringkas", actual: 46,
    resultLabel: "Sasaran belum tercapai", next: [["Yang dipelajari", "Uji perlu dilanjutkan"]] });
  assert.equal(slides.length, 6);
  assert.equal(zip.file("ppt/charts/chart1.xml"), null);
  assert.ok(slides.some(slide => slide.includes("Belum ada kegiatan yang dicatat di Do.")));
  assert.ok(slides.some(slide => slide.includes("Uji perlu dilanjutkan")));
});
