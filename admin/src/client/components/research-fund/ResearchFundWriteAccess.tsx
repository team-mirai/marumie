"use client";
import { createContext, useContext } from "react";
import Link from "next/link";
import { Button } from "@/client/components/ui";
import { cn } from "@/client/lib";

const Context = createContext(true);

export function ResearchFundWriteAccessProvider({
  canWrite,
  children,
}: {
  canWrite: boolean;
  children: React.ReactNode;
}) {
  return <Context.Provider value={canWrite}>{children}</Context.Provider>;
}

export function useResearchFundReadOnly(): boolean {
  return !useContext(Context);
}

export function WriteFieldset({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const readOnly = useResearchFundReadOnly();
  return (
    <fieldset disabled={readOnly} className={cn("contents", className)}>
      {children}
    </fieldset>
  );
}

export function WriteLinkButton({
  href,
  children,
  ...props
}: { href: string; children: React.ReactNode } & Pick<
  React.ComponentProps<typeof Button>,
  "variant" | "size" | "className"
>) {
  const readOnly = useResearchFundReadOnly();
  if (readOnly)
    return (
      <Button {...props} disabled>
        {children}
      </Button>
    );
  return (
    <Button {...props} asChild>
      <Link href={href}>{children}</Link>
    </Button>
  );
}
