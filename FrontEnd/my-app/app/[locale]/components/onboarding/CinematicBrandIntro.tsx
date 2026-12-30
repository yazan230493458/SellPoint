"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import SellPointLogo from "../brand/SellPointLogo";
import BaseButton from "../ui/BaseButton";
import { CINEMATIC_INTRO_STORAGE_KEY } from "@/lib/brand";
import { usePrefersReducedMotion } from "@/lib/motion";

const CinematicBrandIntro = () => {
  const t = useTranslations("BrandIntro");
  const reducedMotion = usePrefersReducedMotion();
  const overlayRef = useRef<HTMLDivElement>(null);
  const logoWrapRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [active, setActive] = useState(false);

  const finish = (persist: boolean) => {
    if (persist) {
      try {
        localStorage.setItem(CINEMATIC_INTRO_STORAGE_KEY, "1");
      } catch {
        // ignore
      }
    }
    setActive(false);
    document.documentElement.classList.remove("sp-intro-lock");
  };

  useLayoutEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(CINEMATIC_INTRO_STORAGE_KEY) === "1";
    } catch {
      seen = false;
    }
    setMounted(true);
    if (seen || reducedMotion) {
      if (!seen && reducedMotion) {
        try {
          localStorage.setItem(CINEMATIC_INTRO_STORAGE_KEY, "1");
        } catch {
          // ignore
        }
      }
      return;
    }
    setActive(true);
    document.documentElement.classList.add("sp-intro-lock");
  }, [reducedMotion]);

  useLayoutEffect(() => {
    if (!active || reducedMotion) return;
    const overlay = overlayRef.current;
    const logoWrap = logoWrapRef.current;
    const vignette = vignetteRef.current;
    if (!overlay || !logoWrap) return;

    const ctx = gsap.context(() => {
      gsap.set(overlay, { opacity: 1 });
      gsap.set(vignette, { opacity: 0 });
      gsap.set(logoWrap, {
        opacity: 0,
        scale: 1.12,
        filter: "blur(14px)",
        y: 12,
      });

      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => finish(true),
      });

      tl.to(vignette, { opacity: 1, duration: 0.8 }, 0)
        .to(
          logoWrap,
          {
            opacity: 1,
            scale: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 1.35,
          },
          0.15,
        )
        .to(logoWrap, { scale: 1.02, duration: 0.6, ease: "power1.inOut" }, 1.2)
        .to(logoWrap, { scale: 1, duration: 0.5, ease: "power2.out" }, 1.8)
        .to(
          overlay,
          {
            opacity: 0,
            duration: 0.65,
            ease: "power2.inOut",
            onStart: () => {
              document.documentElement.classList.remove("sp-intro-lock");
            },
          },
          2.35,
        );
    }, overlay);

    return () => ctx.revert();
  }, [active, reducedMotion]);

  if (!mounted || !active) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[250] flex flex-col items-center justify-center bg-zinc-950 motion-reduce:bg-canvas"
      role="dialog"
      aria-modal
      aria-label={t("ariaLabel")}
    >
      <div
        ref={vignetteRef}
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.14)_0%,transparent_55%)] opacity-0"
        aria-hidden
      />
      <div
        ref={logoWrapRef}
        className="relative z-10 flex w-[min(72vw,280px)] flex-col items-center justify-center will-change-transform"
      >
        <SellPointLogo
          className="h-auto w-full object-contain drop-shadow-[0_24px_48px_rgba(0,0,0,0.45)]"
          width={640}
          height={640}
          priority
          sizes="280px"
        />
      </div>
      <BaseButton
        type="button"
        variant="default"
        className="absolute bottom-8 end-8 border border-zinc-700/80 bg-zinc-900/80 text-zinc-200 backdrop-blur-sm motion-reduce:static motion-reduce:mt-8"
        onClick={() => finish(true)}
      >
        {t("skip")}
      </BaseButton>
    </div>
  );
};

export default CinematicBrandIntro;