/**
 * Hadron access control — Firebase Authentication (Google / Facebook) + a Firestore allowlist.
 *
 * Anyone can sign in, but only people listed in `members/{email}` get into the observatory's
 * tools. Everyone else lands on a "pending" screen and leaves a request in `requests/{uid}`
 * that an admin (listed in `admins/{email}`) can approve from the site.
 *
 * The Firebase web config is public by design (it identifies the project, it is not a secret);
 * the real protection is the Firestore security rules in /firestore.rules.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  FacebookAuthProvider,
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';

export type AuthStatus = 'loading' | 'unconfigured' | 'signed-out' | 'pending' | 'member';
export type AuthProviderId = 'google' | 'facebook';

export interface AuthUser {
  uid: string;
  name: string;
  email: string | null;
  photo: string | null;
}

export interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  isAdmin: boolean;
  error: string;
}

export interface AccessRequest {
  uid: string;
  name: string;
  email: string | null;
  photo: string | null;
  provider: string;
  requestedAt: number;
}

export interface MemberEntry {
  email: string;
  name: string;
  addedAt: number;
}

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};
export const AUTH_CONFIGURED = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);

/** Facebook login is offered only when enabled for the build (it needs a Meta developer app). */
export const FACEBOOK_ENABLED = env.VITE_AUTH_FACEBOOK === 'true';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

let state: AuthState = { status: AUTH_CONFIGURED ? 'loading' : 'unconfigured', user: null, isAdmin: false, error: '' };
const listeners = new Set<(s: AuthState) => void>();

function emit(next: Partial<AuthState>): void {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn(state));
}

export function getAuthState(): AuthState {
  return state;
}

export function onAuthChange(fn: (s: AuthState) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Until Firebase is configured for the build, the observatory stays open as before. */
export function hasAccess(): boolean {
  return state.status === 'member' || state.status === 'unconfigured';
}

/** The gate is active only once a Firebase project is configured (or in a dev preview mock). */
export function gateEnabled(): boolean {
  return state.status !== 'unconfigured';
}

const emailKey = (email: string | null | undefined) => (email ?? '').trim().toLowerCase();

function toAuthUser(u: User): AuthUser {
  const email = u.email ?? u.providerData.find((p) => p.email)?.email ?? null;
  return { uid: u.uid, name: u.displayName || email || 'Usuário', email, photo: u.photoURL };
}

async function resolveAccess(u: User): Promise<void> {
  const user = toAuthUser(u);
  if (!db) return;
  const key = emailKey(user.email);
  try {
    const [memberSnap, adminSnap] = key
      ? await Promise.all([getDoc(doc(db, 'members', key)), getDoc(doc(db, 'admins', key))])
      : [null, null];
    const isAdmin = Boolean(adminSnap?.exists());
    const isMember = isAdmin || Boolean(memberSnap?.exists() && memberSnap.data()?.active !== false);
    if (isMember) {
      emit({ status: 'member', user, isAdmin, error: '' });
      return;
    }
    // Not on the list yet: leave (or refresh) an access request for the admins.
    await setDoc(
      doc(db, 'requests', user.uid),
      {
        name: user.name,
        email: user.email,
        photo: user.photo,
        provider: u.providerData[0]?.providerId ?? 'unknown',
        requestedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => undefined);
    emit({ status: 'pending', user, isAdmin: false, error: '' });
  } catch (err) {
    emit({ status: 'pending', user, isAdmin: false, error: describeError(err) });
  }
}

function describeError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/popup-blocked') return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente de novo.';
  if (code === 'auth/account-exists-with-different-credential')
    return 'Este e-mail já entrou por outro método. Use o mesmo botão que você usou da primeira vez.';
  if (code === 'auth/unauthorized-domain') return 'Este domínio ainda não foi autorizado no Firebase.';
  if (code === 'auth/operation-not-allowed') return 'Este método de login ainda não foi ativado.';
  if (code === 'permission-denied') return 'Não foi possível verificar seu acesso agora.';
  return 'Não foi possível entrar agora. Tente de novo em instantes.';
}

export function initAuth(): void {
  // Dev-only preview of each screen without a Firebase project:
  // localStorage.hadron_auth_mock = 'signed-out' | 'pending' | 'member' | 'admin'
  if (env.DEV && !AUTH_CONFIGURED) {
    const mock = localStorage.getItem('hadron_auth_mock');
    if (mock) {
      const user: AuthUser = { uid: 'mock', name: 'Usuária de Teste', email: 'teste@exemplo.com', photo: null };
      if (mock === 'signed-out') emit({ status: 'signed-out', user: null });
      else if (mock === 'pending') emit({ status: 'pending', user });
      else emit({ status: 'member', user, isAdmin: mock === 'admin' });
      return;
    }
  }
  if (!AUTH_CONFIGURED || app) return;
  app = initializeApp(config as Required<typeof config>);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, (u) => {
    if (!u) {
      emit({ status: 'signed-out', user: null, isAdmin: false });
      return;
    }
    emit({ status: 'loading', user: toAuthUser(u) });
    void resolveAccess(u);
  });
}

export async function signIn(provider: AuthProviderId): Promise<void> {
  if (!auth) return;
  emit({ error: '' });
  const p = provider === 'google' ? new GoogleAuthProvider() : new FacebookAuthProvider();
  if (provider === 'facebook') (p as FacebookAuthProvider).addScope('email');
  else (p as GoogleAuthProvider).setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, p);
  } catch (err) {
    emit({ error: describeError(err) });
  }
}

export async function signOut(): Promise<void> {
  if (auth) await fbSignOut(auth);
}

// ---------------------------------------------------------------- admin

function requireDb(): Firestore {
  if (!db || !state.isAdmin) throw new Error('Apenas administradores.');
  return db;
}

const tsToMs = (v: unknown) => (v && typeof (v as { toMillis?: () => number }).toMillis === 'function' ? (v as { toMillis: () => number }).toMillis() : 0);

export async function listRequests(): Promise<AccessRequest[]> {
  const snap = await getDocs(collection(requireDb(), 'requests'));
  return snap.docs
    .map((d) => {
      const v = d.data();
      return {
        uid: d.id,
        name: String(v.name ?? ''),
        email: (v.email as string | null) ?? null,
        photo: (v.photo as string | null) ?? null,
        provider: String(v.provider ?? ''),
        requestedAt: tsToMs(v.requestedAt),
      };
    })
    .sort((a, b) => b.requestedAt - a.requestedAt);
}

export async function listMembers(): Promise<MemberEntry[]> {
  const snap = await getDocs(collection(requireDb(), 'members'));
  return snap.docs
    .filter((d) => d.data().active !== false)
    .map((d) => ({ email: d.id, name: String(d.data().name ?? ''), addedAt: tsToMs(d.data().addedAt) }))
    .sort((a, b) => a.email.localeCompare(b.email));
}

export async function addMember(email: string, name = ''): Promise<void> {
  const key = emailKey(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) throw new Error('E-mail inválido.');
  await setDoc(doc(requireDb(), 'members', key), {
    active: true,
    name,
    addedAt: serverTimestamp(),
    addedBy: state.user?.email ?? '',
  });
}

export async function removeMember(email: string): Promise<void> {
  await deleteDoc(doc(requireDb(), 'members', emailKey(email)));
}

export async function approveRequest(req: AccessRequest): Promise<void> {
  if (!req.email) throw new Error('Esta conta não informou e-mail.');
  await addMember(req.email, req.name);
  await deleteDoc(doc(requireDb(), 'requests', req.uid));
}

export async function dismissRequest(req: AccessRequest): Promise<void> {
  await deleteDoc(doc(requireDb(), 'requests', req.uid));
}
