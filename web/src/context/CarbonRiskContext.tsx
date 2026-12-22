"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { loadCarbonRiskBundle, type CarbonRiskBundle } from "@/lib/dataLoader";
import type {
  AnnotationFilter,
  ExplainPayload,
  FacilityRecord,
  GlobalCountryRecord,
  GWPBasis,
  MapMetricKey,
  PricingRegime,
  ResearchPaperRecord,
  SCCPreset,
} from "@/lib/types";

interface CarbonRiskContextValue {
  bundle: CarbonRiskBundle | null;
  loading: boolean;
  error: string | null;
  regime: PricingRegime;
  setRegime: (r: PricingRegime) => void;
  gwpBasis: GWPBasis;
  setGwpBasis: (b: GWPBasis) => void;
  annotationFilter: AnnotationFilter;
  setAnnotationFilter: (f: AnnotationFilter) => void;
  sccPreset: SCCPreset;
  setSccPreset: (p: SCCPreset) => void;
  selectedYear: number;
  setSelectedYear: (y: number) => void;
  mapMetric: MapMetricKey;
  setMapMetric: (m: MapMetricKey) => void;
  selectedCountry: GlobalCountryRecord | null;
  setSelectedCountry: (c: GlobalCountryRecord | null) => void;
  selectedCoords: [number, number] | null;
  setSelectedCoords: (coords: [number, number] | null) => void;
  selectedFacility: FacilityRecord | null;
  setSelectedFacility: (f: FacilityRecord | null) => void;
  selectedPaper: ResearchPaperRecord | null;
  setSelectedPaper: (p: ResearchPaperRecord | null) => void;
  explainPayload: ExplainPayload | null;
  openExplain: (payload: ExplainPayload) => void;
  closeExplain: () => void;
}

const CarbonRiskContext = createContext<CarbonRiskContextValue | null>(null);

export function CarbonRiskProvider({ children }: { children: React.ReactNode }) {
  const [bundle, setBundle] = useState<CarbonRiskBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [regime, setRegime] = useState<PricingRegime>("EU_ETS_DOMESTIC");
  const [gwpBasis, setGwpBasis] = useState<GWPBasis>("statutory_ghg_protocol_v2");
  const [annotationFilter, setAnnotationFilter] = useState<AnnotationFilter>("all");
  const [sccPreset, setSccPreset] = useState<SCCPreset>("central_2pct");
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [mapMetric, setMapMetric] = useState<MapMetricKey>("emissions");
  const [selectedCountry, setSelectedCountry] = useState<GlobalCountryRecord | null>(null);
  const [selectedCoords, setSelectedCoords] = useState<[number, number] | null>([22.0, 79.0]);
  const [selectedFacility, setSelectedFacility] = useState<FacilityRecord | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<ResearchPaperRecord | null>(null);
  const [explainPayload, setExplainPayload] = useState<ExplainPayload | null>(null);

  useEffect(() => {
    let active = true;
    loadCarbonRiskBundle()
      .then((data) => {
        if (!active) return;
        setBundle(data);
        const india =
          data.globalCountries.find((c) => c.iso3 === "IND") ?? data.globalCountries[0] ?? null;
        setSelectedCountry(india);
        setSelectedFacility(data.facilities[0] ?? null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<CarbonRiskContextValue>(
    () => ({
      bundle,
      loading,
      error,
      regime,
      setRegime,
      gwpBasis,
      setGwpBasis,
      annotationFilter,
      setAnnotationFilter,
      sccPreset,
      setSccPreset,
      selectedYear,
      setSelectedYear,
      mapMetric,
      setMapMetric,
      selectedCountry,
      setSelectedCountry,
      selectedCoords,
      setSelectedCoords,
      selectedFacility,
      setSelectedFacility,
      selectedPaper,
      setSelectedPaper,
      explainPayload,
      openExplain: (p) => setExplainPayload(p),
      closeExplain: () => setExplainPayload(null),
    }),
    [
      bundle,
      loading,
      error,
      regime,
      gwpBasis,
      annotationFilter,
      sccPreset,
      selectedYear,
      mapMetric,
      selectedCountry,
      selectedCoords,
      selectedFacility,
      selectedPaper,
      explainPayload,
    ]
  );

  return <CarbonRiskContext.Provider value={value}>{children}</CarbonRiskContext.Provider>;
}

export function useCarbonRisk(): CarbonRiskContextValue {
  const ctx = useContext(CarbonRiskContext);
  if (!ctx) {
    throw new Error("useCarbonRisk must be used inside <CarbonRiskProvider>.");
  }
  return ctx;
}
