import type { ReactNode } from "react";

export function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-[17px] font-bold text-foreground">{children}</h2>;
}
