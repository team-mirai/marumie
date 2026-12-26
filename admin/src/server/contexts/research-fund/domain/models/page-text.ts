import type { MaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";

export interface TextChar {
  text: string;
  box: MaskingRegion;
}

export interface TextLine {
  chars: TextChar[];
}

export interface PageText {
  lines: TextLine[];
}

export const EMBEDDED_TEXT_MIN_CHARS = 10;

export const PageTextPolicy = {
  lineText(line: TextLine): string {
    return line.chars.map((char) => char.text).join("");
  },

  isEmbeddedTextUsable(text: PageText): boolean {
    let count = 0;
    for (const line of text.lines)
      for (const char of line.chars) if (char.text.trim() !== "") count += 1;
    return count >= EMBEDDED_TEXT_MIN_CHARS;
  },
};
