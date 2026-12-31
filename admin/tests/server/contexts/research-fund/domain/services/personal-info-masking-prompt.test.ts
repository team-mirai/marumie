import {
  buildPersonalInfoMaskingPrompt,
  buildPersonalInfoTextSelectionPrompt,
  formatReadLines,
} from "@/server/contexts/research-fund/domain/services/personal-info-masking-prompt";

function section(prompt: string, title: string): string {
  const start = prompt.indexOf(`■ ${title}`);
  const next = prompt.indexOf("■ ", start + 1);
  return prompt.slice(start, next === -1 ? undefined : next);
}

describe("buildPersonalInfoMaskingPrompt", () => {
  it("画像の大きさと、塗る対象・塗らない対象を含む", () => {
    const prompt = buildPersonalInfoMaskingPrompt(800, 1200);

    expect(prompt).toContain("幅 800 画素 × 高さ 1200 画素");
    expect(prompt).toContain("議員本人の電話番号");
    expect(prompt).toContain("店舗・事業者・発行元");
  });

  it("宛先が議員会館の住所を、郵便番号・所在地・会館名・部屋番号まで塗らない対象に含む", () => {
    const notMasked = section(buildPersonalInfoMaskingPrompt(800, 1200), "塗らない対象");

    expect(notMasked).toContain("議員会館の住所");
    expect(notMasked).toContain("衆議院第一議員会館");
    expect(notMasked).toContain("衆議院第二議員会館");
    expect(notMasked).toContain("参議院議員会館");
    expect(notMasked).toContain("郵便番号・所在地・会館名・部屋番号");
  });

  it("議員会館以外の議員の住所と個人の住所は、塗る対象のまま", () => {
    const masked = section(buildPersonalInfoMaskingPrompt(800, 1200), "塗る対象");

    expect(masked).toContain("議員本人の住所（自宅・議員宿舎など");
    expect(masked).toContain("議員以外の個人（宿泊者・同行者・送付先の個人など）の住所・電話番号・郵便番号");
  });

  it("議員本人の電話番号は塗る対象のまま、議員会館の電話番号は塗らない対象に改める", () => {
    const prompt = buildPersonalInfoMaskingPrompt(800, 1200);
    const masked = section(prompt, "塗る対象");
    const notMasked = section(prompt, "塗らない対象");

    expect(masked).toContain("議員本人の電話番号");
    expect(masked).toContain("ただし議員会館の電話番号は除く");
    expect(masked).not.toContain("宛先が議員会館でも電話番号は塗る");
    expect(notMasked).toContain("議員会館の電話番号");
  });

  it("線引きの原則として、お金の使い道は見せ、悪用されうる情報は隠すことを含む", () => {
    const principle = section(buildPersonalInfoMaskingPrompt(800, 1200), "線引きの原則");

    expect(principle).toContain("お金の使い道");
    expect(principle).toContain("なりすまし・不正アクセス・個人の特定");
  });

  it("カード番号は一部しか見えなくても塗り、カード名義も塗る対象に含む", () => {
    const masked = section(buildPersonalInfoMaskingPrompt(800, 1200), "塗る対象");

    expect(masked).toContain("カード番号。一部しか見えていなくても塗る");
    expect(masked).toContain("末尾 4 桁だけの形");
    expect(masked).toContain("先頭 6 桁と末尾 4 桁が見える形");
    expect(masked).toContain("「*」や「X」で一部が伏せられた形");
    expect(masked).toContain("カード名義（ローマ字の表記を含む）");
  });

  it.each([
    "口座番号（発行元の口座・宛先の口座のどちらのものかを問わない）",
    "予約番号・航空券番号・照会番号・予約注文番号",
    "RESERVATION CODE",
    "契約番号・顧客番号",
    "お客様番号",
    "お客さま番号",
    "会員番号",
    "Agreement No.",
    "機器のシリアル番号",
    "ログイン ID",
    "書類や取引を特定する番号（発行番号・領収書番号・請求書番号・請求番号・注文番号・伝票番号・受付番号・承認番号・お問い合わせ番号・送り状番号・追跡番号など",
    "「Invoice No.」「Receipt No.」「Order No.」",
    "議員の自宅周辺だと分かる地名（タクシーの乗車地・降車地など）",
    "取引先の社員のフルネーム",
    "取扱担当者",
    "出納責任者",
  ])("塗る対象に「%s」を含む", (item) => {
    const masked = section(buildPersonalInfoMaskingPrompt(800, 1200), "塗る対象");

    expect(masked).toContain(item);
  });

  it.each([
    "口座の残高（「お取引後の残高」など）",
    "ホテルの部屋番号",
    "手書きのメモ、事務所が作った添付書類（内訳書など）",
    "会社の住所と電話番号",
    "取引先の担当者の姓だけの表記",
    "インボイスの登録番号（T＋13 桁）・法人番号・店番号・レジ番号・便名・列車名・商品の型番",
    "事務所が付けた領収書等番号",
  ])("塗らない対象に「%s」を含む", (item) => {
    const prompt = buildPersonalInfoMaskingPrompt(800, 1200);

    expect(section(prompt, "塗らない対象")).toContain(item);
    expect(section(prompt, "塗る対象")).not.toContain(item);
  });

  it("矩形は値の文字列だけを囲み、同じ行の見出し・金額・日付を含めない", () => {
    const output = section(buildPersonalInfoMaskingPrompt(800, 1200), "出力");

    expect(output).toContain("矩形は塗る値の文字列だけを囲み、同じ行にある見出し・金額・日付を含めない");
    expect(output).toContain("請求番号だけを塗り、金額は残す");
  });

  it("1 ページに複数の領収書が並ぶときも、1 枚ずつ同じ決まりをかける", () => {
    const output = section(buildPersonalInfoMaskingPrompt(800, 1200), "出力");

    expect(output).toContain("1 ページに複数の領収書が並ぶスキャンでも、領収書 1 枚ずつに同じ決まりをかける");
  });

  it("議員会館の住所は、迷うものとして塗る側に倒さず、他の住所と並ぶときは議員会館の住所だけを塗らない", () => {
    const output = section(buildPersonalInfoMaskingPrompt(800, 1200), "出力");

    expect(output).toContain("発行元の情報と議員会館の住所・電話番号は塗らない");
    expect(output).toContain("議員会館の住所だけを塗らず、それ以外の住所は塗る");
  });

  it("追加の指示が無ければ、追加の指示の節を含まない", () => {
    expect(buildPersonalInfoMaskingPrompt(800, 1200)).not.toContain("追加の指示");
    expect(buildPersonalInfoMaskingPrompt(800, 1200, null)).not.toContain("追加の指示");
  });

  it("追加の指示を、塗らない対象より優先し、出力の形式は変えないよう添える", () => {
    const prompt = buildPersonalInfoMaskingPrompt(800, 1200, "注文者の氏名もマスクして");
    const extra = section(prompt, "この書類への追加の指示");

    expect(extra).toContain("<instruction>\n注文者の氏名もマスクして\n</instruction>");
    expect(extra).toContain("「塗る対象」「塗らない対象」");
    expect(extra).toContain("より優先する");
    expect(extra).toContain("出力の形式");
    expect(section(prompt, "出力")).toContain("発行元の情報と議員会館の住所・電話番号は塗らない");
    expect(prompt.indexOf("■ 出力")).toBeLessThan(prompt.indexOf("■ この書類への追加の指示"));
  });
});

describe("buildPersonalInfoTextSelectionPrompt", () => {
  it("塗る対象・塗らない対象は、座標で答えさせるプロンプトと同じ線引きを使う", () => {
    const prompt = buildPersonalInfoTextSelectionPrompt();
    const legacy = buildPersonalInfoMaskingPrompt(800, 1200);

    for (const title of ["線引きの原則", "塗る対象", "塗らない対象"])
      expect(section(prompt, title)).toBe(section(legacy, title));
  });

  it("座標は答えさせず、読み取った行の番号と、その行から値だけを抜き出した文字列を答えさせる", () => {
    const output = section(buildPersonalInfoTextSelectionPrompt(), "出力");

    expect(output).not.toContain("画素");
    expect(output).toContain("line は値を含む行の番号、text は塗る値の文字列");
    expect(output).toContain("行に書かれているとおりに写す");
    expect(output).toContain("同じ行にある見出し・金額・日付を含めない");
    expect(output).toContain("text は「INV-0001」だけにする");
  });

  it("読み取れていない塗る対象は、行を null にして答えさせる（漏らさないため）", () => {
    expect(section(buildPersonalInfoTextSelectionPrompt(), "出力")).toContain("line を null にし");
  });

  it("追加の指示を添えても、行番号と文字列の決め方は変えないよう伝える", () => {
    const extra = section(buildPersonalInfoTextSelectionPrompt("注文者の氏名もマスクして"), "この書類への追加の指示");

    expect(extra).toContain("<instruction>\n注文者の氏名もマスクして\n</instruction>");
    expect(extra).toContain("targets の行番号と文字列の決め方");
  });
});

describe("formatReadLines", () => {
  it("読み取った行に 1 から番号を付けて並べる", () => {
    expect(formatReadLines(["電話番号", "090-1234-5678"])).toBe("<lines>\n[1] 電話番号\n[2] 090-1234-5678\n</lines>");
  });

  it("読み取れた文字が無いときはそう伝える", () => {
    expect(formatReadLines([])).toBe("<lines>\n（読み取れた文字はありません）\n</lines>");
  });
});
