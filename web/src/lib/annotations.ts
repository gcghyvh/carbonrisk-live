import type { AnnotationFilter, W3CAnnotation } from "./types";

export function filterAnnotations(
  items: W3CAnnotation[],
  filter: AnnotationFilter
): W3CAnnotation[] {
  if (filter === "minimal") return [];
  if (filter === "all") return items;
  return items.filter((a) => a.motivation === filter);
}

export function resolveAnnotationsByIds(
  all: W3CAnnotation[],
  ids: string[],
  filter: AnnotationFilter
): W3CAnnotation[] {
  const allowed = filterAnnotations(all, filter);
  const byId = new Map(allowed.map((a) => [a.id, a]));
  return ids.map((id) => byId.get(id)).filter((a): a is W3CAnnotation => Boolean(a));
}

export function motivationBadgeStyle(motivation: W3CAnnotation["motivation"]): {
  label: string;
  classes: string;
} {
  switch (motivation) {
    case "legal-compliance":
      return {
        label: "LEGAL",
        classes: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
      };
    case "scientific-errata":
      return {
        label: "ERRATA",
        classes: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      };
    case "provenance-audit":
      return {
        label: "AUDIT",
        classes: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      };
  }
}
