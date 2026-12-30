"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import BaseButton from "../ui/BaseButton";
import BaseLink from "../ui/BaseLink";

const STORAGE_KEY = "sellpoint_platform_intro_v1";

const PlatformIntroGate = () => {
  const t = useTranslations("PlatformIntro");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") return;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- first-visit gate reads storage once
      setOpen(true);
    } catch {
      // ignore
    }
  }, []);

  const close = (persist: boolean) => {
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, "1");
      } catch {
        // ignore
      }
    }
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas/90 p-4 backdrop-blur-sm motion-reduce:backdrop-blur-none"
      role="dialog"
      aria-modal
      aria-labelledby="platform-intro-title"
    >
      <div className="max-w-lg border border-line-accent bg-surface p-6 shadow-2xl sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-fg">{t("badge")}</p>
        <h2 id="platform-intro-title" className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
          {t("title")}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-subtle">{t("description")}</p>
        <ul className="mt-4 flex flex-col gap-2 text-sm text-ink-secondary">
          <li>{t("pillarAds")}</li>
          <li>{t("pillarStores")}</li>
          <li>{t("pillarRequests")}</li>
          <li>{t("pillarFreelance")}</li>
        </ul>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <BaseButton
            type="button"
            variant="default"
            className="border border-line bg-transparent text-ink"
            onClick={() => close(true)}
          >
            {t("skip")}
          </BaseButton>
          <BaseLink href="/search" className="inline-flex">
            <BaseButton type="button" onClick={() => close(true)}>
              {t("continue")}
            </BaseButton>
          </BaseLink>
        </div>
      </div>
    </div>
  );
};

export default PlatformIntroGate;