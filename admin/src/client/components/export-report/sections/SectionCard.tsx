import type { ReactNode } from "react";
import { cn } from "@/client/lib";

interface SectionCardProps {
  title: string;
  formId: string;
  meta?: ReactNode;
  muted?: boolean;
  children: ReactNode;
}

export function SectionCard({ title, formId, meta, muted = false, children }: SectionCardProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div
        className={cn(
          "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border bg-background px-4 py-3",
          muted && "text-muted-foreground",
        )}
      >
        <h3 className="text-[15px] font-bold">
          {title}
          <span className="ml-2 font-latin text-xs font-semibold tracking-[0.06em] text-subtle-foreground">
            {formId}
          </span>
        </h3>
        {meta && <div className="text-[13px]">{meta}</div>}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}
