"use client";
import "client-only";

import type { ReactNode } from "react";
import { cn } from "@/client/lib";

interface CandidateListProps {
  children: ReactNode;
  className?: string;
}

export function CandidateList({ children, className }: CandidateListProps) {
  return (
    <div className={cn("max-h-64 overflow-y-auto rounded-lg border border-border-soft", className)}>
      {children}
    </div>
  );
}

interface CandidateGroupLabelProps {
  children: ReactNode;
}

export function CandidateGroupLabel({ children }: CandidateGroupLabelProps) {
  return (
    <div className="bg-secondary px-3 py-1.5 text-[11px] font-semibold tracking-[0.06em] text-subtle-foreground">
      {children}
    </div>
  );
}

interface CandidateListItemProps {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}

export function CandidateListItem({ selected, onSelect, children }: CandidateListItemProps) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 px-3 py-2 text-left transition-colors duration-150 ease-out hover:bg-secondary",
        selected && "bg-accent hover:bg-accent",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px]",
          selected ? "border-primary" : "border-disabled-border",
        )}
      >
        {selected && <span className="size-2 rounded-full bg-primary" />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

interface CandidateEmptyProps {
  children: ReactNode;
}

export function CandidateEmpty({ children }: CandidateEmptyProps) {
  return <div className="px-3 py-4 text-center text-sm text-muted-foreground">{children}</div>;
}
