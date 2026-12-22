import type { Metadata } from "next";
import "./globals.css";
import { CarbonRiskProvider } from "@/context/CarbonRiskContext";
import { TopControlBar } from "@/components/TopControlBar";
import { ExplainDrawer } from "@/components/ExplainDrawer";

export const metadata: Metadata = {
  title: "cavea.in — Live Planetary Evidence Ledger & Claim Verifier",
  description:
    "Zero-cost planetary evidence atlas covering 163 countries, multi-source corroboration, deterministic claim verification, cross-domain correlation lab, and SHA-256 data releases.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0F1115] font-sans text-[#EDEDEE] antialiased">
        <CarbonRiskProvider>
          <TopControlBar />
          <main className="mx-auto max-w-[1360px] px-4 py-4">{children}</main>
          <ExplainDrawer />
          <footer className="mt-10 border-t border-[#262B34] py-4 text-center text-[11px] text-[#8E95A2]">
            cavea.in · Aligned inventories &amp; open snapshots · Climate TRACE · EDGAR · OWID/GCP ·
            NOAA GML ·{" "}
            <a href="/methodology" className="text-[#EDEDEE] underline decoration-[#4B5563] underline-offset-2 hover:text-[#E8C77B]">
              Methodology
            </a>{" "}
            ·{" "}
            <a href="/credits" className="text-[#EDEDEE] underline decoration-[#4B5563] underline-offset-2 hover:text-[#E8C77B]">
              Sources &amp; Licenses
            </a>
          </footer>
        </CarbonRiskProvider>
      </body>
    </html>
  );
}
