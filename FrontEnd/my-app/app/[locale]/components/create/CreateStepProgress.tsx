"use client";

import { useTranslations } from "next-intl";
import { motion } from "motion/react";
import Stepper from "../ui/Stepper";
import { usePrefersReducedMotion } from "@/lib/motion";

type CreateStepProgressProps = {
  activeStep: number;
  totalSteps: number;
  stepLabels: string[];
};

const CreateStepProgress = ({
  activeStep,
  totalSteps,
  stepLabels,
}: CreateStepProgressProps) => {
  const t = useTranslations("CreateFlow");
  const reduced = usePrefersReducedMotion();
  const currentLabel = stepLabels[activeStep - 1] ?? "";
  const progress = Math.min(100, Math.max(0, (activeStep / totalSteps) * 100));

  return (
    <motion.div
      className="flex w-full flex-col gap-4 border border-red-500!"
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.35 }}
    >
      {/* <div className="flex flex-col gap-1 text-center sm:text-start">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-fg">
          {t("stepOf", { current: activeStep, total: totalSteps })}
        </p>
        <h2 className="text-lg font-semibold text-ink">{currentLabel}</h2>
      </div>
      <div
        className="h-1 w-full overflow-hidden bg-raised"
        role="progressbar"
        aria-valuenow={activeStep}
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-label={t("progressLabel")}
      >
        <motion.div
          className="h-full bg-violet-600"
          initial={false}
          animate={{ width: `${progress}%` }}
          transition={{ duration: reduced ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
        />
      </div> */}
      <Stepper activeStep={activeStep} className="w-full" numberOfSteps={totalSteps} />
    </motion.div>
  );
};

export default CreateStepProgress;