"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { CountryCode } from "libphonenumber-js";
import { ChevronDown } from "lucide-react";
import {
  buildPhoneCountryOptions,
  defaultIsoForStoredNumber,
  normalizePhoneToE164,
} from "@/lib/phone";

type PhoneNumberFieldProps = {
  label: string;
  value: string;
  onChange: (e164: string) => void;
  /** Region name from profile/store location — fallback default dial country only. */
  hintRegionName?: string | null;
  onCountryIsoChange?: (iso: CountryCode) => void;
  disabled?: boolean;
  error?: string;
  className?: string;
};

const PhoneNumberField = ({
  label,
  value,
  onChange,
  hintRegionName,
  onCountryIsoChange,
  disabled,
  error,
  className = "",
}: PhoneNumberFieldProps) => {
  const t = useTranslations("PhoneField");
  const listId = useId();
  const options = useMemo(() => buildPhoneCountryOptions(), []);
  const [iso, setIso] = useState<CountryCode>(() =>
    defaultIsoForStoredNumber(value, hintRegionName),
  );
  const [national, setNational] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const nextIso = defaultIsoForStoredNumber(value, hintRegionName);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync dial country when stored E.164 changes
    setIso(nextIso);
    if (value.startsWith("+")) {
      const digits = value.replace(/\D/g, "");
      const code =
        options
          .find((o) => o.iso === nextIso)
          ?.callingCode.replace(/\D/g, "") ?? "";
      setNational(digits.startsWith(code) ? digits.slice(code.length) : value);
    } else {
      setNational(value.replace(/\D/g, ""));
    }
  }, [value, hintRegionName, options]);

  const filtered = query.trim()
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(query.toLowerCase()) ||
          o.callingCode.includes(query) ||
          o.iso.toLowerCase().includes(query.toLowerCase()),
      )
    : options;

  const selected = options.find((o) => o.iso === iso) ?? options[0];

  const commit = (nextIso: CountryCode, nextNational: string) => {
    const e164 = normalizePhoneToE164(nextNational, nextIso);
    if (e164) onChange(e164);
    else onChange("");
  };

  return (
    <div className={`flex flex-col gap-1.5 col-span-2 ${className}`}>
      {/* <label
        className="text-sm font-medium text-ink"
        htmlFor={`${listId}-national`}
      >
        {label}
      </label> */}
      <div className="grid grid-cols-2 grid-rows-1 gap-5">
        <div className="relative w-full">
          <select
            className="h-14 w-full appearance-none border border-line-accent bg-raised px-3 pe-9 text-sm text-ink dark:border-line dark:bg-raised"
            value={iso}
            disabled={disabled}
            onChange={(event) => {
              const nextIso = event.target.value as CountryCode;
              setIso(nextIso);
              onCountryIsoChange?.(nextIso);
              commit(nextIso, national);
            }}
            aria-label={t("countryLabel")}
          >
            {options.map((option) => (
              <option key={option.iso} value={option.iso}>
                {option.label} ({option.callingCode})
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute end-2 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        </div>
        <input
          id={`${listId}-national`}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          disabled={disabled}
          className="h-14 w-full flex-1 border border-line-accent bg-raised px-3 text-sm text-ink dark:border-line dark:bg-raised"
          placeholder={t("nationalPlaceholder")}
          value={national}
          onChange={(event) => {
            const next = event.target.value.replace(/[^\d\s-]/g, "");
            setNational(next);
          }}
          onBlur={() => commit(iso, national)}
        />
      </div>
      {/* <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
        <span>
          {t("dialCode")}: {selected?.callingCode}
        </span>
        <input
          type="search"
          className="min-w-[8rem] flex-1 border border-line-accent bg-surface px-2 py-1 text-xs text-ink"
          placeholder={t("searchCountry")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("searchCountry")}
        />
      </div> */}
      {error ? (
        <p className="text-xs text-danger-fg" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
};

export default PhoneNumberField;
