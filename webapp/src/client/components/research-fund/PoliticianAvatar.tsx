import Image from "next/image";

interface Props {
  photoUrl: string | null;
  alt: string;
  className: string;
}

export default function PoliticianAvatar({ photoUrl, alt, className }: Props) {
  return (
    <span
      className={`relative flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#CFEFE7] ${className}`}
    >
      {photoUrl ? (
        // why: 署名URLへのリダイレクトを返すエンドポイントなので、next/image の最適化は使えない
        <Image src={photoUrl} alt={alt} fill unoptimized sizes="88px" className="object-cover" />
      ) : (
        <svg
          role="img"
          aria-label={alt}
          viewBox="0 0 24 24"
          className="h-[62%] w-[62%] translate-y-[8%] text-[#2AA693]"
          fill="currentColor"
        >
          <circle cx="12" cy="8" r="4.2" />
          <path d="M3.5 21.5c.6-4.6 4.1-7.6 8.5-7.6s7.9 3 8.5 7.6z" />
        </svg>
      )}
    </span>
  );
}
