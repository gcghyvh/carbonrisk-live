"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_LINKS = [
  { href: "/dashboard", label: "Atlas" },
  { href: "/story", label: "Stories" },
  { href: "/verify", label: "Verify" },
  { href: "/lab", label: "Lab" },
  { href: "/pulse", label: "Pulse" },
];

export function TopControlBar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[#262B34] bg-[#0F1115]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 py-2.5">
        <Link href="/dashboard" className="font-mono text-sm font-semibold tracking-tight text-[#EDEDEE]">
          cavea<span className="text-[#8E95A2]">.in</span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-5">
          {NAV_LINKS.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`text-xs transition-colors ${
                  active ? "font-medium text-[#EDEDEE]" : "text-[#8E95A2] hover:text-[#EDEDEE]"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
