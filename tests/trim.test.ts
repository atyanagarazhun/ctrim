import test from 'node:test';
import assert from 'node:assert/strict';

import {
  conversationTokens,
  estimateTokens,
  parseConversation,
  trimConversation,
} from '../src/trim.ts';
import { parseArgs } from '../src/cli.ts';

function sample() {
  return {
    model: 'small-chat',
    messages: [
      { role: 'system', content: 'You are terse.' },
      { role: 'user', content: 'x'.repeat(400) },
      { role: 'assistant', content: 'y'.repeat(400) },
      { role: 'user', content: 'latest question' },
    ],
  };
}

test('estimateTokens rounds up and adds overhead', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens('abcd'), 5);
  assert.equal(estimateTokens('abcde'), 6);
});

test('conversationTokens sums role and content', () => {
  const total = conversationTokens({ messages: [{ role: 'user', content: 'abcd' }] });
  assert.equal(total, 10);
});

test('drops the oldest unprotected message first', () => {
  const conversation = sample();
  const before = conversationTokens(conversation);
  const result = trimConversation(conversation, { maxTokens: before - 1 });
  assert.equal(result.dropped, 1);
  assert.equal(result.conversation.messages[0].role, 'system');
  assert.equal(result.conversation.messages.at(-1)?.content, 'latest question');
  assert.ok(result.tokens < before);
});

test('keeps system messages unless asked to drop them', () => {
  const conversation = { messages: [{ role: 'system', content: 's'.repeat(200) }] };
  const kept = trimConversation(conversation, { maxTokens: 1 });
  assert.equal(kept.dropped, 0);
  assert.equal(kept.overBudget, true);

  const dropped = trimConversation(conversation, { maxTokens: 1, keepSystem: false });
  assert.equal(dropped.dropped, 1);
  assert.equal(dropped.overBudget, false);
});

test('pinned messages survive trimming', () => {
  const conversation = {
    messages: [
      { role: 'user', content: 'a'.repeat(100), pinned: true },
      { role: 'user', content: 'b'.repeat(400) },
    ],
  };
  const result = trimConversation(conversation, { maxTokens: 60 });
  assert.equal(result.conversation.messages.length, 1);
  assert.equal(result.conversation.messages[0].pinned, true);
});

test('reserve shrinks the usable budget', () => {
  const conversation = sample();
  const roomy = trimConversation(conversation, { maxTokens: 400, reserveForReply: 0 });
  const tight = trimConversation(conversation, { maxTokens: 400, reserveForReply: 200 });
  assert.ok(tight.tokens <= roomy.tokens);
  assert.ok(tight.dropped >= roomy.dropped);
});

test('parseConversation rejects malformed input', () => {
  assert.throws(() => parseConversation('[]'), /JSON object/);
  assert.throws(() => parseConversation('{"messages":{}}'), /must be an array/);
  assert.throws(() => parseConversation('{"messages":[{"role":"user"}]}'), /role and content/);
});

test('parseArgs reads flags and validates the ceiling', () => {
  const options = parseArgs([
    'chat.json',
    '--max-tokens',
    '3000',
    '--reserve',
    '200',
    '--compact',
  ]);
  assert.equal(options.file, 'chat.json');
  assert.equal(options.maxTokens, 3000);
  assert.equal(options.reserve, 200);
  assert.equal(options.pretty, false);
  assert.throws(() => parseArgs(['chat.json']), /max-tokens/);
  assert.throws(() => parseArgs(['chat.json', '--max-tokens', '-1']), /non-negative/);
});
