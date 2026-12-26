import OrganizationAvatar from "@/client/components/home/OrganizationAvatar";

interface OrganizationMenuIconProps {
  slug: string;
  hasPhoto: boolean;
  ringed?: boolean;
}

export default function OrganizationMenuIcon({
  slug,
  hasPhoto,
  ringed = false,
}: OrganizationMenuIconProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E2F6F3]${ringed ? " shadow-[0_0_0_2px_#fff]" : ""}`}
    >
      <OrganizationAvatar slug={slug} alt="" hasPhoto={hasPhoto} />
    </span>
  );
}
