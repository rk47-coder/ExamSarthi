import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function NotFound() { return <section className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-5 py-16 text-center"><BookOpen className="mb-5 size-10 text-indigo-600" /><p className="mb-3 text-sm font-semibold text-slate-400">PAGE NOT FOUND</p><h1 className="font-display text-2xl font-bold">This page isn’t in your study kit.</h1><p className="my-4 leading-relaxed text-slate-500">The link may be incorrect, or these notes aren’t saved to your account.</p><Button asChild className="mt-3"><Link href="/">Back to home</Link></Button></section>; }
