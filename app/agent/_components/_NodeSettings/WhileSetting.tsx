import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import React, { useState } from 'react'
import { toast } from 'sonner'
import type { SettingProps } from '@/context/WorkflowContext';

const WhileSetting = ({ selectedNode, updatedFormData }: SettingProps) => {
  const [formData, setFormData] = useState<{ condition: string; maxIterations: number }>({
    condition: '',
    maxIterations: 5,
    ...selectedNode?.data?.settings,
  });

  const handleChange = (value: string) => {
    setFormData(prev => ({ ...prev, condition: value }));
  };

  const onSave = () => {
    if (!formData.condition.trim()) {
      toast.error("Please enter a condition");
      return;
    }
    if (!Number.isInteger(formData.maxIterations) || formData.maxIterations < 1 || formData.maxIterations > 10) {
      toast.error('Maximum iterations must be between 1 and 10');
      return;
    }

    if (updatedFormData) {
      updatedFormData(formData);
      toast.success("Node updated. Click Save Workflow to save your changes.");
    }
  };

  return (
    <div>
      <h2 className='text-lg font-semibold'>While</h2>
      <p className='text-gray-500 text-sm mt-1'>Connect Body back to this node, and Exit to the next step.</p>

      <div className='mt-4 space-y-2'>
        <Label className='font-medium'>while</Label>
        <Input 
          placeholder="e.g. data.iteration < 3" 
          value={formData?.condition || ''}
          onChange={(e) => handleChange(e.target.value)}
        />
      </div>

      <div className='mt-4 space-y-2'>
        <Label>Maximum iterations (1–10)</Label>
        <Input type="number" min={1} max={10} value={formData.maxIterations} onChange={e => setFormData(prev => ({ ...prev, maxIterations: Number(e.target.value) }))} />
        <p className="text-xs text-gray-500">The count starts at 0. A loop stops with an error if its limit is reached while the condition remains true.</p>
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

export default WhileSetting
