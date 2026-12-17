/**
 * Browser-side PDF generation — no library, no upload, nothing stored.
 *
 * The chosen template is rendered to static HTML inside a hidden same-origin
 * iframe that carries the template stylesheet and an A4 @page rule, then the
 * browser's own print engine is invoked. Saving as PDF from that dialog yields a
 * real text PDF (selectable, ATS-parseable) paginated by the browser with the
 * break-inside rules in resume.css, rather than a screenshot stitched into an
 * image.
 *
 * Trade-off, stated plainly: the student confirms "Save as PDF" in the browser's
 * print dialog instead of getting a silent file download. That is what keeps this
 * dependency-free, text-based and off Supabase Storage.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ResumeDocument from "../../components/resume/ResumeTemplates";
import resumeCss from "../../components/resume/resume.css?raw";
import { pdfFileName, type ResumeContent, type TemplateId } from "./schema";

/** Full HTML document for the print iframe. Exported so tests can inspect it. */
export function buildPrintHtml(content: ResumeContent, template: TemplateId, title: string): string {
  const body = renderToStaticMarkup(createElement(ResumeDocument, { content, template }));
  const safeTitle = title.replace(/[<>&"]/g, "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safeTitle}</title>
<style>
@page { size: A4; margin: 12mm 14mm; }
html, body { margin: 0; padding: 0; background: #fff; }
${resumeCss}
</style></head><body>${body}</body></html>`;
}

export function printResume(content: ResumeContent, template: TemplateId, title: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.tabIndex = -1;
    // Off-screen but laid out, so the print engine measures real A4 pages.
    iframe.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none;";
    const cleanup = () => window.setTimeout(() => iframe.remove(), 1500);
    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) {
        cleanup();
        reject(new Error("Could not open the print view."));
        return;
      }
      win.onafterprint = () => {
        cleanup();
        resolve();
      };
      // Give layout a frame so the stylesheet is applied before print measures it.
      window.setTimeout(() => {
        try {
          win.focus();
          win.print();
          // Some browsers never fire afterprint on cancel; do not hang the UI.
          window.setTimeout(() => {
            cleanup();
            resolve();
          }, 4000);
        } catch (err) {
          cleanup();
          reject(err instanceof Error ? err : new Error("Printing is not available."));
        }
      }, 120);
    };
    iframe.srcdoc = buildPrintHtml(content, template, pdfFileName(title, content.basics.fullName));
    document.body.appendChild(iframe);
  });
}
