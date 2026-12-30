"use client";

import { useTranslations } from "next-intl";
import { motion } from "motion/react";
import BaseButton from "../ui/BaseButton";

type CreateStepNavigationProps = {
  activeStep: number;
  totalSteps: number;
  onPrevious: () => void;
  onNext: () => void;
  onSubmit?: () => void;
  submitting?: boolean;
  submitLabel?: string;
  nextDisabled?: boolean;
};

const CreateStepNavigation = ({
  activeStep,
  totalSteps,
  onPrevious,
  onNext,
  onSubmit,
  submitting = false,
  submitLabel,
  nextDisabled = false,
}: CreateStepNavigationProps) => {
  const t = useTranslations("CreateFlow");
  const isLast = activeStep >= totalSteps;

  return (
    <motion.div
      className="flex flex-col-reverse gap-3 border-t border-line-accent pt-5 sm:flex-row sm:items-center sm:justify-between"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
    >
      <BaseButton
        type="button"
        variant="default"
        disabled={activeStep <= 1 || submitting}
        className="border border-line bg-transparent text-ink"
        onClick={onPrevious}
      >
        {t("previous")}
      </BaseButton>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        {isLast ? (
          <BaseButton
            type="button"
            loading={submitting}
            disabled={submitting || nextDisabled}
            className="bg-violet-600 text-white hover:bg-violet-500"
            onClick={onSubmit ?? onNext}
          >
            {submitLabel ?? t("submit")}
          </BaseButton>
        ) : (
          <BaseButton
            type="button"
            disabled={submitting || nextDisabled}
            className="bg-violet-600 text-white hover:bg-violet-500"
            onClick={onNext}
          >
            {t("next")}
          </BaseButton>
        )}
      </div>
    </motion.div>
  );
};

export default CreateStepNavigation;