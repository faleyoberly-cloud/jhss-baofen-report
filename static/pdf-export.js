/* 纯前端无依赖真实 PDF 直下引擎（支持 A4 多页保分报告、家长手机端 H5 与个人诊断单） */
const PdfExport = (() => {
  const A4_PX_W = 794;
  const A4_PX_H = 1123;
  const A4_PT_W = 595.28;
  const A4_PT_H = 841.89;
  const enc = new TextEncoder();

  function base64ToUint8(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function canvasToJpegBytes(canvas, quality = 0.90) {
    const url = canvas.toDataURL("image/jpeg", quality);
    const idx = url.indexOf(",");
    if (idx < 0) throw new Error("JPEG 编码失败");
    return base64ToUint8(url.slice(idx + 1));
  }

  function buildPdfFromJpegs(pages) {
    if (!pages.length) throw new Error("没有可导出的 PDF 页面");
    const chunks = [];
    let offset = 0;
    const offsets = [0];

    const pushBytes = (u8) => { chunks.push(u8); offset += u8.length; };
    const pushStr = (s) => pushBytes(enc.encode(s));

    // PDF 1.4 binary header
    pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
    offsets.push(offset);
    pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    offsets.push(offset);
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kids} ] /Count ${pages.length} >>\nendobj\n`);

    pages.forEach((p, i) => {
      const pageObj = 3 + i * 3;
      const contentObj = pageObj + 1;
      const imgObj = pageObj + 2;
      const wPt = Number(p.pageW || A4_PT_W).toFixed(2);
      const hPt = Number(p.pageH || A4_PT_H).toFixed(2);
      const stream = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
      const streamBytes = enc.encode(stream);

      offsets.push(offset);
      pushStr(
        `${pageObj} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] ` +
        `/Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
      );

      offsets.push(offset);
      pushStr(`${contentObj} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
      pushBytes(streamBytes);
      pushStr("endstream\nendobj\n");

      offsets.push(offset);
      pushStr(
        `${imgObj} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${p.imgW} /Height ${p.imgH} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`
      );
      pushBytes(p.bytes);
      pushStr("\nendstream\nendobj\n");
    });

    const xrefStart = offset;
    pushStr(`xref\n0 ${offsets.length}\n`);
    pushStr("0000000000 65535 f \n");
    for (let i = 1; i < offsets.length; i++) {
      pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

    return new Blob(chunks, { type: "application/pdf" });
  }

  function triggerDownload(blob, filename) {
    const safe = String(filename || "家辉保分报告.pdf").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safe;
    a.rel = "noopener";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function isCanvasPainted(canvas) {
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const w = canvas.width, h = canvas.height;
      let nonWhite = 0;
      for (let gx = 1; gx <= 19; gx++) {
        for (let gy = 1; gy <= 27; gy++) {
          const px = ctx.getImageData(Math.floor(w * gx / 20), Math.floor(h * gy / 28), 1, 1).data;
          if (px[0] < 250 || px[1] < 250 || px[2] < 250) {
            if (++nonWhite >= 4) return true;
          }
        }
      }
      return nonWhite >= 2;
    } catch {
      return false;
    }
  }

  async function inlineImages(root) {
    const imgs = Array.from(root.querySelectorAll("img"));
    for (const img of imgs) {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("data:")) continue;
      try {
        const resolved=new URL(src,location.href);
        if(resolved.origin!==location.origin || !["https:","http:","blob:","file:"].includes(resolved.protocol))continue;
        const loader = new Image();
        loader.crossOrigin = "anonymous";
        await new Promise((resolve, reject) => {
          loader.onload = resolve;
          loader.onerror = reject;
          loader.src = new URL(src, location.href).href;
        });
        const c = document.createElement("canvas");
        c.width = loader.naturalWidth || 200;
        c.height = loader.naturalHeight || 80;
        c.getContext("2d").drawImage(loader, 0, 0);
        img.setAttribute("src", c.toDataURL("image/png"));
      } catch {
        // Leave original src if already embedded or unreachable
      }
    }
  }

  function renderSvgToCanvas(svgMarkup, width, height, scale = 2) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "sync";
      img.onload = async () => {
        try {
          if (img.decode) await img.decode().catch(() => {});
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          if (!isCanvasPainted(canvas)) {
            reject(new Error("当前浏览器暂不支持 SVG 画布直出"));
            return;
          }
          resolve(canvas);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("PDF 页面图像绘制失败"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgMarkup);
    });
  }

  async function downloadPlanHtmlAsPdf(docHtml, cssText, filename, onProgress) {
    const frame = document.createElement("iframe");
    frame.title = "生成 PDF 隐藏渲染区";
    frame.style.cssText = `position:fixed;left:-12000px;top:0;width:${A4_PX_W}px;height:${A4_PX_H}px;border:0;opacity:0;pointer-events:none;background:#fff;`;
    document.body.append(frame);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("渲染超时")), 20000);
        frame.onload = () => { clearTimeout(timer); resolve(); };
        frame.srcdoc = docHtml;
      });
      await frame.contentDocument.fonts?.ready;
      await new Promise((r) => setTimeout(r, 120));

      const fdoc = frame.contentDocument;
      const book = fdoc.querySelector(".jh-book");
      if (book) book.style.zoom = "1";
      const pageEls = Array.from(fdoc.querySelectorAll(".bp-page"));
      if (!pageEls.length) throw new Error("未检测到可导出的报告页");

      const safeCss = String(cssText || "").replace(/\]\]>/g, "]]]]><![CDATA[>");
      const serializer = new XMLSerializer();
      const scale = pageEls.length > 16 ? 1.5 : 2;
      const pdfPages = new Array(pageEls.length);
      let completed = 0;

      const buildPageSvg = async (orig) => {
        const clone = orig.cloneNode(true);
        clone.style.margin = "0";
        clone.style.boxShadow = "none";
        clone.style.width = `${A4_PX_W}px`;
        clone.style.height = `${A4_PX_H}px`;

        const origFlow = orig.querySelector(".bp-flow");
        const cloneFlow = clone.querySelector(".bp-flow");
        if (origFlow && cloneFlow) {
          const z = Number(origFlow.style.zoom || 1);
          cloneFlow.style.zoom = "1";
          if (Number.isFinite(z) && z > 0 && z < 0.999) {
            cloneFlow.style.transform = `scale(${z})`;
            cloneFlow.style.transformOrigin = "top left";
            cloneFlow.style.width = `${(100 / z).toFixed(3)}%`;
          }
        }

        await inlineImages(clone);
        const xhtml = serializer.serializeToString(clone);
        return (
          `<svg xmlns="http://www.w3.org/2000/svg" width="${A4_PX_W}" height="${A4_PX_H}">` +
          `<foreignObject width="100%" height="100%">` +
          `<div xmlns="http://www.w3.org/1999/xhtml" class="plan-output" style="margin:0;padding:0;background:#ffffff;width:${A4_PX_W}px;height:${A4_PX_H}px;overflow:hidden;">` +
          `<style><![CDATA[${safeCss}]]></style>` +
          `<main class="jh-book" style="width:${A4_PX_W}px;margin:0;zoom:1;">${xhtml}</main>` +
          `</div></foreignObject></svg>`
        );
      };

      // Parallel 4-way batch rasterization (4x faster PDF download!)
      const BATCH = 4;
      for (let start = 0; start < pageEls.length; start += BATCH) {
        const end = Math.min(pageEls.length, start + BATCH);
        await Promise.all(Array.from({ length: end - start }, async (_, offset) => {
          const idx = start + offset;
          const svg = await buildPageSvg(pageEls[idx]);
          const canvas = await renderSvgToCanvas(svg, A4_PX_W, A4_PX_H, scale);
          pdfPages[idx] = {
            bytes: canvasToJpegBytes(canvas, 0.90),
            imgW: canvas.width,
            imgH: canvas.height,
            pageW: A4_PT_W,
            pageH: A4_PT_H,
          };
          completed++;
          onProgress?.(completed, pageEls.length);
        }));
      }

      const blob = buildPdfFromJpegs(pdfPages);
      triggerDownload(blob, filename);
      return pdfPages.length;
    } finally {
      frame.remove();
    }
  }

  function collectDocumentCss() {
    const parts = [];
    for (const sheet of Array.from(document.styleSheets || [])) {
      try {
        for (const rule of Array.from(sheet.cssRules || [])) parts.push(rule.cssText);
      } catch {
        // Ignore inaccessible stylesheets
      }
    }
    return parts.join("\n");
  }

  async function downloadMobileShareAsPdf(wrapEl, filename) {
    if (!wrapEl) throw new Error("未找到报告内容");
    const clone = wrapEl.cloneNode(true);
    clone.querySelectorAll(".ps-bottom-bar, .ps-tabs").forEach((n) => n.remove());
    clone.style.width = "480px";
    clone.style.maxWidth = "480px";
    clone.style.minHeight = "0";
    clone.style.paddingBottom = "24px";
    clone.style.background = "#f4f2f7";

    // Measure exact rendered height at 480px width offscreen
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;left:-12000px;top:0;width:480px;visibility:hidden;pointer-events:none;";
    probe.append(clone);
    document.body.append(probe);
    try {
      await inlineImages(clone);
      const w = 480;
      const h = Math.max(640, Math.ceil(clone.scrollHeight + 16));
      const safeCss = collectDocumentCss().replace(/\]\]>/g, "]]]]><![CDATA[>");
      const xhtml = new XMLSerializer().serializeToString(clone);
      const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
        `<foreignObject width="100%" height="100%">` +
        `<div xmlns="http://www.w3.org/1999/xhtml" class="is-parent-share" style="margin:0;padding:0;background:#f4f2f7;width:${w}px;height:${h}px;">` +
        `<style><![CDATA[${safeCss}]]></style>` +
        `${xhtml}</div></foreignObject></svg>`;

      const canvas = await renderSvgToCanvas(svg, w, h, 2);
      const pageW = 420;
      const pageH = Number((pageW * h / w).toFixed(2));
      const blob = buildPdfFromJpegs([{
        bytes: canvasToJpegBytes(canvas, 0.90),
        imgW: canvas.width,
        imgH: canvas.height,
        pageW,
        pageH,
      }]);
      triggerDownload(blob, filename);
    } finally {
      probe.remove();
    }
  }

  async function downloadPngBlobAsPdf(pngBlob, filename) {
    const url = URL.createObjectURL(pngBlob);
    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const pageW = A4_PT_W;
      const pageH = Number((pageW * canvas.height / canvas.width).toFixed(2));
      const pdfBlob = buildPdfFromJpegs([{
        bytes: canvasToJpegBytes(canvas, 0.92),
        imgW: canvas.width,
        imgH: canvas.height,
        pageW,
        pageH,
      }]);
      triggerDownload(pdfBlob, filename);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return {
    downloadPlanHtmlAsPdf,
    downloadMobileShareAsPdf,
    downloadPngBlobAsPdf,
    buildPdfFromJpegs,
    triggerDownload,
  };
})();
