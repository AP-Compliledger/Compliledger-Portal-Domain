
import React, { useState, useEffect } from 'react';
import { useToast } from "@/hooks/use-toast";
import TaskColumn, { Column } from './TaskColumn';
import { Task } from './TaskCard';

// Initial data for the task board
const initialColumns: Column[] = [
  {
    id: 'todo',
    title: 'To Do',
    color: 'muted',
    tasks: [
      {
        id: 't1',
        title: 'Select OSCAL profile',
        description: 'Choose baseline (e.g., NIST 800-53 Low/Moderate) for assessment',
        tag: { color: 'purple', label: 'OSCAL' },
        dueDate: 'Aug 26',
        assignees: 1,
        progress: { completed: 0, total: 3 }
      },
      {
        id: 't2',
        title: 'Upload SBOM artifact',
        description: 'Provide CycloneDX/SPDX JSON via Company Portal',
        tag: { color: 'blue', label: 'Compliance' },
        dueDate: 'Aug 26',
        assignees: 1,
        progress: { completed: 0, total: 2 }
      },
      {
        id: 't3',
        title: 'Configure AI control mapping',
        description: 'Enable automated mapping of components to OSCAL controls',
        tag: { color: 'accent', label: 'AI' },
        dueDate: 'Aug 27',
        assignees: 2,
        progress: { completed: 0, total: 4 }
      },
      {
        id: 't4',
        title: 'Define risk thresholds',
        description: 'Set severity thresholds for failing controls and findings',
        tag: { color: 'blue', label: 'Compliance' },
        dueDate: 'Aug 27',
        assignees: 1,
        progress: { completed: 0, total: 3 }
      }
    ]
  },
  {
    id: 'in-progress',
    title: 'In Progress',
    color: 'blue',
    tasks: [
      {
        id: 't5',
        title: 'Generate OSCAL assessment plan',
        description: 'Create AP from selected profile and system context',
        tag: { color: 'purple', label: 'OSCAL' },
        dueDate: 'Aug 28',
        assignees: 1,
        progress: { completed: 1, total: 3 }
      },
      {
        id: 't6',
        title: 'Run AI compliance analysis',
        description: 'Produce findings and preliminary compliance score',
        tag: { color: 'accent', label: 'AI' },
        dueDate: 'Aug 28',
        assignees: 2,
        progress: { completed: 1, total: 4 }
      },
      {
        id: 't7',
        title: 'Create OSCAL assessment results',
        description: 'Export Assessment Results JSON for download',
        tag: { color: 'purple', label: 'OSCAL' },
        dueDate: 'Aug 29',
        assignees: 1,
        progress: { completed: 2, total: 4 }
      }
    ]
  },
  {
    id: 'in-review',
    title: 'In Review',
    color: 'amber',
    tasks: [
      {
        id: 't8',
        title: 'IPFS pinning of artifacts',
        description: 'Pin OSCAL reports and evidence to IPFS',
        tag: { color: 'blue', label: 'Blockchain' },
        dueDate: 'Aug 29',
        assignees: 1,
        progress: { completed: 1, total: 2 }
      },
      {
        id: 't9',
        title: 'Anchor hash on Algorand',
        description: 'Submit registry and oracle transactions (testnet)',
        tag: { color: 'blue', label: 'Blockchain' },
        dueDate: 'Aug 30',
        assignees: 2,
        progress: { completed: 2, total: 3 }
      },
      {
        id: 't10',
        title: 'Auditor review of findings',
        description: 'Auditor validates results and adds attestations',
        tag: { color: 'accent', label: 'Auditor' },
        dueDate: 'Aug 30',
        assignees: 1,
        progress: { completed: 1, total: 3 }
      }
    ]
  },
  {
    id: 'completed',
    title: 'Completed',
    color: 'accent',
    tasks: [
      {
        id: 't11',
        title: 'Company & Auditor portals',
        description: 'Foundational UI, routing, and wallet connect ready',
        tag: { color: 'blue', label: 'Platform' },
        dueDate: 'Aug 20',
        assignees: 1,
        progress: { completed: 5, total: 5 }
      },
      {
        id: 't12',
        title: 'OSCAL data model scaffolding',
        description: 'Types and API utilities for OSCAL artifacts',
        tag: { color: 'purple', label: 'OSCAL' },
        dueDate: 'Aug 21',
        assignees: 1,
        progress: { completed: 4, total: 4 }
      },
      {
        id: 't13',
        title: 'Verification pipeline skeleton',
        description: 'Artifacts → AI → IPFS → Algorand flow wired',
        tag: { color: 'accent', label: 'Compliance' },
        dueDate: 'Aug 22',
        assignees: 2,
        progress: { completed: 7, total: 7 }
      }
    ]
  }
];

interface TaskBoardProps {
  className?: string;
}

const TaskBoard: React.FC<TaskBoardProps> = ({ className }) => {
  const [columns, setColumns] = useState<Column[]>(initialColumns);
  const [draggedTask, setDraggedTask] = useState<Task | null>(null);
  const [dragSourceColumn, setDragSourceColumn] = useState<string | null>(null);
  const { toast } = useToast();

  const handleTaskDragStart = (e: React.DragEvent, task: Task) => {
    e.dataTransfer.setData('taskId', task.id);
    setDraggedTask(task);

    // Find source column
    const sourceColumn = columns.find(col =>
      col.tasks.some(t => t.id === task.id)
    );

    if (sourceColumn) {
      setDragSourceColumn(sourceColumn.id);
      e.dataTransfer.setData('sourceColumnId', sourceColumn.id);
    }
  };

  const handleTaskDragEnd = () => {
    setDraggedTask(null);
    setDragSourceColumn(null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Handle drag leave logic if needed
  };

  const handleDrop = (e: React.DragEvent, targetColumnId: string) => {
    e.preventDefault();

    const taskId = e.dataTransfer.getData('taskId');
    const sourceColumnId = e.dataTransfer.getData('sourceColumnId');

    if (!taskId || !sourceColumnId || sourceColumnId === targetColumnId) {
      return;
    }

    // Update columns state
    const newColumns = columns.map(column => {
      // Remove task from source column
      if (column.id === sourceColumnId) {
        return {
          ...column,
          tasks: column.tasks.filter(task => task.id !== taskId)
        };
      }

      // Add task to target column
      if (column.id === targetColumnId) {
        const taskToMove = columns.find(col => col.id === sourceColumnId)?.tasks.find(task => task.id === taskId);
        if (taskToMove) {
          return {
            ...column,
            tasks: [...column.tasks, taskToMove]
          };
        }
      }

      return column;
    });

    setColumns(newColumns);

    // Show a toast notification
    const targetColumn = columns.find(col => col.id === targetColumnId);
    if (targetColumn && draggedTask) {
      toast({
        title: "Task moved",
        description: `${draggedTask.title} moved to ${targetColumn.title}`,
      });
    }
  };

  const handleStatusChange = (taskId: string, newStatus: string) => {
    // This function can be used for programmatic status changes (not used in this implementation)
  };

  return (
    <div className={`flex gap-4 overflow-x-auto pb-4 ${className}`}>
      {columns.map(column => (
        <TaskColumn
          key={column.id}
          column={column}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onTaskDragStart={handleTaskDragStart}
          onTaskDragEnd={handleTaskDragEnd}
          onStatusChange={handleStatusChange}
        />
      ))}
    </div>
  );
};

export default TaskBoard;
