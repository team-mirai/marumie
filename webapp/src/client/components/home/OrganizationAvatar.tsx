"use client";
import "client-only";
import { useEffect, useRef, useState } from "react";

interface OrganizationAvatarProps {
  slug: string;
  alt: string;
  hasPhoto: boolean;
}

export default function OrganizationAvatar({ slug, alt, hasPhoto }: OrganizationAvatarProps) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // why: ハイドレーション前に読み込みが失敗すると、React の onError は呼ばれない
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth === 0) {
      setFailed(true);
    }
  }, []);

  if (!hasPhoto || failed) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className="mt-[18%] h-full w-full text-[#B8C1BE]"
      >
        <circle cx="12" cy="9" r="5" />
        <path d="M2 24c0-6 4.5-9.5 10-9.5S22 18 22 24z" />
      </svg>
    );
  }
  return (
    /* why: 署名URLへのリダイレクトを返すエンドポイントなので、next/image の最適化は使えない */
    <img
      ref={imgRef}
      src={`/api/organizations/${encodeURIComponent(slug)}/photo`}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
    />
  );
}
