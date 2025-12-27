// Input types

export interface Prompt {
  id: string;
  text: string;
  expected_tool: string;
}

export interface PromptsFile {
  prompts: Prompt[];
}

// Output types

export interface TestResult {
  prompt_id: string;
  iteration: number;
  invoked: boolean;
  tool_name: string | null;
}

export interface TestError {
  prompt_id: string;
  iteration: number;
  error: string;
}

export interface TestRunSummary {
  total_prompts: number;
  total_tests: number;
  successful_tests: number;
  skipped_tests: number;
  tools_invoked: number;
  correct_invocations: number;
  accuracy: number;
}

export interface TestRunConfig {
  concurrency: number;
  iterations_per_prompt: number;
}

export interface TestRun {
  test_run_id: string;
  metadata_version: string;
  started_at: string;
  completed_at: string;
  config: TestRunConfig;
  results: TestResult[];
  errors: TestError[];
  summary: TestRunSummary;
}

// Internal types for execution

export interface WorkItem {
  prompt: Prompt;
  iteration: number;
}

export interface WorkResult {
  prompt_id: string;
  iteration: number;
  success: boolean;
  invoked?: boolean;
  tool_name?: string | null;
  error?: string;
}

export interface DetectionResult {
  invoked: boolean;
  tool_name: string | null;
}

// CLI types

export interface RunOptions {
  version: string;
  prompts: string;
  concurrency: number;
  iterations: number;
}

export interface ExportOptions {
  input: string;
  output?: string;
}
