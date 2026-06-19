<script setup lang="ts">
import { ref } from 'vue';
import { useSequenceStore } from '../store/sequence';
import type { ComparisonTask, AlignmentResult, GCContent, PhyloNode, AlignmentTaskParams, GCTaskParams, TreeTaskParams } from '../types';

const store = useSequenceStore();
const expandedTaskId = ref<string | null>(null);

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDuration(start: number, end: number): string {
  const ms = end - start;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    pending: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/30',
    running: 'text-blue-400 bg-blue-400/10 border-blue-400/30',
    completed: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/30',
    failed: 'text-red-400 bg-red-400/10 border-red-400/30'
  };
  return colors[status] || colors.pending;
}

function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending: '等待中',
    running: '执行中',
    completed: '已完成',
    failed: '失败'
  };
  return labels[status] || status;
}

function getTaskIcon(type: string): string {
  const icons: Record<string, string> = {
    alignment: '🔗',
    gc: '📊',
    tree: '🌳'
  };
  return icons[type] || '📋';
}

function getTaskDescription(task: ComparisonTask): string {
  switch (task.type) {
    case 'alignment': {
      const params = task.params as AlignmentTaskParams;
      return `${params.seq1Name || params.seq1Id} vs ${params.seq2Name || params.seq2Id}`;
    }
    case 'gc': {
      const params = task.params as GCTaskParams;
      return `${params.seqName || params.seqId} (窗口: ${params.windowSize}bp)`;
    }
    case 'tree': {
      const params = task.params as TreeTaskParams;
      return `${params.sequenceCount} 条序列`;
    }
  }
}

function toggleExpand(taskId: string) {
  expandedTaskId.value = expandedTaskId.value === taskId ? null : taskId;
}

function formatAlignmentResult(result: AlignmentResult): string {
  return `算法: ${result.algorithm}\n相似度: ${result.identity}%\n比对分数: ${result.score}\n空位数量: ${result.gaps}\n比对长度: ${result.aligned1.length}bp`;
}

function formatGCResult(result: GCContent[]): string {
  const avgGC = result.reduce((sum, item) => sum + item.gc, 0) / result.length;
  const minGC = Math.min(...result.map(r => r.gc));
  const maxGC = Math.max(...result.map(r => r.gc));
  return `数据点数: ${result.length}\n平均GC含量: ${avgGC.toFixed(2)}%\n最低GC: ${minGC.toFixed(2)}%\n最高GC: ${maxGC.toFixed(2)}%`;
}

function formatTreeResult(result: PhyloNode, params: TreeTaskParams): string {
  return `序列数量: ${params.sequenceCount}\n根节点: ${result.name}\n树构建完成`;
}

function getTaskResultDetail(task: ComparisonTask): string {
  if (task.status === 'failed') {
    return task.error || '未知错误';
  }
  if (!task.result) return '';

  switch (task.type) {
    case 'alignment':
      return formatAlignmentResult(task.result as AlignmentResult);
    case 'gc':
      return formatGCResult(task.result as GCContent[]);
    case 'tree':
      return formatTreeResult(task.result as PhyloNode, task.params as TreeTaskParams);
  }
}

function handleViewResult(task: ComparisonTask) {
  if (task.status !== 'completed' || !task.result) return;

  switch (task.type) {
    case 'alignment':
      store.alignmentResult = task.result as AlignmentResult;
      break;
    case 'gc':
      store.gcData = task.result as GCContent[];
      break;
    case 'tree':
      store.phyloTree = task.result as PhyloNode;
      break;
  }
}
</script>

<template>
  <div class="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
    <div class="px-4 py-2 bg-gray-800 border-b border-gray-700 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <h2 class="text-sm font-semibold text-gray-300">任务队列</h2>
        <span class="px-2 py-0.5 text-xs bg-gray-700 rounded-full text-gray-400">
          {{ store.pendingTasks.length }} 等待 / {{ store.completedTasks.length }} 完成
        </span>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="store.completedTasks.length > 0"
          @click="store.clearCompletedTasks()"
          class="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 rounded transition-colors"
        >
          清除已完成
        </button>
        <button
          v-if="store.tasks.length > 0"
          @click="store.clearAllTasks()"
          class="px-2 py-1 text-xs bg-red-900/50 hover:bg-red-900/70 text-red-300 rounded transition-colors"
        >
          清空队列
        </button>
      </div>
    </div>

    <div class="max-h-96 overflow-auto">
      <div v-if="store.tasks.length === 0" class="px-4 py-8 text-center text-gray-500 text-sm">
        暂无任务 — 提交分析需求后将在此显示
      </div>

      <div v-for="task in store.tasks" :key="task.id" class="border-b border-gray-700 last:border-b-0">
        <div
          class="px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-gray-750 transition-colors"
          :class="{ 'bg-gray-750': expandedTaskId === task.id }"
          @click="toggleExpand(task.id)"
        >
          <span class="text-lg">{{ getTaskIcon(task.type) }}</span>

          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium text-gray-200 truncate">
                {{ store.getTaskTypeLabel(task.type) }}
              </span>
              <span
                class="px-1.5 py-0.5 text-xs rounded border"
                :class="getStatusColor(task.status)"
              >
                {{ getStatusLabel(task.status) }}
              </span>
            </div>
            <div class="text-xs text-gray-400 truncate mt-0.5">
              {{ getTaskDescription(task) }}
            </div>
            <div v-if="task.status === 'completed'" class="text-xs text-emerald-400 mt-0.5">
              {{ store.getTaskResultSummary(task) }}
            </div>
            <div v-else-if="task.status === 'failed'" class="text-xs text-red-400 mt-0.5">
              {{ task.error }}
            </div>
          </div>

          <div class="flex items-center gap-3">
            <div class="text-right text-xs text-gray-500">
              <div>{{ formatTime(task.createdAt) }}</div>
              <div v-if="task.completedAt && task.startedAt" class="text-emerald-400">
                {{ formatDuration(task.startedAt, task.completedAt) }}
              </div>
            </div>

            <div class="flex items-center gap-1">
              <button
                v-if="task.status === 'completed'"
                @click.stop="handleViewResult(task)"
                class="p-1.5 text-gray-400 hover:text-emerald-400 hover:bg-gray-700 rounded transition-colors"
                title="查看结果"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              </button>
              <button
                v-if="task.status === 'pending' || task.status === 'completed' || task.status === 'failed'"
                @click.stop="store.removeTask(task.id)"
                class="p-1.5 text-gray-400 hover:text-red-400 hover:bg-gray-700 rounded transition-colors"
                title="删除任务"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
              <svg
                class="w-4 h-4 text-gray-500 transition-transform"
                :class="{ 'rotate-180': expandedTaskId === task.id }"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>

        <div v-if="expandedTaskId === task.id" class="px-4 pb-3">
          <div class="ml-9 pl-3 border-l-2 border-gray-600">
            <div class="text-xs text-gray-400 space-y-1">
              <div><span class="text-gray-500">任务ID:</span> {{ task.id }}</div>
              <div><span class="text-gray-500">创建时间:</span> {{ new Date(task.createdAt).toLocaleString('zh-CN') }}</div>
              <div v-if="task.startedAt"><span class="text-gray-500">开始时间:</span> {{ new Date(task.startedAt).toLocaleString('zh-CN') }}</div>
              <div v-if="task.completedAt"><span class="text-gray-500">完成时间:</span> {{ new Date(task.completedAt).toLocaleString('zh-CN') }}</div>
              <div v-if="task.startedAt && task.completedAt">
                <span class="text-gray-500">执行耗时:</span> {{ formatDuration(task.startedAt, task.completedAt) }}
              </div>
            </div>
            <div v-if="task.status === 'completed' || task.status === 'failed'" class="mt-2">
              <div class="text-xs text-gray-500 mb-1">{{ task.status === 'failed' ? '错误信息' : '结果详情' }}:</div>
              <pre class="text-xs text-gray-300 bg-gray-900 rounded p-2 font-mono whitespace-pre-wrap">{{ getTaskResultDetail(task) }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
