import type { useTranslations } from "next-intl";
import { parsePriceInput } from "@/lib/format-price";
import { REQUEST_CURRENCIES } from "@/lib/requests";
import type { RequestFormValues } from "@/app/[locale]/components/main/requests/RequestForm";

type TCreateRequest = ReturnType<typeof useTranslations<"CreateRequestPage">>;

const MAX_BUDGET = 1_000_000_000;

export type RequestFieldErrors = Partial<Record<keyof RequestFormValues, string>>;

const committedValue = (field: string, fallback: string) => {
  if (fallback) return fallback;
  if (typeof document === "undefined") return "";
  const hidden = document.querySelector<HTMLInputElement>(
    `[data-request-field="${field}"] input[type="hidden"]`,
  );
  return hidden?.value?.trim() ?? "";
};

export const mergeCommittedRequestValues = (values: RequestFormValues): RequestFormValues => {
  const category = committedValue("category", values.category);
  const selectedCountry = committedValue("country", values.selectedCountry);
  const selectedCity = committedValue("city", values.selectedCity);
  const currency = committedValue("currency", values.currency) || "SAR";
  return { ...values, category, selectedCountry, selectedCity, currency };
};

export const validateRequestFormStep = (
  values: RequestFormValues,
  step: number,
  showTerms: boolean,
  t: TCreateRequest,
): { ok: boolean; errors: RequestFieldErrors; values: RequestFormValues } => {
  const merged = mergeCommittedRequestValues(values);
  const errors: RequestFieldErrors = {};
  const title = merged.title.trim();
  const description = merged.description.trim();
  const requirements = merged.requirements.trim();

  if (step === 1) {
    if (!title) errors.title = t("titleRequiredMessage");
    else if (title.length < 3 || title.length > 120) errors.title = t("titleInvalid");
    if (!description) errors.description = t("descriptionRequiredMessage");
    else if (description.length < 10 || description.length > 2000) {
      errors.description = t("descriptionInvalid");
    }
    if (requirements.length > 2000) errors.requirements = t("requirementsInvalid");
  }

  if (step === 2) {
    if (!merged.category) errors.category = t("categoryRequiredMessage");
    if (!merged.selectedCountry) errors.selectedCountry = t("countryRequiredMessage");
    if (!merged.selectedCity) errors.selectedCity = t("cityRequiredMessage");
  }

  if (step === 3) {
    const minRaw = parsePriceInput(String(merged.budgetMin ?? ""));
    const maxRaw = parsePriceInput(String(merged.budgetMax ?? ""));
    const min = Number(minRaw);
    const max = Number(maxRaw);
    if (!minRaw) errors.budgetMin = t("budgetMinRequiredMessage");
    else if (!Number.isFinite(min) || min < 0 || min > MAX_BUDGET) errors.budgetMin = t("budgetInvalid");
    if (!maxRaw) errors.budgetMax = t("budgetMaxRequiredMessage");
    else if (!Number.isFinite(max) || max < 0 || max > MAX_BUDGET) errors.budgetMax = t("budgetInvalid");
    if (!errors.budgetMin && !errors.budgetMax && min > max) {
      errors.budgetMin = t("budgetOrderInvalid");
      errors.budgetMax = t("budgetOrderInvalid");
    }
    if (!REQUEST_CURRENCIES.includes(merged.currency as (typeof REQUEST_CURRENCIES)[number])) {
      errors.currency = t("currencyRequired");
    }
  }

  if (step === 4 && showTerms && !merged.acceptTerms) {
    errors.acceptTerms = t("termsRequired");
  }

  return { ok: Object.keys(errors).length === 0, errors, values: merged };
};