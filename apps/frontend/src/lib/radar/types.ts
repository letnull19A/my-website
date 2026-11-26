export type TopicSource =
  | 'github'
  | 'hacker-news'
  | 'reddit'
  | 'rss'
  | 'search-console';

export interface TopicSignal {
  /** Stable id used by the LLM to refer back to the original signal. */
  id: string;
  metrics: string;
  publishedAt?: string;
  /** Source-specific priority; used only for ordering before LLM scoring. */
  rawScore: number;
  source: TopicSource;
  sourceUrl?: string;
  summary: string;
  title: string;
}

export interface RadarTopic {
  brief: string;
  category: string;
  rationale: string;
  score: number;
  signal: string;
  signalId: string;
  source: TopicSource;
  sourceUrl?: string;
  title: string;
}

export interface RadarTopicCreated {
  id: number;
  score: number;
  status: string;
  title: string;
}

export interface RadarOutput {
  discovered: number;
  error?: string;
  proposed: number;
  queued: number;
  skipped: number;
  topics: RadarTopicCreated[];
}
