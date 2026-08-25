import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

/**
 * Route group layout for every signed-in surface.
 * The group means these share the shell without adding a URL segment.
 */
export default function AppGroupLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
