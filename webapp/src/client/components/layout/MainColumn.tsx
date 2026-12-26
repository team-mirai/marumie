interface MainColumnProps {
  children: React.ReactNode;
  className?: string;
  spacing?: "default" | "compact" | "home";
  width?: "default" | "wide";
}

const SPACING_CLASSES = {
  default: "space-y-12",
  compact: "space-y-8",
  home: "flex flex-col gap-[clamp(40px,5vw,56px)]",
} as const;

const WIDTH_CLASSES = {
  default: "max-w-[1032px] px-2.5 min-[641px]:px-0",
  wide: "max-w-[1160px] px-2 min-[641px]:px-5",
} as const;

export default function MainColumn({
  children,
  className = "",
  spacing = "default",
  width = "default",
}: MainColumnProps) {
  return (
    <main
      className={`mx-auto ${WIDTH_CLASSES[width]} py-5 min-[641px]:py-6 ${SPACING_CLASSES[spacing]} ${className}`}
    >
      {children}
    </main>
  );
}
