/**
 * Class name joiner.
 *
 * Lives in its own module so `components/ui.tsx` and `components/motion.tsx`
 * can both use it without importing each other.
 */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
