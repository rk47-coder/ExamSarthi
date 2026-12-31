"use client";
import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-5 py-16 text-center"><CircleAlert className="mb-5 size-10 text-indigo-600" /><h1 className="font-display text-2xl font-bold">Let’s try that again.</h1><p className="my-4 leading-relaxed text-slate-500">Your study space couldn’t load. Please retry in a moment.</p><div className="flex gap-3"><Button onClick={reset}>Try again</Button><Button variant="outline" asChild><Link href="/">Back to home</Link></Button></div></section>;
}
