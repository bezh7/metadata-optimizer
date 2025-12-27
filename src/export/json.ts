import fs from 'fs';
import { TestRun } from '../types';
import { ConversationRun } from '../agent/types';

/**
 * Load a test run from JSON file
 */
export function loadTestRun(filepath: string): TestRun {
  if (!fs.existsSync(filepath)) {
    throw new Error(`Test run file not found: ${filepath}`);
  }

  const content = fs.readFileSync(filepath, 'utf-8');
  return JSON.parse(content) as TestRun;
}

/**
 * Save test run to JSON file
 */
export function saveTestRun(testRun: TestRun, filepath: string): void {
  fs.writeFileSync(filepath, JSON.stringify(testRun, null, 2));
}

/**
 * Load a conversation run from JSON file
 */
export function loadConversationRun(filepath: string): ConversationRun {
  if (!fs.existsSync(filepath)) {
    throw new Error(`Conversation run file not found: ${filepath}`);
  }

  const content = fs.readFileSync(filepath, 'utf-8');
  return JSON.parse(content) as ConversationRun;
}

/**
 * Save conversation run to JSON file
 */
export function saveConversationRun(run: ConversationRun, filepath: string): void {
  fs.writeFileSync(filepath, JSON.stringify(run, null, 2));
}
