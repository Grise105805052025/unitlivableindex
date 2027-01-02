import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  normalizeWeights,
  PERSONA_PRESETS,
  type CbdId,
  type PersonaId,
  type PillarWeights,
  type RentalEvaluation,
} from './scoring';
import { deriveScopedEvaluationDocId, sanitizeDocId } from './firebaseDocId';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

function truncateString(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  return String(val).slice(0, maxLen);
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export interface UserPreferencesPayload {
  activePersona: PersonaId;
  defaultCbdId: CbdId;
  customWeights: PillarWeights;
}

export async function loadUserPreferences(uid: string): Promise<UserPreferencesPayload | null> {
  const docId = sanitizeDocId(uid);
  const path = `userPreferences/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'userPreferences', docId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      activePersona: (data.activePersona as PersonaId) || 'balanced',
      defaultCbdId: (data.defaultCbdId as CbdId) || 'ayala',
      customWeights: data.customWeights
        ? normalizeWeights(data.customWeights as Partial<PillarWeights>)
        : PERSONA_PRESETS.balanced.weights,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(
  uid: string,
  prefs: UserPreferencesPayload
): Promise<void> {
  const docId = sanitizeDocId(uid);
  const path = `userPreferences/${docId}`;
  const ref = doc(db, 'userPreferences', docId);
  try {
    const existing = await getDoc(ref);
    const normalized = normalizeWeights(prefs.customWeights);
    const weights: PillarWeights = {
      w1: Math.min(1, Math.max(0, Number(normalized.w1) || 0)),
      w2: Math.min(1, Math.max(0, Number(normalized.w2) || 0)),
      w3: Math.min(1, Math.max(0, Number(normalized.w3) || 0)),
      w4: Math.min(1, Math.max(0, Number(normalized.w4) || 0)),
      w5: Math.min(1, Math.max(0, Number(normalized.w5) || 0)),
      w6: Math.min(1, Math.max(0, Number(normalized.w6) || 0)),
    };
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        activePersona: prefs.activePersona,
        defaultCbdId: prefs.defaultCbdId,
        customWeights: weights,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        activePersona: prefs.activePersona,
        defaultCbdId: prefs.defaultCbdId,
        customWeights: weights,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSavedEvaluations(uid: string): Promise<RentalEvaluation[]> {
  const path = 'evaluations';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((d) => {
        const data = d.data();
        const created = data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : undefined;
        const updated = data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : undefined;
        return {
          id: d.id,
          placeId: String(data.placeId || d.id),
          buildingName: String(data.buildingName || 'Unnamed Building'),
          address: String(data.address || ''),
          barangay: String(data.barangay || ''),
          lat: Number(data.lat || 14.5547),
          lng: Number(data.lng || 121.0244),
          monthlyRentPhp: Number(data.monthlyRentPhp || 20000),
          floorAreaSqm: Number(data.floorAreaSqm || 28),
          areaMedianPricePerSqm: Number(data.areaMedianPricePerSqm || 850),
          targetCbdId: (data.targetCbdId as CbdId) || 'ayala',
          notes: String(data.notes || ''),
          rawSignals: data.rawSignals,
          overrides: data.overrides || {},
          createdAt: created,
          updatedAt: updated,
        } as RentalEvaluation;
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEvaluationToCloud(
  uid: string,
  evaluation: RentalEvaluation
): Promise<RentalEvaluation> {
  const { rawId, scopedDocId } = deriveScopedEvaluationDocId(uid, evaluation.id);

  const sanitizedRawSignals = stripUndefined({
    ...evaluation.rawSignals,
    nearbyPlaces: (evaluation.rawSignals.nearbyPlaces || []).slice(0, 24),
    sampleReviews: (evaluation.rawSignals.sampleReviews || []).slice(0, 6),
    hazardCitations: (evaluation.rawSignals.hazardCitations || []).slice(0, 8),
  });
  const sanitizedOverrides = stripUndefined(evaluation.overrides || {});

  const payload = {
    ownerId: uid,
    placeId: truncateString(evaluation.placeId || rawId, 256),
    buildingName: truncateString(evaluation.buildingName || 'Rental Unit', 160),
    address: truncateString(evaluation.address || 'Metro Manila', 300),
    barangay: truncateString(evaluation.barangay || '', 120),
    lat: Math.min(90, Math.max(-90, Number(evaluation.lat) || 14.5547)),
    lng: Math.min(180, Math.max(-180, Number(evaluation.lng) || 121.0244)),
    monthlyRentPhp: Math.min(5000000, Math.max(1, Number(evaluation.monthlyRentPhp) || 20000)),
    floorAreaSqm: Math.min(5000, Math.max(1, Number(evaluation.floorAreaSqm) || 28)),
    areaMedianPricePerSqm: Math.min(100000, Math.max(1, Number(evaluation.areaMedianPricePerSqm) || 850)),
    targetCbdId: evaluation.targetCbdId,
    notes: truncateString(evaluation.notes || '', 2000),
    rawSignals: sanitizedRawSignals,
    overrides: sanitizedOverrides,
  };

  // Preserve in-place updates for legacy unscoped docs owned by this user; use user-scoped ID for new saves or collisions
  let targetDocId = scopedDocId;
  if (rawId !== scopedDocId) {
    try {
      const legacySnap = await getDoc(doc(db, 'evaluations', rawId));
      if (legacySnap.exists() && legacySnap.data()?.ownerId === uid) {
        targetDocId = rawId;
      }
    } catch {
      // Another user owns this legacy ID or read was denied — safely fall through to user-scoped ID
      targetDocId = scopedDocId;
    }
  }

  const path = `evaluations/${targetDocId}`;
  const ref = doc(db, 'evaluations', targetDocId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        buildingName: payload.buildingName,
        address: payload.address,
        barangay: payload.barangay,
        monthlyRentPhp: payload.monthlyRentPhp,
        floorAreaSqm: payload.floorAreaSqm,
        areaMedianPricePerSqm: payload.areaMedianPricePerSqm,
        targetCbdId: payload.targetCbdId,
        notes: payload.notes,
        rawSignals: payload.rawSignals,
        overrides: payload.overrides,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...evaluation,
      id: targetDocId,
      updatedAt: new Date().toISOString(),
      createdAt: evaluation.createdAt || new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteEvaluationFromCloud(evaluationId: string): Promise<void> {
  const docId = sanitizeDocId(evaluationId);
  const path = `evaluations/${docId}`;
  try {
    await deleteDoc(doc(db, 'evaluations', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllUserCloudData(uid: string): Promise<{
  deletedEvaluations: number;
  deletedPreferences: boolean;
}> {
  let deletedEvaluations = 0;
  const maxPages = 20;

  try {
    for (let page = 0; page < maxPages; page += 1) {
      const q = query(collection(db, 'evaluations'), where('ownerId', '==', uid), limit(50));
      const snap = await getDocs(q);
      if (snap.empty) break;

      const batch = writeBatch(db);
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
      deletedEvaluations += snap.size;
      if (snap.size < 50) break;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'evaluations');
  }

  let deletedPreferences = false;
  const prefDocId = sanitizeDocId(uid);
  const prefPath = `userPreferences/${prefDocId}`;
  try {
    const prefRef = doc(db, 'userPreferences', prefDocId);
    const prefSnap = await getDoc(prefRef);
    if (prefSnap.exists()) {
      await deleteDoc(prefRef);
      deletedPreferences = true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, prefPath);
  }

  return { deletedEvaluations, deletedPreferences };
}
