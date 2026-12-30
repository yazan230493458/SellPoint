import { isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

export const normalizePhoneToE164 = (raw: string, defaultCountry?: CountryCode): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parsed = parsePhoneNumberFromString(trimmed, defaultCountry);
  if (parsed?.isValid()) return parsed.format("E.164");

  const compact = trimmed.replace(/\s+/g, "");
  const reparsed = parsePhoneNumberFromString(compact, defaultCountry);
  if (reparsed?.isValid()) return reparsed.format("E.164");

  if (compact.startsWith("+") && isValidPhoneNumber(compact)) return compact;

  return null;
};

export const assertValidE164 = (value: string) => isValidPhoneNumber(value.trim());