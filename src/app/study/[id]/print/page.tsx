import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PrintStudyButton } from "@/components/study-actions";
import { StudyPrint } from "@/components/study-print";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { canExportStudyPdf } from "@/lib/study-pdf";
import { examLabel, languageLabel } from "@/lib/constants";
import { demoStudy } from "@/lib/demo-study";
import { generatedStudySchema } from "@/lib/study-schema";
import { getStudyMaterial } from "@/lib/study-service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Study PDF", robots: { index: false, follow: false } };

export default async function StudyPdfPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) notFound();
  const studyPath = `/study/${encodeURIComponent(id)}`;
  const session = authConfigured ? await auth() : null;
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(studyPath + "/print")}`);

  if (!await canExportStudyPdf(session.user.id)) {
    return (
      <section className="mx-auto max-w-xl space-y-4 px-5 py-14">
        <h1 className="font-display text-3xl font-bold">PDF export is a Plus feature</h1>
        <p className="text-slate-600">An active ExamSarthi Plus purchase includes PDF exports. You can still read and practice from this study kit.</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild><Link href="/pricing">View Plus</Link></Button>
          <Button asChild variant="outline"><Link href={studyPath}>Back to notes</Link></Button>
        </div>
      </section>
    );
  }

  const material = id === "demo" ? demoStudy : await getStudyMaterial(id);
  if (!material) notFound();
  return (
    <section className="study-content study-print-preview mx-auto max-w-4xl px-5 py-8">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <PrintStudyButton />
        <Button asChild variant="outline"><Link href={studyPath}>Back to notes</Link></Button>
        <span className="text-sm text-slate-600">Choose Save as PDF in the print dialog.</span>
      </div>
      <StudyPrint
        content={generatedStudySchema.parse(material)}
        exam={examLabel(material.examCategory)}
        language={languageLabel(material.language)}
        contentLanguage={material.language === "HINDI" ? "hi" : material.language === "HINGLISH" ? "hi-Latn" : "en"}
      />
    </section>
  );
}
