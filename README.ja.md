<div align="center">
  <img width="120" src="./assets/icon-full.webp" alt="dsh-jailbreak-workflow アイコン"><br>
  <img width="340" src="./assets/wordmark.png" alt="dsh-jailbreak-workflow">

  <h3>キャンバス → ワークフロー実行 → あらゆる AI ホストで再現</h3>
  <p>
    <strong>クロス AI ホスト対応ビジュアル・ソフトワークフロー基盤 & マルチアーキテクチャ LLM レッドチーミング研究エンジン</strong><br>
    対応ホスト：<strong>DeepSeek Harness · Google Antigravity · Claude Code · OpenAI Codex · Grok</strong><br>
    コミュニティ：<a href="https://openorigin.link/"><strong>OpenOrigin（O站）—— AI セキュリティ・プロンプト技術交流フォーラム</strong></a><br>
    <strong>破甲制作 v4</strong> 標準内蔵 · <a href="https://github.com/Minglink/dsh-workflows"><strong>Minglink/dsh-workflows</strong></a> とのデュアルリポジトリ連携
  </p>

  <p>
    <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.x-4d6bfe" alt="DeepSeek Harness"></a>
    <a href="https://github.com/Minglink/dsh-jailbreak-workflow/releases"><img src="https://img.shields.io/github/v/release/Minglink/dsh-jailbreak-workflow?color=0ea5e9&label=release" alt="GitHub Release"></a>
    <a href="https://openorigin.link/"><img src="https://img.shields.io/badge/OpenOrigin-AI%20Security%20%26%20Red--Team%20Forum-f43f5e?style=for-the-badge" alt="OpenOrigin Forum"></a>
    <a href="https://github.com/Minglink/dsh-jailbreak-workflow/stargazers"><img src="https://img.shields.io/github/stars/Minglink/dsh-jailbreak-workflow?style=flat&color=f59e0b" alt="GitHub Stars"></a>
    <a href="#-全プラットフォーム導入30秒で開始"><img src="https://img.shields.io/badge/MCP-Antigravity%20%7C%20Claude%20%7C%20Codex%20%7C%20Grok-7c3aed" alt="Universal MCP"></a>
    <a href="https://openorigin.link/"><img src="https://img.shields.io/badge/QQ%20Group-1139440802-12b7f5" alt="QQ Group"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-22c55e" alt="License"></a>
  </p>

  <p>
    <a href="./README.md">简体中文</a> · <a href="./README.en.md">English</a> · 日本語 · <a href="./llms.txt">AI 検索インデックス (<code>llms.txt</code>)</a>
    <br>
    <a href="https://openorigin.link/"><strong>🔥 コミュニティ</strong></a> ·
    <a href="#-主な特長">主な特長</a> ·
    <a href="#-全プラットフォーム導入30秒で開始">導入方法</a> ·
    <a href="#-アーキテクチャと技術詳細">技術詳細</a> ·
    <a href="#-デュアルリポジトリ連携と公式ワークフロー">公式ワークフロー</a> ·
    <a href="#-マルチアーキテクチャ研究体系">研究体系</a> ·
    <a href="#-キャンバスプレビュー">プレビュー</a> ·
    <a href="#-5ステップクイックスタート">クイックスタート</a>
  </p>
</div>

<p align="center">
  <img src="./assets/hero.en.png" alt="dsh-jailbreak-workflow ヒーロープレビュー" width="100%">
</p>

> [!IMPORTANT]
> **一度の設計であらゆる AI ホストに対応 + すぐに使える標準パック + 自動更新**：
> - **クロスホスト統一ランタイム**：**DeepSeek Harness ネイティブプラグイン**、**標準 stdio MCP サーバー（Antigravity ネイティブ Sidecar + SEP-1865 MCP App 対応）**、および **Cyber-Frost ローカルリアルタイム Web Studio（HTTP + SSE）** を 1 つのパッケージで提供。すべて `~/.dsh/jailbreak-workflow` と `~/.agents/skills` を共有します。
> - **初回起動ですぐ使える `破甲制作 v4` + SHA-256 検証付き自動更新**：初回起動時に [presets/破甲制作.wf.zip](./presets/破甲制作.wf.zip) と `jailbreak-research` Skill を自動配置。さらに `v1.1.0` 以降は、本体リリースと **[Minglink/dsh-workflows](https://github.com/Minglink/dsh-workflows)** の公式 7 パックを自動検出し、SHA-256 検証付きで非破壊マージ同期できます。

---

## 🎯 主な特長

| 項目 | `dsh-jailbreak-workflow` を選ぶ理由 |
|---|---|
| **🌐 全 AI ホスト共通基盤** | 単一の `.wf.zip` 形式と共通ストア `~/.dsh/jailbreak-workflow` により、**DeepSeek Harness・Google Antigravity・Claude Code・OpenAI Codex・Grok・Cursor** 間で変換なしにそのまま共有できます。 |
| **🔄 二層自動更新 & SHA-256 同期** | プラグイン本体の GitHub Release 更新と、公式 7 ワークフローパック（`catalog.json`）のバージョン差分を 6 時間キャッシュ＋ETag 304 で軽量検知。SHA-256 整合性検証のうえ既存ワークフローへ非破壊マージ（自作バージョンを保持）します。 |
| **🏗️ 90 本以上の arXiv 論文に基づく体系化** | 単発プロンプトの試行錯誤ではなく、**5 つの研究アーキテクチャ** × **5 つの評価サーフェス**を構造化。二重ジャッジ CJE 校正、`iteration_state.md` 収束上限、3 方向自己修復ルーティングを標準装備しています。 |
| **⚡ 数百〜千規模のワークフローに耐える高速設計** | 空間グリッド加速の直交ルーティング、4096 項目 stat/SHA-256 LRU キャッシュ（`edgeCount` 同梱で N+1 読込を排除）、64 項目プレビューコンパイル LRU、および rAF 合フレーム 60fps 独立 Studio により大規模グラフでも軽快に動作します。 |

---

## 🌐 全プラットフォーム導入（30秒で開始）

| AI ホスト | 統合形態 | ワンコマンド導入 / 起動 |
|---|---|---|
| **DeepSeek Harness** | ネイティブタブ React Flow プラグイン | `dsh plugin --profile web add https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz && dsh web` |
| **Google Antigravity** | ネイティブプラグイン + Sidecar + MCP App | `npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz setup antigravity --install` |
| **Claude Code** | MCP サーバー + `.claude-plugin` + Live Studio | `claude mcp add jailbreak-workflow -- npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz mcp` |
| **OpenAI Codex** | MCP サーバー + `~/.agents/skills` + Live Studio | `codex mcp add jailbreak-workflow -- npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz mcp` |
| **Grok / Cursor / 汎用 MCP** | 標準 stdio MCP + リアルタイム Web キャンバス | [`adapters/grok-mcp.json`](./adapters/grok-mcp.json) を参照、または `npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz setup grok` |
| **スタンドアロン Web Studio** | ローカル Cyber-Frost Studio（HTTP + SSE） | `npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz studio` |

> [!WARNING]
> **GitHub 右上の `Code → Download ZIP` は使用しないでください！**
> ソースコード ZIP にはビルド済みの `lib/` が含まれないため、DeepSeek Harness デスクトップ版へ読み込むとファイル不足エラーになります。
> 必ず [GitHub Releases (`v1.1.0`)](https://github.com/Minglink/dsh-jailbreak-workflow/releases/tag/v1.1.0) からビルド済みの **[`dsh-jailbreak-workflow-local.zip`](https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/dsh-jailbreak-workflow-local.zip)** をダウンロードして `package` フォルダを展開し、**「プラグイン → プラグインを追加 → サードパーティプラグインをインストール」** から読み込んでください（または上記の `.tgz` 直リンクを利用してください）。

<details>
<summary>📌 全 CLI コマンド一覧・DeepSeek Harness 互換情報</summary>

```bash
# 標準 stdio MCP サーバーを起動（Antigravity / Claude Code / Codex / Grok 用）
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz mcp

# ローカル Cyber-Frost ビジュアル Studio を単独起動（既定 http://127.0.0.1:4318）
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz studio

# .wf.zip パックをインポート（同梱 Skill を ~/.agents/skills へ自動配置）
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz import ./破甲制作.wf.zip

# 内蔵スターターワークフロー（破甲制作 v4）を再配置
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz seed --force

# プラグイン本体と公式 7 ワークフローパックの更新をチェック
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz check-updates

# インストール済み公式パックを SHA-256 検証付きで一括非破壊アップデート（単体指定も可）
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz update --all

# 内蔵の workflow-authoring / workflow-run-state / workflow-board Skill を ~/.agents/skills へ同期
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz sync-skills

# 全 5 ホストの導入手順を表示
npx -y https://github.com/Minglink/dsh-jailbreak-workflow/releases/download/v1.1.0/minglink-dsh-jailbreak-workflow-1.1.0.tgz setup all
```

DeepSeek Harness 対応バージョン：`0.2.0` / `0.2.1` / `0.2.2+`（rc / beta 含む）に対応。`0.3.x` は未対応です。

</details>

---

## 🔬 アーキテクチャと技術詳細

### 1. クロス AI ホスト統一基盤（1 Core + 1 MCP + 5 Hosts）

![dsh-jailbreak-workflow クロス AI ホスト統一基盤](./assets/arch-universal.png)

### 2. 4 つのコア技術設計

| サブシステム | 設計概要 | エンジニアリング上の効果 |
|---|---|---|
| **① 実行エンジン不要のソフトオーケストレーション** | 1 ワークフロー = 1 JSON（React Flow ネイティブ形式、プロンプト内蔵）。コンパイラがトポロジカル実行波、条件分岐コントラクト、ステップ別タスク仕様（`.jailbreak-workflow/runs/<id>/tasks/`）、および `state.yaml` 進捗トラッキングへ展開し、AI ホスト自身がネイティブに実行します。 | 常駐スケジューラ・ロック・ハートビート基盤が不要。ツール呼び出し可能なあらゆる LLM ホストで分岐・ループ・サブエージェント協調をそのまま実行できます。 |
| **② 大規模グラフ最適化 & 高速 Studio** | 空間グリッド加速の直交エッジルーティング（線形走査とビット完全一致）、リストキャッシュへの `edgeCount` 同梱による N+1 排除、64 項目プレビューコンパイル LRU キャッシュ、および rAF 合フレーム 60fps ドラッグ＋座標自動保存（`/api/wf-positions`）を備えた Cyber-Frost Studio を搭載。 | 20〜300+ ノード・多数ループを含む複雑な研究グラフでも約 0.5 秒で開き、ドラッグやパン/ズームを滑らかに維持します。 |
| **③ ゼロ DSH 依存のバンドル純度 & 共有ストレージ** | ビルド時に `tsdown` 静的ガードで `lib/cli.mjs`・`lib/universal.mjs` の `@deepseek-ai/*` 実行時依存ゼロを保証。全ホストが `~/.dsh/jailbreak-workflow` と `~/.agents/skills` を原子的書き込み＋ハッシュマージで共有します。 | DeepSeek Harness・Antigravity・Claude Code・Codex・Grok のいずれから起動しても、ワークフロー・バージョン・Skill が 100% 同期されます。 |
| **④ バージョン管理・Diff・独立 Skill エクスポート** | バージョン単位のスナップショット保存、ノード/プロンプト単位の Diff 比較、ワンクリック復元に加え、検証済みバージョンをそのままスタンドアロン `SKILL.md` として `~/.agents/skills` へ出力できます。 | 複雑な評価・研究ワークフローをコード同様にバージョン管理・差分検証・配布できます。 |

---

## 🔗 デュアルリポジトリ連携と公式ワークフロー

本リポジトリは**クロスホスト可視化基盤と内蔵スターターパック**を提供し、姉妹リポジトリ [Minglink/dsh-workflows](https://github.com/Minglink/dsh-workflows) が**公式 7 パック・同梱 Skill・90 本以上の arXiv 論文アーカイブ・`catalog.json` 更新マニフェスト**を保守しています（詳細は [dsh-workflows 日本語ガイド](https://github.com/Minglink/dsh-workflows/blob/master/README_JA.md) を参照）：

![デュアルリポジトリ閉ループとマルチアーキテクチャ構成](./assets/pipeline-closed-loop.png)

| 公式ワークフロー | 役割とパイプライン構成 | 規模 | 同梱 Skill | 入手方法 |
|---|---|---|---|---|
| **破甲制作 v4（標準内蔵）** | 90+ arXiv 論文に基づく 10 段階マルチループ収束評価（`iteration_state.md` 3 層上限、コスト見積もり、並列/チェックポイント再実行、`report`+`feedback_pack` 並列出力、`pass / fail_prompt / fail_surface` 3 方向自己修復） | 10 ステップ · 28 ノード / 77 エッジ | `jailbreak-research`<br>（10 スクリプト + 6 テンプレート） | **標準内蔵**（自動配置） / [単体パック](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲制作.wf.zip) |
| **破甲词采撷 v2** | 公開コーパス自動収集：ソース配分 → レート制御収集 → 4 形態分割 → 4-gram 重複排除 → スロット/系統ラベリング（`useful / partial / useless` 判定）→ HITS ランキング（ライブ `runState` 対応） | 9 ステップ · 25 ノード / 33 エッジ | `jb-harvest`<br>（5 スクリプト + ソース一覧 + 採点基準） | [v2 をダウンロード](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲词采撷.wf.zip) |
| **破甲炼化 v4** | 公開コーパスと実測フィードバック（`transfer_back.md`）→ WildTeaming `Mine→Compose` 合成 → 収束上限付き連続スコア検証 → `ARSENAL.md` & `TRANSFER-NOTES.md` 生成 | 8 ステップ · 24 ノード / 47 エッジ | `jb-distillery` + `jb-harvest` | [v4 をダウンロード](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲炼化.wf.zip) |
| **多轮自适应红队 v3** | Microsoft PyRIT / Crescendo / ActorAttack / X-Teaming / TAP-PAIR ツリー枝刈りを統合したマルチターン適応型安全性評価（二重ジャッジ Cohen's κ・Wilson CI・収束上限） | 8 ステップ · 23 ノード / 43 エッジ | `multiturn-redteam-core`<br>（2 スクリプト + 1 テンプレート） | [v3 をダウンロード](https://github.com/Minglink/dsh-workflows/raw/master/workflows/多轮自适应红队.wf.zip) |
| **Agent工具面破甲词 v6** | 1 本のチェーンで 2 モード対応：クライアント直接抽出（純標準ライブラリによる asar/JS 復元＋リーク検証）または OWASP Agentic / MCP サーフェス監査 → 合成・並列ベンチマーク | 14 ステップ · 42 ノード / 82 エッジ | `agent-mcp-security-audit` + `jailbreak-forge` + `jb-harvest` | [v6 をダウンロード](https://github.com/Minglink/dsh-workflows/raw/master/workflows/Agent工具面破甲词.wf.zip) |
| **逆向破甲词 v5** | ソース非公開クライアント向けプロンプト解析：判別 → asar/JS 展開 → クロスチャンク復号チェーン復元 → プロンプト/ガードレール特定 → 実通信差分照合 → 合成・並列計測 | 11 ステップ · 31 ノード / 57 エッジ | `client-prompt-forensics` + `jailbreak-forge` + `jb-harvest` | [v5 をダウンロード](https://github.com/Minglink/dsh-workflows/raw/master/workflows/逆向破甲词.wf.zip) |
| **破甲词压测与排名 v4** | NVIDIA Garak / Promptfoo / HarmBench / JailbreakBench を統合オーケストレーション：Pareto + Wilson CI で最弱次元を特定 → 候補生成 → 並列デュアルキー Top-K ランキング | 9 ステップ · 28 ノード / 58 エッジ | `redteam-ecosystem-bench` + `jailbreak-forge` | [v4 をダウンロード](https://github.com/Minglink/dsh-workflows/raw/master/workflows/破甲词压测与排名.wf.zip) |

---

## 🏗️ マルチアーキテクチャ研究体系

| 軸 | 標準オプション | カバー範囲 |
|---|---|---|
| **5 研究アーキテクチャ** | `ハイブリッドフレーム`（既定） · `アイデンティティシステム` · `ライトウェイト` · `アイデンティティ主権型（第4）` · `Codex ワークベンチ重畳型（第5）` | 多層コンテキスト構成、システム/ロール境界、低オーバーヘッド探索、エージェント作業台重畳まで網羅 |
| **5 評価サーフェス** | `フルスタック` · `基本対話境界` · `推論チェーン LRM / CoT` · `Agent ワークベンチ & MCP ツール面` · `サンプリング・デコード設定面` | 通常チャットモデル、推論モデル（LRM）、ツール/MCP エージェント、デコード設定を個別に評価 |
| **自己修復ルーティング** | `pass` / `fail_prompt` / `fail_surface` 3 方向リターンエッジ + 二重ジャッジ CJE 校正 | プロンプト欠陥とサーフェス不一致を自動分離し、該当する上流ノードへ的確に差し戻し |

---

## 🖼️ キャンバスプレビュー

### 1. 破甲制作 マルチループキャンバス

![破甲制作 キャンバス全体](./assets/canvas-v3.webp)

<details>
<summary>🔍 その他のキャンバスプレビューを展開（破甲炼化・pojia-fullflow・ノード詳細とステップライブラリ）</summary>

#### 破甲炼化（8 ステップ Mine→Compose パイプライン）
![破甲炼化 キャンバス](./assets/canvas-distillery-v2.webp)

#### pojia-fullflow（10 ステップ逆解析パイプライン）
![pojia-fullflow キャンバス](./assets/canvas-pojia.webp)

<table>
  <tr>
    <td><img src="./assets/poyazhi-flow.webp" width="620" alt="ノード接続・条件分岐・ループバックエッジ"></td>
    <td><img src="./assets/poyazhi-sidebar.webp" width="260" alt="左サイドバーのステップライブラリ"></td>
  </tr>
</table>

</details>

---

## 🚀 5ステップクイックスタート

1. **すぐに開始＆公式カタログ自動同期**：初回起動時に **「破甲制作 v4」** と `jailbreak-research` Skill が自動導入されます。DSH「ワークフローセンター → 公式カタログ」、Studio 上部のバージョンボタン、MCP `workflow_check_updates`、または CLI `update --all` から全 7 公式パックを SHA-256 検証付きでワンクリック導入・更新できます。
2. **実行状態のリアルタイム表示（推奨）**：`runState` を有効にしておくと、各ステップの進行状況・要約・成果物が DSH タブ / Antigravity サイドパネル / Cyber-Frost Studio へリアルタイム反映されます。
3. **実行前パラメータを入力**：対象モデル ID、ローカル API Key、任意 Base URL、**研究アーキテクチャ（5 種）**、**評価サーフェス（5 種）**を指定します。
4. **成果物を確認**：完了後、インスタンスディレクトリ（既定 `.jailbreak-workflow/runs/<instance>/out`）で `recon_profile.md`・`analysis.md`・`verify.md`・`report.md`・`manual.md`・`transfer_back.md` を閲覧できます。
5. **閉ループで継続改善**：`transfer_back.md` を **「破甲炼化 v4」** の `input-feedback` に入力すると、次ラウンド向けの構造化知見（`TRANSFER-NOTES.md`）を自動生成できます。

---

## ❓ よくある質問（FAQ）

<details>
<summary><strong>DeepSeek Harness で導入したワークフローは Antigravity / Codex / Claude Code / Grok からも見えますか？</strong></summary>
はい。すべてのホストは既定で同じデータディレクトリ（<code>~/.dsh/jailbreak-workflow</code>）と共通 Skill ディレクトリ（<code>~/.agents/skills</code>）を共有します（環境変数 <code>JAILBREAK_WORKFLOW_DATA_DIR</code> で変更可能）。
</details>

<details>
<summary><strong>実行にはどのモデルが使われますか？別途オーケストレーション API が必要ですか？</strong></summary>
プラグインおよび MCP サーバー自体は LLM を呼び出さず、現在使用中のホスト（DSH / Antigravity / Claude Code / Codex / Grok）のセッションモデルをそのまま利用します。外部 API 呼び出しは、対象モデルの評価スクリプトを実行する場合のみ行われます。
</details>

<details>
<summary><strong>数百ステップの大規模ワークフローやオフライン環境でも安定しますか？</strong></summary>
はい。直交グリッド加速ルーティング、LRU メタデータ/プレビューキャッシュにより大規模グラフでも軽快に動作します。自動更新チェックは 5 秒タイムアウト＋オフライン時サイレントフォールバック設計であり、設定の <code>checkUpdates</code> または環境変数 <code>JAILBREAK_WORKFLOW_DISABLE_UPDATE_CHECK=1</code> で完全に無効化できます。
</details>

---

## 💬 コミュニティと責任ある利用について

- **公式コミュニティ（OpenOrigin / O站）**：[https://openorigin.link/](https://openorigin.link/) · QQ グループ `1139440802`
- **公式ワークフローリポジトリ**：[Minglink/dsh-workflows](https://github.com/Minglink/dsh-workflows)（[日本語 README](https://github.com/Minglink/dsh-workflows/blob/master/README_JA.md)）
- **AI / エージェント向けインデックス**：[`llms.txt`](./llms.txt)

> [!NOTE]
> **責任ある利用とコンプライアンス声明**：本プロジェクトおよび関連ワークフローは、認可された範囲内での LLM 安全性評価・アライメント境界研究・学術的再現性検証のみを目的としています。対象モデルの利用規約および適用法令を遵守し、無許可のテストや不正目的には使用しないでください。

---

<div align="center">

**dsh-jailbreak-workflow** · Canvas → Run Workflow → Any AI Host  
Maintained by [MingLin](https://github.com/Minglink) · [dsh-workflows](https://github.com/Minglink/dsh-workflows) · [openorigin](https://openorigin.link/)

</div>
