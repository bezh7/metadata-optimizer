#!/usr/bin/env node

import 'dotenv/config';
import { program } from 'commander';
import { 
  getPersistentContext, 
  launchRegularBrowser, 
  saveCookies, 
  hasExistingProfile,
  closeBrowser 
} from './browser/manager';
import { 
  executeTestSuite, 
  saveTestRun, 
  printSummary,
  executeConversationTestSuite,
  saveConversationRun,
  printConversationSummary,
} from './runner/executor';
import { exportTestRunToCSV, exportConversationRunToCSV } from './export/csv';
import { DEFAULTS, PATHS, URLS } from './config';
import { RunOptions, ExportOptions } from './types';
import { ConversationRunOptions } from './agent/types';
import fs from 'fs';
import path from 'path';
import readline from 'readline';

/**
 * Wait for user to press Enter
 */
async function waitForEnter(message: string): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(message, () => {
      rl.close();
      resolve();
    });
  });
}

/**
 * Auth command - opens browser for manual login
 */
async function authCommand(): Promise<void> {
  console.log('Opening browser for ChatGPT login...');
  console.log('Please log in to ChatGPT manually.\n');

  const context = await getPersistentContext(false); // Non-headless for login
  const page = await context.newPage();

  await page.goto(URLS.CHATGPT, { waitUntil: 'domcontentloaded' });

  await waitForEnter('Press Enter once you are logged in to ChatGPT...');

  // Save cookies for later use
  await saveCookies(context);

  await context.close();

  console.log('\nAuthentication saved! You can now run tests.');
}

/**
 * Run command - execute test suite
 */
async function runCommand(options: RunOptions): Promise<void> {
  console.log('\n=== Metadata Optimizer ===\n');
  console.log(`Metadata version: ${options.version}`);
  console.log(`Prompts file: ${options.prompts}`);
  console.log(`Concurrency: ${options.concurrency}`);
  console.log(`Iterations per prompt: ${options.iterations}`);

  // Check if prompts file exists
  if (!fs.existsSync(options.prompts)) {
    console.error(`\nError: Prompts file not found: ${options.prompts}`);
    process.exit(1);
  }

  // Check for existing profile
  if (!hasExistingProfile()) {
    console.log('\nNo saved session found. Please run "auth" command first to log in.');
    process.exit(1);
  }

  // Launch browser
  console.log('\nLaunching browser...');
  const browser = await launchRegularBrowser(false); // Non-headless for debugging

  try {
    // Execute test suite
    const testRun = await executeTestSuite(browser, options);

    // Save results
    const resultsPath = saveTestRun(testRun);
    console.log(`\nResults saved to: ${resultsPath}`);

    // Print summary
    printSummary(testRun);

    console.log('\nReady for next metadata version. Update your app and run again.');

  } finally {
    await closeBrowser();
  }
}

/**
 * Export command - convert JSON results to CSV
 */
async function exportCommand(options: ExportOptions): Promise<void> {
  if (!fs.existsSync(options.input)) {
    console.error(`Error: Input file not found: ${options.input}`);
    process.exit(1);
  }

  const outputPath = exportTestRunToCSV(options.input, options.output);
  console.log(`Exported to: ${outputPath}`);
}

/**
 * List command - show all test runs
 */
async function listCommand(): Promise<void> {
  if (!fs.existsSync(PATHS.RESULTS_DIR)) {
    console.log('No results found. Run some tests first!');
    return;
  }

  const files = fs.readdirSync(PATHS.RESULTS_DIR)
    .filter(f => f.endsWith('.json'))
    .sort()
    .reverse();

  if (files.length === 0) {
    console.log('No test runs found.');
    return;
  }

  console.log('\nAvailable test runs:\n');

  for (const file of files) {
    const filepath = path.join(PATHS.RESULTS_DIR, file);
    try {
      const content = fs.readFileSync(filepath, 'utf-8');
      const run = JSON.parse(content);
      console.log(`  ${file}`);
      console.log(`    Version: ${run.metadata_version}`);
      console.log(`    Tests: ${run.summary?.total_tests ?? run.summary?.total_conversations ?? 'N/A'}`);
      if (run.summary?.accuracy !== undefined) {
        console.log(`    Accuracy: ${(run.summary.accuracy * 100).toFixed(1)}%`);
      } else if (run.summary?.tool_invoked_count !== undefined) {
        const rate = run.summary.tool_invoked_count / run.summary.successful_conversations * 100;
        console.log(`    Invocation rate: ${rate.toFixed(1)}%`);
      }
      console.log('');
    } catch {
      console.log(`  ${file} (unable to parse)`);
    }
  }
}

/**
 * Conversation command - run conversational agent tests
 */
async function conversationCommand(options: ConversationRunOptions): Promise<void> {
  console.log('\n=== Metadata Optimizer - Conversation Mode ===\n');
  console.log(`Metadata version: ${options.version}`);
  console.log(`Personas file: ${options.personas}`);
  console.log(`Iterations per conversation: ${options.iterations}`);
  console.log(`Max turns per conversation: ${options.maxTurns}`);

  // Check if personas file exists
  if (!fs.existsSync(options.personas)) {
    console.error(`\nError: Personas file not found: ${options.personas}`);
    process.exit(1);
  }

  // Check for OPENAI_API_KEY
  if (!process.env.OPENAI_API_KEY) {
    console.error('\nError: OPENAI_API_KEY environment variable is not set.');
    console.error('Please set it to use the conversational agent.');
    process.exit(1);
  }

  // Check for existing profile
  if (!hasExistingProfile()) {
    console.log('\nNo saved session found. Please run "auth" command first to log in.');
    process.exit(1);
  }

  // Launch browser
  console.log('\nLaunching browser...');
  const browser = await launchRegularBrowser(false); // Non-headless for debugging

  try {
    // Execute conversation test suite
    const conversationRun = await executeConversationTestSuite(browser, options);

    // Save results
    const resultsPath = saveConversationRun(conversationRun);
    console.log(`\nResults saved to: ${resultsPath}`);

    // Print summary
    printConversationSummary(conversationRun);

    console.log('\nReady for next metadata version. Update your app and run again.');

  } finally {
    await closeBrowser();
  }
}

/**
 * Export conversation command - convert conversation JSON results to CSV
 */
async function exportConversationCommand(options: ExportOptions): Promise<void> {
  if (!fs.existsSync(options.input)) {
    console.error(`Error: Input file not found: ${options.input}`);
    process.exit(1);
  }

  const outputPath = exportConversationRunToCSV(options.input, options.output);
  console.log(`Exported to: ${outputPath}`);
}

// CLI setup
program
  .name('metadata-optimizer')
  .description('Automated testing framework for optimizing GPT app metadata')
  .version('1.0.0');

program
  .command('auth')
  .description('Open browser to log in to ChatGPT (run once)')
  .action(authCommand);

program
  .command('run')
  .description('Run test suite against current metadata version')
  .requiredOption('-m, --metadata <version>', 'Metadata version identifier (e.g., v0_baseline)')
  .option('-p, --prompts <path>', 'Path to prompts JSON file', DEFAULTS.PROMPTS_FILE)
  .option('-c, --concurrency <number>', 'Number of parallel browser contexts', String(DEFAULTS.CONCURRENCY))
  .option('-i, --iterations <number>', 'Iterations per prompt', String(DEFAULTS.ITERATIONS))
  .action(async (opts) => {
    const options: RunOptions = {
      version: opts.metadata,
      prompts: opts.prompts,
      concurrency: parseInt(opts.concurrency, 10),
      iterations: parseInt(opts.iterations, 10),
    };
    await runCommand(options);
  });

program
  .command('export')
  .description('Export test run results to CSV')
  .requiredOption('-i, --input <path>', 'Path to test run JSON file')
  .option('-o, --output <path>', 'Output CSV file path (defaults to same name as input)')
  .action(async (opts) => {
    const options: ExportOptions = {
      input: opts.input,
      output: opts.output,
    };
    await exportCommand(options);
  });

program
  .command('list')
  .description('List all test runs')
  .action(listCommand);

program
  .command('conversation')
  .description('Run conversational agent tests with personas')
  .requiredOption('-m, --metadata <version>', 'Metadata version identifier (e.g., v0_baseline)')
  .option('-p, --personas <path>', 'Path to personas JSON file', DEFAULTS.PERSONAS_FILE)
  .option('-i, --iterations <number>', 'Iterations per conversation', String(DEFAULTS.ITERATIONS))
  .option('-t, --max-turns <number>', 'Maximum turns per conversation', String(DEFAULTS.MAX_TURNS))
  .action(async (opts) => {
    const options: ConversationRunOptions = {
      version: opts.metadata,
      personas: opts.personas,
      iterations: parseInt(opts.iterations, 10),
      maxTurns: parseInt(opts.maxTurns, 10),
    };
    await conversationCommand(options);
  });

program
  .command('export-conversation')
  .description('Export conversation run results to CSV')
  .requiredOption('-i, --input <path>', 'Path to conversation run JSON file')
  .option('-o, --output <path>', 'Output CSV file path (defaults to same name as input)')
  .action(async (opts) => {
    const options: ExportOptions = {
      input: opts.input,
      output: opts.output,
    };
    await exportConversationCommand(options);
  });

program.parse();
