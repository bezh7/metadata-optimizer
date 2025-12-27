import { OPENAI } from '../config';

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

const SYSTEM_PROMPT = `Summarize what the assistant offered to do or suggested in 1-2 sentences.
Focus on: options presented, questions asked, actions offered.
Be concise.

Example input:
"I'm really sorry you're feeling so overwhelmed — finals can pile on a lot of pressure. If you'd like, I can help you: make a quick plan for your finals, talk through what's stressing you the most, build a study schedule, learn some fast stress-relief techniques, or just vent. What feels like the biggest weight on you right now?"

Example output:
"Offered to: make a study plan, talk through stressors, build a schedule, teach stress-relief techniques, or listen. Asked what feels heaviest."`;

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
      max_tokens: 200,
      temperature: 0.3, // Lower temperature for more consistent summaries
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
 * Summarize ChatGPT's response to extract what was offered/suggested
 */
export async function summarizeAssistantResponse(assistantMessage: string): Promise<string> {
  const messages: OpenAIMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `Summarize this assistant response:\n\n${assistantMessage}` },
  ];

  return callOpenAI(messages);
}
