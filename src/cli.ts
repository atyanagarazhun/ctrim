#!/usr/bin/env node
import { readFileSync } from 'node:fs';

import { conversationTokens, parseConversation, trimConversation } from './trim.ts';

export interface CliOptions {
  file: string;
  maxTokens: number;
  reserve: number;
  keepSystem: boolean;
  dryRun: boolean;
  pretty: boolean;
}

export const USAGE = [
  'usage: ctrim <chat.json> --max-tokens <n> [options]',
  '',
  'options:',
  '  --max-tokens <n>  token ceiling for the trimmed conversation',
  '  --reserve <n>     tokens held back for the reply (default 0)',
  '  --drop-system     allow system messages to be trimmed',
  '  --dry-run         print counts instead of the conversation',
  '  --compact         emit single-line JSON',
].join('\n');

function readNumber(flag: string, raw: string | undefined): number {
  if (raw === undefined) {
    throw new Error(`${flag} needs a value`);
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${flag} must be a non-negative integer`);
  }
  return value;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    file: '',
    maxTokens: 0,
    reserve: 0,
    keepSystem: true,
    dryRun: false,
    pretty: true,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--max-tokens') {
      options.maxTokens = readNumber(arg, argv[index + 1]);
      index += 1;
    } else if (arg === '--reserve') {
      options.reserve = readNumber(arg, argv[index + 1]);
      index += 1;
    } else if (arg === '--drop-system') {
      options.keepSystem = false;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--compact') {
      options.pretty = false;
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith('-')) {
      throw new Error(`unknown flag: ${arg}`);
    } else if (options.file === '') {
      options.file = arg;
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }

  if (options.file === '') {
    throw new Error('missing conversation file');
  }
  if (options.maxTokens <= 0) {
    throw new Error('--max-tokens must be greater than zero');
  }
  return options;
}

export function run(argv: string[]): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    console.error(USAGE);
    return 2;
  }

  const conversation = parseConversation(readFileSync(options.file, 'utf8'));
  const before = conversationTokens(conversation);
  const result = trimConversation(conversation, {
    maxTokens: options.maxTokens,
    keepSystem: options.keepSystem,
    reserveForReply: options.reserve,
  });

  if (options.dryRun) {
    console.log(`messages before: ${conversation.messages.length}`);
    console.log(`messages after: ${result.conversation.messages.length}`);
    console.log(`tokens before: ${before}`);
    console.log(`tokens after: ${result.tokens}`);
    console.log(`dropped: ${result.dropped}`);
    return result.overBudget ? 1 : 0;
  }

  const spacing = options.pretty ? 2 : 0;
  console.log(JSON.stringify(result.conversation, null, spacing));
  return result.overBudget ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(run(process.argv.slice(2)));
}
