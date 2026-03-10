import { config } from '../config.js'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatRequest {
  message: string
  conversationHistory?: ChatMessage[]
  // Optional: how to choose between free/server Gemini and user-provided keys
  apiPreference?: 'auto' | 'free_only' | 'user_only'
  // Optional: per-request user Gemini API key (not stored server-side)
  userGeminiApiKey?: string
}

export interface ChatResponse {
  response: string
  modelVersion: string
}

interface GeminiGenerateResponse {
  promptFeedback?: {
    blockReason?: string
  }
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string
      }>
    }
    finishReason?: string
    safetyRatings?: Array<Record<string, unknown>>
  }>
}

/**
 * List available Gemini models (for debugging)
 */
async function listAvailableModels(apiKey: string): Promise<string[]> {
  try {
    const response = await fetch(`${config.geminiApiBaseUrl}/models?key=${apiKey}`)
    const data = await response.json() as { models?: Array<{ name?: string }> }
    return data.models?.map((m) => m.name?.replace('models/', '') || '').filter(Boolean) || []
  } catch (error) {
    console.error('Failed to list models:', error)
    return []
  }
}

async function callGeminiApi(
  prompt: string,
  options?: { apiKeyOverride?: string; modelOverride?: string; keySource?: 'server' | 'user' },
): Promise<GeminiGenerateResponse> {
  const apiKey = options?.apiKeyOverride || config.geminiApiKey
  const keySource = options?.keySource || (options?.apiKeyOverride ? 'user' : 'server')
  if (!apiKey) {
    const sourceMsg = keySource === 'user' 
      ? 'No user Gemini API key provided. Add one in Settings → API settings.'
      : 'No server Gemini API key configured. Set GEMINI_API_KEY in .env or add a user API key in Settings.'
    throw new Error(`Gemini API key is not configured. ${sourceMsg}`)
  }

  // Normalize model name - remove 'models/' prefix if present, then add it back
  let modelName = (options?.modelOverride || config.geminiChatModel || 'gemini-1.5-flash').replace(
    /^models\//,
    '',
  )
  
  // Try fallback models if the configured one fails.
  // Order is chosen to favor newer, efficient, generally cheaper/free models first.
  const modelsToTry = [
    modelName,               // Try configured model first
    'gemini-2.5-flash',      // High-capacity, text-out
    'gemini-2.5-flash-lite', // Cheaper / lighter fallback
    'gemini-3.0-flash',      // Newer general text-out model
    'gemini-1.5-flash-002',  // Older but widely available
    'gemini-1.5-pro-002',
    'gemini-1.5-flash',
    'gemini-1.5-pro',
  ]

  let lastError: Error | null = null
  
  // Try both v1beta and v1 API versions
  const apiVersions = [
    config.geminiApiBaseUrl, // Try configured version first (usually v1beta)
    'https://generativelanguage.googleapis.com/v1', // Fallback to v1
  ]

  for (const apiBaseUrl of apiVersions) {
    for (const model of modelsToTry) {
      try {
        const normalizedModel = `models/${model}`
        const endpoint = `${apiBaseUrl}/${normalizedModel}:generateContent?key=${apiKey}`

      const payload = {
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      const rawText = await response.text()
      if (!rawText) {
        throw new Error('Received empty response from Gemini API')
      }

      let data: any
      try {
        data = JSON.parse(rawText)
      } catch (err) {
        throw new Error(`Gemini API returned invalid JSON: ${rawText.substring(0, 200)}`)
      }

      if (!response.ok) {
        const errorMessage = data?.error?.message || rawText || 'Unknown error from Gemini API'
        const errorCode = data?.error?.code || response.status
        
        // If it's a model not found error or unsupported method, try next model
        if (
          errorCode === 404 ||
          errorMessage?.includes('not found') ||
          errorMessage?.includes('MODEL_NOT_FOUND') ||
          errorMessage?.includes('is not supported for generateContent')
        ) {
          lastError = new Error(`Model ${model} not found or unsupported: ${errorMessage}`)
          continue // Try next model
        }

        // If it's a quota / rate-limit error, try a different model as a fallback.
        if (
          errorCode === 429 ||
          /quota|rate limit|exceeded/i.test(errorMessage || '')
        ) {
          lastError = new Error(`Quota or rate limit reached for model ${model}: ${errorMessage}`)
          continue // Try next model
        }
        
        throw new Error(`Gemini API error (${errorCode}): ${errorMessage}`)
      }

        // Success - log which model and API version was used
        if (model !== modelName || apiBaseUrl !== config.geminiApiBaseUrl) {
          console.log(`Using fallback: model=${model}, API=${apiBaseUrl} (configured: ${modelName}, ${config.geminiApiBaseUrl})`)
        }

        return data as GeminiGenerateResponse
      } catch (error: any) {
        // Save error and try next model/API version
        lastError = error
        continue
      }
    }
  }

  // If we get here, all models failed - try to list available models for debugging
  let availableModels: string[] = []
  try {
    availableModels = await listAvailableModels(apiKey)
  } catch (e) {
    // Ignore errors when listing models
  }
  
  const triedModels = modelsToTry.join(', ')
  const availableModelsMsg = availableModels.length > 0 
    ? ` Available models: ${availableModels.slice(0, 5).join(', ')}${availableModels.length > 5 ? '...' : ''}` 
    : ''
  
  throw lastError || new Error(`All Gemini models failed (tried: ${triedModels}).${availableModelsMsg} Please check your API key and model configuration.`)
}

/**
 * Chat with Gemini for research assistance.
 *
 * For chat we now require a per-user Gemini API key provided in the request.
 * The backend GEMINI_API_KEY is ignored for this endpoint, so every user
 * must configure their own key in the project settings UI.
 */
export async function chatWithGemini(request: ChatRequest): Promise<ChatResponse> {
  const userGeminiApiKey = request.userGeminiApiKey?.trim()

  // Build conversation context
  const systemPrompt = `You are an AI research assistant for PaperStudio, a platform for generating and editing academic research papers. 
Your role is to help students and researchers with:
- Answering research questions
- Finding relevant academic papers
- Summarizing research content
- Paraphrasing academic text
- Explaining complex concepts
- Providing guidance on paper structure and formatting
- Suggesting improvements to research writing

Always maintain an academic, professional tone. When users ask about generating papers, guide them to use the "Write Draft Paper" feature.
Be concise but helpful. If asked about topics you're uncertain about, acknowledge limitations.`

  const buildPrompt = (): string => {
    let fullPrompt = systemPrompt + '\n\n'

    if (request.conversationHistory && request.conversationHistory.length > 0) {
      // Include recent conversation history (last 10 messages to avoid token limits)
      const recentHistory = request.conversationHistory.slice(-10)
      fullPrompt += 'Conversation history:\n'
      for (const msg of recentHistory) {
        fullPrompt += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`
      }
      fullPrompt += '\n'
    }

    fullPrompt += `User: ${request.message}\nAssistant:`
    return fullPrompt
  }

  // Rough size estimate to decide "light" vs "heavy" calls
  const approxChars =
    (request.message?.length || 0) +
    (request.conversationHistory || []).reduce((sum, m) => sum + (m.content?.length || 0), 0)
  const isLightweight = approxChars < 1500

  if (!userGeminiApiKey) {
    throw new Error('No user Gemini API key provided for chat. Add one in Settings → API settings.')
  }

  try {
    const prompt = buildPrompt()
    const apiResponse = await callGeminiApi(prompt, { apiKeyOverride: userGeminiApiKey, keySource: 'user' })
    
    // Handle potential blocking reasons
    if (apiResponse.promptFeedback?.blockReason) {
      throw new Error(`Content was blocked by Gemini API. Reason: ${apiResponse.promptFeedback.blockReason}`)
    }
    
    const candidate = apiResponse.candidates?.[0]
    const parts = candidate?.content?.parts
    const responseText = parts
      ?.map((part: { text?: string }) => part.text || '')
      .join('')
      .trim()
    
    if (!responseText) {
      throw new Error('Received empty response text from AI')
    }
    
    return {
      response: responseText,
      modelVersion: candidate?.safetyRatings ? 'gemini-api' : 'unknown',
    }
  } catch (error: any) {
    console.error('Gemini chat error:', {
      message: error.message,
      name: error.name,
      stack: error.stack,
    })
    
    // Provide more specific error messages (chat is always user-key-only now)
    if (
      error.message?.includes('API_KEY_INVALID') ||
      (error.message?.includes('API key') && !error.message?.includes('not configured'))
    ) {
      const keyHint =
        'Your personal Gemini API key in Settings → API settings is invalid or revoked. Generate a new key in Google AI Studio and update it in Settings.'
      throw new Error(`Gemini API key is invalid. ${keyHint}`)
    } else if (
      (error as any).code === 'MODEL_NOT_FOUND' ||
      /^\s*model\s+not\s+found\s*$/i.test(String(error.message || '')) ||
      (error.message && /model\s+not\s+available|MODEL_NOT_FOUND/i.test(error.message))
    ) {
      throw new Error(`Gemini model not found. Tried: ${config.geminiChatModel} and fallbacks. Please check GEMINI_CHAT_MODEL in .env file. Error: ${error.message}`)
    } else if (error.message?.includes('quota') || error.message?.includes('429') || error.status === 429) {
      throw new Error('API quota exceeded. Please try again later or check your API limits.')
    } else if (error.message?.includes('network') || error.message?.includes('fetch') || error.code === 'ECONNREFUSED') {
      throw new Error('Network error. Please check your internet connection and that the Gemini API is accessible.')
    } else if (error.message?.includes('blocked')) {
      throw new Error('Content was blocked by Gemini API. Please try rephrasing your message.')
    } else {
      // Include the original error message for debugging
      throw new Error(`Failed to get response from AI: ${error.message || error.toString() || 'Unknown error'}`)
    }
  }
}

