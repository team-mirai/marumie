import type { ReactNode } from "react";

export const journalSectionClassName = "border-t border-border pt-2.5";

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
    <div className="flex items-center gap-2">
      <h3 id={id} className="flex items-center gap-1 text-xs font-bold text-foreground">
        {icon}
        {children}
      </h3>
      {note}
    </div>
  );
}
