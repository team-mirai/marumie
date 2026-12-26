import "server-only";
import type { ReactNode } from "react";
import { DISCLAIMER_NOTE } from "@/client/components/common/DataNotesSection";
import SiteBottomBlock from "@/client/components/common/SiteBottomBlock";

interface Props {
  dataNote: string;
  notesVariant?: "page" | "member";
  band?: ReactNode;
}

export default function ResearchFundBottomBlock({ dataNote, notesVariant, band }: Props) {
  return (
    <SiteBottomBlock
      dataNotes={[{ title: "調研費のデータについて", body: dataNote }, DISCLAIMER_NOTE]}
      notesVariant={notesVariant}
      band={band}
    />
  );
}
