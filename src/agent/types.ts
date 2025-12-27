// Persona types

export interface Persona {
  id: string;
  name: string;
  background: string;
  communication_style: string;
  opening_prompts: string[];
}

export interface PersonasFile {
  personas: Persona[];
}

// Conversation types

export interface ToolInvocation {
  name: string;
  parameters?: Record<string, unknown>;
}

export interface Exchange {
  turn: number;
  user_message: string;
  assistant_summary: string;
  tool_invoked: ToolInvocation | null;
}

export type TerminationReason = 'tool_invoked' | 'max_turns' | 'early_termination';

export interface ConversationOutcome {
  tool_invoked: boolean;
  turns_to_invocation: number | null;
  tool_name: string | null;
  termination_reason: TerminationReason;
}

export interface ConversationResult {
  conversation_id: string;
  persona_id: string;
  opening_prompt: string;
  iteration: number;
  exchanges: Exchange[];
  outcome: ConversationOutcome;
}

export interface ConversationError {
  conversation_id: string;
  persona_id: string;
  opening_prompt: string;
  iteration: number;
  error: string;
  partial_exchanges?: Exchange[];
}

export interface ConversationRunSummary {
  total_personas: number;
  total_conversations: number;
  successful_conversations: number;
  failed_conversations: number;
  tool_invoked_count: number;
  average_turns_to_invocation: number | null;
}

export interface ConversationRunConfig {
  iterations_per_conversation: number;
  max_turns: number;
}

export interface ConversationRun {
  run_id: string;
  metadata_version: string;
  started_at: string;
  completed_at: string;
  config: ConversationRunConfig;
  conversations: ConversationResult[];
  errors: ConversationError[];
  summary: ConversationRunSummary;
}

// CLI types

export interface ConversationRunOptions {
  version: string;
  personas: string;
  iterations: number;
  maxTurns: number;
}

// Internal types

export interface ConversationWorkItem {
  persona: Persona;
  opening_prompt: string;
  iteration: number;
}
