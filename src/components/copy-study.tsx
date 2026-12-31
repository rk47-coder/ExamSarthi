"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyStudy({ text, label = "Copy section" }: { text: string; label?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" onClick={copy}>
        {status === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {status === "copied" ? "Copied" : label}
      </Button>
      <span role="status" className={status === "error" ? "text-xs text-rose-700" : "sr-only"}>
        {status === "error" ? "Clipboard unavailable. Select the text to copy it." : status === "copied" ? "Copied to clipboard." : ""}
      </span>
    </span>
  );
}
