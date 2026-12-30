"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { apiRequest } from "@/lib/api";
import BaseLink from "@/app/[locale]/components/ui/BaseLink";

const palettes = [
  { name: "Midnight", ar: "منتصف الليل", hero: "#172554", accent: "#1e3a8a" },
  { name: "Emerald", ar: "الزمرد", hero: "#064e3b", accent: "#065f46" },
  { name: "Royal", ar: "الملكي", hero: "#4c1d95", accent: "#581c87" },
];

export function StorePremiumPresets({
  onApply,
}: {
  onApply: (colors: { hero: string; accent: string }) => void;
}) {
  const locale = useLocale();
  const arabic = locale.startsWith("ar");
  const [family, setFamily] = useState<"free" | "premium" | "business" | null>(null);
  useEffect(() => {
    let cancelled = false;
    void apiRequest<{ entitlements: { family: "free" | "premium" | "business" } }>("/api/entitlements")
      .then(({ entitlements }) => { if (!cancelled) setFamily(entitlements.family); })
      .catch(() => { if (!cancelled) setFamily("free"); });
    return () => { cancelled = true; };
  }, []);
  if (!family) return null;
  return (
    <section className="space-y-3 border border-line-accent p-4">
      <h2 className="font-bold text-ink">{arabic ? "قوالب ألوان البريميوم" : "Premium color presets"}</h2>
      {family === "free" ? (
        <BaseLink href="/plans" className="text-sm text-accent-fg underline">
          {arabic ? "عرض خطط الاشتراك" : "View subscription plans"}
        </BaseLink>
      ) : (
        <>
          <p className="text-xs text-subtle">{arabic ? "اختر قالباً لتطبيق ألوانه على أقسام المتجر ثم احفظ التغييرات." : "Choose a palette for your store sections, then save your changes."}</p>
          <div className="grid gap-2">
            {palettes.map((palette) => (
              <button key={palette.name} type="button" onClick={() => onApply(palette)}
                className="flex items-center gap-3 border border-line-accent p-2 text-start text-sm hover:bg-raised">
                <span className="size-8" style={{ backgroundColor: palette.hero }} />
                <span className="size-8" style={{ backgroundColor: palette.accent }} />
                {arabic ? palette.ar : palette.name}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
