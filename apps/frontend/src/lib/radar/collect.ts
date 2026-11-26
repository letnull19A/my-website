import { normalizeTitle } from './dedupe';
import { fetchGithubSignals } from './github';
import { fetchHackerNewsSignals } from './hacker-news';
import { fetchRedditSignals } from './reddit';
import { fetchSearchConsoleSignals, isSearchConsoleConfigured } from './search-console';
import type { TopicSignal } from './types';

const MAX_SIGNALS = 60;

function enabled(name: string): boolean {
  const value = (process.env[name] ?? '').trim();
  if (!value) return true;
  return value !== 'false';
}

export interface CollectResult {
  errors: string[];
  signals: TopicSignal[];
}

/**
 * Collect raw signals from every enabled source.
 *
 * A failing source never fails the whole radar: the remaining sources still
 * produce candidates, and the error is returned for logs/appctl.
 */
export async function collectTopicSignals(): Promise<CollectResult> {
  const tasks: Array<Promise<TopicSignal[]>> = [];

  if (isSearchConsoleConfigured()) {
    tasks.push(fetchSearchConsoleSignals());
  }

  if (enabled('ARTICLE_RADAR_HN_ENABLED')) {
    tasks.push(fetchHackerNewsSignals());
  }

  if (enabled('ARTICLE_RADAR_REDDIT_ENABLED')) {
    tasks.push(fetchRedditSignals());
  }

  if (enabled('ARTICLE_RADAR_GITHUB_ENABLED')) {
    tasks.push(fetchGithubSignals());
  }

  const results = await Promise.allSettled(tasks);
  const errors: string[] = [];
  const all: TopicSignal[] = [];

  for (const result of results) {
    if (result.status === 'fulfilled') {
      all.push(...result.value);
    } else {
      const message =
        result.reason instanceof Error ? result.reason.message : String(result.reason);
      errors.push(message);
      console.error('[radar] source failed', message);
    }
  }

  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const signals: TopicSignal[] = [];

  for (const signal of all.sort((a, b) => b.rawScore - a.rawScore)) {
    const titleKey = normalizeTitle(signal.title);

    if (signal.sourceUrl && seenUrls.has(signal.sourceUrl)) continue;
    if (seenTitles.has(titleKey)) continue;

    if (signal.sourceUrl) seenUrls.add(signal.sourceUrl);
    seenTitles.add(titleKey);
    signals.push(signal);

    if (signals.length >= MAX_SIGNALS) break;
  }

  return { signals, errors };
}
