import * as fs from "fs";
import * as path from "path";
import { MfCsvJournalSource } from "@/server/contexts/data-import/infrastructure/mf/mf-csv-journal-source";
import { bufferToString } from "@/server/contexts/shared/domain/services/encoding-converter";

describe("MfCsvJournalSource", () => {
  it("MF クラウドの CSV の各行を、取り込み元に依存しない仕訳にする", async () => {
    const csvContent = `取引No,取引日,借方勘定科目,借方補助科目,借方金額(円),貸方勘定科目,貸方補助科目,貸方金額(円),摘要,タグ,メモ
1,2025/6/6,普通預金,テスト銀行,"1,000",個人からの寄附,,1000,デビット 振込,寄附,`;

    const entries = await new MfCsvJournalSource().load(csvContent);

    expect(entries).toEqual([
      {
        transactionNo: "1",
        transactionDate: new Date("2025/6/6"),
        rawTransactionDate: "2025/6/6",
        debit: { account: "普通預金", subAccount: "テスト銀行", amount: 1000, rawAmount: "1,000" },
        credit: { account: "個人からの寄附", subAccount: "", amount: 1000, rawAmount: "1000" },
        description: "デビット 振込",
        label: "デビット 振込",
        friendlyCategory: "寄附",
      },
    ]);
  });

  it("Shift-JIS の CSV を寄付者 CSV と同じ文字コードの判定で読める", async () => {
    const buffer = fs.readFileSync(path.join(__dirname, "../../../../../data/sample-shift-jis.csv"));

    const entries = await new MfCsvJournalSource().load(bufferToString(buffer));

    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0].transactionNo).toBeTruthy();
    expect(entries[0].rawTransactionDate).toBeTruthy();
    expect(entries[0].debit.account).toBeTruthy();
    expect(entries[0].debit.account).not.toContain("�");
    expect(entries[0].credit.account).not.toContain("�");
  });
});
