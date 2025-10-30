import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';
import { config } from 'dotenv';

// 環境変数を読み込み
config();

const app = new Hono();

// CORS設定
app.use('/api/*', cors());

// 進捗とレスポンスの型定義
type AnalysisProgress = {
  step: string;
  stepName: string;
  description: string;
  currentStep: number;
  totalSteps: number;
  status: 'loading' | 'completed' | 'error';
};

type AnalysisResult = {
  title: string;
  summary: string;
  mainTopics: string[];
  sentiment: 'positive' | 'negative' | 'neutral';
  keywords: string[];
  readingTime: number;
};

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

async function analyzeContent(content: string): Promise<any> {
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

// POST /api/analyze ルート
app.post('/api/analyze', async (c) => {
  try {
    const { url } = await c.req.json();

    if (!url) {
      return c.json({ error: 'URL is required' }, 400);
    }

    const textEncoder = new TextEncoder();
    const sseStream = new ReadableStream({
      start: async (controller) => {
        try {
          let currentStepIndex = 0;
          const totalProgressSteps = analysisSteps.filter(step => step.id !== 'complete').length;

          // 進捗送信関数
          const sendProgress = (stepId: string, status: 'loading' | 'completed' | 'error' = 'loading') => {
            const step = analysisSteps.find(s => s.id === stepId);
            if (!step) return;

            const isCompletionStep = step.id === 'complete';
            const stepNumber = isCompletionStep ? totalProgressSteps : Math.min(currentStepIndex + 1, totalProgressSteps);

            const progressData: AnalysisProgress = {
              step: stepId,
              stepName: step.name,
              description: step.description,
              currentStep: stepNumber,
              totalSteps: totalProgressSteps,
              status
            };

            controller.enqueue(textEncoder.encode(`data: ${JSON.stringify({
              type: 'progress',
              data: progressData
            })}\n\n`));

            if (isCompletionStep) {
              if (status === 'completed') {
                currentStepIndex = totalProgressSteps;
              }
            } else if (status === 'loading') {
              currentStepIndex = stepNumber;
            }
          };

          // 結果送信関数
          const sendResult = (result: AnalysisResult) => {
            controller.enqueue(textEncoder.encode(`data: ${JSON.stringify({
              type: 'result',
              data: result
            })}\n\n`));
          };

          // ステップ1: コンテンツ取得
          sendProgress('fetch');
          await new Promise(resolve => setTimeout(resolve, 1000));
          const htmlContent = await fetchContent(url);

          // ステップ2: テキスト抽出
          sendProgress('extract');
          await new Promise(resolve => setTimeout(resolve, 800));
          const textContent = extractTextFromHTML(htmlContent);

          // ステップ3: AI分析
          sendProgress('analyze');
          const analysis = await analyzeContent(textContent);

          // ステップ4: 要約生成
          sendProgress('summarize');

          // ステップ5: 完了
          sendProgress('complete', 'completed');

          // 最終結果を送信
          sendResult(analysis);

        } catch (error) {
          console.error('Analysis stream execution failed:', error);

          // エラー状態を送信
          const errorProgress: AnalysisProgress = {
            step: 'error',
            stepName: 'エラー',
            description: error instanceof Error ? error.message : 'Unknown error',
            currentStep: 0,
            totalSteps: analysisSteps.filter(step => step.id !== 'complete').length,
            status: 'error'
          };

          controller.enqueue(textEncoder.encode(`data: ${JSON.stringify({
            type: 'error',
            data: errorProgress
          })}\n\n`));
        } finally {
          controller.close();
        }
      },
    });

    return c.newResponse(sseStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
      },
    });

  } catch (error) {
    console.error('POST /api/analyze failed:', error);
    return c.json({
      error: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// 404ハンドラー
app.notFound((c) => {
  return c.json({ error: 'Not found' }, 404);
});

const PORT = Number(process.env.PORT ?? 3001);

serve({
  fetch: app.fetch,
  port: PORT,
});

console.log(`Server running on http://localhost:${PORT}`);
