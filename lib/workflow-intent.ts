export const greetingReply = 'Hello! What would you like me to help you with?';
export const clarificationReply = 'Please tell me which task you would like me to perform before I start the workflow.';

// Only match a complete greeting, never a greeting followed by a task.
export function isGreeting(message: string): boolean {
  const normalized = message.trim().toLowerCase().replace(/[.!?,\s]+$/g, '').trim();
  return /^(?:hi|hello|hey|hiya|hello there|hey there|hi there|good morning|good afternoon|good evening)$/.test(normalized);
}

// Recognize clear requests that name a configured API, including short forms
// such as "task 2" for an API named "Demo Task API".
export function explicitlyRequestsTool(message: string, toolNames: string[]): boolean {
  const text = message.toLowerCase().trim();
  if (/\b(?:don['’]?t|do not|never|without|avoid|cancel|stop|skip|how to|how do|what can|what does|explain)\b/.test(text)) return false;
  const action = /\b(?:use|call|run|fetch|get|find|show|tell|retrieve|check|look up|give|list)\b/.test(text);
  return toolNames.some(name => {
    const normalized = name.toLowerCase().trim();
    if (normalized.length >= 3 && text.includes(normalized) && action) return true;
    const terms = normalized.match(/[a-z]{4,}/g) ?? [];
    return terms.filter(term => !['demo', 'tool', 'service'].includes(term)).some(term =>
      new RegExp(`\\b${term}\\s+(?:#\\s*)?\\d+\\b`).test(text));
  });
}

// Malformed or ambiguous model responses never start a workflow.
export function intentAllowsRun(response: string | null): boolean {
  try {
    const parsed: unknown = JSON.parse(response ?? '');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) &&
      Object.hasOwn(parsed, 'start') && (parsed as { start?: unknown }).start === true;
  } catch {
    return false;
  }
}
