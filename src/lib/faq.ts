/**
 * Product FAQ data: questions that belong to one product. General questions (tolerances, shipping, custom sizes,
 * certificates, OpenCV) live on /faq/ only; a product page without its own questions links there. Repeating the
 * same six answers on every product page made the pages near-duplicates of each other, and put composite and
 * ceramic tolerances on products made of neither.
 */

export interface FaqItem {
  question: string;
  answer: string;
}

const HANDLE_FAQ: Record<string, FaqItem[]> = {};

/** FAQ items written for one product handle; none for most. */
export function getProductFaq(handle: string): FaqItem[] {
  return HANDLE_FAQ[handle] ?? [];
}
