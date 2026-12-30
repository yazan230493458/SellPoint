import {
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { countryCallingCodes } from "@/data/locationData";
import { isoFromRegionName } from "@/lib/country-iso";

export type PhoneCountryOption = {
  iso: CountryCode;
  label: string;
  callingCode: string;
};

const labelForIso = (iso: CountryCode) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(iso) ?? iso;
  } catch {
    return iso;
  }
};

/** Supported dial countries: intersection of libphonenumber countries and SellPoint location list (plus libphonenumber extras). */
export const buildPhoneCountryOptions = (): PhoneCountryOption[] => {
  const fromLocation = new Map<CountryCode, PhoneCountryOption>();
  for (const [regionName, code] of Object.entries(countryCallingCodes)) {
    const iso = isoFromRegionName(regionName);
    if (!iso) continue;
    fromLocation.set(iso, {
      iso,
      label: regionName,
      callingCode: code.startsWith("+") ? code : `+${code}`,
    });
  }

  const extras: CountryCode[] = getCountries().filter((iso) => !fromLocation.has(iso));
  for (const iso of extras) {
    try {
      fromLocation.set(iso, {
        iso,
        label: labelForIso(iso),
        callingCode: `+${getCountryCallingCode(iso)}`,
      });
    } catch {
      // skip unsupported
    }
  }

  return [...fromLocation.values()].sort((a, b) => a.label.localeCompare(b.label));
};

export const defaultIsoForStoredNumber = (
  e164: string | null | undefined,
  fallbackRegionName?: string | null,
): CountryCode => {
  if (e164?.trim()) {
    const parsed = parsePhoneNumberFromString(e164.trim());
    if (parsed?.country) return parsed.country;
  }
  return isoFromRegionName(fallbackRegionName) ?? "SA";
};

/**
 * Normalize user input to E.164. Accepts national digits, numbers with spaces, or existing E.164.
 */
export const normalizePhoneToE164 = (
  raw: string,
  phoneCountryIso: CountryCode,
): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidates = [trimmed, trimmed.replace(/\s+/g, "")];
  for (const candidate of candidates) {
    const parsed = parsePhoneNumberFromString(candidate, phoneCountryIso);
    if (parsed?.isValid()) return parsed.format("E.164");
  }

  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const withPlus = trimmed.startsWith("+") ? `+${digits}` : undefined;
  if (withPlus && isValidPhoneNumber(withPlus)) return withPlus;

  const nationalParsed = parsePhoneNumberFromString(digits, phoneCountryIso);
  if (nationalParsed?.isValid()) return nationalParsed.format("E.164");

  return null;
};

export const isValidE164Phone = (value: string) => isValidPhoneNumber(value.trim());

export const formatPhoneForDisplay = (e164: string) => {
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return e164;
  try {
    return parsed.formatInternational();
  } catch {
    return e164;
  }
};