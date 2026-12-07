import { Handle, Position } from '@xyflow/react'
import { Repeat } from 'lucide-react'
import React from 'react'

const WhileNode = ({ data }: { data: { label?: string; bgColor?: string } }) => {
  return (
    <div className="bg-white rounded-2xl px-4 p-3 border border-gray-200 shadow-md hover:shadow-lg cursor-pointer">
      <div className="flex gap-2 items-center">
        <Repeat 
          className='p-2 rounded-lg h-8 w-8' 
          style={{ backgroundColor: data?.bgColor || '#E3F2FD' }}
        />
        <h2>{data?.label || 'While'}</h2>
        </div>
        <div className='mt-2 flex flex-col gap-5 pr-5 text-xs text-gray-600'><span>Body</span><span>Exit</span></div>
        <Handle type='target' position={Position.Left} />
        <Handle type='source' position={Position.Right} id='body' style={{ top: 50 }} />
        <Handle type='source' position={Position.Right} id='exit' style={{ top: 82 }} />
      
    </div>
  )
}

export default WhileNode
