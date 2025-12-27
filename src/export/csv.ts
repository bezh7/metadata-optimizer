import fs from 'fs';
import path from 'path';
import { TestRun, Prompt, PromptsFile } from '../types';
import { ConversationRun } from '../agent/types';
import { loadTestRun, loadConversationRun } from './json';
import { PATHS } from '../config';

/**
 * Escape a value for CSV (handle commas, quotes, newlines)
 */
function escapeCSV(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  
  const str = String(value);
  
  // If contains comma, quote, or newline, wrap in quotes and escape internal quotes
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  
  return str;
}

/**
 * Export test run results to CSV format
 */
export function exportToCSV(testRun: TestRun, outputPath: string, prompts?: Prompt[]): void {
  // Build a map of prompts for expected_tool lookup
  const promptMap = new Map<string, Prompt>();
  if (prompts) {
    for (const p of prompts) {
      promptMap.set(p.id, p);
    }
  }

  // CSV header
  const headers = [
    'prompt_id',
    'expected_tool',
    'iteration',
    'invoked',
    'tool_name',
    'correct',
    'metadata_version',
  ];

  const rows: string[] = [headers.join(',')];

  // Add result rows
  for (const result of testRun.results) {
    const prompt = promptMap.get(result.prompt_id);
    const expectedTool = prompt?.expected_tool ?? '';
    
    let correct: string;
    if (!result.invoked) {
      correct = 'false';
    } else if (!result.tool_name) {
      correct = 'unknown';
    } else {
      correct = result.tool_name === expectedTool ? 'true' : 'false';
    }

    const row = [
      escapeCSV(result.prompt_id),
      escapeCSV(expectedTool),
      String(result.iteration),
      String(result.invoked),
      escapeCSV(result.tool_name),
      correct,
      escapeCSV(testRun.metadata_version),
    ];

    rows.push(row.join(','));
  }

  // Add error rows
  for (const error of testRun.errors) {
    const prompt = promptMap.get(error.prompt_id);
    const expectedTool = prompt?.expected_tool ?? '';

    const row = [
      escapeCSV(error.prompt_id),
      escapeCSV(expectedTool),
      String(error.iteration),
      '', // invoked
      '', // tool_name
      'skipped',
      escapeCSV(testRun.metadata_version),
    ];

    rows.push(row.join(','));
  }

  // Write to file
  fs.writeFileSync(outputPath, rows.join('\n'));
}

/**
 * Load prompts file if it exists
 */
function tryLoadPrompts(promptsPath: string): Prompt[] | undefined {
  try {
    if (fs.existsSync(promptsPath)) {
      const content = fs.readFileSync(promptsPath, 'utf-8');
      const data: PromptsFile = JSON.parse(content);
      return data.prompts;
    }
  } catch {
    // Ignore errors
  }
  return undefined;
}

/**
 * Export test run from JSON file to CSV
 */
export function exportTestRunToCSV(inputPath: string, outputPath?: string): string {
  const testRun = loadTestRun(inputPath);

  // Try to load prompts from default location
  const prompts = tryLoadPrompts(path.join(PATHS.DATA_DIR, 'prompts.json'));

  // Determine output path
  const finalOutputPath = outputPath ?? inputPath.replace('.json', '.csv');

  exportToCSV(testRun, finalOutputPath, prompts);

  return finalOutputPath;
}

/**
 * Export conversation run results to CSV format
 */
export function exportConversationToCSV(run: ConversationRun, outputPath: string): void {
  // CSV header - one row per conversation
  const headers = [
    'conversation_id',
    'persona_id',
    'opening_prompt',
    'iteration',
    'tool_invoked',
    'tool_name',
    'turns',
    'termination_reason',
    'metadata_version',
  ];

  const rows: string[] = [headers.join(',')];

  // Add result rows
  for (const conv of run.conversations) {
    const row = [
      escapeCSV(conv.conversation_id),
      escapeCSV(conv.persona_id),
      escapeCSV(conv.opening_prompt),
      String(conv.iteration),
      String(conv.outcome.tool_invoked),
      escapeCSV(conv.outcome.tool_name),
      String(conv.exchanges.length),
      escapeCSV(conv.outcome.termination_reason),
      escapeCSV(run.metadata_version),
    ];

    rows.push(row.join(','));
  }

  // Add error rows
  for (const error of run.errors) {
    const row = [
      escapeCSV(error.conversation_id),
      escapeCSV(error.persona_id),
      escapeCSV(error.opening_prompt),
      String(error.iteration),
      '', // tool_invoked
      '', // tool_name
      'error',
      '', // termination_reason
      escapeCSV(run.metadata_version),
    ];

    rows.push(row.join(','));
  }

  // Write to file
  fs.writeFileSync(outputPath, rows.join('\n'));
}

/**
 * Export conversation run from JSON file to CSV
 */
export function exportConversationRunToCSV(inputPath: string, outputPath?: string): string {
  const run = loadConversationRun(inputPath);

  // Determine output path
  const finalOutputPath = outputPath ?? inputPath.replace('.json', '.csv');

  exportConversationToCSV(run, finalOutputPath);

  return finalOutputPath;
}
