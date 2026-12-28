import type { Prisma, PrismaClient } from "@prisma/client";
import type { Seeder } from "./lib/types";

interface ReceiptSeedData {
  hash: string;
  mime: string;
  originalFilename: string;
  masking?: Pick<
    Prisma.ResearchFundDocumentCreateWithoutBookInput,
    "maskingStatus" | "maskedKey" | "maskedRegionCount" | "maskingRegions"
  >;
}

const data: ReceiptSeedData[] = [
  {
    hash: "seed:choken:2026:row:229:part:0",
    mime: "image/png",
    originalFilename: "earphone.png",
    masking: {
      maskingStatus: "succeeded",
      maskedKey: "seed/receipts/earphone-masked.pdf",
      maskedRegionCount: 3,
      maskingRegions: [
        { page: 1, x: 0.1, y: 0.12, width: 0.4, height: 0.03, label: "住所" },
        { page: 1, x: 0.1, y: 0.16, width: 0.25, height: 0.03, label: "電話番号" },
        { page: 1, x: 0.1, y: 0.6, width: 0.4, height: 0.03, label: "住所" },
      ],
    },
  },
  { hash: "seed:choken:2026:row:228:part:0", mime: "application/pdf", originalFilename: "nikkei.pdf" },
  {
    hash: "seed:choken:2026:row:216:part:0",
    mime: "image/jpeg",
    originalFilename: "bonecta.jpg",
    masking: {
      maskingStatus: "succeeded",
      maskedKey: "seed/receipts/bonecta-masked.pdf",
      maskedRegionCount: 2,
    },
  },
];

export const researchFundDocumentsSeeder: Seeder = {
  name: "Research Fund Documents",
  async seed(prisma: PrismaClient) {
    const politician = await prisma.politician.findUnique({ where: { slug: "sample-taro" } });
    if (!politician) {
      console.log("⚠️  Politician not found: sample-taro, skipping");
      return;
    }
    const book = await prisma.researchFundBook.findUnique({
      where: { politicianId_financialYear: { politicianId: politician.id, financialYear: 2026 } },
    });
    if (!book) {
      console.log("⚠️  Research fund book not found: sample-taro (2026), skipping");
      return;
    }

    for (const item of data) {
      const entry = await prisma.researchFundJournalEntry.findFirst({
        where: { bookId: book.id, hash: item.hash },
        select: { id: true, documentId: true, description: true },
      });
      if (!entry) {
        console.log(`⚠️  Journal entry not found: ${item.hash}, skipping`);
        continue;
      }
      if (entry.documentId !== null) {
        console.log(`⏭️  Already has receipt: ${entry.description}`);
        continue;
      }
      await prisma.researchFundJournalEntry.update({
        where: { id: entry.id },
        data: {
          document: {
            create: {
              bookId: book.id,
              storageKey: `seed/receipts/${item.originalFilename}`,
              mime: item.mime,
              originalFilename: item.originalFilename,
              ...item.masking,
            },
          },
        },
      });
      console.log(`✅ Attached receipt: ${entry.description}`);
    }
  },
};
