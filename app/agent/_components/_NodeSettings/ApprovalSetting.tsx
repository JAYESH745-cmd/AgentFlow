import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import React, { useState } from 'react'
import { toast } from 'sonner'
import type { SettingProps } from '@/context/WorkflowContext';

const ApprovalSetting = ({ selectedNode, updatedFormData }: SettingProps) => {
  const [formData, setFormData] = useState<{ name: string; message: string }>({
    name: '',
    message: '',
    ...selectedNode?.data?.settings,
  });

  const handleChange = (key: string, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const onSave = () => {
    if (updatedFormData) {
      updatedFormData(formData);
      toast.success("Node updated. Click Save Workflow to save your changes.");
    }
  };

  return (
    <div>
      <h2 className='text-lg font-semibold'>User Approval</h2>
      <p className='text-gray-500 text-sm mt-1'>
        Pause for the agent owner to approve or reject. Connect both labeled paths.
      </p>

      <div className='mt-4 space-y-4'>
        <div className='space-y-2'>
          <Label className='font-medium'>Name</Label>
          <Input 
            placeholder='Name' 
            value={formData?.name || ''}
            onChange={(e) => handleChange('name', e.target.value)}
          />
        </div>

        <div className='space-y-2'>
          <Label className='font-medium'>Message</Label>
          <Textarea 
            placeholder='Describe the message to show to the user'
            value={formData?.message || ''}
            onChange={(e) => handleChange('message', e.target.value)}
            className='min-h-[100px] resize-none'
          />
        </div>
      </div>

      <Button 
        className='w-full mt-6' 
        onClick={onSave}
      >
        Save
      </Button>
    </div>
  )
}

export default ApprovalSetting
