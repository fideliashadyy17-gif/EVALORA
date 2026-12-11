/** Parse the total result count rendered by the two examination dashboards. */
export function parseDisplayedExamCount(text) {
  const body = String(text ?? "").replace(/,/g, "");
  if (/No examinations match (?:these filters|this filter)/i.test(body)) return 0;

  const pagination = body.match(/Showing\s+\d+\s*[–-]\s*\d+\s+of\s+(\d+)/i);
  if (pagination) return Number(pagination[1]);

  // The Super Admin table also prints a platform-wide count. Keep this fallback
  // explicit so the smoke check remains useful if the pagination summary moves.
  const platformWide = body.match(/\b\d+\s+on this page\s*[·•]\s*(\d+)\s+matching platform-wide\b/i);
  return platformWide ? Number(platformWide[1]) : null;
}
