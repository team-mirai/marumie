import { cn } from "@/client/lib";

export function LegalCategoryLabel({
  legalLabel,
  overridden = false,
  className,
}: {
  legalLabel: string | null;
  overridden?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("whitespace-nowrap text-xs text-muted-foreground", className)}>
      法律上の区分：{legalLabel ?? "未定"}
      {overridden && <span className="font-bold text-primary-hover">（上書き中）</span>}
    </span>
  );
}
