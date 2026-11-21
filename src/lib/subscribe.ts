/**
 * Brevo embedded form. Set PUBLIC_BREVO_FORM_ACTION to the form's POST URL.
 * There is no real address in the repo. An empty or unsafe value turns the
 * form off and the page explains that.
 */
export function getBrevoFormAction(): string {
  const raw = import.meta.env.PUBLIC_BREVO_FORM_ACTION;
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:') return '';
    return url.href;
  } catch {
    return '';
  }
}
