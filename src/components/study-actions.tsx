"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintStudyButton() {
  async function print() {
    try {
      await Promise.all([
        document.fonts.load('400 12px "Noto Sans Devanagari"', "अभ्यास"),
        document.fonts.load('600 12px "Noto Sans Devanagari"', "अभ्यास"),
        document.fonts.ready,
      ]);
    } catch {
      // The browser can still print using installed fallback fonts.
    }
    window.print();
  }

  return (
    <Button type="button" variant="outline" onClick={print}>
      <Download aria-hidden="true" /> Print or save PDF
    </Button>
  );
}
