import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';
import type { Edge, Node } from '@xyflow/react';

export type WorkflowSettings = {
  name?: string; instruction?: string; includeChatHistory?: boolean; model?: string;
  outputFormat?: string; jsonSchema?: string; schema?: string; condition?: string; message?: string; maxIterations?: number;
  method?: string; url?: string; apiKey?: string; includeApiKey?: boolean;
  apiKeyLocation?: string; apiKeyParamName?: string; bodyParams?: string;
  queryParams?: Array<{ name: string; value: string; description: string; isDynamic: boolean }>;
  headerParams?: Array<{ name: string; value: string; description: string }>;
};
export type WorkflowNode = Node<{ label?: string; bgColor?: string; id?: string; type?: string; settings?: WorkflowSettings }>;
export type SettingProps = { selectedNode: WorkflowNode; updatedFormData: (data: WorkflowSettings) => void };
type WorkflowContextValue = {
  addedNode: WorkflowNode[]; setAddedNode: Dispatch<SetStateAction<WorkflowNode[]>>;
  nodeEdges: Edge[]; setNodeEdges: Dispatch<SetStateAction<Edge[]>>;
  selectedNode: WorkflowNode | undefined; setSelectedNode: Dispatch<SetStateAction<WorkflowNode | undefined>>;
};
export const WorkflowContext = createContext<WorkflowContextValue | null>(null);
export function useWorkflow() {
  const context = useContext(WorkflowContext);
  if (!context) throw new Error('Workflow provider is missing');
  return context;
}
