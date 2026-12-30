export const parseLinkedPaymentId = (
  value: unknown,
  prefix = "sp_payment",
): number | null => {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    const pattern = new RegExp(`${prefix}:(\\d+)`, "i");
    const matched = trimmed.match(pattern);
    if (matched) {
      const parsed = Number(matched[1]);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
  }
  return null;
};

export const paymentLinkMatches = (input: {
  expectedPaymentId: number;
  metadataValue: unknown;
  description: unknown;
  prefix: "sp_payment" | "sp_freelance";
}) => {
  const fromMeta = parseLinkedPaymentId(input.metadataValue, input.prefix);
  const fromDescription = parseLinkedPaymentId(input.description, input.prefix);
  const linked = fromMeta ?? fromDescription;
  return linked !== null && linked === input.expectedPaymentId;
};
