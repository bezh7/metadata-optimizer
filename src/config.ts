import path from 'path';

// ChatGPT selectors
export const SELECTORS = {
  // Input field - ProseMirror contenteditable div
  PROMPT_INPUT: '#prompt-textarea',
  
  // Response state detection
  STOP_BUTTON: 'button[data-testid="stop-button"]',
  VOICE_BUTTON: 'button[aria-label="Start voice mode"]',
  
  // Tool detection - iframe from ChatGPT's sandbox domain indicates tool invocation
  TOOL_IFRAME: 'iframe[src*="web-sandbox.oaiusercontent.com"]',
  
  // Tool name extraction (best effort)
  TOOL_NAME: 'div.text-token-text-primary.text-sm',
} as const;

// URLs
export const URLS = {
  CHATGPT: 'https://chatgpt.com',
} as const;

// Timeouts (in milliseconds)
export const TIMEOUTS = {
  RESPONSE_START: 30000,    // Wait for response to start
  RESPONSE_COMPLETE: 120000, // Wait for response to complete
  PAGE_LOAD: 30000,         // Page navigation timeout
  TOOL_DETECTION: 5000,     // Wait for iframe to appear after response
} as const;

// Paths
export const PATHS = {
  BROWSER_PROFILE: path.join(process.cwd(), '.browser-profile'),
  RESULTS_DIR: path.join(process.cwd(), 'results'),
  DATA_DIR: path.join(process.cwd(), 'data'),
} as const;

// Defaults
export const DEFAULTS = {
  CONCURRENCY: 3,
  ITERATIONS: 3,
  MAX_TURNS: 5,
  PROMPTS_FILE: path.join(PATHS.DATA_DIR, 'prompts.json'),
  PERSONAS_FILE: path.join(PATHS.DATA_DIR, 'personas.json'),
} as const;

// OpenAI API configuration
export const OPENAI = {
  API_KEY: process.env.OPENAI_API_KEY || '',
  BASE_URL: 'https://api.openai.com/v1',
  MODEL: 'gpt-4o-mini',
} as const;
