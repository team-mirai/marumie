import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/client/components/ui";
import { BrandWordmark } from "@/client/components/layout/BrandWordmark";
import { cn } from "@/client/lib";

interface PublicAuthCardProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function PublicAuthCard({ title, description, children, className }: PublicAuthCardProps) {
  return (
    <Card className={cn("w-full max-w-md gap-0 py-8", className)}>
      <CardHeader className="gap-0 px-8">
        <BrandWordmark />
        <h1 className="mt-6 text-[22px] font-bold leading-[1.4] tracking-[0.06em] text-foreground">
          <span className="underline decoration-teal-soft decoration-[3px] underline-offset-[6px]">
            {title}
          </span>
        </h1>
        {description && (
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </CardHeader>
      <CardContent className="mt-6 px-8">{children}</CardContent>
    </Card>
  );
}
