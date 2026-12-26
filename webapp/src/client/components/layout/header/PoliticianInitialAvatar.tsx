import Image from "next/image";

interface PoliticianInitialAvatarProps {
  name: string;
  photoUrl: string | null;
  size: "lg" | "face" | "footer";
}

const SIZE_CLASSES: Record<PoliticianInitialAvatarProps["size"], string> = {
  lg: "size-11 text-lg",
  face: "size-[52px] text-xl",
  footer: "size-8 text-sm shadow-[0_0_0_2px_#fff]",
};

export default function PoliticianInitialAvatar({
  name,
  photoUrl,
  size,
}: PoliticianInitialAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E2F6F3] font-bold text-[#0F8472] ${SIZE_CLASSES[size]}`}
    >
      {photoUrl ? (
        // why: 署名URLへのリダイレクトを返すエンドポイントなので、next/image の最適化は使えない
        <Image src={photoUrl} alt="" fill unoptimized sizes="52px" className="object-cover" />
      ) : (
        name.slice(0, 1)
      )}
    </span>
  );
}
