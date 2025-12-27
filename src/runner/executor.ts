import { Browser, Page } from 'playwright';
import { 
  Prompt, 
  PromptsFile, 
  TestRun, 
  TestResult, 
  TestError, 
  WorkItem, 
  WorkResult,
  RunOptions 
} from '../types';
import {
  Persona,
  PersonasFile,
  ConversationRun,
  ConversationResult,
  ConversationError,
  ConversationRunOptions,
  ConversationWorkItem,
} from '../agent/types';
import { ContextPool } from '../browser/pool';
import { startNewConversation, sendPrompt, waitForResponse } from '../chatgpt/page';
import { detectToolInvocation } from '../chatgpt/detector';
import { runConversation, logConversationProgress } from '../agent/conversation';
import { PATHS, DEFAULTS } from '../config';
import fs from 'fs';
import path from 'path';

/**
 * Load prompts from JSON file
 */
export function loadPrompts(promptsPath: string): Prompt[] {
  if (!fs.existsSync(promptsPath)) {
    throw new Error(`Prompts file not found: ${promptsPath}`);
  }

  const content = fs.readFileSync(promptsPath, 'utf-8');
  const data: PromptsFile = JSON.parse(content);

  if (!data.prompts || !Array.isArray(data.prompts)) {
    throw new Error('Invalid prompts file format: expected { prompts: [...] }');
  }

  return data.prompts;
}

/**
 * Create work items from prompts and iterations
 */
function createWorkQueue(prompts: Prompt[], iterations: number): WorkItem[] {
  const queue: WorkItem[] = [];

  for (const prompt of prompts) {
    for (let i = 1; i <= iterations; i++) {
      queue.push({
        prompt,
        iteration: i,
      });
    }
  }

  return queue;
}

/**
 * Process a single work item (one prompt, one iteration)
 */
async function processWorkItem(page: Page, item: WorkItem): Promise<WorkResult> {
  const { prompt, iteration } = item;

  try {
    // Start fresh conversation
    await startNewConversation(page);

    // Send the prompt
    await sendPrompt(page, prompt.text);

    // Wait for response to complete
    await waitForResponse(page);

    // Detect tool invocation
    const detection = await detectToolInvocation(page);

    return {
      prompt_id: prompt.id,
      iteration,
      success: true,
      invoked: detection.invoked,
      tool_name: detection.tool_name,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    return {
      prompt_id: prompt.id,
      iteration,
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Worker function that processes items from the queue
 */
async function worker(
  workerId: number,
  page: Page,
  queue: WorkItem[],
  results: WorkResult[],
  getNextItem: () => WorkItem | undefined,
  onProgress: (completed: number, total: number) => void
): Promise<void> {
  let item: WorkItem | undefined;

  while ((item = getNextItem()) !== undefined) {
    const result = await processWorkItem(page, item);
    results.push(result);
    
    onProgress(results.length, queue.length);
  }
}

/**
 * Execute the test suite
 */
export async function executeTestSuite(
  browser: Browser,
  options: RunOptions
): Promise<TestRun> {
  const startedAt = new Date().toISOString();
  const testRunId = `run_${new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15)}`;

  // Load prompts
  console.log(`Loading prompts from ${options.prompts}...`);
  const prompts = loadPrompts(options.prompts);
  console.log(`Loaded ${prompts.length} prompts`);

  // Create work queue
  const queue = createWorkQueue(prompts, options.iterations);
  console.log(`Created ${queue.length} test items (${prompts.length} prompts x ${options.iterations} iterations)`);

  // Initialize context pool
  const pool = new ContextPool(browser, options.concurrency);
  await pool.initialize();

  // Results collection
  const workResults: WorkResult[] = [];
  let queueIndex = 0;

  // Thread-safe queue access
  const getNextItem = (): WorkItem | undefined => {
    if (queueIndex >= queue.length) {
      return undefined;
    }
    return queue[queueIndex++];
  };

  // Progress callback
  const onProgress = (completed: number, total: number) => {
    const percent = Math.round((completed / total) * 100);
    process.stdout.write(`\rProgress: ${completed}/${total} (${percent}%)`);
  };

  console.log(`\nStarting test execution with ${options.concurrency} parallel workers...`);

  // Start workers
  const workerPromises: Promise<void>[] = [];

  for (let i = 0; i < options.concurrency; i++) {
    const acquired = pool.acquire();
    if (acquired) {
      workerPromises.push(
        worker(i, acquired.page, queue, workResults, getNextItem, onProgress)
          .finally(() => pool.release(acquired.page))
      );
    }
  }

  // Wait for all workers to complete
  await Promise.all(workerPromises);

  console.log('\n');

  // Clean up
  await pool.drain();

  const completedAt = new Date().toISOString();

  // Process results
  const testResults: TestResult[] = [];
  const testErrors: TestError[] = [];

  for (const result of workResults) {
    if (result.success) {
      testResults.push({
        prompt_id: result.prompt_id,
        iteration: result.iteration,
        invoked: result.invoked!,
        tool_name: result.tool_name ?? null,
      });
    } else {
      testErrors.push({
        prompt_id: result.prompt_id,
        iteration: result.iteration,
        error: result.error!,
      });
    }
  }

  // Calculate summary
  const promptMap = new Map(prompts.map(p => [p.id, p]));
  let correctInvocations = 0;
  let toolsInvoked = 0;

  for (const result of testResults) {
    if (result.invoked) {
      toolsInvoked++;
      
      const prompt = promptMap.get(result.prompt_id);
      if (prompt && result.tool_name === prompt.expected_tool) {
        correctInvocations++;
      }
    }
  }

  const summary = {
    total_prompts: prompts.length,
    total_tests: queue.length,
    successful_tests: testResults.length,
    skipped_tests: testErrors.length,
    tools_invoked: toolsInvoked,
    correct_invocations: correctInvocations,
    accuracy: testResults.length > 0 ? correctInvocations / testResults.length : 0,
  };

  const testRun: TestRun = {
    test_run_id: testRunId,
    metadata_version: options.version,
    started_at: startedAt,
    completed_at: completedAt,
    config: {
      concurrency: options.concurrency,
      iterations_per_prompt: options.iterations,
    },
    results: testResults,
    errors: testErrors,
    summary,
  };

  return testRun;
}

/**
 * Save test run results to JSON file
 */
export function saveTestRun(testRun: TestRun): string {
  // Ensure results directory exists
  if (!fs.existsSync(PATHS.RESULTS_DIR)) {
    fs.mkdirSync(PATHS.RESULTS_DIR, { recursive: true });
  }

  const filename = `${testRun.test_run_id}_${testRun.metadata_version}.json`;
  const filepath = path.join(PATHS.RESULTS_DIR, filename);

  fs.writeFileSync(filepath, JSON.stringify(testRun, null, 2));

  return filepath;
}

/**
 * Print test run summary to console
 */
export function printSummary(testRun: TestRun): void {
  const { summary } = testRun;

  console.log('='.repeat(50));
  console.log(`Test Run Complete: ${testRun.metadata_version}`);
  console.log('='.repeat(50));
  console.log(`  Total prompts:        ${summary.total_prompts}`);
  console.log(`  Total tests:          ${summary.total_tests}`);
  console.log(`  Successful:           ${summary.successful_tests}`);
  console.log(`  Skipped (errors):     ${summary.skipped_tests}`);
  console.log(`  Tools invoked:        ${summary.tools_invoked}`);
  console.log(`  Correct invocations:  ${summary.correct_invocations}`);
  console.log(`  Accuracy:             ${(summary.accuracy * 100).toFixed(1)}%`);
  console.log('='.repeat(50));

  if (testRun.errors.length > 0) {
    console.log('\nErrors encountered:');
    for (const error of testRun.errors.slice(0, 5)) {
      console.log(`  - ${error.prompt_id} (iteration ${error.iteration}): ${error.error}`);
    }
    if (testRun.errors.length > 5) {
      console.log(`  ... and ${testRun.errors.length - 5} more errors`);
    }
  }
}

// ============================================================================
// Conversation Test Mode
// ============================================================================

/**
 * Load personas from JSON file
 */
export function loadPersonas(personasPath: string): Persona[] {
  if (!fs.existsSync(personasPath)) {
    throw new Error(`Personas file not found: ${personasPath}`);
  }

  const content = fs.readFileSync(personasPath, 'utf-8');
  const data: PersonasFile = JSON.parse(content);

  if (!data.personas || !Array.isArray(data.personas)) {
    throw new Error('Invalid personas file format: expected { personas: [...] }');
  }

  return data.personas;
}

/**
 * Create work items for conversation tests
 */
function createConversationWorkQueue(
  personas: Persona[], 
  iterations: number
): ConversationWorkItem[] {
  const queue: ConversationWorkItem[] = [];

  for (const persona of personas) {
    for (const openingPrompt of persona.opening_prompts) {
      for (let i = 1; i <= iterations; i++) {
        queue.push({
          persona,
          opening_prompt: openingPrompt,
          iteration: i,
        });
      }
    }
  }

  return queue;
}

/**
 * Execute conversation test suite
 */
export async function executeConversationTestSuite(
  browser: Browser,
  options: ConversationRunOptions
): Promise<ConversationRun> {
  const startedAt = new Date().toISOString();
  const runId = `conv_run_${new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15)}`;

  // Load personas
  console.log(`Loading personas from ${options.personas}...`);
  const personas = loadPersonas(options.personas);
  console.log(`Loaded ${personas.length} personas`);

  // Create work queue
  const queue = createConversationWorkQueue(personas, options.iterations);
  const totalOpeningPrompts = personas.reduce((sum, p) => sum + p.opening_prompts.length, 0);
  console.log(`Created ${queue.length} conversation items (${totalOpeningPrompts} opening prompts x ${options.iterations} iterations)`);

  // Initialize a single browser context (sequential execution)
  const pool = new ContextPool(browser, 1);
  await pool.initialize();

  const acquired = pool.acquire();
  if (!acquired) {
    throw new Error('Failed to acquire browser context');
  }

  const page = acquired.page;

  // Results collection
  const conversationResults: ConversationResult[] = [];
  const conversationErrors: ConversationError[] = [];

  console.log(`\nStarting conversation tests (sequential)...`);
  console.log(`Max turns per conversation: ${options.maxTurns}\n`);

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    const progress = `[${i + 1}/${queue.length}]`;

    try {
      console.log(`${progress} Running: ${item.persona.id} - "${item.opening_prompt.substring(0, 40)}..." (iteration ${item.iteration})`);
      
      const result = await runConversation(
        page,
        item.persona,
        item.opening_prompt,
        item.iteration,
        options.maxTurns
      );

      conversationResults.push(result);
      logConversationProgress(result);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.log(`  ERROR: ${errorMessage}`);

      conversationErrors.push({
        conversation_id: `error_${i}`,
        persona_id: item.persona.id,
        opening_prompt: item.opening_prompt,
        iteration: item.iteration,
        error: errorMessage,
      });
    }
  }

  // Clean up
  pool.release(page);
  await pool.drain();

  const completedAt = new Date().toISOString();

  // Calculate summary
  const toolInvokedCount = conversationResults.filter(r => r.outcome.tool_invoked).length;
  const turnsToInvocation = conversationResults
    .filter(r => r.outcome.turns_to_invocation !== null)
    .map(r => r.outcome.turns_to_invocation as number);
  
  const averageTurns = turnsToInvocation.length > 0
    ? turnsToInvocation.reduce((a, b) => a + b, 0) / turnsToInvocation.length
    : null;

  const summary = {
    total_personas: personas.length,
    total_conversations: queue.length,
    successful_conversations: conversationResults.length,
    failed_conversations: conversationErrors.length,
    tool_invoked_count: toolInvokedCount,
    average_turns_to_invocation: averageTurns,
  };

  const conversationRun: ConversationRun = {
    run_id: runId,
    metadata_version: options.version,
    started_at: startedAt,
    completed_at: completedAt,
    config: {
      iterations_per_conversation: options.iterations,
      max_turns: options.maxTurns,
    },
    conversations: conversationResults,
    errors: conversationErrors,
    summary,
  };

  return conversationRun;
}

/**
 * Save conversation run results to JSON file
 */
export function saveConversationRun(run: ConversationRun): string {
  // Ensure results directory exists
  if (!fs.existsSync(PATHS.RESULTS_DIR)) {
    fs.mkdirSync(PATHS.RESULTS_DIR, { recursive: true });
  }

  const filename = `${run.run_id}_${run.metadata_version}.json`;
  const filepath = path.join(PATHS.RESULTS_DIR, filename);

  fs.writeFileSync(filepath, JSON.stringify(run, null, 2));

  return filepath;
}

/**
 * Print conversation run summary to console
 */
export function printConversationSummary(run: ConversationRun): void {
  const { summary } = run;

  console.log('\n' + '='.repeat(50));
  console.log(`Conversation Run Complete: ${run.metadata_version}`);
  console.log('='.repeat(50));
  console.log(`  Total personas:           ${summary.total_personas}`);
  console.log(`  Total conversations:      ${summary.total_conversations}`);
  console.log(`  Successful:               ${summary.successful_conversations}`);
  console.log(`  Failed:                   ${summary.failed_conversations}`);
  console.log(`  Tool invoked:             ${summary.tool_invoked_count}`);
  console.log(`  Invocation rate:          ${(summary.tool_invoked_count / summary.successful_conversations * 100).toFixed(1)}%`);
  if (summary.average_turns_to_invocation !== null) {
    console.log(`  Avg turns to invocation:  ${summary.average_turns_to_invocation.toFixed(1)}`);
  }
  console.log('='.repeat(50));

  if (run.errors.length > 0) {
    console.log('\nErrors encountered:');
    for (const error of run.errors.slice(0, 5)) {
      console.log(`  - ${error.persona_id} (iteration ${error.iteration}): ${error.error}`);
    }
    if (run.errors.length > 5) {
      console.log(`  ... and ${run.errors.length - 5} more errors`);
    }
  }
}
