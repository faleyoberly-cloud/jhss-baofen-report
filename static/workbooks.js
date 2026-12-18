/* Native XLSX and UTF-8 ZIP support for both editions. */
const WorkbookTools = (() => {
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function makeZip(files, type = "application/zip") {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const dataBytes = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const crc = crc32(dataBytes);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // Store
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5982, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      parts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5982, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);

      offset += lh.length + dataBytes.length;
    }

    const cdStart = offset;
    let cdLen = 0;
    central.forEach((c) => (cdLen += c.length));

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdLen, true);
    ev.setUint32(16, cdStart, true);
    ev.setUint16(20, 0, true);

    return new Blob([...parts, ...central, eocd], {
      type,
    });
  }

  function colLetter(n) {
    let s = "";
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function xmlEsc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Style indices:
  // 0: default | 1: title (dark teal white bold) | 2: header (blue white bold center)
  // 3: body center | 4: body left | 5: bold total center | 6: input yellow center
  // 7: green highlight red bold (final score) | 8: tier1 green | 9: tier2 blue | 10: tier3 amber | 11: tier4 rose
  // 12: percent center | 13: subhdr bold left | 14: bold total percent | 15: warn red
  const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>
  <fonts count="6">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="PingFang SC"/></font>
    <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="PingFang SC"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="PingFang SC"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E293B"/><name val="PingFang SC"/></font>
    <font><b/><sz val="11"/><color rgb="FFC00000"/><name val="PingFang SC"/></font>
    <font><b/><sz val="10"/><color rgb="FF1F4E5F"/><name val="PingFang SC"/></font>
  </fonts>
  <fills count="11">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F4E5F"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2E75B6"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFDE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD9EAD3"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF4CCCC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="16">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  // Only the program's explicit .f cells are formulas. All supplied text stays inline text.
  function excelText(value) {
    const s=String(value);
    return /^[\s\uFEFF]*[=+@\-\t\r\n]/u.test(s) ? "'"+s : s;
  }
  function buildWorksheetXml(sheet) {
    const colsXml = sheet.widths
      ? `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      : "";

    let rowsXml = "";
    sheet.rows.forEach((rowObj, idx) => {
      const rNum = rowObj.r || idx + 1;
      const ht = rowObj.ht ? ` ht="${rowObj.ht}" customHeight="1"` : "";
      let cellsXml = "";
      rowObj.cells.forEach((cell, ci) => {
        if (cell === null || cell === undefined) return;
        const cNum = cell.c || ci + 1;
        const ref = `${colLetter(cNum)}${rNum}`;
        const s = cell.s !== undefined ? ` s="${cell.s}"` : "";
        if (typeof cell === "object" && typeof cell.f==="string" && cell.f) {
          if (/[|\[\]\r\n]/.test(cell.f.replace(/"(?:[^"]|"")*"/g,""))) throw Error("导出公式不符合模板");
          cellsXml += `<c r="${ref}"${s}><f>${xmlEsc(cell.f)}</f></c>`;
        } else {
          const val = typeof cell === "object" ? cell.v : cell;
          if (val === null || val === undefined || val === "") {
            cellsXml += `<c r="${ref}"${s}/>`;
          } else if (typeof val === "number" && !isNaN(val)) {
            cellsXml += `<c r="${ref}"${s}><v>${val}</v></c>`;
          } else {
            cellsXml += `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEsc(excelText(val))}</t></is></c>`;
          }
        }
      });
      rowsXml += `<row r="${rNum}"${ht}>${cellsXml}</row>`;
    });

    const mergeXml =
      sheet.merges && sheet.merges.length
        ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`
        : "";
    const filterXml = sheet.autoFilter ? `<autoFilter ref="${sheet.autoFilter}"/>` : "";

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
  ${filterXml}
  ${mergeXml}
</worksheet>`;
  }

  function buildXlsxBlob(sheets) {
    const files = [
      {
        name: "[Content_Types].xml",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
</Types>`,
      },
      {
        name: "_rels/.rels",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
      },
      {
        name: "xl/workbook.xml",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}
  </sheets>
</workbook>`,
      },
      {
        name: "xl/_rels/workbook.xml.rels",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
      },
      { name: "xl/styles.xml", data: STYLES_XML },
    ];

    sheets.forEach((sheet, i) => {
      const n = i + 1;
      let xml = buildWorksheetXml(sheet);
      if (sheet.notes?.length) {
        const ns = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
        const notes = sheet.notes.map((text, col) => `<comment ref="${colLetter(col + 1)}1" authorId="0"><text><t>${xmlEsc(text)}</t></text></comment>`).join("");
        files.push({name: `xl/comments${n}.xml`, data: `<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><authors><author>家辉高中私塾教研</author></authors><commentList>${notes}</commentList></comments>`});
        const shapes = sheet.notes.map((_, col) => `<v:shape id="_x0000_s${1025 + col}" type="#_x0000_t202" style="position:absolute;width:190pt;height:55pt;visibility:hidden" fillcolor="#fffbe7"><v:textbox/><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Row>0</x:Row><x:Column>${col}</x:Column></x:ClientData></v:shape>`).join("");
        files.push({name: `xl/drawings/comments${n}.vml`, data: `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:o="urn:schemas-microsoft-com:office:office"><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/></v:shapetype>${shapes}</xml>`});
        files.push({name: `xl/worksheets/_rels/sheet${n}.xml.rels`, data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="notes" Type="${ns}/comments" Target="../comments${n}.xml"/><Relationship Id="drawing" Type="${ns}/vmlDrawing" Target="../drawings/comments${n}.vml"/></Relationships>`});
        files[0].data = files[0].data.replace("</Types>", `<Override PartName="/xl/comments${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/><Override PartName="/xl/drawings/comments${n}.vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/></Types>`);
        xml = xml.replace("</worksheet>", `<legacyDrawing xmlns:r="${ns}" r:id="drawing"/></worksheet>`);
      }
      files.push({name: `xl/worksheets/sheet${n}.xml`, data: xml});
    });
    return makeZip(files, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  async function inflateRawBytes(u8) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("当前浏览器不支持原生解压，请升级 Chrome/Safari/Edge 或改用桌面本地版");
    }
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(u8);
    writer.close();
    const res = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(res);
  }

  async function unzipEntries(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);
    const dec = new TextDecoder("utf-8");

    // Locate End of Central Directory (EOCD)
    let eocdPos = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) throw new Error("无效的 .xlsx 文件（非标准 ZIP 结构）");

    const cdCount = dv.getUint16(eocdPos + 10, true);
    let cdOff = dv.getUint32(eocdPos + 16, true);
    const out = {};

    for (let i = 0; i < cdCount; i++) {
      if (dv.getUint32(cdOff, true) !== 0x02014b50) break;
      const method = dv.getUint16(cdOff + 10, true);
      const compSize = dv.getUint32(cdOff + 20, true);
      const nameLen = dv.getUint16(cdOff + 28, true);
      const extraLen = dv.getUint16(cdOff + 30, true);
      const commentLen = dv.getUint16(cdOff + 32, true);
      const lhOff = dv.getUint32(cdOff + 42, true);
      const name = dec.decode(u8.subarray(cdOff + 46, cdOff + 46 + nameLen));
      cdOff += 46 + nameLen + extraLen + commentLen;

      if (name.endsWith("/")) continue;
      const lhNameLen = dv.getUint16(lhOff + 26, true);
      const lhExtraLen = dv.getUint16(lhOff + 28, true);
      const dataStart = lhOff + 30 + lhNameLen + lhExtraLen;
      const rawSlice = u8.subarray(dataStart, dataStart + compSize);

      if (method === 0) {
        out[name] = dec.decode(rawSlice);
      } else if (method === 8) {
        const inflated = await inflateRawBytes(rawSlice);
        out[name] = dec.decode(inflated);
      }
    }
    return out;
  }

  function colStrToIdx(ref) {
    const m = String(ref || "").match(/^([A-Z]+)/i);
    if (!m) return 0;
    let idx = 0;
    const s = m[1].toUpperCase();
    for (let i = 0; i < s.length; i++) idx = idx * 26 + (s.charCodeAt(i) - 64);
    return idx; // 1-based
  }

  async function parseXlsxFile(file) {
    const buf = await file.arrayBuffer();
    const entries = await unzipEntries(buf);
    const parser = new DOMParser();

    // Shared Strings
    const shared = [];
    if (entries["xl/sharedStrings.xml"]) {
      const sdoc = parser.parseFromString(entries["xl/sharedStrings.xml"], "application/xml");
      const sis = sdoc.getElementsByTagName("si");
      for (let i = 0; i < sis.length; i++) {
        const ts = sis[i].getElementsByTagName("t");
        let txt = "";
        for (let k = 0; k < ts.length; k++) txt += ts[k].textContent || "";
        shared.push(txt);
      }
    }

    // Workbook sheets & rels
    const wbDoc = parser.parseFromString(entries["xl/workbook.xml"] || "", "application/xml");
    const relDoc = parser.parseFromString(entries["xl/_rels/workbook.xml.rels"] || "", "application/xml");
    const relMap = {};
    const rels = relDoc.getElementsByTagName("Relationship");
    for (let i = 0; i < rels.length; i++) {
      relMap[rels[i].getAttribute("Id")] = rels[i].getAttribute("Target");
    }

    const sheets = {};
    const sheetNames = [];
    const sNodes = wbDoc.getElementsByTagName("sheet");
    for (let i = 0; i < sNodes.length; i++) {
      const sName = sNodes[i].getAttribute("name");
      const rId = sNodes[i].getAttribute("r:id") || sNodes[i].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
      let target = relMap[rId] || `worksheets/sheet${i + 1}.xml`;
      target = target.replace(/^\/+/, "");
      if (!target.startsWith("xl/")) target = "xl/" + target;
      const xml = entries[target];
      if (!xml) continue;
      sheetNames.push(sName);
      const doc = parser.parseFromString(xml, "application/xml");
      const grid = [];
      const rowNodes = doc.getElementsByTagName("row");
      for (let ri = 0; ri < rowNodes.length; ri++) {
        const rNum = parseInt(rowNodes[ri].getAttribute("r") || String(ri + 1), 10);
        while (grid.length < rNum) grid.push([]);
        const rowArr = grid[rNum - 1];
        const cNodes = rowNodes[ri].getElementsByTagName("c");
        for (let ci = 0; ci < cNodes.length; ci++) {
          const cn = cNodes[ci];
          const colIdx = colStrToIdx(cn.getAttribute("r")) || ci + 1;
          const t = cn.getAttribute("t");
          let val = null;
          if (t === "s") {
            const vEl = cn.getElementsByTagName("v")[0];
            val = vEl ? shared[parseInt(vEl.textContent, 10)] ?? "" : "";
          } else if (t === "inlineStr") {
            const ts = cn.getElementsByTagName("t");
            let txt = "";
            for (let k = 0; k < ts.length; k++) txt += ts[k].textContent || "";
            val = txt;
          } else if (t === "str" || t === "b") {
            const vEl = cn.getElementsByTagName("v")[0];
            val = vEl ? vEl.textContent : "";
          } else {
            const vEl = cn.getElementsByTagName("v")[0];
            if (vEl && vEl.textContent !== "") {
              const num = Number(vEl.textContent);
              val = isNaN(num) ? vEl.textContent : num;
            }
          }
          rowArr[colIdx - 1] = val;
        }
      }
      sheets[sName] = grid;
    }
    return { sheetNames, sheets };
  }

  return {makeZip, read: parseXlsxFile, buildXlsxBlob, colLetter};
})();

const PaperWorkbook = (() => {
  const headers = ["分区/大题","题号","满分","难度档(①②③④)","官方四级知识点标签","题干要点/题目详情","参考答案"];
  const notes = ["填写所属大题或分区，连续相同分区可以合并单元格。","按原卷填写，如 17(2)。更新试卷时按题号匹配已有成绩。","填写该小题满分，支持小数。","①稳拿分、②中档提分、③攻坚、④压轴，每题填一档。","使用学科知识点完整路径，以｜分隔各级。","粘贴题干要点或完整题意，可在录分时查看。","填写答案、解题提示或评分步骤。"];
  function sheet(name, grid, widths, notes = []) {
    return {name, widths, notes, rows:grid.map((r,i)=>({r:i+1,ht:i ? 48 : 38,cells:r.map((v,c)=>({c:c+1,v,s:i ? 4 : 1}))}))};
  }
  function template(subject, papers) {
    const qs = papers.find(p=>p.subject===subject && p.id.startsWith("summer_2026_")).questions;
    const demos = ["①","②","③"].map((c,i)=>qs.find(q=>q.difficulty===c)||qs[i%qs.length]);
    const s = sheet("逐题记录", [headers,...demos.map(q=>[q.section,q.qno,q.score,q.difficulty,q.tag,q.stem||"",q.answer||""])], [24,14,11,19,50,66,40],notes);
    s.autoFilter = "A1:G4";
    return WorkbookTools.buildXlsxBlob([s]);
  }
  const fields = {section:/分区|大题/, qno:/题号/, score:/分值|满分/, difficulty:/难度/, tag:/知识点|标签/, stem:/题干|题目详情|题意|题目内容|要点/, answer:/答案|解析/, module:/板块|模块/};
  function parse(workbook) {
    const clean = v=>String(v??"").trim();
    for (const name of [...workbook.sheetNames].sort((a,b)=>Number(b==="逐题记录")-Number(a==="逐题记录"))) {
      const grid = workbook.sheets[name];
      for (let i=0;i<Math.min(25,grid.length);i++) {
        const h = grid[i] || [];
        const cols = Object.fromEntries(Object.entries(fields).map(([k,re])=>[k,h.findIndex(v=>re.test(clean(v)))]));
        if (cols.qno<0 || cols.score<0 || cols.qno===cols.score) continue;
        const questions=[],seen=new Set();
        let section="";
        for (let j=i+1;j<grid.length;j++) {
          const row=grid[j]||[], value=k=>clean(row[cols[k]]);
          if (!row.some(v=>clean(v))) continue;
          if (["合计","总计","总分"].includes(value("section")) || ["合计","总计"].includes(value("qno"))) break;
          if (!value("qno") && !value("score")) {section=value("section")||section; continue}
          if (!value("qno")) throw new Error("第 "+(j+1)+" 行缺少题号");
          const score=Number(value("score"));
          if (!value("score") || !Number.isFinite(score) || score<0) throw new Error("第 "+(j+1)+" 行满分必须是非负数");
          const raw=value("difficulty"), levels="①②③④";
          const tier=[...levels].find(c=>raw.includes(c)) || [...levels].find((c,n)=>raw.includes(["稳拿","中档","攻坚","压轴"][n])) ||
            (raw.length===1 && "1234一二三四".includes(raw) ? levels["1234一二三四".indexOf(raw)%4] : "");
          if (raw && !tier) throw new Error("第 "+(j+1)+" 行难度档无法识别");
          section=value("section")||section||value("module")||"综合";
          const rowKey=JSON.stringify([section,value("qno")].map(x=>x.normalize("NFKC").replace(/\s+/g,"")));
          if (seen.has(rowKey)) throw new Error("同一分区出现重复题号，请核对后重新选择文件");
          seen.add(rowKey);
          const index=questions.length+1;
          questions.push({id:"q"+index,index,qno:value("qno"),section,module:value("module")||section,score_col:"第"+index+"题",score,difficulty:tier||"②",tag:value("tag")||"待标注知识点",stem:value("stem"),answer:value("answer")});
        }
        if (!questions.length) throw new Error("未解析到题目，请在表头下填写题号与满分");
        return {questions,sheet:name,has_stem:cols.stem>=0,has_answer:cols.answer>=0};
      }
    }
    throw new Error("未找到同时包含题号和满分（或分值）的表头");
  }
  return {template, parse, sheet};
})();
