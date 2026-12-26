import type { ReactNode } from "react";

export default function RevealHeadingText({ children }: { children: ReactNode }) {
  return (
    <span className="reveal-line">
      <span>{children}</span>
    </span>
  );
}
