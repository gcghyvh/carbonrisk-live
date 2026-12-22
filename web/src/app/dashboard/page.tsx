"use client";

import React from "react";
import { useCarbonRisk } from "@/context/CarbonRiskContext";
import { KpiStrip } from "@/components/KpiStrip";
import { LiveTelemetryStrip } from "@/components/LiveTelemetryStrip";
import { GlobalChoroplethMap } from "@/components/GlobalChoroplethMap";
import { CountryInspector } from "@/components/CountryInspector";
import { GlobalCountryTable } from "@/components/GlobalCountryTable";
import { ClimateTraceAssetsTable } from "@/components/ClimateTraceAssetsTable";
import { ResearchLedger } from "@/components/ResearchLedger";

export default function DashboardPage() {
  const { loading, error, bundle } = useCarbonRisk();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center font-mono text-xs text-[#8E95A2]">
        Loading global carbon atlas…
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="rounded-lg border border-[#3B2A22] bg-[#1D1512] p-6 font-mono text-xs text-[#E8C77B]">
        Failed to load dataset: {error ?? "Unknown error"}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <KpiStrip />

      <LiveTelemetryStrip />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <GlobalChoroplethMap />
        </div>
        <div className="xl:col-span-4">
          <CountryInspector />
        </div>
      </div>

      <GlobalCountryTable />

      <ClimateTraceAssetsTable />

      <ResearchLedger />
    </div>
  );
}
