import type { Edge } from '@xyflow/react';
import type { WorkflowNode } from '@/context/WorkflowContext';
export type Agent = {
  _id: string;
  _creationTime: number;
  config?: unknown;
  name: string;
  agentId: string;
  published: boolean;
  node?: WorkflowNode[];
  edge?: Edge[];
  userId: string;
  agentToolConfig?: unknown;
}
