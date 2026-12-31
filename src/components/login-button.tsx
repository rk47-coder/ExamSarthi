"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { signInWithGoogle } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

function SubmitButton({ fullWidth }: { fullWidth: boolean }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant="outline" size="lg" disabled={pending} className={fullWidth ? "w-full" : ""}>
    {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <span aria-hidden="true" className="font-sans text-lg font-bold text-blue-600">G</span>}
    {pending ? "Connecting to Google…" : "Continue with Google"}
  </Button>;
}

export function LoginButton({ callbackUrl = "/dashboard", fullWidth = true }: { callbackUrl?: string; fullWidth?: boolean }) {
  return <form action={signInWithGoogle}><input type="hidden" name="callbackUrl" value={callbackUrl} /><SubmitButton fullWidth={fullWidth} /></form>;
}
