import Image from "next/image";
import Link from "next/link";

interface BreadcrumbsProps {
  parent?: { label: string; href: string };
  current: string;
  position?: "top" | "bottom";
}

const LINK_CLASS =
  "-my-[13px] inline-flex items-center py-[13px] font-bold text-[#238778] hover:text-[#0F8472] hover:underline";

const POSITION_CLASSES = {
  top: "-mt-3 min-[641px]:-mt-4 xl:-mt-5",
  bottom: "-mt-2 mb-3 min-[641px]:-mb-14",
} as const;

function Separator() {
  return (
    <li aria-hidden="true" className="flex">
      <Image
        src="/icons/icon-chevron-right.svg"
        alt=""
        width={12}
        height={12}
        className="opacity-50"
      />
    </li>
  );
}

export default function Breadcrumbs({ parent, current, position = "top" }: BreadcrumbsProps) {
  return (
    <nav
      aria-label={position === "top" ? "パンくずリスト" : "パンくずリスト（ページ下部）"}
      className={POSITION_CLASSES[position]}
    >
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium leading-[1.5]">
        <li className="whitespace-nowrap">
          <Link href="/" className={`gap-[5px] ${LINK_CLASS}`}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="flex-shrink-0"
            >
              <path d="M3.5 10.5 12 3.5l8.5 7" />
              <path d="M5.5 9v10.5h4.5v-6h4v6h4.5V9" />
            </svg>
            トップ
          </Link>
        </li>
        <Separator />
        {parent && (
          <>
            <li className="whitespace-nowrap">
              <Link href={parent.href} className={LINK_CLASS}>
                {parent.label}
              </Link>
            </li>
            <Separator />
          </>
        )}
        <li aria-current="page" className="whitespace-nowrap text-[#374151]">
          {current}
        </li>
      </ol>
    </nav>
  );
}
