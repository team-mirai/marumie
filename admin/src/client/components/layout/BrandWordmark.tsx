import { cn } from "@/client/lib";
import { DEPLOY_TARGET_ENV, isStagingTargetEnv } from "@/client/lib/deploy-environment";

interface BrandWordmarkProps {
  className?: string;
}

export function BrandWordmark({ className }: BrandWordmarkProps) {
  const isStaging = isStagingTargetEnv(DEPLOY_TARGET_ENV);

  return (
    <div className={cn("min-w-0", className)}>
      <div className="whitespace-nowrap text-[13px] font-bold tracking-[0.06em] text-foreground">
        みらいまる見え政治資金
      </div>
      <div className="mt-0.5 font-latin text-[10px] font-semibold tracking-[0.14em] text-primary-hover">
        ADMIN CONSOLE
        {isStaging && (
          <span className="ml-1.5 inline-block rounded-full bg-destructive px-1.5 py-[1px] align-[1px] text-[9px] font-bold tracking-[0.08em] text-destructive-foreground">
            STAGING
          </span>
        )}
      </div>
    </div>
  );
}
