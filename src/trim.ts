export interface Message {
  role: string;
  content: string;
  pinned?: boolean;
}

export interface Conversation {
  model?: string;
  messages: Message[];
}

export interface TrimOptions {
  maxTokens: number;
  keepSystem?: boolean;
  reserveForReply?: number;
}

export interface TrimResult {
  conversation: Conversation;
  dropped: number;
  tokens: number;
  overBudget: boolean;
}

const CHARS_PER_TOKEN = 4;
const MESSAGE_OVERHEAD = 4;

export function estimateTokens(text: string): number {
  if (text.length === 0) {
    return 0;
  }
  return Math.ceil(text.length / CHARS_PER_TOKEN) + MESSAGE_OVERHEAD;
}

export function messageTokens(message: Message): number {
  return estimateTokens(message.role) + estimateTokens(message.content);
}

export function conversationTokens(conversation: Conversation): number {
  return conversation.messages.reduce((sum, message) => sum + messageTokens(message), 0);
}

function isProtected(message: Message, keepSystem: boolean): boolean {
  if (message.pinned === true) {
    return true;
  }
  return keepSystem && message.role === 'system';
}

export function trimConversation(
  conversation: Conversation,
  options: TrimOptions,
): TrimResult {
  const reserve = options.reserveForReply ?? 0;
  const budget = Math.max(0, options.maxTokens - reserve);
  const keepSystem = options.keepSystem ?? true;
  const messages = conversation.messages.map((message) => ({ ...message }));
  let tokens = conversationTokens({ ...conversation, messages });
  let dropped = 0;
  let cursor = 0;

  while (tokens > budget && cursor < messages.length) {
    const candidate = messages[cursor];
    if (isProtected(candidate, keepSystem)) {
      cursor += 1;
      continue;
    }
    tokens -= messageTokens(candidate);
    messages.splice(cursor, 1);
    dropped += 1;
  }

  return {
    conversation: { ...conversation, messages },
    dropped,
    tokens,
    overBudget: tokens > budget,
  };
}

export function parseConversation(raw: string): Conversation {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('conversation must be a JSON object');
  }
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.messages)) {
    throw new Error('conversation.messages must be an array');
  }
  const messages = record.messages.map((entry, index) => {
    if (typeof entry !== 'object' || entry === null) {
      throw new Error(`message ${index} must be an object`);
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.role !== 'string' || typeof item.content !== 'string') {
      throw new Error(`message ${index} needs string role and content`);
    }
    const message: Message = { role: item.role, content: item.content };
    if (item.pinned === true) {
      message.pinned = true;
    }
    return message;
  });
  const conversation: Conversation = { messages };
  if (typeof record.model === 'string') {
    conversation.model = record.model;
  }
  return conversation;
}
