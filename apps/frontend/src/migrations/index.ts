import * as migration_20261125_181945 from './20261125_181945';
import * as migration_20261125_182000_rag_chunks from './20261125_182000_rag_chunks';
import * as migration_20261125_183444 from './20261125_183444';
import * as migration_20261125_193043 from './20261125_193043';
import * as migration_20261126_170744_article_topics from './20261126_170744_article_topics';
import * as migration_20261126_172136_topic_radar_fields from './20261126_172136_topic_radar_fields';
import * as migration_20261203_000000_article_covers from './20261203_000000_article_covers';

export const migrations = [
  {
    up: migration_20261125_181945.up,
    down: migration_20261125_181945.down,
    name: '20261125_181945',
  },
  {
    up: migration_20261125_182000_rag_chunks.up,
    down: migration_20261125_182000_rag_chunks.down,
    name: '20261125_182000_rag_chunks',
  },
  {
    up: migration_20261125_183444.up,
    down: migration_20261125_183444.down,
    name: '20261125_183444',
  },
  {
    up: migration_20261125_193043.up,
    down: migration_20261125_193043.down,
    name: '20261125_193043',
  },
  {
    up: migration_20261126_170744_article_topics.up,
    down: migration_20261126_170744_article_topics.down,
    name: '20261126_170744_article_topics',
  },
  {
    up: migration_20261126_172136_topic_radar_fields.up,
    down: migration_20261126_172136_topic_radar_fields.down,
    name: '20261126_172136_topic_radar_fields'
  },
  {
    up: migration_20261203_000000_article_covers.up,
    down: migration_20261203_000000_article_covers.down,
    name: '20261203_000000_article_covers',
  },
];
