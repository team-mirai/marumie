import type { Prisma, PrismaClient } from "@prisma/client";
import type { Seeder } from "./lib/types";

interface ReceiptSeedData {
  politicianSlug?: string;
  hash: string;
  mime: string;
  originalFilename: string;
  masking?: Pick<
    Prisma.ResearchFundDocumentCreateWithoutBookInput,
    "maskingStatus" | "maskedKey" | "maskedRegionCount" | "maskingRegions" | "maskingRevision"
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
  {
    politicianSlug: "sample-misaki",
    hash: "seed:choken-misaki:2026:row:1",
    mime: "image/png",
    originalFilename: "books.png",
    masking: {
      maskingStatus: "succeeded",
      maskedKey: "seed/receipts/books-masked.pdf",
      maskedRegionCount: 2,
      maskingRegions: [
        { page: 1, x: 0.1, y: 0.12, width: 0.4, height: 0.03, label: "住所" },
        { page: 1, x: 0.5, y: 0.7, width: 0.3, height: 0.04, label: "個人情報" },
      ],
    },
  },
  {
    politicianSlug: "sample-misaki",
    hash: "seed:choken-misaki:2026:row:3",
    mime: "image/png",
    originalFilename: "meeting-room.png",
    masking: {
      maskingStatus: "succeeded",
      maskedKey: "seed/receipts/meeting-room-masked.pdf",
      maskedRegionCount: 1,
      maskingRegions: [{ page: 1, x: 0.1, y: 0.12, width: 0.4, height: 0.03, label: "住所" }],
    },
  },
  {
    politicianSlug: "sample-misaki",
    hash: "seed:choken-misaki:2026:row:5",
    mime: "image/png",
    originalFilename: "flyer.png",
    masking: {
      maskingStatus: "succeeded",
      maskedKey: "seed/receipts/flyer-masked.pdf",
      maskedRegionCount: 1,
      maskingRegions: [{ page: 1, x: 0.1, y: 0.12, width: 0.4, height: 0.03, label: "住所" }],
      maskingRevision: {
        instruction: "合計金額のマスクを解除する",
        outcome: {
          kind: "applied",
          changes: [
            {
              action: "unmask",
              item: "合計金額",
              region: { page: 1, x: 0.5, y: 0.7, width: 0.3, height: 0.04, label: "個人情報" },
            },
          ],
        },
      },
    },
  },
  {
    politicianSlug: "e2e-politician",
    hash: "seed:choken-e2e:2026:row:0",
    mime: "image/png",
    originalFilename: "materials.png",
    masking: {
      maskingStatus: "succeeded",
      maskedKey: "seed/receipts/materials-masked.pdf",
      maskedRegionCount: 1,
      maskingRegions: [{ page: 1, x: 0.1, y: 0.12, width: 0.4, height: 0.03, label: "住所" }],
    },
  },
];

export const researchFundDocumentsSeeder: Seeder = {
  name: "Research Fund Documents",
  async seed(prisma: PrismaClient) {
    for (const item of data) {
      const slug = item.politicianSlug ?? "sample-taro";
      const politician = await prisma.politician.findUnique({ where: { slug } });
      if (!politician) {
        console.log(`⚠️  Politician not found: ${slug}, skipping`);
        continue;
      }
      const book = await prisma.researchFundBook.findUnique({
        where: { politicianId_financialYear: { politicianId: politician.id, financialYear: 2026 } },
      });
      if (!book) {
        console.log(`⚠️  Research fund book not found: ${slug} (2026), skipping`);
        continue;
      }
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
