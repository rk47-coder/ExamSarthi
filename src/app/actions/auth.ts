"use server";

import { signIn, signOut } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { redirect } from "next/navigation";

function safeCallbackUrl(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/dashboard";

  // Resolve against an inert origin to reject protocol-relative URLs,
  // backslash-based host changes and malformed input.
  try {
    const origin = "https://examsarthi.invalid";
    const parsed = new URL(value, origin);
    return parsed.origin === origin
      ? `${parsed.pathname}${parsed.search}${parsed.hash}`
      : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

export async function signInWithGoogle(formData: FormData) {
  const redirectTo = safeCallbackUrl(formData.get("callbackUrl"));

  if (!authConfigured) {
    redirect(`/login?setup=required&callbackUrl=${encodeURIComponent(redirectTo)}`);
  }

  await signIn("google", { redirectTo });
}

export async function signOutUser() {
  if (!authConfigured) redirect("/");
  await signOut({ redirectTo: "/" });
}
