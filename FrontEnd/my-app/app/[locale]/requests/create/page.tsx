"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import Header from "../../components/main/Header";
import CreateFlowShell from "../../components/create/CreateFlowShell";
import CreateStepNavigation from "../../components/create/CreateStepNavigation";
import RequestForm, { type RequestFormValues } from "../../components/main/requests/RequestForm";
import BaseLink from "../../components/ui/BaseLink";
import { apiRequest } from "@/lib/api";
import { loginHref } from "@/lib/auth-return";
import { useSessionGate } from "@/lib/use-hydrated";
import { requestHref, type MarketplaceRequest } from "@/lib/requests";
import {
  validateRequestFormStep,
  type RequestFieldErrors,
} from "@/lib/request-form-validation";

const emptyValues: RequestFormValues = {
  title: "",
  description: "",
  requirements: "",
  category: "",
  selectedCountry: "",
  selectedCity: "",
  budgetMin: "",
  budgetMax: "",
  currency: "SAR",
  acceptTerms: false,
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const TOTAL_STEPS = 4;

const CreateRequestPage = () => {
  const t = useTranslations("CreateRequestPage");
  const router = useRouter();
  const { pending, isAuthenticated } = useSessionGate();
  const [values, setValues] = useState<RequestFormValues>(emptyValues);
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [publishedHref, setPublishedHref] = useState("");
  const [activeStep, setActiveStep] = useState(1);
  const [stepErrors, setStepErrors] = useState<RequestFieldErrors>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const redirectTimer = useRef<number | null>(null);

  const stepLabels = useMemo(
    () => [
      t("createStep1"),
      t("createStep2"),
      t("createStep3"),
      t("createStep4"),
    ],
    [t],
  );

  useEffect(() => {
    if (pending || isAuthenticated) return;
    router.replace(loginHref("/requests/create"));
  }, [pending, isAuthenticated, router]);

  useEffect(() => {
    return () => {
      if (redirectTimer.current) window.clearTimeout(redirectTimer.current);
    };
  }, []);

  const selectFiles = (fileList: FileList | null) => {
    const incoming = Array.from(fileList ?? []);
    if (incoming.length === 0) return;
    const accepted = incoming.filter((file) => {
      const extensionOk = /\.(jpe?g|png|webp)$/i.test(file.name);
      return (ALLOWED_IMAGE_TYPES.has(file.type) || (!file.type && extensionOk)) && file.size <= MAX_IMAGE_BYTES;
    });
    const uniqueNew = accepted.filter(
      (file) => !files.some((item) => item.name === file.name && item.size === file.size),
    );
    const room = Math.max(0, 8 - files.length);
    const nextFiles = [...files, ...uniqueNew.slice(0, room)];
    setFiles(nextFiles);
    if (accepted.length !== incoming.length) setError(t("attachmentsInvalid"));
    else if (uniqueNew.length > room) setError(t("attachmentsLimit"));
    else setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const tryAdvance = () => {
    const result = validateRequestFormStep(values, activeStep, true, t);
    if (result.values !== values) setValues(result.values);
    if (!result.ok) {
      setStepErrors(result.errors);
      setError(t("formInvalid"));
      return;
    }
    setStepErrors({});
    setError("");
    setActiveStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const submit = async (formValues: RequestFormValues) => {
    if (submitting || publishedHref || success) return;
    setSubmitting(true);
    setError("");
    setSuccess("");
    setPublishedHref("");
    try {
      const created = await apiRequest<{ request: MarketplaceRequest }>("/api/requests", {
        method: "POST",
        body: {
          title: formValues.title.trim(),
          description: formValues.description.trim(),
          requirements: formValues.requirements.trim(),
          category: formValues.category,
          selectedCountry: formValues.selectedCountry,
          selectedCity: formValues.selectedCity,
          budgetMin: formValues.budgetMin,
          budgetMax: formValues.budgetMax,
          currency: formValues.currency,
          acceptTerms: formValues.acceptTerms,
        },
      });
      const href = requestHref(created.request.id);
      if (files.length > 0) {
        try {
          const form = new FormData();
          files.slice(0, 8).forEach((file) => form.append("images", file));
          await apiRequest(`/api/requests/${created.request.id}/attachments`, {
            method: "POST",
            formData: form,
          });
        } catch {
          setPublishedHref(href);
          setError(t("attachmentsFailedAfterPublish"));
          setSubmitting(false);
          return;
        }
      }
      setSuccess(t("publishSuccess"));
      redirectTimer.current = window.setTimeout(() => {
        router.push(href);
      }, 700);
    } catch {
      setError(t("submitFailed"));
      setSubmitting(false);
    }
  };

  if (pending || !isAuthenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas" aria-busy="true">
        <div className="h-10 w-40 animate-pulse border border-line-accent bg-surface motion-reduce:animate-none" />
      </div>
    );
  }

  return (
    <>
      <Header />
      <main className="sp-page-gutter min-h-dvh bg-canvas pb-16 text-ink">
        <CreateFlowShell
          title={t("pageTitle")}
          subtitle={t("pageSubtitle")}
          activeStep={activeStep}
          totalSteps={TOTAL_STEPS}
          stepLabels={stepLabels}
          stepKey={activeStep}
          footer={
            <CreateStepNavigation
              activeStep={activeStep}
              totalSteps={TOTAL_STEPS}
              submitting={submitting || Boolean(success)}
              submitLabel={t("submit")}
              onPrevious={() => {
                setStepErrors({});
                setActiveStep((s) => Math.max(1, s - 1));
              }}
              onNext={tryAdvance}
              onSubmit={() => {
                let merged = values;
                const allErrors: RequestFieldErrors = {};
                for (const step of [1, 2, 3, 4] as const) {
                  const result = validateRequestFormStep(merged, step, true, t);
                  merged = result.values;
                  Object.assign(allErrors, result.errors);
                }
                if (Object.keys(allErrors).length > 0) {
                  setValues(merged);
                  setStepErrors(allErrors);
                  setError(t("formInvalid"));
                  return;
                }
                void submit(merged);
              }}
            />
          }
        >
          <div className="mb-2 flex justify-end">
            <BaseLink href="/requests" className="text-sm font-semibold text-violet-500">
              {t("backToRequests")}
            </BaseLink>
          </div>
          {success ? (
            <p className="border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-300" role="status">
              {success}
            </p>
          ) : null}
          {error ? (
            <div className="border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500" role="alert">
              <p>{error}</p>
              {publishedHref ? (
                <BaseLink href={publishedHref} className="mt-2 inline-flex font-semibold text-violet-500">
                  {t("viewPublishedRequest")}
                </BaseLink>
              ) : null}
            </div>
          ) : null}
          <RequestForm
            values={values}
            onChange={setValues}
            onSubmit={(formValues) => void submit(formValues)}
            submitting={submitting || Boolean(success) || Boolean(publishedHref)}
            submitLabel={t("submit")}
            submittingLabel={submitting ? t("publishing") : t("publishSuccess")}
            activeStep={activeStep}
            displayErrors={stepErrors}
            showSubmitButton={false}
            attachmentsSlot={
              <div className="flex flex-col gap-3">
                <input
                  ref={fileInputRef}
                  id="request-images"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={submitting || Boolean(success) || Boolean(publishedHref)}
                  onChange={(event) => selectFiles(event.target.files)}
                  className="sr-only"
                />
                <label
                  htmlFor="request-images"
                  className="inline-flex h-11 w-fit cursor-pointer items-center border border-line-accent bg-canvas px-4 text-sm font-semibold text-ink hover:border-violet-500/40"
                >
                  {t("chooseImages")}
                </label>
                {files.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {files.map((file) => (
                      <li
                        key={`${file.name}-${file.size}`}
                        className="flex items-center justify-between gap-3 border border-line bg-canvas px-3 py-2 text-sm"
                      >
                        <span className="truncate">{file.name}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-subtle">{t("noImagesSelected")}</p>
                )}
              </div>
            }
          />
        </CreateFlowShell>
      </main>
    </>
  );
};

export default CreateRequestPage;