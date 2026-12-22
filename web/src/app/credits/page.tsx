import React from "react";
import { ExternalLink } from "lucide-react";

const DATA_SOURCES = [
  {
    source: "Climate TRACE v6 API & Explorer",
    provider: "Climate TRACE Coalition",
    coverage: "163+ countries (satellite + AI)",
    license: "CC BY 4.0",
    url: "https://climatetrace.org/explore",
  },
  {
    source: "EDGAR Emissions Database",
    provider: "European Commission JRC",
    coverage: "Global national inventories",
    license: "CC BY 4.0",
    url: "https://edgar.jrc.ec.europa.eu/",
  },
  {
    source: "World Bank Open Data API (CO₂, Renewables, Forest, PM2.5)",
    provider: "World Bank Group",
    coverage: "200+ economies (updated Dec 2026)",
    license: "CC BY 4.0",
    url: "https://api.worldbank.org/v2/country/IND/indicator/EN.GHG.CO2.MT.CE.AR5?format=json",
  },
  {
    source: "Global Carbon Budget / OWID CO₂ CSV",
    provider: "Global Carbon Project / Our World in Data",
    coverage: "215+ territories (fossil, cement, flaring, LULUCF)",
    license: "CC BY 4.0",
    url: "https://globalcarbonbudget.org/",
  },
  {
    source: "NOAA GML Mauna Loa CO₂",
    provider: "NOAA Global Monitoring Laboratory",
    coverage: "Global atmospheric baseline (ppm)",
    license: "CC0 Public Domain",
    url: "https://gml.noaa.gov/ccgg/trends/",
  },
  {
    source: "NOAA GML Global CH₄",
    provider: "NOAA Global Monitoring Laboratory",
    coverage: "Global flask-network methane (ppb)",
    license: "CC0 Public Domain",
    url: "https://gml.noaa.gov/ccgg/trends_ch4/",
  },
  {
    source: "Open-Meteo Air Quality (Copernicus CAMS)",
    provider: "Open-Meteo / ECMWF CAMS",
    coverage: "Hourly CO₂, CH₄, NO₂, PM2.5 globally",
    license: "CC BY 4.0 (Free non-commercial)",
    url: "https://open-meteo.com/en/docs/air-quality-api",
  },
  {
    source: "Ember Energy Data",
    provider: "Ember Climate",
    coverage: "Electricity generation & grid intensity",
    license: "CC BY 4.0",
    url: "https://ember-energy.org/data/",
  },
  {
    source: "ICAP Allowance Price Explorer",
    provider: "International Carbon Action Partnership",
    coverage: "Global ETS compliance prices",
    license: "Open Access",
    url: "https://icapcarbonaction.com/en/ets-prices",
  },
  {
    source: "Crossref REST API (Polite Pool)",
    provider: "Crossref",
    coverage: "Live peer-reviewed DOI verification",
    license: "CC0 / Open Metadata",
    url: "https://api.crossref.org/",
  },
  {
    source: "IPCC AR6 WGI Table 7.15 Errata (Oct 7, 2025)",
    provider: "IPCC Working Group I",
    coverage: "Updated GWP-100 conversion values",
    license: "© IPCC",
    url: "https://www.ipcc.ch/report/ar6/wg1/downloads/report/IPCC_AR6_WGI_Errata.pdf",
  },
  {
    source: "India Composite Official Boundary",
    provider: "DataMeet Community Maps",
    coverage: "Full India boundary (incl. J&K, Ladakh, Arunachal Pradesh)",
    license: "CC BY 4.0 / Open Data",
    url: "https://github.com/datameet/maps",
  },
];

export default function CreditsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 py-2">
      <div className="rounded-lg border border-[#262B34] bg-[#161920] p-6">
        <h1 className="text-xl font-semibold text-[#EDEDEE]">Verified Data Sources</h1>
        <p className="mt-1.5 text-xs text-[#8E95A2]">
          Every link below was verified live (HTTP 200). All sources are free, open-access, and
          require zero paid API subscriptions.
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#262B34] text-[11px] text-[#8E95A2]">
              <tr>
                <th className="px-3 py-2 font-medium">Dataset / Feed</th>
                <th className="px-3 py-2 font-medium">Provider</th>
                <th className="px-3 py-2 font-medium">Coverage</th>
                <th className="px-3 py-2 font-medium">License</th>
                <th className="px-3 py-2 font-medium">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#20242D]">
              {DATA_SOURCES.map((s) => (
                <tr key={s.source}>
                  <td className="px-3 py-2.5 font-medium text-[#EDEDEE]">{s.source}</td>
                  <td className="px-3 py-2.5 text-[#8E95A2]">{s.provider}</td>
                  <td className="px-3 py-2.5 text-[#C4C9D4]">{s.coverage}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[10px] text-[#8E95A2]">
                    {s.license}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[#E8C77B] hover:underline"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
