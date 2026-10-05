# i-academy LMS

大学生向けアントレプレナーシップ教育「i-academy」の学習管理システム。
構成：React (CRA + craco + Tailwind + shadcn/ui) / FastAPI / MongoDB (motor)

## 実装状況
- [x] Phase 1：認証・ロール・プロフィール・DB基盤・シードデータ
- [x] Phase 2：学生側（講座一覧・おすすめ・講座詳細・振り返り・おすすめ度）
- [x] Phase 3：フォーラム・相談・経年自己アセスメント（＋最終成果物）
- [x] Phase 4：教員側ダッシュボード・データ閲覧・コンピテンシー評価
- [x] Phase 5：管理機能・権限テスト・仕上げ

## 起動方法（ローカル）
```bash
# backend
cd backend
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
# frontend
cd frontend
yarn install
yarn start
```
起動時にインデックス作成とマスタのシード投入（未投入のものだけ）を自動実行します。DB上で編集したマスタは上書きされません。

## 環境変数
### backend/.env
| 変数 | 説明 |
|---|---|
| MONGO_URL | MongoDB 接続文字列 |
| DB_NAME | DB名（開発と本番で別のDBを使うこと） |
| CORS_ORIGINS | 許可するオリジン（カンマ区切り） |
| ADMIN_EMAILS | 初期管理者（教員+管理者）として許可リストに投入するメール（カンマ区切り） |
| TEST_ACCOUNT_PASSWORD | テストアカウント作成スクリプト用パスワード（開発環境のみ） |
| EMERGENT_LLM_KEY | AIフィードバック用（サーバー側のみ） |
| LLM_PROVIDER / LLM_MODEL | AIのプロバイダ・モデル（既定 anthropic / claude-sonnet-5-5） |

### frontend/.env
| 変数 | 説明 |
|---|---|
| REACT_APP_BACKEND_URL | バックエンドのURL（APIは `/api` 配下） |

## 認証・権限
- Googleログイン（Emergent管理OAuth）と、登録済みアカウントのメール/パスワードログイン（bcryptハッシュ、5回失敗で15分ロック）。一般向けの新規パスワード登録はありません。
- セッションは httpOnly / Secure Cookie（7日間）。
- ロール：`student`（ログイン後に本人が「学生として始める」で付与）、`teacher` / `admin`（`staff_allowlist` に登録されたメールのみ。リクエストごとにサーバー側で再判定）。
- APIはすべて `require_roles` 依存関数でロールを確認します。

## DB構成（MongoDB コレクション）
| コレクション | 内容 |
|---|---|
| users | id, email, name, roles[], auth_provider, password_hash(テストのみ), is_test |
| user_sessions | セッション（TTLインデックスで自動失効） |
| login_attempts | ログイン失敗回数（ブルートフォース対策） |
| staff_allowlist | 教員・管理者の許可リスト（email, roles） |
| student_profiles | 名前・所属・persona_id（現在地）・悩み・同意日時・同意バージョン |
| student_profile_history | プロフィール保存ごとのスナップショット（上書きしない履歴） |
| consent_records | 同意の記録（同意日時・版） |
| consent_documents | 同意文書（version, text, is_current） |
| phases | フェーズマスタ（Pre-i-academy / i-academy） |
| personas | 現在地（ペルソナ）マスタ P01〜P16 |
| courses | 講座マスタ（phase, order, 問い[], キーワード, persona_id, 動画URL, ワークショップURL 等） |
| competencies | コンピテンシー①〜⑦と6段階の記述文 |
| rubric_levels | 発達段階（認識／省察／問い直し／構想／実践／変容） |
| ai_prompts | AIフィードバックのシステムプロンプト（id=default）。講座ごとの追加指示は courses.ai_prompt |
| events_links | イベント・関連講義（kind: event/lecture, title, url） |
| course_materials | 補足資料（course_id, kind: link/file, title, url, storage_path, is_deleted）。ファイルは Emergent Object Storage に保存し /api/materials/{id}/file で認証付き配信 |
| ai_prompt_history | AI共通プロンプトの変更前の版 |
| learner_entries | 「あなたの考え」の記入履歴 |
| ai_feedbacks | AIフィードバックの入力・応答・モデル |
| reflections | 振り返り（summary, level 30/50/80/100） |
| course_ratings | おすすめ度（1〜5、reflection_idで紐づけ） |
| migrations | 適用済みデータ移行の記録 |
| forum_posts | フォーラム投稿（kind: learning/ichallenge/idea, course_id, author_role） |
| forum_comments | 返信（post_id, author_role） |
| consultations | 相談（mode: online/offline, content, status, status_history） |
| self_assessments | 自己アセスメント（実施ごとに1件、answers[competency_id, level_id]） |
| deliverables | 成果物（kind, url, text。保存ごとに新版を追加） |
| teacher_assessments | 教員によるコンピテンシー評価（student_id, deliverable_kind, deliverable_id, answers, comment, teacher_id）。学生向けAPIからは返さない |

## 管理者機能（/admin、admin ロールのみ）
教員・管理者の許可リスト、イベント・関連講義、講座マスタ（問い・動画・資料・ワークショップ/相談フォームURL・AI追加指示）、現在地・コンピテンシー・発達段階マスタ、AI共通プロンプト、CSVバックアップ（13コレクション）、テストデータ削除（名前完全一致／テストアカウント。ADMIN_EMAILS と実行者は保護）

## テストデータ
```bash
cd backend
python -m scripts.seed_test_accounts          # テスト用アカウント作成（is_test=true）
python -m scripts.purge_test_data             # 対象件数の確認のみ
python -m scripts.purge_test_data --yes       # is_test ユーザーと関連データを削除
python -m scripts.purge_test_data --name 最終確認 --name ddd --yes   # 名前一致のダミーも削除
```
本番DBではテストアカウントスクリプトを実行しないでください。
