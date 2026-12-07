import React from 'react'
import { useWorkflow, type WorkflowSettings } from '@/context/WorkflowContext';
import AgentSettings from './_NodeSettings/AgentSettings';
import EndSettings from './_NodeSettings/EndSettings';
import IfElseSetting from './_NodeSettings/IfElseSetting';
import WhileSetting from './_NodeSettings/WhileSetting';
import ApprovalSetting from './_NodeSettings/ApprovalSetting';
import ApiAgentSettings from './_NodeSettings/ApiAgentSettings';
import StartNode from './_NodeSettings/StartNode';

const SettingPanel = ({ onDraftChange }: { onDraftChange: (dirty: boolean) => void }) => {
    const {selectedNode, setAddedNode} = useWorkflow(); 

    const onUpdateNodeData = (formData: WorkflowSettings) => {
        setAddedNode((prevNodes) => {
            return prevNodes.map((node) => {
                if (node.id === selectedNode?.id) {
                    
                    return {
                        ...node,
                        data: {
                            ...node.data,
                           
                            label: selectedNode?.type === 'AgentNode' 
                                ? (formData.name || node.data.label) 
                                : node.data.label,
                            settings: formData
                        }
                    }
                }
                return node;
            })
        })
        onDraftChange(false);
    }

    if (!selectedNode) {
        return <div className="rounded-lg bg-white p-4 text-sm text-gray-600 shadow-md">Select a node to edit its settings.</div>;
    }

    return (
        <div className='max-h-[calc(100vh-10rem)] w-[min(350px,calc(100vw-2rem))] overflow-y-auto rounded-lg bg-white p-5 shadow-md'
            onChangeCapture={() => onDraftChange(true)}
            onClickCapture={event => { if ((event.target as HTMLElement).closest('button')) onDraftChange(true); }}>
            {selectedNode?.type == 'EndNode' && <EndSettings 
                key={selectedNode.id}
                selectedNode={selectedNode}
                updatedFormData={onUpdateNodeData}
            />}
            {selectedNode?.type == 'AgentNode' && <AgentSettings 
                key={selectedNode.id}
                selectedNode={selectedNode}
                updatedFormData={onUpdateNodeData}
            />}
            {selectedNode?.type == 'IfElseNode' && <IfElseSetting
                key={selectedNode.id}
                selectedNode={selectedNode}
                updatedFormData={onUpdateNodeData}
            />}
            {selectedNode?.type == 'WhileNode' && <WhileSetting
                key={selectedNode.id}
                selectedNode={selectedNode}
                updatedFormData={onUpdateNodeData}
            />}
            {selectedNode?.type == 'ApprovalNode' && <ApprovalSetting 
                key={selectedNode.id}
                selectedNode={selectedNode}
                updatedFormData={onUpdateNodeData}
            />}
            {selectedNode?.type == 'ApiNode' && <ApiAgentSettings 
                key={selectedNode.id}
                selectedNode={selectedNode}
                updatedFormData={onUpdateNodeData}
            />}
            {selectedNode?.id == 'start' && <StartNode/>}
        </div>
    )
}

export default SettingPanel
