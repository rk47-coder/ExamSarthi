import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import StudyPage, { generateMetadata } from "@/app/study/[id]/page";
import StudyPdfPage from "@/app/study/[id]/print/page";
import DashboardPage from "@/app/dashboard/page";
import { demoStudy } from "@/lib/demo-study";

const { auth, getStudyMaterial, getUserHistory, canExportStudyPdf } = vi.hoisted(() => ({
  auth: vi.fn(),
  canExportStudyPdf: vi.fn(),
  getStudyMaterial: vi.fn(),
  getUserHistory: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ auth }));
vi.mock("@/lib/study-pdf", () => ({ canExportStudyPdf }));
vi.mock("@/lib/auth-config", () => ({ authConfigured: true }));
vi.mock("@/lib/study-service", () => ({ getStudyMaterial, getUserHistory }));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

const pageProps = { params: Promise.resolve({ id: "material-1" }) };

it("renders shared material and metadata without a session or history lookup", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://test");
  vi.stubEnv("SITE_URL", "https://exam.example");
  getStudyMaterial.mockResolvedValue({ ...demoStudy, videoTitle: "Exam Polity" });

  const html = renderToStaticMarkup(await StudyPage(pageProps));
  expect(html).toContain("Exam Polity");
  expect(html).toContain("Share on WhatsApp");
  expect(html).not.toContain("Preview PDF");
  expect(html).not.toContain("Answer Key and Explanations");
  expect(html).toContain("Quick revision");
  const seo = await generateMetadata(pageProps);
  expect(seo.title).toContain("Exam Polity");
  expect(seo.title).toContain("Hindi");
  expect(seo.alternates?.canonical).toBe("https://exam.example/study/material-1");
  expect(auth).not.toHaveBeenCalled();
  expect(getUserHistory).not.toHaveBeenCalled();
});

it("blocks PDF delivery for guests and users without an active purchase", async () => {
  await expect(StudyPdfPage(pageProps)).rejects.toThrow("NEXT_REDIRECT");
  expect(canExportStudyPdf).not.toHaveBeenCalled();
  auth.mockResolvedValue({ user: { id: "expired-user" } });
  canExportStudyPdf.mockResolvedValue(false);
  expect(renderToStaticMarkup(await StudyPdfPage(pageProps))).toContain("PDF export is a Plus feature");
  expect(getStudyMaterial).not.toHaveBeenCalled();

  vi.stubEnv("DATABASE_URL", "postgresql://test");
  getStudyMaterial.mockResolvedValue(demoStudy);
  expect(renderToStaticMarkup(await StudyPage(pageProps))).toContain("Quick revision");
});

it("renders the PDF workbook only after a server-side entitlement check", async () => {
  auth.mockResolvedValue({ user: { id: "plus-user" } });
  canExportStudyPdf.mockResolvedValue(true);
  getStudyMaterial.mockResolvedValue(demoStudy);
  const html = renderToStaticMarkup(await StudyPdfPage(pageProps));
  expect(html).toContain("Answer Key and Explanations");
  expect(canExportStudyPdf).toHaveBeenCalledWith("plus-user");
});

it("returns a not-found response for an unknown study ID", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://test");
  getStudyMaterial.mockResolvedValue(null);
  await expect(StudyPage(pageProps)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
});

it("redirects signed-out dashboard visitors before loading saved history", async () => {
  auth.mockResolvedValue(null);
  await expect(DashboardPage()).rejects.toThrow("NEXT_REDIRECT");
  expect(getUserHistory).not.toHaveBeenCalled();
});
