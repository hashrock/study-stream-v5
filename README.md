# Content Analyzer - Vercel AI SDK v5 ストリーミング分析

このプロジェクトは、Vercel AI SDK v5の`experimental_output`とスキーマ機能を使用して、WebコンテンツをリアルタイムでAI分析するシステムです。複数のステップからなる分析処理の進捗をストリーミング送信し、ユーザーにリアルタイムでフィードバックを提供します。

## 機能

- 📊 **リアルタイム進捗表示**: 分析の各ステップをリアルタイムで表示
- 🤖 **AI分析**: OpenAI GPT-4による高度なコンテンツ分析
- 📋 **構造化結果**: Zodスキーマによる型安全な分析結果
- 🎯 **複数分析項目**: タイトル、要約、トピック、感情分析、キーワード、読書時間
- 💨 **ストリーミング送信**: Server-Sent Eventsによるリアルタイム通信

## 技術スタック

### フロントエンド
- **Vue 3** (Composition API)
- **TypeScript**
- **Vite**

### バックエンド
- **Node.js** (HTTP Server)
- **Vercel AI SDK v5** (`experimental_output`)
- **OpenAI GPT-4**
- **Zod** (スキーマ定義)

## セットアップ

### 1. 依存関係のインストール

```bash
npm install
```

### 2. 環境変数の設定

`.env.example`をコピーして`.env`ファイルを作成し、OpenAI APIキーを設定してください。

```bash
cp .env.example .env
```

`.env`ファイルを編集して、OpenAI APIキーを設定：

```env
OPENAI_API_KEY=your-actual-openai-api-key-here
```

OpenAI APIキーは [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys) から取得できます。

### 3. 起動

#### 開発モード（フロントエンド + バックエンド同時起動）

```bash
npm run dev:full
```

#### 個別起動

**バックエンドAPIサーバー:**
```bash
npm run server
```

**フロントエンド開発サーバー:**
```bash
npm run dev
```

## 使用方法

1. ブラウザで `http://localhost:5173` を開く
2. 分析したいWebページのURLを入力
3. 「分析開始」ボタンをクリック
4. リアルタイムで進捗を確認
5. 分析結果を確認

## 分析ステップ

システムは以下の4つのステップで分析を実行します：

1. **コンテンツ取得** - 指定されたURLからHTMLコンテンツを取得
2. **テキスト抽出** - HTMLからプレーンテキストを抽出
3. **AI分析** - GPT-4による詳細分析の実行
4. **要約生成** - 結果の最終処理と構造化

## 分析結果

各分析では以下の情報が取得されます：

- **タイトル**: ページの主要タイトル
- **要約**: 200文字程度のコンテンツ要約
- **主要トピック**: コンテンツの主要なテーマ（3-5個）
- **感情分析**: ポジティブ/ネガティブ/ニュートラル
- **キーワード**: 重要なキーワード（5-10個）
- **推定読書時間**: コンテンツの読書にかかる時間（分）

## API仕様

### POST /api/analyze

**リクエスト:**
```json
{
  "url": "https://example.com"
}
```

**レスポンス:** Server-Sent Events (text/plain)

**進捗イベント:**
```
data: {"type":"progress","step":"fetch","stepName":"コンテンツ取得","description":"URLからコンテンツを取得しています...","currentStep":1,"totalSteps":4}
```

**結果イベント:**
```
data: {"type":"result","data":{"title":"...","summary":"...","mainTopics":[...],"sentiment":"positive","keywords":[...],"readingTime":5}}
```

**エラーイベント:**
```
data: {"type":"error","message":"エラーメッセージ"}
```

## 開発

### プロジェクト構造

```
├── src/
│   ├── components/
│   │   └── ContentAnalyzer.vue    # メインコンポーネント
│   ├── App.vue                    # ルートコンポーネント
│   └── main.ts                    # エントリーポイント
├── server.ts                      # バックエンドAPIサーバー
├── package.json
└── README.md
```

### カスタマイズ

- **分析ステップの追加**: `server.ts`の`analysisSteps`配列を編集
- **分析スキーマの変更**: `server.ts`の`analysisSchema`を変更
- **UI の調整**: `ContentAnalyzer.vue`のスタイルやレイアウトを変更

## 注意事項

- OpenAI APIの使用には料金が発生します
- 大きなWebページの分析には時間がかかる場合があります
- CORS設定により、現在はローカル開発環境でのみ動作します

## ライセンス

MIT License
