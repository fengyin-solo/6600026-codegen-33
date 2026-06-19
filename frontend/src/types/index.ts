export interface Sequence {
  id: string;
  name: string;
  data: string;  // ACGT nucleotides
  length: number;
}

export interface AlignmentResult {
  seq1: string;
  seq2: string;
  aligned1: string;  // with gaps '-'
  aligned2: string;
  score: number;
  identity: number;  // percentage
  gaps: number;
  algorithm: string;
}

export interface PhyloNode {
  name: string;
  branchLength: number;
  children: PhyloNode[];
  x?: number;
  y?: number;
}

export interface GCContent {
  window: number;
  position: number;
  gc: number;
}

export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed';
export type TaskType = 'alignment' | 'gc' | 'tree';

export interface AlignmentTaskParams {
  seq1Id: string;
  seq2Id: string;
  algorithm: 'nw' | 'sw';
  seq1Name?: string;
  seq2Name?: string;
}

export interface GCTaskParams {
  seqId: string;
  windowSize: number;
  seqName?: string;
}

export interface TreeTaskParams {
  sequenceCount: number;
}

export type TaskParams = AlignmentTaskParams | GCTaskParams | TreeTaskParams;

export interface ComparisonTask {
  id: string;
  type: TaskType;
  status: TaskStatus;
  params: TaskParams;
  result?: AlignmentResult | GCContent[] | PhyloNode;
  error?: string;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
}
