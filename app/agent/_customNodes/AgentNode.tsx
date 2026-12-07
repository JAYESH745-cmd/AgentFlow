import React from 'react'
import { Handle, Position } from '@xyflow/react'
import { MousePointer2 } from 'lucide-react'

const AgentNode = ({ data }: { data: { label?: string } }) => {


  return (
    <div className = "bg-white rounded-2xl px-4 p-3 border border-gray-200 shadow-md  hover:shadow-lg cursor-pointer" >
        <div className = "flex gap-2 items-center">
            <MousePointer2 className='p-2 rounded-lg h-8 w-8 bg-green-100'/>
            <h2>{data.label || 'Agent'}</h2>
            <Handle type='target' position={Position.Left} />
            <Handle type='source' position={Position.Right} />
        </div>
    </div>
  )
}

export default AgentNode
