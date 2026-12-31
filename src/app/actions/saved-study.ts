"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { deleteSavedStudy } from "@/lib/study-service";

export async function removeSavedStudy(historyId: string) {
  const session = authConfigured ? await auth() : null;
  if (!session?.user?.id) {
    return { ok: false, message: "Sign in again to delete a study kit." };
  }
  if (typeof historyId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(historyId)) {
    return { ok: false, message: "This saved study kit could not be found." };
  }

  if (!await deleteSavedStudy(session.user.id, historyId)) {
    return { ok: false, message: "This saved study kit could not be found." };
  }

  revalidatePath("/saved");
  revalidatePath("/dashboard");
  return { ok: true, message: "Study kit deleted from your saved notes." };
}
