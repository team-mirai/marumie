import Link from "next/link";

interface TransactionCategoryPillProps {
  label: string;
  href?: string;
  colors: {
    fontColor: string;
    borderColor: string;
    bgColor: string;
  };
  className: string;
  labelClassName: string;
}

export default function TransactionCategoryPill({
  label,
  href,
  colors,
  className,
  labelClassName,
}: TransactionCategoryPillProps) {
  const style = { backgroundColor: colors.bgColor, borderColor: colors.borderColor };
  const text = (
    <span className={labelClassName} style={{ color: colors.fontColor }}>
      {label}
    </span>
  );

  if (href) {
    return (
      <Link href={href} className={`${className} cursor-pointer hover:underline`} style={style}>
        {text}
      </Link>
    );
  }

  return (
    <div className={className} style={style}>
      {text}
    </div>
  );
}
