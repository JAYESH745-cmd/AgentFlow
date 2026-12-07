import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import React, { useState } from 'react'
import { toast } from 'sonner'
import type { SettingProps } from '@/context/WorkflowContext';

const IfElseSetting = ({ selectedNode, updatedFormData }: SettingProps) => {
  const [formData, setFormData] = useState<{ condition: string }>({
    condition: '',
    ...selectedNode?.data?.settings,
  });

  const handleChange = (value: string) => {
    setFormData({ condition: value });
  };

  const onSave = () => {
    if (!formData.condition.trim()) {
      toast.error("Please enter a condition");
      return;
    }

    if (updatedFormData) {
      updatedFormData(formData);
      toast.success("Node updated. Click Save Workflow to save your changes.");
    }
  };

  return (
    <div>
      <h2 className='text-lg font-semibold'>If / Else</h2>
      <p className='text-gray-500 text-sm mt-1'>Configure the conditions for branching</p>

      <div className='mt-4 space-y-2'>
        <Label className='font-medium'>If Condition</Label>
        <Input 
          placeholder='e.g., data.iteration >= 3' 
          value={formData?.condition || ''}
          onChange={(e) => handleChange(e.target.value)}
        />
        <p className='text-xs text-gray-500 mt-1'>
          Enter a boolean condition to determine the workflow path
        </p>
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

export default IfElseSetting
