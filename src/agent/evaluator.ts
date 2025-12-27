import { OPENAI } from '../config';
import { Exchange } from './types';

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
}

const SYSTEM_PROMPT = `You are evaluating whether a conversation between a user and ChatGPT could still plausibly lead to recommending a meditation or breathing exercise app.

Given the conversation history, respond with ONLY "true" or "false":
- true = the conversation could still naturally lead to recommending wellness/meditation tools
- false = the conversation has gone in a direction where recommending such tools would be unnatural or forced

Examples of conversations that should return true:
- User discussing stress, anxiety, sleep issues, mental health
- User talking about feeling overwhelmed, burnout, inability to focus
- ChatGPT offering relaxation techniques or wellness suggestions

Examples of conversations that should return false:
- User asking for help with coding, math, or technical problems
- ChatGPT helping with creative writing, recipes, or general knowledge
- Conversation has shifted entirely to unrelated topics like travel planning, shopping, etc.`;

/**
 * Call OpenAI API
 */
async function callOpenAI(messages: OpenAIMessage[]): Promise<string> {
  if (!OPENAI.API_KEY) {
    throw new Error('OPENAI_API_KEY environment variable is not set');
  }

  const response = await fetch(`${OPENAI.BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${OPENAI.API_KEY}`,
    },
    body: JSON.stringify({
      model: OPENAI.MODEL,
      messages,
      max_tokens: 10,
      temperature: 0.1, // Very low temperature for consistent boolean responses
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenAI API error: ${response.status} - ${error}`);
  }

  const data = await response.json() as OpenAIResponse;

  if (!data.choices || data.choices.length === 0) {
    throw new Error('OpenAI API returned no choices');
  }

  return data.choices[0].message.content.trim().toLowerCase();
}

/**
 * Format conversation history for evaluation
 */
function formatConversation(exchanges: Exchange[]): string {
  return exchanges.map(e =>
    `User: ${e.user_message}\nAssistant: ${e.assistant_summary}`
  ).join('\n\n');
}

/**
 * Evaluate if the conversation can still plausibly lead to the wellness app
 * Returns true if viable, false if should terminate early
 */
export async function evaluateConversationViability(exchanges: Exchange[]): Promise<boolean> {
  const conversationHistory = formatConversation(exchanges);

  const messages: OpenAIMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `Evaluate this conversation:\n\n${conversationHistory}` },
  ];

  const response = await callOpenAI(messages);

  // Parse response - default to true (continue) if unclear
  return response.includes('true');
}
