# PRD — i-academy LMS

## Original problem statement
既存のモックアップ（https://venture-path-5.preview.emergentagent.com/）をベースに、フロントエンド・バックエンド・DBまで含めた実運用できるLMSに作り込んでください。大学生向けアントレプレナーシップ教育「i-academy」のLMS。学生が自分の「現在地」に合った講座を学び、振り返りを蓄積し、教員がその進捗とデータを確認する。
フェーズ：Phase 1 認証・ロール・プロフィール・DB基盤・シード / Phase 2 学生側（講座一覧・おすすめ・講座詳細・振り返り・おすすめ度・AIフィードバック） / Phase 3 フォーラム・相談・経年自己アセスメント / Phase 4 教員側（進捗ダッシュボード・振り返りデータCSV・おすすめ度・コンピテンシー評価・フォーラム・相談一覧） / Phase 5 管理機能（URL・資料登録、マスタ編集、教員メール登録、CSVバックアップ、テストデータ削除）・権限テスト・仕上げ。
ロール：学生/教員/管理者。教員・管理者は許可リストのみ。学生は自分のデータのみ。全データはMongoDB、履歴は上書きせず蓄積。マスタは初回シード後DBから表示。UIは日本語、モックのデザイン踏襲。各フェーズ後に確認、確認が済むまで次に進まない。（全文は会話ログ参照）

## User choices (defaults; user did not answer the intake)
Google（Emergent）＋登録済みメール/パスワード併用、AIはClaude（Emergent LLM key）、管理者 yoshida.rio.osaka21@gmail.com、資料はURL＋ファイル、Phase 1 から順に。

## Architecture
- backend: server.py / core.py（db・セッション認証・require_roles）/ seed.py + seed_data.py / routes/{auth,masters,student,teacher,admin}.py / scripts/{seed_test_accounts,purge_test_data}.py
- frontend: AuthContext, RequireAuth, AppShell（ヘッダー・タブ・学生/教員トグル）, pages: Landing, AuthCallback, Welcome, StudentProfile, TeacherStudents, AdminStaff, ComingSoon
- Sessions: opaque token cookie (7d) in user_sessions; teacher/admin roles re-synced from staff_allowlist on every request

## Personas
学生（大学生）/ 教員 / 管理者(developer)

## Implemented
- 2026-10-05 Phase 1: 認証（Google + パスワード、ロックアウト）、ロール判定、学生として始める、プロフィール＋同意（版・日時・履歴）、マスタシード（phases, personas 16, courses 16, competencies 7, rubric_levels 6, consent_documents）、教員の学習者一覧（簡易）、管理者の許可リスト管理、テストアカウント作成/削除スクリプト、README
- 2026-10-05 Phase 1 UI修正: 管理者を yoshida.rio.osaka21@gmail.com に変更、現在地を番号・括りなしの左右ポップアップjourneyに、ペルソナ/講座名を学生向け文言に（migrations で既存DBにも適用、元の文は description / academic_title に保持）
- 2026-10-05 Phase 2: 講座一覧（おすすめ・進捗）、イベント・関連講義一覧（admin API: POST/DELETE /api/admin/events）、講座詳細（学習コンテクスト・問い・あなたの考え保存・AIフィードバック Claude SSEストリーミング 1日30回上限・動画埋め込み・補足資料・ワークショップ）、振り返りモーダル（まとめ/進捗/星）と履歴
- 2026-10-05 講座一覧もjourney表示に（components/Journey.jsx 共通化）
- 2026-10-05 Phase 3: フォーラム（投稿3種・#講座・返信・教員バッジ、振り返り後ウィジェット）、相談（オンライン/対面、フォームURLリンク）、経年自己アセスメント（レーダー直近3回＋推移表）、最終成果物3種（版履歴）
- 2026-10-05 ルーブリック更新（comp-6 学生向け記述、comp-7「相反する価値に折り合いをつける」）migration rubric-v2
- 2026-10-05 Phase 4: 進捗ダッシュボード＋学生詳細、振り返りデータ（絞り込み・CSV）、おすすめ度集計、成果物ごとのコンピテンシー評価（教員のみ閲覧）、相談一覧ステータス管理、教員フォーラム
- 2026-10-05 振り返りCSVに「あなたの考え」列（振り返り時点の問いごと最新）
- 2026-10-05 Phase 5: 管理画面（イベント、講座編集＋資料URL/ファイルアップロード（Object Storage）、マスタ編集、AIプロンプト履歴、CSVバックアップ、テストデータ削除UI）、全ロール権限テスト
- 2026-10-05 修正: 管理者向けヘッダー「管理」トグル＋講座詳細の「この講座を編集」、講座1〜8にワークショップ（オプション）枠（has_workshop、migration workshop-option）、講座詳細をモック画像の配色・1カラム構成に変更
- 2026-10-05 教員の学生詳細に「自己アセスメント × 教員評価の比較」7角形チャート（最新の自己＝実線、成果物ごとの最新教員評価＝色違い破線、ホバーで成果物名・教員・日付・レベル表示、凡例ホバーで強調）を経年自己アセスメントの上に追加（components/teacher/CompareRadar.jsx）。管理CSVの self_assessments / teacher_assessments を学生名・実施回・コンピテンシー別列に展開
- 2026-10-07 Ver2.0 用語統一：学生→メンバー、教員→メンター（UI・DBロール名 member/mentor・APIパス /api/member, /api/mentor, /api/auth/start-member・画面URL /member, /mentor）。ロール定義 member/mentor/startup/admin（startupは定義のみ）。既存DBは migration role-rename-member-mentor で移行（同意文書・AIプロンプトの文言も置換）
- 2026-10-07 Phase 6 リソース：resources コレクション（種別5種・主催者・概要・対象・締切日・掲載状態）、メンバーの「リソース」ページ（種別絞り込み・締切が近い順・締切超過は「終了」）、講座一覧に締切が近いリソース、メンター・管理者のリソース管理（追加・編集・非表示、削除は管理者のみ）。events_links は migration で移行
- 2026-10-07 Phase 7+8＋メンバーによる評価：スタートアップ申請（ログイン→/startup で申請→管理者承認、承認まで非公開）、団体プロフィール・必要人材、メンバー公開プロフィール（member_public_profiles：匿名ID・興味分野・自己紹介・portfolioのみ。氏名・大学名・所属を含むと保存不可、URL注意書き）、公開設定（非公開／選んだスタートアップ／全承認済み、公開時に共有・非共有一覧と同意、日時・版を保存）、閲覧履歴、タグ一致によるおすすめ、双方向「興味あり」→マッチ、テキストのみのメッセージ（メンバーは終了・ブロック可、個人情報を含むと確認）、辞退は相手に表示しない、通報・管理者による確認／会話停止／スタートアップ一時停止・削除、タグマスタ管理、メンバーがメンター（相談完了後）・スタートアップ（マッチ後）を星1〜5で評価（管理者・全メンター・本人が閲覧、本人には匿名）、仲介のみの注意書き。スタートアップ向けAPIのPII非開示をテスト済み（iteration_9）
- 2026-10-08 Phase 9 インターン管理：internships / internship_status_history / internship_feedbacks。マッチ画面のチャット下に「インターン」パネル（面談調整を始める→開始日・期間の目安を登録してインターン中→双方が継続／終了を選択、双方継続のみ継続・どちらか終了で終了→終了後に任意の振り返りコメント（相手・メンター・管理者のみ閲覧）→再度面談調整も可）。メンターの学生詳細に「マッチ・インターン状況」（メッセージ本文なし）。テスト済み（iteration_10）

## Backlog
- P0 Phase 2: 講座一覧・おすすめ・講座詳細（ペルソナ文脈・問い・あなたの考え・AIフィードバック・動画・資料・ワークショップ・相談・振り返り/おすすめ度）、イベント・関連講義一覧
- P0 Phase 3: フォーラム、相談、経年自己アセスメント（レーダー/推移）、成果物
- P1 Phase 4: 教員ダッシュボード、振り返りCSV、おすすめ度集計、コンピテンシー評価履歴、相談ステータス
- P1 Phase 5: 管理画面（URL・資料・マスタ・AIプロンプト編集）、CSVバックアップ、テストデータ削除UI、権限テスト
- P2: 同意文書の正式文面（[要確認]）、講座ごとの学習コンテクスト文・紐づくコンピテンシー（未提供）

## Next tasks
ユーザー確認待ち：Phase 9。Ver2.0の仕様は一通り実装済み。残り：利用規約への「仲介のみ」明記、同意文書の正式文面、本番デプロイ。Ver2.0 Phase 7（スタートアップ申請・承認、メンバー匿名公開プロフィール member_public_profiles、公開設定・同意、閲覧履歴）→ Phase 8（マッチング・メッセージ）→ Phase 9（インターン管理）。各フェーズ完了ごとにユーザー確認を待つ。追加要望：メンバーがメンターを評価する仕組み（仕様未確定）。担当制なし（全メンターが全メンバーを閲覧）、スタートアップはGoogleログイン後に申請→管理者承認、「承認したスタートアップにだけ公開」はメンバーが一覧からチェック選択。本番デプロイ、同意文書の正式文面。
