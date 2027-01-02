import test from 'node:test';
import assert from 'node:assert/strict';

import { conversationTokens, trimConversation } from '../src/trim.ts';

test('reserve keeps headroom for the reply', () => {
  const conversation = {
    messages: [
      { role: 'system', content: 'You are terse.' },
      { role: 'user', content: 'u'.repeat(800) },
      { role: 'assistant', content: 'a'.repeat(800) },
      { role: 'user', content: 'final question' },
    ],
  };
  const total = conversationTokens(conversation);
  const result = trimConversation(conversation, {
    maxTokens: total - 10,
    reserveForReply: 100,
  });
  assert.ok(result.tokens <= total - 100);
  assert.ok(result.dropped > 0);
});

test('reserve larger than the ceiling trims every unprotected turn', () => {
  const conversation = {
    messages: [
      { role: 'user', content: 'x'.repeat(100) },
      { role: 'user', content: 'y'.repeat(100) },
    ],
  };
  const result = trimConversation(conversation, { maxTokens: 50, reserveForReply: 80 });
  assert.equal(result.conversation.messages.length, 0);
  assert.equal(result.dropped, 2);
  assert.equal(result.overBudget, false);
});
