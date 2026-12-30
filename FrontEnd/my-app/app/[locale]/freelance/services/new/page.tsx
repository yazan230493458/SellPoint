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

const CreateServicePage = () => {
  const t = useTranslations("Freelance");
  const tFlow = useTranslations("CreateFlow");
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
    deliverables: "",
    requirements: "",
    categoryId: "",
    price: "",
    deliveryDays: "3",
    revisions: "1",
    status: "ACTIVE",
    upgradeName: "",
    upgradePrice: "",
  });

  const stepLabels = useMemo(
    () => [t("createServiceStep1"), t("createServiceStep2"), t("createServiceStep3")],
    [t],
  );

  useEffect(() => {
    if (!pending && !isAuthenticated) router.replace(loginHref("/freelance/services/new"));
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
      if (!form.description.trim() || form.description.trim().length < 10) {
        setError(t("descriptionRequired"));
        return false;
      }
      if (!form.categoryId) {
        setError(t("categoryRequired"));
        return false;
      }
    }
    if (step === 3) {
      if (!form.price.trim() || Number.isNaN(Number(form.price))) {
        setError(t("priceRequired"));
        return false;
      }
    }
    return true;
  };

  const submit = async () => {
    if (!validateStep(1) || !validateStep(3)) return;
    setSaving(true);
    setError("");
    try {
      const created = await apiRequest<{ service: { id: number } }>("/api/freelance/services", {
        method: "POST",
        body: {
          title: form.title,
          description: form.description,
          deliverables: form.deliverables,
          requirements: form.requirements,
          categoryId: Number(form.categoryId),
          price: Number(form.price),
          deliveryDays: Number(form.deliveryDays),
          revisions: Number(form.revisions),
          status: form.status,
          packages:
            form.upgradeName && form.upgradePrice
              ? [
                  {
                    name: form.upgradeName,
                    description: form.upgradeName,
                    price: Number(form.upgradePrice),
                    deliveryDays: Number(form.deliveryDays),
                    revisions: Number(form.revisions),
                  },
                ]
              : [],
        },
      });
      router.push(`/freelance/services/${created.service.id}/edit`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FreelanceShell requireAuth returnPath="/freelance/services/new" title={t("createService")} subtitle={t("createServiceSubtitle")}>
      <CreateFlowShell
        title={t("createService")}
        subtitle={t("createServiceSubtitle")}
        activeStep={activeStep}
        totalSteps={TOTAL_STEPS}
        stepLabels={stepLabels}
        stepKey={activeStep}
        footer={
          <CreateStepNavigation
            activeStep={activeStep}
            totalSteps={TOTAL_STEPS}
            submitting={saving}
            submitLabel={t("saveService")}
            onPrevious={() => setActiveStep((s) => Math.max(1, s - 1))}
            onNext={() => {
              if (!validateStep(activeStep)) return;
              setActiveStep((s) => Math.min(TOTAL_STEPS, s + 1));
            }}
            onSubmit={() => void submit()}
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <textarea className={`${freelanceAreaClass} md:col-span-2`} value={form.deliverables} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} placeholder={t("deliverables")} aria-label={t("deliverables")} />
            <textarea className={`${freelanceAreaClass} md:col-span-2`} value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} placeholder={t("requirements")} aria-label={t("requirements")} />
          </div>
        ) : null}
        {activeStep === 3 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input className={freelanceInputClass} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder={t("price")} aria-label={t("price")} inputMode="decimal" />
            <input className={freelanceInputClass} value={form.deliveryDays} onChange={(e) => setForm({ ...form, deliveryDays: e.target.value })} placeholder={t("deliveryDays")} aria-label={t("deliveryDays")} inputMode="numeric" />
            <input className={freelanceInputClass} value={form.revisions} onChange={(e) => setForm({ ...form, revisions: e.target.value })} placeholder={t("revisions")} aria-label={t("revisions")} inputMode="numeric" />
            <input className={freelanceInputClass} value={form.upgradeName} onChange={(e) => setForm({ ...form, upgradeName: e.target.value })} placeholder={t("upgradeName")} aria-label={t("upgradeName")} />
            <input className={freelanceInputClass} value={form.upgradePrice} onChange={(e) => setForm({ ...form, upgradePrice: e.target.value })} placeholder={t("upgradePrice")} aria-label={t("upgradePrice")} inputMode="decimal" />
          </div>
        ) : null}
        {activeStep < TOTAL_STEPS ? (
          <p className="text-xs text-subtle">{tFlow("stepHint")}</p>
        ) : null}
      </CreateFlowShell>
    </FreelanceShell>
  );
};

export default CreateServicePage;