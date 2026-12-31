const WORD_AFTER_YEN = "[也正税込内外以未分領支引割請入振送手合小計総残]";

export const YEN_UNIT = `円(?![一-龯々])|円(?=${WORD_AFTER_YEN})`;
export const DOLLAR_UNIT = "ドル(?![ァ-ヶー])";
