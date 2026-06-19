import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type {
  Sequence,
  AlignmentResult,
  GCContent,
  PhyloNode,
  ComparisonTask,
  AlignmentTaskParams,
  GCTaskParams,
  TreeTaskParams,
  TaskType
} from '../types';
import {
  needlemanWunsch,
  smithWaterman,
  calculateGCContent,
  calculateDistanceMatrix,
  buildNJTree,
  MOCK_SEQUENCES
} from '../utils/alignment';

export const useSequenceStore = defineStore('sequence', () => {
  const sequences = ref<Sequence[]>([]);
  const alignmentResult = ref<AlignmentResult | null>(null);
  const currentAlgorithm = ref<'nw' | 'sw'>('nw');
  const gcData = ref<GCContent[]>([]);
  const phyloTree = ref<PhyloNode | null>(null);
  const selectedSeq1 = ref<string>('');
  const selectedSeq2 = ref<string>('');

  const tasks = ref<ComparisonTask[]>([]);
  const isTaskRunning = ref(false);

  const pendingTasks = computed(() => tasks.value.filter(t => t.status === 'pending'));
  const completedTasks = computed(() => tasks.value.filter(t => t.status === 'completed' || t.status === 'failed'));
  const runningTask = computed(() => tasks.value.find(t => t.status === 'running'));

  const alignmentIdentity = computed(() => {
    return alignmentResult.value ? alignmentResult.value.identity : 0;
  });

  const alignmentScore = computed(() => {
    return alignmentResult.value ? alignmentResult.value.score : 0;
  });

  function addSequence(id: string, name: string, data: string) {
    sequences.value.push({
      id,
      name,
      data: data.toUpperCase().replace(/[^ACGT]/g, ''),
      length: data.length
    });
  }

  function removeSequence(id: string) {
    sequences.value = sequences.value.filter(s => s.id !== id);
  }

  function runAlignment(seq1Id: string, seq2Id: string, algorithm: 'nw' | 'sw') {
    const s1 = sequences.value.find(s => s.id === seq1Id);
    const s2 = sequences.value.find(s => s.id === seq2Id);

    if (!s1 || !s2) return;

    currentAlgorithm.value = algorithm;

    if (algorithm === 'nw') {
      alignmentResult.value = needlemanWunsch(s1.data, s2.data);
    } else {
      alignmentResult.value = smithWaterman(s1.data, s2.data);
    }
  }

  function loadMockSequences() {
    sequences.value = [];
    for (const mock of MOCK_SEQUENCES) {
      addSequence(mock.id, mock.name, mock.data);
    }
    selectedSeq1.value = MOCK_SEQUENCES[0].id;
    selectedSeq2.value = MOCK_SEQUENCES[1].id;
  }

  function buildTree() {
    if (sequences.value.length < 2) return;

    const seqData = sequences.value.map(s => ({ name: s.name, data: s.data }));
    const distMatrix = calculateDistanceMatrix(seqData);
    const names = sequences.value.map(s => s.name);
    phyloTree.value = buildNJTree(distMatrix, names);
  }

  function analyzeGC(seqId: string, windowSize: number) {
    const seq = sequences.value.find(s => s.id === seqId);
    if (!seq) return;
    gcData.value = calculateGCContent(seq.data, windowSize);
  }

  function generateTaskId(): string {
    return 'task-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
  }

  function addAlignmentTask(seq1Id: string, seq2Id: string, algorithm: 'nw' | 'sw') {
    const s1 = sequences.value.find(s => s.id === seq1Id);
    const s2 = sequences.value.find(s => s.id === seq2Id);

    if (!s1 || !s2) {
      throw new Error('序列不存在');
    }
    if (seq1Id === seq2Id) {
      throw new Error('请选择两个不同的序列');
    }

    const params: AlignmentTaskParams = {
      seq1Id,
      seq2Id,
      algorithm,
      seq1Name: s1.name,
      seq2Name: s2.name
    };

    const task: ComparisonTask = {
      id: generateTaskId(),
      type: 'alignment',
      status: 'pending',
      params,
      createdAt: Date.now()
    };

    tasks.value.push(task);
    processTaskQueue();
    return task.id;
  }

  function addGCTask(seqId: string, windowSize: number) {
    const seq = sequences.value.find(s => s.id === seqId);
    if (!seq) {
      throw new Error('序列不存在');
    }

    const params: GCTaskParams = {
      seqId,
      windowSize,
      seqName: seq.name
    };

    const task: ComparisonTask = {
      id: generateTaskId(),
      type: 'gc',
      status: 'pending',
      params,
      createdAt: Date.now()
    };

    tasks.value.push(task);
    processTaskQueue();
    return task.id;
  }

  function addTreeTask() {
    if (sequences.value.length < 2) {
      throw new Error('至少需要2条序列');
    }

    const params: TreeTaskParams = {
      sequenceCount: sequences.value.length
    };

    const task: ComparisonTask = {
      id: generateTaskId(),
      type: 'tree',
      status: 'pending',
      params,
      createdAt: Date.now()
    };

    tasks.value.push(task);
    processTaskQueue();
    return task.id;
  }

  async function processTaskQueue() {
    if (isTaskRunning.value) return;

    const nextTask = tasks.value.find(t => t.status === 'pending');
    if (!nextTask) return;

    isTaskRunning.value = true;
    nextTask.status = 'running';
    nextTask.startedAt = Date.now();

    try {
      await new Promise(resolve => setTimeout(resolve, 300));

      switch (nextTask.type) {
        case 'alignment': {
          const params = nextTask.params as AlignmentTaskParams;
          const s1 = sequences.value.find(s => s.id === params.seq1Id);
          const s2 = sequences.value.find(s => s.id === params.seq2Id);
          if (!s1 || !s2) throw new Error('序列不存在');

          const result = params.algorithm === 'nw'
            ? needlemanWunsch(s1.data, s2.data)
            : smithWaterman(s1.data, s2.data);

          nextTask.result = result;
          alignmentResult.value = result;
          break;
        }
        case 'gc': {
          const params = nextTask.params as GCTaskParams;
          const seq = sequences.value.find(s => s.id === params.seqId);
          if (!seq) throw new Error('序列不存在');

          const result = calculateGCContent(seq.data, params.windowSize);
          nextTask.result = result;
          gcData.value = result;
          break;
        }
        case 'tree': {
          const seqData = sequences.value.map(s => ({ name: s.name, data: s.data }));
          const distMatrix = calculateDistanceMatrix(seqData);
          const names = sequences.value.map(s => s.name);
          const result = buildNJTree(distMatrix, names);
          nextTask.result = result;
          phyloTree.value = result;
          break;
        }
      }

      nextTask.status = 'completed';
    } catch (error) {
      nextTask.status = 'failed';
      nextTask.error = error instanceof Error ? error.message : '未知错误';
    } finally {
      nextTask.completedAt = Date.now();
      isTaskRunning.value = false;
      processTaskQueue();
    }
  }

  function removeTask(taskId: string) {
    tasks.value = tasks.value.filter(t => t.id !== taskId);
  }

  function clearCompletedTasks() {
    tasks.value = tasks.value.filter(t => t.status === 'pending' || t.status === 'running');
  }

  function clearAllTasks() {
    tasks.value = tasks.value.filter(t => t.status === 'running');
  }

  function getTaskTypeLabel(type: TaskType): string {
    const labels: Record<TaskType, string> = {
      alignment: '序列比对',
      gc: 'GC含量分析',
      tree: '进化树构建'
    };
    return labels[type];
  }

  function getTaskResultSummary(task: ComparisonTask): string {
    if (task.status !== 'completed' || !task.result) return '';

    switch (task.type) {
      case 'alignment': {
        const result = task.result as AlignmentResult;
        return `相似度: ${result.identity}%, 分数: ${result.score}`;
      }
      case 'gc': {
        const result = task.result as GCContent[];
        const avgGC = result.reduce((sum, item) => sum + item.gc, 0) / result.length;
        return `平均GC含量: ${avgGC.toFixed(2)}%`;
      }
      case 'tree': {
        return `构建完成, 包含 ${(task.params as TreeTaskParams).sequenceCount} 条序列`;
      }
    }
  }

  return {
    sequences,
    alignmentResult,
    currentAlgorithm,
    gcData,
    phyloTree,
    selectedSeq1,
    selectedSeq2,
    tasks,
    isTaskRunning,
    pendingTasks,
    completedTasks,
    runningTask,
    alignmentIdentity,
    alignmentScore,
    addSequence,
    removeSequence,
    runAlignment,
    loadMockSequences,
    buildTree,
    analyzeGC,
    addAlignmentTask,
    addGCTask,
    addTreeTask,
    removeTask,
    clearCompletedTasks,
    clearAllTasks,
    getTaskTypeLabel,
    getTaskResultSummary
  };
});
