import { Handle, Position } from '@xyflow/react'
import { ThumbsUp } from 'lucide-react'
import React from 'react'

const ApprovalNode = ({ data }: { data: { label?: string; bgColor?: string } }) => {
  return (
    <div className="bg-white rounded-2xl px-4 p-3 border border-gray-200 shadow-md hover:shadow-lg cursor-pointer">
      <div className="flex gap-2 items-center">
        <ThumbsUp 
          className='p-2 rounded-lg h-8 w-8' 
          style={{ backgroundColor: data?.bgColor || '#EADCF8' }}
        />
        <h2>{data?.label || 'User Approval'}</h2>
        </div>
        <div className='mt-2 flex flex-col gap-5 pr-5 text-xs text-gray-600'><span>Approve</span><span>Reject</span></div>
        <Handle type='target' position={Position.Left} />
        <Handle type='source' position={Position.Right} id='if' style={{ top: 50 }}/>
        <Handle type='source' position={Position.Right} id='else' style={{ top: 82 }}/>
    </div>
  )
}

export default ApprovalNode
