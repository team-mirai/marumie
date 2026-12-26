import type { RasterImage } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { PageText } from "@/server/contexts/research-fund/domain/models/page-text";

export interface PageTextReader {
  read(image: RasterImage): Promise<PageText>;
}
