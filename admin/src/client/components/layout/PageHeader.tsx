import type { ReactNode } from "react";
import { cn } from "@/client/lib";

interface PageHeaderProps {
  label: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ label, title, description, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-4", className)}>
      <div>
        <p className="font-latin text-[13px] font-semibold tracking-[0.1em] text-primary-hover">
          {label}
        </p>
        <h1 className="mt-0.5 text-[26px] font-bold leading-[1.4] tracking-[0.06em] text-foreground">
          <span className="underline decoration-teal-soft decoration-[3px] underline-offset-[6px]">
            {title}
          </span>
        </h1>
        {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
