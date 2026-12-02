import { mlPost } from '../lib/mlApi'
import { mapMeta } from './mlShared'

export async function suggestCategory({
  signal,
  note,
  type = 'expense',
  amount,
} = {}) {
  const response = await mlPost('/api/v1/categorize', {
    note: note.trim(),
    // This field describes the text origin. The data source is the `source`
    // query parameter added by mlApi, so leave this empty for typed notes.
    source: '',
    type,
    amount: amount > 0 ? Number(amount) : undefined,
  }, { signal })
  const data = response.data || {}

  return {
    data: {
      categoryId: data.category_id || null,
      categoryName: data.category_name || null,
      confidence: Number(data.confidence || 0),
      method: data.method || '',
      alternatives: (data.alternatives || []).map((item) => ({
        categoryId: item.category_id,
        categoryName: item.category_name,
        confidence: Number(item.confidence || 0),
      })),
    },
    meta: mapMeta(response.meta),
  }
}
