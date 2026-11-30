/**
 * 取り込むファイルが取り込み元の形式として読めないときのエラー（見出し行に認識できる列が無いなど）。
 * メッセージは利用者にそのまま表示する。
 */
export class ImportFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFormatError";
  }
}
