import { jsPDF } from "jspdf";

/** e.g. "TechFlow Inc." → "TechFlowIncCoverLetter.pdf" */
export function coverLetterPdfFilename(company: string): string {
  const safe = company.replace(/[^a-zA-Z0-9]/g, "") || "Company";
  return `${safe}CoverLetter.pdf`;
}

export function downloadCoverLetterPdf(
  content: string,
  company: string
): void {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 72;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 16;

  doc.setFont("times", "normal");
  doc.setFontSize(12);

  const lines = doc.splitTextToSize(content, maxWidth);
  let y = margin;

  for (const line of lines) {
    if (y > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    doc.text(line, margin, y);
    y += lineHeight;
  }

  doc.save(coverLetterPdfFilename(company));
}
