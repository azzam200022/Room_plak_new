import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import defaultFirebaseConfig from '../firebase-applet-config.json';

interface PublicFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  firestoreDatabaseId?: string;
}

const envApiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
const envAuthDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
const envProjectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
const envAppId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();
const envStorageBucket = (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim();
const envMessagingSenderId = (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim();
const envDatabaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID || '').trim();

const hasBuildEnvConfig = Boolean(envApiKey && envAuthDomain && envProjectId);

const buildTimeConfig: PublicFirebaseConfig = hasBuildEnvConfig
  ? {
      apiKey: envApiKey,
      authDomain: envAuthDomain,
      projectId: envProjectId,
      appId: envAppId || undefined,
      storageBucket: envStorageBucket || `${envProjectId}.firebasestorage.app`,
      messagingSenderId: envMessagingSenderId || undefined,
      firestoreDatabaseId: envDatabaseId || '(default)',
    }
  : defaultFirebaseConfig;

export let firebaseProjectId = buildTimeConfig.projectId;
export let firebaseAuthDomain = buildTimeConfig.authDomain;
export let hasCustomFirebaseConfig = hasBuildEnvConfig;

let firebaseApp: FirebaseApp = initializeApp(buildTimeConfig);
export let db: Firestore = getFirestore(
  firebaseApp,
  buildTimeConfig.firestoreDatabaseId || '(default)'
);
export let publicReadDb: Firestore = db;
export let auth: Auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();

let runtimeInitPromise: Promise<void> | null = null;

export function initRuntimeFirebaseConfig(): Promise<void> {
  if (hasBuildEnvConfig || typeof window === 'undefined') {
    return Promise.resolve();
  }
  if (runtimeInitPromise) return runtimeInitPromise;

  runtimeInitPromise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch('/api/config/public', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        firebase?: PublicFirebaseConfig | null;
      };
      if (!data.firebase?.apiKey || !data.firebase.authDomain || !data.firebase.projectId) {
        return;
      }

      const nextConfig: PublicFirebaseConfig = {
        apiKey: data.firebase.apiKey,
        authDomain: data.firebase.authDomain,
        projectId: data.firebase.projectId,
        appId: data.firebase.appId,
        storageBucket:
          data.firebase.storageBucket || `${data.firebase.projectId}.firebasestorage.app`,
        messagingSenderId: data.firebase.messagingSenderId,
        firestoreDatabaseId: data.firebase.firestoreDatabaseId || '(default)',
      };

      const defaultDbId = defaultFirebaseConfig.firestoreDatabaseId || '(default)';
      const sameProjectAndDb =
        nextConfig.projectId === defaultFirebaseConfig.projectId &&
        nextConfig.firestoreDatabaseId === defaultDbId;

      if (sameProjectAndDb) {
        return;
      }

      // Keep default AI Studio app alive for public catalog/room reads whose rules are deployed,
      // while switching Auth (and custom DB reference) to the runtime custom Firebase project.
      const existingCustom = getApps().find((appInstance) => appInstance.name === 'custom-firebase');
      if (existingCustom) {
        await deleteApp(existingCustom).catch(() => {});
      }

      const customApp = initializeApp(nextConfig, 'custom-firebase');
      firebaseApp = customApp;
      db = getFirestore(customApp, nextConfig.firestoreDatabaseId || '(default)');
      auth = getAuth(customApp);
      firebaseProjectId = nextConfig.projectId;
      firebaseAuthDomain = nextConfig.authDomain;
      hasCustomFirebaseConfig = true;
    } catch {
      // Keep default config if runtime config endpoint is unreachable
    } finally {
      window.clearTimeout(timer);
    }
  })();

  return runtimeInitPromise;
}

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

async function testConnection(): Promise<void> {
  try {
    await initRuntimeFirebaseConfig();
    if (hasCustomFirebaseConfig) return;
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
