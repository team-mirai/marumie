import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";

export type Expectation = "mask" | "keep" | "either";

export type TruthBox = [x: number, y: number, width: number, height: number];

export interface TruthRun {
  text: string;
  expect: Expectation;
  item?: string;
  why?: string;
  fontSize: number;
  boxes: TruthBox[];
}

export interface TruthPage {
  width: number;
  height: number;
  runs: TruthRun[];
}

export interface TruthDocument {
  id: string;
  title: string;
  file: string;
  mime: DocumentMime;
  embeddedText: boolean;
  pages: TruthPage[];
}

export const EVALUATION_DIR = join(process.cwd(), "tests/data/research-fund/masking-evaluation");

export function loadTruthDocuments(): TruthDocument[] {
  return readdirSync(EVALUATION_DIR)
    .filter((name) => name.endsWith(".truth.json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(EVALUATION_DIR, name), "utf8")) as TruthDocument);
}

export function readFixture(document: TruthDocument): Uint8Array {
  return new Uint8Array(readFileSync(join(EVALUATION_DIR, document.file)));
}
