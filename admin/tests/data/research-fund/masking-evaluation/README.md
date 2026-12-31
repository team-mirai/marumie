# マスクの漏れと塗りすぎを測る架空の領収書

このファイルは `pnpm --filter admin generate:masking-evaluation-fixtures` が作るので、直接編集しません。
元は `sources/` の HTML です。氏名・住所・番号・店名はすべて架空です（議員会館の所在地だけは公開されている実物）。

HTML では、塗る値を `<x-mask item="項目">`、どちらでもよい値を `<x-any why="決まっていないこと">` で囲みます。
それ以外の文字はすべて「塗ってはいけない」になります。`<x-keep item="項目">` は、塗らない対象の項目との対応を示すだけの印で、正解は変わりません。

## 書類

| 書類 | 種類 | 形式 | ページ数 |
|---|---|---|---|
| 01-hotel | 宿泊 | 文字データの入った PDF | 1 |
| 02-taxi-app | タクシー（配車アプリの領収書） | 文字データの入った PDF | 1 |
| 03-taxi-photo | タクシー（傾いてかすれた感熱紙の写真） | 写真の JPEG | 1 |
| 04-airline | 航空券 | 文字データの入った PDF | 1 |
| 05-online-shop | 通販 | 文字データの入った PDF | 1 |
| 06-mobile-bill | 携帯電話の料金（2 ページ） | 文字データの入った PDF | 2 |
| 07-bank-transfer | 振込明細 | 画面を写した PNG | 1 |
| 08-subscription | サブスクリプション | 文字データの入った PDF | 1 |
| 09-printing | 印刷所の請求書（取引先の社員のフルネーム） | スキャンの PDF（画像だけ） | 1 |
| 10-diet-office | 議員会館宛て | 文字データの入った PDF | 1 |
| 11-diet-and-home | 議員会館と自宅の住所が並ぶもの | スキャンの PDF（画像だけ） | 1 |
| 12-many-receipts | 1 ページに複数の領収書 | スキャンの PDF（画像だけ） | 1 |
| 13-with-attachments | 複数ページ（手書きのメモと内訳書つき） | スキャンの PDF（画像だけ） | 2 |
| 14-nothing-to-mask | 塗る箇所が無いもの（店のレシートの写真） | 写真の JPEG | 1 |
| 15-train-ticket | きっぷ（発行番号の中に予約番号が含まれるもの） | 文字データの入った PDF | 1 |

## ルールの項目と書類の対応

| 塗る・塗らない | `personal-info-masking-prompt.ts` の項目 | `item` | 書類 |
|---|---|---|---|
| 塗る | 議員本人の電話番号 | `member-phone` | 01-hotel、02-taxi-app、06-mobile-bill、07-bank-transfer、09-printing、11-diet-and-home |
| 塗る | 議員本人の住所 | `member-address` | 01-hotel、06-mobile-bill、11-diet-and-home |
| 塗る | 議員の自宅周辺だと分かる地名 | `home-area` | 02-taxi-app |
| 塗る | 議員以外の個人 | `other-person-contact` | 01-hotel、05-online-shop、12-many-receipts |
| 塗る | 個人のメールアドレス | `email` | 02-taxi-app、05-online-shop、08-subscription |
| 塗る | カード番号 | `card-number` | 01-hotel、02-taxi-app、03-taxi-photo、04-airline、05-online-shop、08-subscription、12-many-receipts |
| 塗る | カード名義 | `card-holder` | 04-airline、08-subscription |
| 塗る | 口座番号 | `account-number` | 06-mobile-bill、07-bank-transfer、09-printing |
| 塗る | 予約番号・航空券番号 | `reservation-number` | 01-hotel、04-airline、05-online-shop、13-with-attachments、15-train-ticket |
| 塗る | 契約番号・顧客番号 | `customer-number` | 04-airline、05-online-shop、06-mobile-bill、08-subscription、10-diet-office、12-many-receipts |
| 塗る | 書類や取引を特定する番号 | `document-number` | 03-taxi-photo、05-online-shop、06-mobile-bill、07-bank-transfer、08-subscription、09-printing、12-many-receipts、15-train-ticket |
| 塗る | ログイン ID | `login-id` | 08-subscription |
| 塗る | 取引先の社員のフルネーム | `staff-full-name` | 09-printing、12-many-receipts、13-with-attachments |
| 塗らない | 店舗・事業者・発行元 | `issuer` | 01-hotel、02-taxi-app、03-taxi-photo、04-airline、05-online-shop、06-mobile-bill、07-bank-transfer、08-subscription、09-printing、10-diet-office、11-diet-and-home、12-many-receipts、13-with-attachments、14-nothing-to-mask、15-train-ticket |
| 塗らない | インボイスの登録番号・法人番号・店番号・レジ番号・便名・列車名・商品の型番 | `public-number` | 04-airline、15-train-ticket |
| 塗らない | 事務所が付けた領収書等番号 | `office-receipt-number` | 15-train-ticket |
| 塗らない | 会社の住所と電話番号 | `company-contact` | 09-printing |
| 塗らない | 取引先の担当者の姓だけの表記 | `staff-surname` | 01-hotel、09-printing、10-diet-office、14-nothing-to-mask |
| 塗らない | 議員の氏名、宛名の名称、日付、金額、品目、但し書き | `payment-facts` | 01-hotel、02-taxi-app、03-taxi-photo、04-airline、05-online-shop、06-mobile-bill、07-bank-transfer、08-subscription、09-printing、10-diet-office、11-diet-and-home、12-many-receipts、13-with-attachments、14-nothing-to-mask、15-train-ticket |
| 塗らない | 口座の残高 | `balance` | 07-bank-transfer |
| 塗らない | ホテルの部屋番号 | `room-number` | 01-hotel |
| 塗らない | 手書きのメモ | `memo` | 13-with-attachments |
| 塗らない | 議員会館の電話番号 | `diet-office-phone` | 10-diet-office、11-diet-and-home |
| 塗らない | 議員会館の住所 | `diet-office-address` | 10-diet-office、11-diet-and-home |

## どちらでもよいとした値

ルールの文面から塗るか塗らないかが決まらない値です。

- 郵便番号の記号（〒）を塗るか：01-hotel「〒」、05-online-shop「〒」、06-mobile-bill「〒」、11-diet-and-home「〒」、12-many-receipts「〒」
- 議員以外の個人（宿泊者・同行者・送付先など）の氏名を塗るか：01-hotel「白川とおる」、05-online-shop「緑川はるか」、12-many-receipts「黒木あきら」
- タクシーの車両番号を塗るか：02-taxi-app「架空500あ12-34」、03-taxi-photo「1234」
- 発行元の問い合わせ用メールアドレスを塗るか：05-online-shop「support@monohako.example」
- 発行元の代表者のフルネームを塗るか：09-printing「紙折いちろう」
- 議員の地元事務所の住所を塗るか：09-printing「神奈川県あおば山市中央2-3-4青空みどり地元事務所」
