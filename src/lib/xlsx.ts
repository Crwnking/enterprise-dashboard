/**
 * Writes a plain Excel file (.xlsx) on the device: a few sheets of text, numbers, money and days. An .xlsx is a zip of
 * small XML files; these are stored without squeezing them, which every spreadsheet program reads.
 */
export type Cell = string | number | null | { pence: number } | { day: string } | { bold: string };
export interface Sheet { name: string; /** in characters */ widths: number[]; rows: Cell[][] }

// characters XML can't hold at all, even escaped, would make Excel refuse the whole file
// eslint-disable-next-line no-control-regex
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const column = (n: number): string => (n < 26 ? "" : column(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
/** Excel counts days from 30 December 1899. */
const serial = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);

function cell(c: Cell, at: string): string {
  if (c === null || c === "") return "";
  if (typeof c === "number") return `<c r="${at}"><v>${c}</v></c>`;
  if (typeof c === "object" && "pence" in c) return `<c r="${at}" s="2"><v>${(c.pence / 100).toFixed(2)}</v></c>`;
  if (typeof c === "object" && "day" in c) return `<c r="${at}" s="3"><v>${serial(c.day)}</v></c>`;
  // as text, never a formula, whatever a product's name begins with
  const [text, style] = typeof c === "string" ? [c, ""] : [c.bold, ' s="1"'];
  return `<c r="${at}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(text.slice(0, 32_000))}</t></is></c>`;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PKG = "http://schemas.openxmlformats.org/package/2006";
const sheetXml = (s: Sheet) => `${HEAD}<worksheet xmlns="${MAIN}"><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${
  s.rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => cell(c, column(x) + (y + 1))).join("")}</row>`).join("")}</sheetData></worksheet>`;
const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;£&quot;#,##0.00;[Red]-&quot;£&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="ddd d mmm yyyy"/></numFmts>`
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">'
  + [[0, 0], [0, 1], [164, 0], [165, 0]].map(([f, b]) => `<xf numFmtId="${f}" fontId="${b}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`).join("") + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/** Sheet names: up to 31 characters, none of []:*?/\ and no two alike. */
function names(sheets: Sheet[]): string[] {
  const used = new Set<string>();
  return sheets.map((s) => {
    const base = s.name.replace(/[[\]:*?/\\']/g, " ").trim().slice(0, 28) || "Sheet";
    let n = base; for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base} ${i}`;
    used.add(n.toLowerCase()); return n;
  });
}

export function workbook(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const called = names(sheets), n = sheets.map((_, i) => i + 1);
  return zip([
    ["[Content_Types].xml", `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${n.map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${n.map((i) => `<sheet name="${xml(called[i - 1]!)}" sheetId="${i}" r:id="rId${i}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${HEAD}<Relationships xmlns="${PKG}/relationships">${n.map((i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join("")}<Relationship Id="rId${n.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", STYLES],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]);
}

const TABLE = Uint32Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(b: Uint8Array): number { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder(), parts: Uint8Array[] = [], index: Uint8Array[] = [];
  let at = 0;
  const record = (size: number, put: (v: DataView) => void) => { const b = new Uint8Array(size); put(new DataView(b.buffer)); return b; };
  for (const [name, body] of files) {
    const n = text.encode(name), data = text.encode(body), crc = crc32(data), start = at;
    // the same facts in both records; 0x0800 = names are UTF-8, 0x5a21 = 1 January 2025 (a zip needs some date)
    const facts = (v: DataView, o: number) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 8, 0x5a21, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, n.length, true); };
    parts.push(record(30, (v) => { v.setUint32(0, 0x04034b50, true); facts(v, 4); }), n, data);
    index.push(record(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); facts(v, 6); v.setUint32(42, start, true); }), n);
    at += 30 + n.length + data.length;
  }
  const size = index.reduce((s, b) => s + b.length, 0);
  const all = [...parts, ...index, record(22, (v) => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); })];
  const out = new Uint8Array(at + size + 22);
  let o = 0; for (const b of all) { out.set(b, o); o += b.length; }
  return out;
}
