import type { ReactNode } from "react";
import {
  Card,
  CardContent,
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
  rows,
  showPublication = false,
}: {
  label: string;
  rows: TargetTableRow[];
  showPublication?: boolean;
}) {
  return (
    <Card>
      <CardContent>
        <Table aria-label={label}>
          <TableHeader>
            <TableRow>
              <TableHead>名前</TableHead>
              <TableHead>年度</TableHead>
              <TableHead>編集できる担当者</TableHead>
              {showPublication && <TableHead>調研費のページ</TableHead>}
              <TableHead>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ choice, editorEmails, publication, deleteButton }) => (
              <TableRow key={choice.id}>
                <TableHead scope="row" className="min-w-40 text-sm whitespace-normal">
                  {choice.name}
                </TableHead>
                <TableCell className="whitespace-normal">
                  {choice.years.length > 0 ? (
                    <span className="font-latin">
                      {choice.years.map(({ year }) => year).join(", ")}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">年度帳簿なし</span>
                  )}
                </TableCell>
                <TableCell>
                  {editorEmails.length > 0 ? (
                    <ul className="font-latin text-xs">
                      {editorEmails.map((email) => (
                        <li key={email}>{email}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-xs text-muted-foreground">なし</span>
                  )}
                </TableCell>
                {showPublication && <TableCell>{publication}</TableCell>}
                <TableCell>
                  <div className="flex items-center gap-2">
                    <OpenTargetButtons pick={choice.pick} />
                    {deleteButton}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
