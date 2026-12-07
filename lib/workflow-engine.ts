export type WorkflowNode = { id: string; type: string; data: { label?: string; settings?: Record<string, unknown> } };
export type WorkflowEdge = { source: string; target: string; sourceHandle?: string | null };
export type WorkflowGraph = { nodes: WorkflowNode[]; edges: WorkflowEdge[] };
export type WorkflowState = {
  nodeId: string; input: string; output: string; lastResult: unknown;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  iteration: number; loopCounts: Record<string, number>; steps: number; externalCalls: number;
};
export type WorkflowDependencies = {
  evaluate: (expression: string, data: unknown) => boolean;
  runAgent: (node: WorkflowNode, state: WorkflowState) => Promise<string>;
  runApi: (node: WorkflowNode, state: WorkflowState) => Promise<unknown>;
  deadline?: number;
};
export type WorkflowOutcome =
  | { status: 'completed'; state: WorkflowState }
  | { status: 'approval'; state: WorkflowState; message: string };

const supported = new Set(['StartNodes', 'AgentNode', 'ApiNode', 'IfElseNode', 'WhileNode', 'ApprovalNode', 'EndNode']);

function branch(graph: WorkflowGraph, node: WorkflowNode, names: Array<string | null>): string {
  const edges = graph.edges.filter(edge => edge.source === node.id && names.includes(edge.sourceHandle ?? null));
  if (edges.length !== 1 || !graph.nodes.some(target => target.id === edges[0].target)) {
    throw new Error(`Connect exactly one ${names.filter(Boolean).join('/')} path from ${node.data.label || node.type}.`);
  }
  return edges[0].target;
}

export function validateWorkflow(graph: WorkflowGraph): string {
  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges) || graph.nodes.length > 100 || graph.edges.length > 200) throw new Error('Invalid workflow graph.');
  if (new Set(graph.nodes.map(node => node.id)).size !== graph.nodes.length) throw new Error('Workflow node IDs must be unique.');
  const starts = graph.nodes.filter(node => node.type === 'StartNodes');
  if (starts.length !== 1) throw new Error('A workflow needs exactly one Start node.');
  if (!graph.nodes.some(node => node.type === 'EndNode')) throw new Error('Add an End node to the workflow.');
  for (const node of graph.nodes) {
    if (!supported.has(node.type)) throw new Error(`Unsupported node type: ${node.type}`);
    if (node.type === 'EndNode') continue;
    if (node.type === 'WhileNode') {
      branch(graph, node, ['body', null]); branch(graph, node, ['exit']);
      const limit = node.data.settings?.maxIterations ?? 5;
      if (!Number.isInteger(limit) || Number(limit) < 1 || Number(limit) > 10) throw new Error('While iterations must be between 1 and 10.');
    } else if (node.type === 'ApprovalNode') {
      branch(graph, node, ['if', 'approve']); branch(graph, node, ['else', 'reject']);
    } else if (node.type === 'IfElseNode') {
      branch(graph, node, ['if']); branch(graph, node, ['else']);
    } else {
      branch(graph, node, [null]);
    }
    if ((node.type === 'WhileNode' || node.type === 'IfElseNode') && (typeof node.data.settings?.condition !== 'string' || !node.data.settings.condition.trim())) throw new Error(`Add a condition to ${node.type}.`);
  }
  return starts[0].id;
}

export function startWorkflow(graph: WorkflowGraph, input: string, history: WorkflowState['history'] = []): WorkflowState {
  return { nodeId: validateWorkflow(graph), input, output: '', lastResult: null, history, iteration: 0, loopCounts: {}, steps: 0, externalCalls: 0 };
}

export async function runWorkflow(graph: WorkflowGraph, state: WorkflowState, deps: WorkflowDependencies): Promise<WorkflowOutcome> {
  while (state.steps < 50) {
    if (deps.deadline && Date.now() > deps.deadline) throw new Error('Workflow exceeded its execution time limit.');
    const node = graph.nodes.find(item => item.id === state.nodeId);
    if (!node) throw new Error('Workflow references a missing node.');
    state.steps++;
    if (node.type === 'EndNode') return { status: 'completed', state };
    if (node.type === 'ApprovalNode') {
      const message = typeof node.data.settings?.message === 'string' && node.data.settings.message.trim() ? node.data.settings.message : 'Approve this step to continue?';
      return { status: 'approval', state, message };
    }
    if (node.type === 'AgentNode') state.output = await deps.runAgent(node, state);
    if (node.type === 'ApiNode') {
      // An external request may have side effects even if its response is lost.
      state.externalCalls++;
      state.lastResult = await deps.runApi(node, state);
      const encoded = JSON.stringify(state.lastResult) ?? 'null';
      if (new TextEncoder().encode(encoded).length > 64_000) throw new Error('API result is too large for the workflow.');
      state.output = encoded;
    }
    if (node.type === 'WhileNode') {
      const count = state.loopCounts[node.id] ?? 0;
      state.iteration = count;
      const condition = deps.evaluate(String(node.data.settings?.condition), { message: state.input, output: state.output, lastResult: state.lastResult, iteration: count });
      if (condition) {
        if (count >= Number(node.data.settings?.maxIterations ?? 5)) throw new Error('While loop reached its iteration limit.');
        state.loopCounts[node.id] = count + 1;
        state.iteration = count + 1;
        state.nodeId = branch(graph, node, ['body', null]);
      } else {
        state.loopCounts[node.id] = 0;
        state.nodeId = branch(graph, node, ['exit']);
      }
      continue;
    }
    if (node.type === 'IfElseNode') {
      const condition = deps.evaluate(String(node.data.settings?.condition), { message: state.input, output: state.output, lastResult: state.lastResult, iteration: state.iteration });
      state.nodeId = branch(graph, node, [condition ? 'if' : 'else']);
      continue;
    }
    state.nodeId = branch(graph, node, [null]);
  }
  throw new Error('Workflow reached its 50-step safety limit.');
}

export function resumeWorkflow(graph: WorkflowGraph, state: WorkflowState, decision: 'approve' | 'reject'): WorkflowState {
  const node = graph.nodes.find(item => item.id === state.nodeId);
  if (!node || node.type !== 'ApprovalNode') throw new Error('This workflow is not waiting for approval.');
  return { ...state, nodeId: branch(graph, node, decision === 'approve' ? ['if', 'approve'] : ['else', 'reject']) };
}
