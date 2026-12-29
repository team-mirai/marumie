import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui";
import { OpenTargetButtons } from "@/client/components/targets/OpenTargetButtons";
import type { AdminTargetChoice } from "@/server/contexts/shared/domain/models/admin-target-choice";

type TargetTableRow = {
  choice: AdminTargetChoice;
  editorEmails: string[];
  publication?: ReactNode;
  deleteButton: ReactNode;
};

export function TargetTable({
  label,
  nameLabel,
  rows,
  showPublication = false,
}: {
  label: string;
  nameLabel: string;
  rows: TargetTableRow[];
  showPublication?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card">
      <Table aria-label={label}>
        <TableHeader>
          <TableRow>
            <TableHead>{nameLabel}</TableHead>
            <TableHead>年度</TableHead>
            {showPublication && <TableHead>調研費のページ</TableHead>}
            <TableHead>編集できる担当者</TableHead>
            <TableHead>
              <span className="sr-only">操作</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ choice, editorEmails, publication, deleteButton }) => (
            <TableRow key={choice.id}>
              <TableHead scope="row" className="min-w-32 py-2.5 text-sm whitespace-normal">
                {choice.name}
              </TableHead>
              <TableCell className="font-latin">
                {choice.years.length > 0 ? (
                  choice.years.map(({ year }) => year).join(" / ")
                ) : (
                  <span className="text-muted-foreground">なし</span>
                )}
              </TableCell>
              {showPublication && <TableCell>{publication}</TableCell>}
              <TableCell className="text-xs whitespace-normal text-muted-foreground">
                {editorEmails.length > 0 ? editorEmails.join("、") : "—"}
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-2">
                  <OpenTargetButtons pick={choice.pick} />
                  {deleteButton}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
