import type { Metadata } from "next";
import { getSiteUrl } from "@/lib/site-url";
import { Landing } from "@/components/landing";
export const metadata: Metadata = {
  alternates: { canonical: getSiteUrl() },
  openGraph: {
    type: "website",
    siteName: "ExamSarthi",
    title: "ExamSarthi | Exam notes from YouTube lectures",
    description: "Revise for SSC, Railway, Banking and BPSC with study notes and MCQs in Hindi, English or Hinglish.",
    url: getSiteUrl(),
  },
};
export default function HomePage() { return <Landing />; }
