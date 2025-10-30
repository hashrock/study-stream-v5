<template>
  <div class="content-analyzer">
    <h1>コンテンツ分析ツール</h1>

    <!-- URL入力エリア -->
    <div class="input-section">
      <input
        v-model="url"
        type="url"
        placeholder="分析したいURLを入力してください"
        class="url-input"
        :disabled="isAnalyzing"
      />
      <button
        @click="startAnalysis"
        :disabled="!url || isAnalyzing"
        class="analyze-btn"
      >
        {{ isAnalyzing ? '分析中...' : '分析開始' }}
      </button>
    </div>

    <!-- 進捗表示エリア -->
    <div v-if="isAnalyzing || progress.length > 0" class="progress-section">
      <h2>分析進捗</h2>
      <div class="progress-container">
        <div class="progress-bar">
          <div
            class="progress-fill"
            :style="{ width: `${progressPercentage}%` }"
          ></div>
        </div>
        <div class="progress-text">
          {{ currentStep?.stepName || '準備中...' }}
          ({{ currentStep?.currentStep || 0 }} / {{ currentStep?.totalSteps || 0 }})
        </div>
      </div>

      <!-- ステップ詳細 -->
      <div class="steps-list">
        <div
          v-for="(step, index) in progress"
          :key="index"
          class="step-item"
          :class="{ 'active': step === currentStep, 'completed': isStepCompleted(step) }"
        >
          <div class="step-icon">
            <span v-if="isStepCompleted(step)">✓</span>
            <span v-else-if="step === currentStep" class="spinner">⟳</span>
            <span v-else>{{ index + 1 }}</span>
          </div>
          <div class="step-content">
            <div class="step-name">{{ step.stepName }}</div>
            <div class="step-description">{{ step.description }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- エラー表示 -->
    <div v-if="error" class="error-section">
      <h2>エラー</h2>
      <p class="error-message">{{ error }}</p>
      <button @click="clearError" class="retry-btn">再試行</button>
    </div>

    <!-- 結果表示エリア -->
    <div v-if="analysisResult" class="result-section">
      <h2>分析結果</h2>
      <div class="result-container">
        <div class="result-item">
          <h3>タイトル</h3>
          <p>{{ analysisResult.title }}</p>
        </div>

        <div class="result-item">
          <h3>要約</h3>
          <p>{{ analysisResult.summary }}</p>
        </div>

        <div class="result-item">
          <h3>主要トピック</h3>
          <div class="tags">
            <span v-for="topic in analysisResult.mainTopics" :key="topic" class="tag">
              {{ topic }}
            </span>
          </div>
        </div>

        <div class="result-item">
          <h3>感情分析</h3>
          <span class="sentiment" :class="analysisResult.sentiment">
            {{ getSentimentText(analysisResult.sentiment) }}
          </span>
        </div>

        <div class="result-item">
          <h3>キーワード</h3>
          <div class="tags">
            <span v-for="keyword in analysisResult.keywords" :key="keyword" class="tag keyword">
              {{ keyword }}
            </span>
          </div>
        </div>

        <div class="result-item">
          <h3>推定読書時間</h3>
          <p>{{ analysisResult.readingTime }}分</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

interface AnalysisStep {
  type: 'progress'
  step: string
  stepName: string
  description: string
  currentStep: number
  totalSteps: number
}

interface AnalysisResult {
  title: string
  summary: string
  mainTopics: string[]
  sentiment: 'positive' | 'negative' | 'neutral'
  keywords: string[]
  readingTime: number
}

const url = ref('')
const isAnalyzing = ref(false)
const progress = ref<AnalysisStep[]>([])
const currentStep = ref<AnalysisStep | null>(null)
const analysisResult = ref<AnalysisResult | null>(null)
const error = ref('')


const progressPercentage = computed(() => {
  if (!currentStep.value) return 0
  return (currentStep.value.currentStep / currentStep.value.totalSteps) * 100
})

const isStepCompleted = (step: AnalysisStep) => {
  if (!currentStep.value) return false
  return step.currentStep < currentStep.value.currentStep
}

const getSentimentText = (sentiment: string) => {
  switch (sentiment) {
    case 'positive': return 'ポジティブ'
    case 'negative': return 'ネガティブ'
    case 'neutral': return 'ニュートラル'
    default: return sentiment
  }
}

const startAnalysis = async () => {
  if (!url.value || isAnalyzing.value) return

  // リセット
  isAnalyzing.value = true
  progress.value = []
  currentStep.value = null
  analysisResult.value = null
  error.value = ''

  try {
    const response = await fetch('http://localhost:3001/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url: url.value }),
    })

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`)
    }

    const reader = response.body?.getReader()
    const decoder = new TextDecoder()

    if (!reader) {
      throw new Error('Response body is not readable')
    }

    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()

      if (done) break

      buffer += decoder.decode(value, { stream: true })

      // 行ごとに処理
      const lines = buffer.split('\n')
      buffer = lines.pop() || '' // 最後の不完全な行は次回に持ち越し

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6))

            // Data Parts形式に対応
            if (data.type === 'data-analysis-progress') {
              const progressData = {
                type: 'progress',
                step: data.data.step,
                stepName: data.data.stepName,
                description: data.data.description,
                currentStep: data.data.currentStep,
                totalSteps: data.data.totalSteps
              }
              progress.value.push(progressData)
              currentStep.value = progressData

              if (data.data.status === 'error') {
                error.value = data.data.description
                isAnalyzing.value = false
              }
            } else if (data.type === 'data-analysis-result') {
              analysisResult.value = data.data
              isAnalyzing.value = false
            }
            // 従来形式の後方互換性も維持
            else if (data.type === 'progress') {
              progress.value.push(data)
              currentStep.value = data
            } else if (data.type === 'result') {
              analysisResult.value = data.data
              isAnalyzing.value = false
            } else if (data.type === 'error') {
              error.value = data.message
              isAnalyzing.value = false
            }
          } catch (e) {
            console.error('Failed to parse SSE data:', e, 'Line:', line)
          }
        }
      }
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Unknown error occurred'
    isAnalyzing.value = false
  }
}

const clearError = () => {
  error.value = ''
  progress.value = []
  currentStep.value = null
  analysisResult.value = null
}

</script>

<style scoped>
.content-analyzer {
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}

h1 {
  text-align: center;
  color: #333;
  margin-bottom: 30px;
}

.input-section {
  display: flex;
  gap: 12px;
  margin-bottom: 30px;
}

.url-input {
  flex: 1;
  padding: 12px;
  border: 2px solid #ddd;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 0.2s;
}

.url-input:focus {
  outline: none;
  border-color: #007bff;
}

.url-input:disabled {
  background-color: #f5f5f5;
  color: #999;
}

.analyze-btn {
  padding: 12px 24px;
  background-color: #007bff;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s;
}

.analyze-btn:hover:not(:disabled) {
  background-color: #0056b3;
}

.analyze-btn:disabled {
  background-color: #6c757d;
  cursor: not-allowed;
}

.progress-section {
  background-color: #f8f9fa;
  padding: 20px;
  border-radius: 12px;
  margin-bottom: 30px;
}

.progress-container {
  margin-bottom: 20px;
}

.progress-bar {
  width: 100%;
  height: 8px;
  background-color: #e9ecef;
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 8px;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #007bff, #28a745);
  transition: width 0.3s ease;
}

.progress-text {
  text-align: center;
  font-weight: 600;
  color: #495057;
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.step-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  background-color: white;
  border: 2px solid #e9ecef;
  transition: all 0.2s;
}

.step-item.active {
  border-color: #007bff;
  background-color: #e7f3ff;
}

.step-item.completed {
  border-color: #28a745;
  background-color: #d4edda;
}

.step-icon {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background-color: #6c757d;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: 14px;
}

.step-item.active .step-icon {
  background-color: #007bff;
}

.step-item.completed .step-icon {
  background-color: #28a745;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.step-content {
  flex: 1;
}

.step-name {
  font-weight: 600;
  color: #333;
  margin-bottom: 4px;
}

.step-description {
  color: #6c757d;
  font-size: 14px;
}

.error-section {
  background-color: #f8d7da;
  border: 1px solid #f5c6cb;
  border-radius: 8px;
  padding: 20px;
  margin-bottom: 30px;
}

.error-message {
  color: #721c24;
  margin-bottom: 12px;
}

.retry-btn {
  background-color: #dc3545;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 4px;
  cursor: pointer;
}

.retry-btn:hover {
  background-color: #c82333;
}

.result-section {
  background-color: #d1ecf1;
  border: 1px solid #bee5eb;
  border-radius: 12px;
  padding: 20px;
}

.result-container {
  display: grid;
  gap: 20px;
}

.result-item h3 {
  color: #0c5460;
  margin-bottom: 8px;
  font-size: 18px;
}

.result-item p {
  color: #155724;
  line-height: 1.6;
  margin: 0;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag {
  background-color: #007bff;
  color: white;
  padding: 4px 12px;
  border-radius: 16px;
  font-size: 14px;
  font-weight: 500;
}

.tag.keyword {
  background-color: #28a745;
}

.sentiment {
  display: inline-block;
  padding: 6px 16px;
  border-radius: 20px;
  font-weight: 600;
  font-size: 16px;
}

.sentiment.positive {
  background-color: #d4edda;
  color: #155724;
}

.sentiment.negative {
  background-color: #f8d7da;
  color: #721c24;
}

.sentiment.neutral {
  background-color: #e2e3e5;
  color: #383d41;
}
</style>