import type { PreviewTransaction } from "@/server/contexts/data-import/domain/models/preview-transaction";

type PreviewStatus = PreviewTransaction["status"];

interface PreviewStatusBadge {
  label: string;
  className: string;
  messageClassName: string;
}

const PREVIEW_STATUS_BADGES: Record<PreviewStatus, PreviewStatusBadge> = {
  insert: {
    label: "挿入",
    className: "border-primary-active text-primary-active bg-accent",
    messageClassName: "text-muted-foreground",
  },
  update: {
    label: "更新",
    className: "border-primary-active text-primary-active bg-card",
    messageClassName: "text-muted-foreground",
  },
  skip: {
    label: "スキップ",
    className: "border-subtle-foreground text-muted-foreground bg-secondary",
    messageClassName: "text-muted-foreground",
  },
  delete: {
    label: "削除",
    className: "border-destructive text-destructive bg-accent",
    messageClassName: "text-destructive",
  },
  invalid: {
    label: "無効",
    className: "border-destructive text-destructive bg-card",
    messageClassName: "text-destructive",
  },
};

export function resolvePreviewStatusBadge(status: PreviewStatus): PreviewStatusBadge {
  return PREVIEW_STATUS_BADGES[status];
}
