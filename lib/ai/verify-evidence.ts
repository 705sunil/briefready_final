/**
 * Strictly verifies whether a quote exists verbatim in the original request.
 * Never invents, paraphrases, or fabricates a quote.
 */
export function verifyExactQuote(
  originalRequestText: string,
  candidateQuote: string | null | undefined
): string | null {
  if (!candidateQuote) return null;
  const cleaned = candidateQuote.trim().replace(/^["'“”]+|["'“”]+$/g, "");
  if (cleaned.length < 4) return null;

  if (originalRequestText.includes(cleaned)) {
    return cleaned;
  }

  // Case-insensitive match that extracts the exact original substring casing
  const lowerOriginal = originalRequestText.toLowerCase();
  const idx = lowerOriginal.indexOf(cleaned.toLowerCase());
  if (idx !== -1) {
    return originalRequestText.slice(idx, idx + cleaned.length);
  }

  return null;
}
