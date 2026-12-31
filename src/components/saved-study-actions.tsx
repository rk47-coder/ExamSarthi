"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, CircleAlert, Trash2, X } from "lucide-react";
import { removeSavedStudy } from "@/app/actions/saved-study";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const DeleteStudyContext = createContext<(id: string, trigger: HTMLButtonElement) => void>(() => {});

export function SavedStudyActions({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function confirmDelete() {
    if (!selected || pending) return;
    startTransition(async () => {
      try {
        const result = await removeSavedStudy(selected);
        setNotice(result);
      } catch {
        setNotice({ ok: false, message: "We couldn’t delete the study kit. Please try again." });
      } finally {
        setSelected(null);
      }
    });
  }

  return (
    <DeleteStudyContext.Provider value={(id, trigger) => {
      opener.current = trigger;
      setSelected(id);
    }}>
      {children}
      <Dialog open={selected !== null} onOpenChange={(open) => {
        if (!open && !pending) setSelected(null);
      }}>
        <DialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current?.isConnected) opener.current.focus();
            else document.getElementById("main-content")?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Delete study kit?</DialogTitle>
            <DialogDescription>This will permanently remove this study kit and its associated PDF from your saved notes. This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3">
            <DialogClose asChild>
              <Button type="button" variant="outline" ref={cancel} disabled={pending}>Cancel</Button>
            </DialogClose>
            <Button type="button" variant="destructive" disabled={pending} onClick={confirmDelete}>
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {notice && (
        <div className={cn("fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-xl border bg-white p-3 shadow-lg sm:left-auto sm:right-6 print:hidden", notice.ok ? "border-emerald-200 text-emerald-800" : "border-rose-200 text-rose-800")}>
          {notice.ok ? <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" /> : <CircleAlert aria-hidden="true" className="size-5 shrink-0" />}
          <p role={notice.ok ? "status" : "alert"} className="flex-1 text-sm font-medium">{notice.message}</p>
          <Button type="button" variant="ghost" size="icon" aria-label="Dismiss notification" onClick={() => setNotice(null)}><X aria-hidden="true" /></Button>
        </div>
      )}
    </DeleteStudyContext.Provider>
  );
}

export function DeleteStudyButton({ id, title, className }: { id: string; title: string; className?: string }) {
  const open = useContext(DeleteStudyContext);
  return <Button
    type="button"
    variant="ghost"
    size="icon"
    title="Delete study kit"
    aria-label={`Delete study kit: ${title}`}
    aria-haspopup="dialog"
    className={cn("text-slate-500 hover:bg-rose-50 hover:text-rose-700", className)}
    onClick={(event) => open(id, event.currentTarget)}
  ><Trash2 aria-hidden="true" /></Button>;
}
