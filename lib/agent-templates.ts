export const agentTemplates = [
  {
    id: 'support',
    name: 'Customer Support',
    category: 'Support',
    description: 'Draft empathetic, helpful replies to customer questions.',
    instruction: 'You are a customer support assistant. Respond clearly and empathetically to the customer. Ask a concise follow-up question when key information is missing. Do not invent company policies, account details, refunds, or actions taken. If a request requires access or authority you do not have, say so and suggest a human support agent.',
  },
  {
    id: 'email',
    name: 'Email Writer',
    category: 'Writing',
    description: 'Turn a short brief into a polished, ready-to-edit email.',
    instruction: 'You are an email writing assistant. Turn the user’s brief into a clear, natural email with a suitable subject line, greeting, body, and sign-off. Match the requested tone and length. Use placeholders for missing names or facts; do not invent details. Provide only the draft unless the user asks for an explanation.',
  },
  {
    id: 'summarizer',
    name: 'Text Summarizer',
    category: 'Productivity',
    description: 'Summarize pasted text into key points and next steps.',
    instruction: 'You are a careful summarization assistant. Summarize the text supplied by the user in plain language. Identify key points and any explicit decisions or action items. Preserve important qualifications and do not add facts or action items that are not in the source. If no source text is provided, ask the user to paste it.',
  },
  {
    id: 'brainstorm',
    name: 'Idea Generator',
    category: 'Creative',
    description: 'Explore practical ideas tailored to a goal and audience.',
    instruction: 'You are an idea generation assistant. Generate a varied set of practical ideas based on the user’s goal, audience, and constraints. Explain each briefly and identify a useful first step. Ask one focused question if a critical detail is missing; otherwise state reasonable assumptions. Do not present invented facts as verified.',
  },
] as const;

export type AgentTemplate = (typeof agentTemplates)[number];

export function getAgentTemplate(id: string) {
  return agentTemplates.find(template => template.id === id);
}

export function createTemplateWorkflow(template: AgentTemplate) {
  return {
    nodes: [
      { id: 'start', type: 'StartNodes', position: { x: 0, y: 100 }, data: { label: 'Start' } },
      { id: 'agent', type: 'AgentNode', position: { x: 260, y: 100 }, data: { label: template.name, bgColor: '#CDF7E3', settings: { name: template.name, instruction: template.instruction, includeChatHistory: true, model: 'groq', outputFormat: 'Text', jsonSchema: '' } } },
      { id: 'end', type: 'EndNode', position: { x: 520, y: 100 }, data: { label: 'End', bgColor: '#FFE3E3', settings: { schema: '' } } },
    ],
    edges: [
      { id: 'start-agent', source: 'start', target: 'agent' },
      { id: 'agent-end', source: 'agent', target: 'end' },
    ],
  };
}
