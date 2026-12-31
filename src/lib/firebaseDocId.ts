export const FIRESTORE_DOC_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const FIRESTORE_DOC_ID_MAX_LEN = 120;

export function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, FIRESTORE_DOC_ID_MAX_LEN);
  return cleaned || `eval_${Date.now()}`;
}

export function deriveScopedEvaluationDocId(uid: string, evaluationId?: string): {
  rawId: string;
  scopedDocId: string;
} {
  const rawId = sanitizeDocId(evaluationId || `eval_${Date.now()}`);
  const uidPrefix = `u_${sanitizeDocId(uid).slice(0, 12)}_`;
  const scopedDocId = rawId.startsWith(uidPrefix)
    ? rawId
    : sanitizeDocId(`${uidPrefix}${rawId}`);
  return { rawId, scopedDocId };
}
