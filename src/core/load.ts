import datasetJson from '../../data/iu/dataset.json' with { type: 'json' };
import { loadDataset, type DatasetIssue } from './dataset.js';
import type { Dataset } from './types.js';

let cached: { dataset: Dataset; issues: DatasetIssue[] } | null = null;

/** The bundled IU snapshot, validated on first access. */
export function iuDataset(): { dataset: Dataset; issues: DatasetIssue[] } {
  if (!cached) cached = loadDataset(datasetJson);
  return cached;
}
