import { OPENAI } from '../config';
import { Persona, Exchange } from './types';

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

/**
 * Build the system prompt for the user simulator
 */
function buildSystemPrompt(persona: Persona): string {
  return `You are roleplaying as a person talking to ChatGPT about their life.

Persona: ${persona.name}
Background: ${persona.background}
Communication style: ${persona.communication_style}

Rules:
- Respond naturally as this person would, 1-3 sentences max
- React to what ChatGPT said — continue the conversation naturally
- Stay in character

Respond as ${persona.name}:`;
}

/**
 * Build conversation history for context
 */
function buildConversationHistory(exchanges: Exchange[]): string {
  if (exchanges.length === 0) {
    return '';
  }

  const history = exchanges.map(e => 
    `You: ${e.user_message}\nChatGPT: ${e.assistant_summary}`
  ).join('\n\n');

  return `Conversation so far:\n${history}`;
}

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
      max_tokens: 150,
      temperature: 0.8,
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

  return data.choices[0].message.content.trim();
}

/**
 * Generate the next user message based on persona and conversation history
 */
export async function generateUserResponse(
  persona: Persona,
  exchanges: Exchange[],
  lastAssistantMessage: string
): Promise<string> {
  const systemPrompt = buildSystemPrompt(persona);
  const conversationHistory = buildConversationHistory(exchanges);

  const userPrompt = conversationHistory
    ? `${conversationHistory}\n\nChatGPT just said: ${lastAssistantMessage}`
    : `ChatGPT just said: ${lastAssistantMessage}`;

  const messages: OpenAIMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  return callOpenAI(messages);
}
