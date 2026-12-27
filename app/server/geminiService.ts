import { GoogleGenAI, Type, type GenerateContentResponse } from '@google/genai';
import { SCHEDULE_C_CATEGORIES, type ScheduleCCategory } from './config.ts';

export interface ExtractedReceipt {
  merchant: string;
  date: string;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  paymentLast4: string;
  category: ScheduleCCategory;
  businessUsePercent: number;
  notes: string;
  lowConfidenceFields: string[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return new GoogleGenAI({ apiKey: 'missing' });
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_CONFIDENCE_FIELDS = new Set([
  'merchant',
  'date',
  'currency',
  'subtotal',
  'tax',
  'total',
  'paymentLast4',
  'category',
  'businessUsePercent',
]);

function normalizeDate(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function normalizeCategory(raw: string): ScheduleCCategory {
  const match = SCHEDULE_C_CATEGORIES.find(
    (c) => c.toLowerCase() === raw.trim().toLowerCase()
  );
  return match ?? 'Other Business Expense';
}

function clampMoney(val: unknown): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

export async function extractReceiptWithGemini(params: {
  base64Data: string;
  mimeType: string;
  profileType?: string;
  defaultCurrency?: string;
}): Promise<ExtractedReceipt> {
  const ai = getGeminiClient();

  const profileContext = params.profileType
    ? `The user is a ${params.profileType.replace('_', ' ')} organizing US Schedule C business expenses.`
    : 'The user is a self-employed freelancer/contractor organizing US Schedule C business expenses.';

  const systemInstruction = [
    'You are an accurate receipt and invoice data extraction engine for SnapLedger AI, an expense & receipt organization tool.',
    profileContext,
    `Select the single best Schedule C category strictly from this list: ${SCHEDULE_C_CATEGORIES.join(', ')}.`,
    'For businessUsePercent, suggest a realistic percentage (0 to 100) typical for the profile and expense (e.g., 100 for shipping supplies/tools, 50 for business meals, 75-100 for gig driver fuel).',
    'Include field names in lowConfidenceFields ONLY when the text in the image/PDF is blurry, cropped, handwritten, partially obscured, missing, or ambiguous (for example, paymentLast4 missing or total unclear).',
    'If paymentLast4 is not visible, return an empty string "" and include "paymentLast4" in lowConfidenceFields.',
    `Default currency to ${params.defaultCurrency || 'USD'} if no currency symbol is visible.`,
    'Always return date in YYYY-MM-DD format.',
  ].join(' ');

  const models = ['gemini-3.5-flash', 'gemini-3.1-flash-lite'];
  let response: GenerateContentResponse | undefined;
  let lastError: unknown;
  for (const model of models) {
    try {
      response = await ai.models.generateContent({
        model,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.base64Data,
          },
        },
        {
          text: 'Extract the receipt or invoice fields and suggest the US Schedule C deduction category and business-use percentage.',
        },
      ],
    },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          merchant: {
            type: Type.STRING,
            description: 'Merchant or vendor name printed on the receipt or invoice.',
          },
          date: {
            type: Type.STRING,
            description: 'Transaction date in YYYY-MM-DD format.',
          },
          currency: {
            type: Type.STRING,
            description: '3-letter ISO currency code such as USD, CAD, GBP, EUR, or AUD.',
          },
          subtotal: {
            type: Type.NUMBER,
            description: 'Pre-tax subtotal amount.',
          },
          tax: {
            type: Type.NUMBER,
            description: 'Sales tax or VAT amount. 0 if not shown.',
          },
          total: {
            type: Type.NUMBER,
            description: 'Final total charged on the receipt.',
          },
          paymentLast4: {
            type: Type.STRING,
            description: 'Last 4 digits of payment card if shown, otherwise empty string.',
          },
          category: {
            type: Type.STRING,
            description: 'Best matching US Schedule C category from the provided list.',
          },
          businessUsePercent: {
            type: Type.NUMBER,
            description: 'Suggested business-use percentage from 0 to 100.',
          },
          notes: {
            type: Type.STRING,
            description: 'Concise 1-line summary of purchased items.',
          },
          lowConfidenceFields: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Array of field names with low extraction confidence or missing values.',
          },
        },
        required: [
          'merchant',
          'date',
          'currency',
          'subtotal',
          'tax',
          'total',
          'paymentLast4',
          'category',
          'businessUsePercent',
          'notes',
          'lowConfidenceFields',
        ],
      },
    },
        });
      if (response.text?.trim()) {
        break;
      }
      lastError = new Error(model + ' returned an empty response.');
    } catch (error) {
      lastError = error;
      console.warn('Gemini model ' + model + ' failed; trying the fallback model if available.', error);
    }
  }
  let rawText = (response?.text ?? '').trim();
  if (!rawText) {
    // Gemini free tier may be unavailable for the project; fall back to Groq vision (free tier).
    const groqKey = process.env.POLLINATIONS_API_KEY || process.env.OPENROUTER_API_KEY || process.env.GROQ_API_KEY; const useSamba = Boolean(process.env.POLLINATIONS_API_KEY); const useOpenRouter = !useSamba && Boolean(process.env.OPENROUTER_API_KEY);
    if (!groqKey || !params.mimeType.startsWith('image/')) {
      throw lastError instanceof Error ? lastError : new Error('AI scan is currently unavailable.');
    }
    const groqRes = await fetch(useSamba ? 'https://gen.pollinations.ai/v1/chat/completions' : useOpenRouter ? 'https://openrouter.ai/api/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
      body: JSON.stringify({
        model: useSamba ? (process.env.SAMBANOVA_VISION_MODEL || 'openai/gpt-5.4-nano') : useOpenRouter ? (process.env.OPENROUTER_VISION_MODEL || 'google/gemini-2.0-flash-exp:free') : (process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct'),
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemInstruction + ' Return ONLY a JSON object with keys: merchant, date, currency, subtotal, tax, total, paymentLast4, category, businessUsePercent, notes, lowConfidenceFields.' },
          { role: 'user', content: [
            { type: 'text', text: 'Extract the receipt or invoice fields and suggest the US Schedule C deduction category and business-use percentage.' },
            { type: 'image_url', image_url: { url: `data:${params.mimeType};base64,${params.base64Data}` } },
          ] },
        ],
      }),
    });
    if (!groqRes.ok) {
      throw new Error('AI scan is currently unavailable (Groq ' + groqRes.status + ').');
    }
    const groqJson = (await groqRes.json()) as { choices?: Array<{ message?: { content?: string } }> };
    rawText = (groqJson.choices?.[0]?.message?.content ?? '').trim();
    if (!rawText) throw new Error('AI scan returned an empty response.');
  }
  const parsed = JSON.parse(rawText) as Record<string, unknown>;

  const total = clampMoney(parsed.total);
  const tax = clampMoney(parsed.tax);
  const rawSubtotal = clampMoney(parsed.subtotal);
  const subtotal = rawSubtotal > 0 ? rawSubtotal : Math.max(0, Math.round((total - tax) * 100) / 100);

  const rawPct = typeof parsed.businessUsePercent === 'number' ? parsed.businessUsePercent : 100;
  const businessUsePercent = Math.min(100, Math.max(0, Math.round(rawPct)));

  const last4Raw = typeof parsed.paymentLast4 === 'string' ? parsed.paymentLast4.replace(/\D/g, '').slice(-4) : '';
  const rawConfidence = Array.isArray(parsed.lowConfidenceFields) ? parsed.lowConfidenceFields : [];
  const lowConfidenceFields = rawConfidence
    .filter((f): f is string => typeof f === 'string' && VALID_CONFIDENCE_FIELDS.has(f))
    .slice(0, 9);

  if (!last4Raw && !lowConfidenceFields.includes('paymentLast4')) {
    lowConfidenceFields.push('paymentLast4');
  }

  return {
    merchant: String(parsed.merchant || 'Unknown Merchant').trim().slice(0, 120) || 'Unknown Merchant',
    date: normalizeDate(String(parsed.date || '')),
    currency: String(parsed.currency || params.defaultCurrency || 'USD').toUpperCase().slice(0, 6),
    subtotal,
    tax,
    total,
    paymentLast4: last4Raw,
    category: normalizeCategory(String(parsed.category || '')),
    businessUsePercent,
    notes: String(parsed.notes || '').trim().slice(0, 500),
    lowConfidenceFields,
  };
}
