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
  /** Departments this person may open (ids such as 'oad'); null = all of them (admins, older members). */
  departments: string[] | null;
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
  /** null = all departments */
  departments: string[] | null;
}

const readDepartments = (v: unknown): string[] | null =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;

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

let state: AuthState = {
  status: AUTH_CONFIGURED ? 'loading' : 'unconfigured',
  user: null,
  isAdmin: false,
  departments: null,
  error: '',
};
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

/** Whether this person may open a department's page (admins and members without a department set: all). */
export function hasDeptAccess(id: string): boolean {
  if (!hasAccess()) return false;
  if (state.status === 'unconfigured' || state.isAdmin || state.departments === null) return true;
  return state.departments.includes(id);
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
      const departments = isAdmin ? null : readDepartments(memberSnap?.data()?.departments);
      emit({ status: 'member', user, isAdmin, departments, error: '' });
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
    emit({ status: 'pending', user, isAdmin: false, departments: null, error: '' });
  } catch (err) {
    emit({ status: 'pending', user, isAdmin: false, departments: null, error: describeError(err) });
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
      else {
        const dep = localStorage.getItem('hadron_auth_mock_dept');
        emit({ status: 'member', user, isAdmin: mock === 'admin', departments: dep ? dep.split(',') : null });
      }
      return;
    }
  }
  if (!AUTH_CONFIGURED || app) return;
  app = initializeApp(config as Required<typeof config>);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, (u) => {
    if (!u) {
      emit({ status: 'signed-out', user: null, isAdmin: false, departments: null });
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
    .map((d) => ({
      email: d.id,
      name: String(d.data().name ?? ''),
      addedAt: tsToMs(d.data().addedAt),
      departments: readDepartments(d.data().departments),
    }))
    .sort((a, b) => a.email.localeCompare(b.email));
}

/** departments: ids the person may open; null = all departments. */
export async function addMember(email: string, name = '', departments: string[] | null = null): Promise<void> {
  const key = emailKey(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) throw new Error('E-mail inválido.');
  await setDoc(doc(requireDb(), 'members', key), {
    active: true,
    name,
    departments: departments ?? 'all',
    addedAt: serverTimestamp(),
    addedBy: state.user?.email ?? '',
  });
}

export async function setMemberDepartments(email: string, departments: string[] | null): Promise<void> {
  await setDoc(doc(requireDb(), 'members', emailKey(email)), { departments: departments ?? 'all' }, { merge: true });
}

export async function removeMember(email: string): Promise<void> {
  await deleteDoc(doc(requireDb(), 'members', emailKey(email)));
}

export async function approveRequest(req: AccessRequest, departments: string[] | null = null): Promise<void> {
  if (!req.email) throw new Error('Esta conta não informou e-mail.');
  await addMember(req.email, req.name, departments);
  await deleteDoc(doc(requireDb(), 'requests', req.uid));
}

export async function dismissRequest(req: AccessRequest): Promise<void> {
  await deleteDoc(doc(requireDb(), 'requests', req.uid));
}
