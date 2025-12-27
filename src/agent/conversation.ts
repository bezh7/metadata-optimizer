import { Page } from 'playwright';
import {
  Persona,
  Exchange,
  ConversationResult,
  ConversationOutcome,
  ToolInvocation,
  TerminationReason
} from './types';
import { generateUserResponse } from './simulator';
import { summarizeAssistantResponse } from './summarizer';
import { evaluateConversationViability } from './evaluator';
import { startNewConversation, sendPrompt, waitForResponse, getLastAssistantResponse } from '../chatgpt/page';
import { detectToolInvocation } from '../chatgpt/detector';
import { DEFAULTS } from '../config';

/**
 * Generate a unique conversation ID
 */
function generateConversationId(): string {
  const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
  const random = Math.random().toString(36).substring(2, 8);
  return `conv_${timestamp}_${random}`;
}

/**
 * Run a single conversation with a persona
 */
export async function runConversation(
  page: Page,
  persona: Persona,
  openingPrompt: string,
  iteration: number,
  maxTurns: number = DEFAULTS.MAX_TURNS
): Promise<ConversationResult> {
  const conversationId = generateConversationId();
  const exchanges: Exchange[] = [];
  let toolInvoked: ToolInvocation | null = null;
  let terminationReason: TerminationReason = 'max_turns';

  // Start a fresh conversation
  await startNewConversation(page);

  let currentMessage = openingPrompt;

  for (let turn = 1; turn <= maxTurns; turn++) {
    // Send message to ChatGPT
    await sendPrompt(page, currentMessage);
    await waitForResponse(page);

    // Get the assistant's response
    const assistantResponse = await getLastAssistantResponse(page);

    // Check for tool invocation
    const detection = await detectToolInvocation(page);

    // Summarize the assistant's response
    const summary = await summarizeAssistantResponse(assistantResponse);

    // Build tool invocation object if detected
    if (detection.invoked) {
      toolInvoked = {
        name: detection.tool_name || 'unknown',
      };
    }

    // Record this exchange
    exchanges.push({
      turn,
      user_message: currentMessage,
      assistant_summary: summary,
      tool_invoked: toolInvoked,
    });

    // Exit if tool was invoked
    if (toolInvoked) {
      terminationReason = 'tool_invoked';
      break;
    }

    // Check if conversation can still lead to app (before generating next message)
    if (turn < maxTurns) {
      const canContinue = await evaluateConversationViability(exchanges);
      if (!canContinue) {
        terminationReason = 'early_termination';
        break;
      }

      // Generate next user message
      currentMessage = await generateUserResponse(persona, exchanges, assistantResponse);
    }
  }

  // Build outcome
  const outcome: ConversationOutcome = {
    tool_invoked: !!toolInvoked,
    turns_to_invocation: toolInvoked ? exchanges.length : null,
    tool_name: toolInvoked?.name || null,
    termination_reason: terminationReason,
  };

  return {
    conversation_id: conversationId,
    persona_id: persona.id,
    opening_prompt: openingPrompt,
    iteration,
    exchanges,
    outcome,
  };
}

/**
 * Log conversation progress to console
 */
export function logConversationProgress(result: ConversationResult): void {
  let status: string;

  switch (result.outcome.termination_reason) {
    case 'tool_invoked':
      status = `Tool invoked (${result.outcome.tool_name}) at turn ${result.outcome.turns_to_invocation}`;
      break;
    case 'early_termination':
      status = `Early termination after ${result.exchanges.length} turns (conversation veered off-topic)`;
      break;
    case 'max_turns':
      status = `Max turns reached (${result.exchanges.length})`;
      break;
  }

  console.log(`  [${result.persona_id}] "${result.opening_prompt.substring(0, 30)}..." - ${status}`);
}
