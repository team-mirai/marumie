import { snsKindOf } from "@/client/lib/sns-kind";

export type OutcomeSnsKind = "YouTube" | "X";

interface OutcomeLinkView {
  sns: OutcomeSnsKind | null;
  text: string;
  ariaLabel: string;
}

const SNS_NAME_IN_PARENS = /\s*[（(](youtube|x|twitter)[)）]\s*/i;
const LEADING_YOUTUBE = /^youtube\s*/i;

export function outcomeLinkOf(label: string, url: string): OutcomeLinkView {
  const kind = snsKindOf(url);
  const sns = kind === "YouTube" || kind === "X" ? kind : null;
  const text = sns
    ? label.replace(SNS_NAME_IN_PARENS, "").replace(LEADING_YOUTUBE, "").trim() || label
    : label;
  return { sns, text, ariaLabel: `${text}（${sns ?? "外部サイト"}、別タブで開きます）` };
}
