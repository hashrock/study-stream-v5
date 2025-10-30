import { createServer } from 'http';
import { URL } from 'url';
import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';
import { config } from 'dotenv';

// 環境変数を読み込み
config();


// 分析結果のスキーマ定義
const analysisSchema = z.object({
  title: z.string().describe('Webページのタイトル'),
  summary: z.string().describe('コンテンツの要約'),
  mainTopics: z.array(z.string()).describe('主要なトピック'),
  sentiment: z.enum(['positive', 'negative', 'neutral']).describe('感情分析結果'),
  keywords: z.array(z.string()).describe('キーワード'),
  readingTime: z.number().describe('推定読書時間（分）'),
});

// 進捗ステップの定義
const analysisSteps = [
  { id: 'fetch', name: 'コンテンツ取得', description: 'URLからコンテンツを取得しています...' },
  { id: 'extract', name: 'テキスト抽出', description: 'HTMLからテキストを抽出しています...' },
  { id: 'analyze', name: 'AI分析', description: 'AIによる分析を実行しています...' },
  { id: 'summarize', name: '要約生成', description: '要約とキーワードを生成しています...' },
  { id: 'complete', name: '完了', description: '分析が完了しました。' },
];

async function fetchContent(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch: ${response.statusText}`);
  }
  return await response.text();
}

function extractTextFromHTML(html: string): string {
  // 簡単なHTML除去（実際の実装ではDOMParserやcheerioを使用）
  return html
    .replace(/<script[^>]*>.*?<\/script>/gis, '')
    .replace(/<style[^>]*>.*?<\/style>/gis, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function analyzeContent(content: string, progressCallback: (step: string) => void) {
  progressCallback('analyze');

  const { text } = await generateText({
    model: openai('gpt-4o-2024-08-06'),
    prompt: `以下のWebコンテンツを分析してください：

${content.substring(0, 3000)}...

上記のコンテンツを分析し、以下の情報をJSON形式で提供してください：
{
  "title": "ページタイトル",
  "summary": "内容の要約（200文字程度）",
  "mainTopics": ["主要なトピック1", "主要なトピック2", "主要なトピック3"],
  "sentiment": "positive|negative|neutral",
  "keywords": ["キーワード1", "キーワード2", "キーワード3"],
  "readingTime": 推定読書時間（分、数値のみ）
}

必ずJSON形式のみで回答してください。`,
  });

  try {
    // JSONブロックを抽出（```json ... ``` または ``` ... ``` の場合）
    let cleanText = text.trim();
    if (cleanText.startsWith('```json')) {
      cleanText = cleanText.slice(7);
    } else if (cleanText.startsWith('```')) {
      cleanText = cleanText.slice(3);
    }
    if (cleanText.endsWith('```')) {
      cleanText = cleanText.slice(0, -3);
    }
    cleanText = cleanText.trim();

    const output = JSON.parse(cleanText);
    // スキーマでバリデーション
    return analysisSchema.parse(output);
  } catch (error) {
    throw new Error(`Failed to parse AI response: ${error}`);
  }
}

const server = createServer(async (req, res) => {
  // CORS設定
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.end();
    return;
  }

  if (req.method === 'POST' && req.url === '/api/analyze') {
    try {
      let body = '';
      req.on('data', chunk => {
        body += chunk.toString();
      });

      req.on('end', async () => {
        const { url } = JSON.parse(body);

        if (!url) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'URL is required' }));
          return;
        }

        // ストリーミングレスポンス設定
        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Transfer-Encoding': 'chunked',
        });

        try {
          let currentStepIndex = 0;

          // 進捗送信関数
          const sendProgress = (stepId: string, data?: any) => {
            const step = analysisSteps.find(s => s.id === stepId);
            const progressData = {
              type: 'progress',
              step: stepId,
              stepName: step?.name,
              description: step?.description,
              currentStep: currentStepIndex + 1,
              totalSteps: analysisSteps.length - 1,
              data
            };
            res.write(`data: ${JSON.stringify(progressData)}\n\n`);
            currentStepIndex++;
          };

          // ステップ1: コンテンツ取得
          sendProgress('fetch');
          await new Promise(resolve => setTimeout(resolve, 1000)); // デモ用の遅延
          const htmlContent = await fetchContent(url);

          // ステップ2: テキスト抽出
          sendProgress('extract');
          await new Promise(resolve => setTimeout(resolve, 800));
          const textContent = extractTextFromHTML(htmlContent);

          // ステップ3-4: AI分析と要約
          const analysis = await analyzeContent(textContent, (step) => {
            sendProgress(step);
          });

          // 最終結果送信
          sendProgress('complete');
          const finalResult = {
            type: 'result',
            data: analysis
          };
          res.write(`data: ${JSON.stringify(finalResult)}\n\n`);
          res.end();

        } catch (error) {
          const errorData = {
            type: 'error',
            message: error instanceof Error ? error.message : 'Unknown error'
          };
          res.write(`data: ${JSON.stringify(errorData)}\n\n`);
          res.end();
        }
      });

    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: error instanceof Error ? error.message : 'Unknown error'
      }));
    }
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  }
});

const PORT = 3001;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});