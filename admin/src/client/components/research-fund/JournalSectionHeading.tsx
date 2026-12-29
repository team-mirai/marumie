import type { ReactNode } from "react";

export const journalSectionClassName = "border-t border-border pt-3";

export function JournalSectionHeading({
  id,
  icon,
  note,
  children,
}: {
  id: string;
  icon: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 id={id} className="flex items-center gap-1.5 text-[13px] font-bold text-foreground">
        {icon}
        {children}
      </h3>
      {note && <span className="text-[11px] text-muted-foreground">{note}</span>}
    </div>
  );
}
