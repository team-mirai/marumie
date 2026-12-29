import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/client/lib";

export function JournalOfficeRow({
  label,
  action,
  below,
  children,
}: {
  label: ReactNode;
  action?: ReactNode;
  below?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="py-[5px]">
      <div className="flex items-center gap-2.5">
        <div className="flex w-[76px] shrink-0">{label}</div>
        <div className="min-w-0 flex-1 text-[13px] break-words">{children}</div>
        <div className="flex shrink-0 items-center gap-1.5 empty:hidden">{action}</div>
      </div>
      {below && <div className="mt-1.5 space-y-1.5 pl-[86px]">{below}</div>}
    </div>
  );
}

export function TextButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "cursor-pointer rounded-sm text-xs font-bold whitespace-nowrap text-primary-active transition-colors duration-150 ease-out outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-disabled-foreground disabled:no-underline",
        className,
      )}
      {...props}
    />
  );
}
