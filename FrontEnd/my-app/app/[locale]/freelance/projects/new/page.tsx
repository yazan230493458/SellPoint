"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import FreelanceShell from "../../../components/freelance/FreelanceShell";
import CreateFlowShell from "../../../components/create/CreateFlowShell";
import CreateStepNavigation from "../../../components/create/CreateStepNavigation";
import { apiRequest } from "@/lib/api";
import { loginHref } from "@/lib/auth-return";
import { useSessionGate } from "@/lib/use-hydrated";
import { categoryName, freelanceAreaClass, freelanceInputClass, type FreelanceCategory } from "@/lib/freelance";

const TOTAL_STEPS = 3;

const NewProjectPage = () => {
  const t = useTranslations("Freelance");
  const locale = useLocale();
  const router = useRouter();
  const { pending, isAuthenticated } = useSessionGate();
  const [categories, setCategories] = useState<FreelanceCategory[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [activeStep, setActiveStep] = useState(1);
  const [form, setForm] = useState({
    title: "",
    description: "",
    categoryId: "",
    budgetMin: "",
    budgetMax: "",
    durationDays: "7",
    skills: "",
  });

  const stepLabels = useMemo(
    () => [t("publishProjectStep1"), t("publishProjectStep2"), t("publishProjectStep3")],
    [t],
  );

  useEffect(() => {
    if (!pending && !isAuthenticated) router.replace(loginHref("/freelance/projects/new"));
  }, [pending, isAuthenticated, router]);

  useEffect(() => {
    void apiRequest<{ categories: FreelanceCategory[] }>("/api/freelance/categories").then((result) => {
      setCategories(result.categories.flatMap((category) => [category, ...(category.children ?? [])]));
    });
  }, []);

  const validateStep = (step: number) => {
    setError("");
    if (step === 1) {
      if (!form.title.trim()) {
        setError(t("titleRequired"));
        return false;
      }
      if (!form.description.trim()) {
        setError(t("descriptionRequired"));
        return false;
      }
      if (!form.categoryId) {
        setError(t("categoryRequired"));
        return false;
      }
    }
    if (step === 2) {
      const min = Number(form.budgetMin);
      const max = Number(form.budgetMax);
      if (!form.budgetMin || !form.budgetMax || Number.isNaN(min) || Number.isNaN(max)) {
        setError(t("budgetRequired"));
        return false;
      }
      if (min > max) {
        setError(t("budgetOrderInvalid"));
        return false;
      }
    }
    return true;
  };

  const publish = async () => {
    for (let s = 1; s <= 2; s += 1) {
      if (!validateStep(s)) return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest<{ project: { id: number } }>("/api/freelance/projects", {
        method: "POST",
        body: {
          title: form.title,
          description: form.description,
          categoryId: Number(form.categoryId),
          budgetMin: Number(form.budgetMin),
          budgetMax: Number(form.budgetMax),
          durationDays: Number(form.durationDays),
          skills: form.skills.split(",").map((item) => item.trim()).filter(Boolean),
          publish: true,
        },
      });
      router.push(`/freelance/projects/${result.project.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FreelanceShell requireAuth returnPath="/freelance/projects/new" title={t("publishProject")}>
      <CreateFlowShell
        title={t("publishProject")}
        subtitle={t("landingSubtitle")}
        activeStep={activeStep}
        totalSteps={TOTAL_STEPS}
        stepLabels={stepLabels}
        stepKey={activeStep}
        footer={
          <CreateStepNavigation
            activeStep={activeStep}
            totalSteps={TOTAL_STEPS}
            submitting={saving}
            submitLabel={t("publishProject")}
            onPrevious={() => setActiveStep((s) => Math.max(1, s - 1))}
            onNext={() => {
              if (!validateStep(activeStep)) return;
              setActiveStep((s) => Math.min(TOTAL_STEPS, s + 1));
            }}
            onSubmit={() => void publish()}
          />
        }
      >
        {error ? <p className="text-sm text-red-500" role="alert">{error}</p> : null}
        {activeStep === 1 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <input className={`${freelanceInputClass} md:col-span-2`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t("title")} aria-label={t("title")} />
            <textarea className={`${freelanceAreaClass} md:col-span-2`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={t("description")} aria-label={t("description")} />
            <select className={`${freelanceInputClass} md:col-span-2`} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} aria-label={t("category")}>
              <option value="">{t("category")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{categoryName(category, locale)}</option>
              ))}
            </select>
          </div>
        ) : null}
        {activeStep === 2 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <input className={freelanceInputClass} value={form.budgetMin} onChange={(e) => setForm({ ...form, budgetMin: e.target.value })} placeholder={t("budgetMin")} aria-label={t("budgetMin")} inputMode="decimal" />
            <input className={freelanceInputClass} value={form.budgetMax} onChange={(e) => setForm({ ...form, budgetMax: e.target.value })} placeholder={t("budgetMax")} aria-label={t("budgetMax")} inputMode="decimal" />
            <input className={freelanceInputClass} value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: e.target.value })} placeholder={t("deliveryDays")} aria-label={t("deliveryDays")} inputMode="numeric" />
          </div>
        ) : null}
        {activeStep === 3 ? (
          <div className="grid grid-cols-1 gap-4">
            <input
              className={freelanceInputClass}
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder={t("skillsHint")}
              aria-label={t("skillsHint")}
            />
            <p className="text-xs text-subtle">{t("skillsHint")}</p>
          </div>
        ) : null}
      </CreateFlowShell>
    </FreelanceShell>
  );
};

export default NewProjectPage;