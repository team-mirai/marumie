import { cn } from "@/client/lib";

interface FormErrorAlertProps {
  message: string;
  className?: string;
}

export function FormErrorAlert({ message, className }: FormErrorAlertProps) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border border-destructive bg-destructive-hover p-3 text-sm text-destructive",
        className,
      )}
    >
      {message}
    </div>
  );
}
