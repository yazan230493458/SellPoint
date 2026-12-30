"use client";

import React from "react";
import { AnimatePresence, motion } from "motion/react";
import CreateStepProgress from "./CreateStepProgress";
import { createBorder } from "@/lib/border";
import { fadeUp, usePrefersReducedMotion } from "@/lib/motion";

type CreateFlowShellProps = {
  title: string;
  subtitle?: string;
  activeStep?: number;
  totalSteps?: number;
  stepLabels?: string[];
  children: React.ReactNode;
  footer?: React.ReactNode;
  stepKey?: string | number;
};

const CreateFlowShell = ({
  title,
  subtitle,
  activeStep,
  totalSteps = 1,
  stepLabels = [],
  children,
  footer,
  stepKey,
}: CreateFlowShellProps) => {
  const reduced = usePrefersReducedMotion();

  return (
    <motion.div
      className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pb-16 pt-28 sm:px-6 sm:pt-32"
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.4 }}
    >
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="max-w-2xl text-sm text-subtle sm:text-base">
            {subtitle}
          </p>
        ) : null}
      </div>
      {activeStep && totalSteps > 1 && stepLabels.length > 0 ? (
        <CreateStepProgress
          activeStep={activeStep}
          totalSteps={totalSteps}
          stepLabels={stepLabels}
        />
      ) : null}
      {createBorder(
        <AnimatePresence mode="wait">
          <motion.div
            key={stepKey ?? activeStep ?? "single"}
            className="flex flex-col gap-5 bg-canvas p-4 text-ink sm:p-6"
            variants={reduced ? undefined : fadeUp}
            initial={reduced ? false : "hidden"}
            animate="visible"
            exit="exit"
          >
            {children}
          </motion.div>
        </AnimatePresence>,
      )}
      {footer ? <div className="flex flex-col gap-3">{footer}</div> : null}
    </motion.div>
  );
};

export default CreateFlowShell;
