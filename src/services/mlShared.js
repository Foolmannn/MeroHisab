export function mapMeta(meta = {}) {
  return {
    source: meta.source || 'live',
    modelVersion: meta.model_version || null,
    trainedAt: meta.trained_at || null,
    sampleSize: Number(meta.sample_size || 0),
    insufficientData: Boolean(meta.insufficient_data),
    warnings: meta.warnings || [],
  }
}
