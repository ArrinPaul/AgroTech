import jsPDF from "jspdf";
import { BRAND } from "../config/brand";

export interface PrintableLabel {
  title: string;
  code: string;
  subtitle?: string;
}

/**
 * Render a deterministic barcode-like visual bar pattern from an arbitrary string
 * and export a printable PDF label sheet (70mm x 40mm per label).
 */
export function exportBarcodeLabels(labels: PrintableLabel[], filename = "labels.pdf") {
  if (labels.length === 0) return;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: [70, 40] });

  labels.forEach((label, idx) => {
    if (idx > 0) doc.addPage([70, 40], "landscape");

    doc.setDrawColor(210, 215, 212);
    doc.rect(2, 2, 66, 36);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(22, 27, 24);
    doc.text(label.title.slice(0, 32), 5, 8);

    if (label.subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(90, 100, 95);
      doc.text(label.subtitle.slice(0, 38), 5, 12.5);
    }

    // Deterministic bar strip derived from character codes
    const startX = 6;
    const barY = 15;
    const barH = 13;
    let x = startX;
    doc.setFillColor(22, 27, 24);
    for (let i = 0; i < label.code.length && x < 62; i++) {
      const ch = label.code.charCodeAt(i);
      const w1 = (ch % 2) === 0 ? 0.6 : 1.1;
      const g1 = ((ch >> 2) % 2) === 0 ? 0.5 : 0.9;
      const w2 = ((ch >> 4) % 2) === 0 ? 0.5 : 1.0;
      doc.rect(x, barY, w1, barH, "F");
      x += w1 + g1;
      if (x < 62) {
        doc.rect(x, barY, w2, barH, "F");
        x += w2 + 0.6;
      }
    }

    doc.setFont("courier", "bold");
    doc.setFontSize(8);
    doc.setTextColor(22, 27, 24);
    doc.text(label.code, 35, 32.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6);
    doc.setTextColor(120, 130, 125);
    doc.text(BRAND.name, 65, 36, { align: "right" });
  });

  doc.save(filename);
}
