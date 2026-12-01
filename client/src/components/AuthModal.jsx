import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { X } from 'lucide-react';
import { auth } from '../lib/firebase';

const API_BASE = import.meta.env.VITE_API_URL || 'https://peelro-store.onrender.com';

const AUTH_ERROR_MESSAGES = {
  'auth/invalid-credential': 'That email and password combination was not recognized.',
  'auth/wrong-password': 'That email and password combination was not recognized.',
  'auth/user-not-found': 'That email and password combination was not recognized.',
  'auth/email-already-in-use': 'An account already exists for this email. Try signing in instead.',
  'auth/weak-password': 'Choose a stronger password with at least 8 characters.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed before finishing.',
  'auth/too-many-requests': 'Too many attempts. Please wait a while and try again.',
};

function getFriendlyAuthError(authError) {
  return AUTH_ERROR_MESSAGES[authError.code] || 'Unable to complete sign-in. Please try again.';
}

export default function AuthModal({ isOpen, user, favoritesCount = 0, onClose }) {
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState('');
  const [ordersLoading, setOrdersLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (isOpen && user) {
      Promise.resolve().then(async () => {
        if (!active) return;
        setOrders([]);
        setOrdersError('');
        setOrdersLoading(true);
        const token = await user.getIdToken();
        return fetch(`${API_BASE}/api/orders/my`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }).then(async (response) => {
        if (!response) return;
        if (!response.ok) throw new Error(`Could not load orders (HTTP ${response.status}).`);
        return response.json();
      })
      .then((data) => {
        if (active) setOrders(Array.isArray(data) ? data : []);
      })
      .catch((ordersFetchError) => {
        if (active) setOrdersError(ordersFetchError.message || 'Could not load your orders.');
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    }

    return () => {
      active = false;
    };
  }, [isOpen, user]);

  if (!isOpen) return null;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSubmitting(true);

    try {
      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        if (name.trim()) await updateProfile(credential.user, { displayName: name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      onClose();
    } catch (authError) {
      setError(getFriendlyAuthError(authError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const continueWithGoogle = async () => {
    setError('');
    setNotice('');
    setIsSubmitting(true);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      onClose();
    } catch (authError) {
      setError(getFriendlyAuthError(authError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await signOut(auth);
      onClose();
    } catch (authError) {
      setError(authError.message || 'Unable to sign out right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Enter your email address above, then request a reset link.');
      return;
    }

    setIsSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset email sent. Check your inbox for the link.');
    } catch (authError) {
      setError(getFriendlyAuthError(authError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto border border-[#1F4A52] bg-[#0A1518] p-5 text-white shadow-2xl sm:p-7"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[#A38C5A]">
              PEELRO account
            </p>
            <h2 id="account-modal-title" className="mt-1 font-serif text-2xl font-bold">
              {user ? 'Your account' : mode === 'signup' ? 'Create account' : 'Welcome back'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center border border-[#1F4A52] text-[#8B8F8E] hover:text-white"
            aria-label="Close account dialog"
          >
            <X size={18} />
          </button>
        </div>

        {user ? (
          <div>
            <p className="text-sm text-[#8B8F8E]">
              Signed in as <span className="text-white">{user.displayName || user.email}</span>
            </p>
            <p className="mt-2 text-xs text-[#8B8F8E]">
              {favoritesCount} saved sticker{favoritesCount === 1 ? '' : 's'}
            </p>
            <div className="mt-5 border-t border-[#1F4A52] pt-4">
              <h3 className="font-serif text-lg font-bold">My Orders</h3>
              {ordersLoading ? (
                <p className="mt-2 text-sm text-[#8B8F8E]">Loading order history…</p>
              ) : ordersError ? (
                <p role="alert" className="mt-2 text-sm text-[#FF7A80]">{ordersError}</p>
              ) : orders.length === 0 ? (
                <p className="mt-2 text-sm text-[#8B8F8E]">No saved orders yet.</p>
              ) : (
                <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto">
                  {orders.map((order) => (
                    <li key={order.orderNumber} className="border border-[#1F4A52] bg-[#1A1F22] p-3 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-mono font-bold text-white">{order.orderNumber}</span>
                        <span className="text-[#FFFACD]">₹{order.total}</span>
                      </div>
                      <p className="mt-1 text-[#8B8F8E]">
                        {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'Date unavailable'}
                        {' · '}{order.totalStickers} sticker{order.totalStickers === 1 ? '' : 's'}
                        {' · '}{order.status}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSubmitting}
              className="mt-6 min-h-11 w-full bg-[#FF0E1A] px-4 py-2 text-sm font-bold disabled:opacity-60"
            >
              {isSubmitting ? 'Signing out…' : 'Sign Out'}
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={submit} className="space-y-3">
              {mode === 'signup' && (
                <label className="block text-xs font-semibold text-[#8B8F8E]">
                  Name
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    required
                    className="mt-1 min-h-11 w-full border border-[#1F4A52] bg-[#1A1F22] px-3 text-sm text-white outline-none focus:border-[#FF0E1A]"
                  />
                </label>
              )}
              <label className="block text-xs font-semibold text-[#8B8F8E]">
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  className="mt-1 min-h-11 w-full border border-[#1F4A52] bg-[#1A1F22] px-3 text-sm text-white outline-none focus:border-[#FF0E1A]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#8B8F8E]">
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={mode === 'signup' ? 8 : 6}
                  required
                  className="mt-1 min-h-11 w-full border border-[#1F4A52] bg-[#1A1F22] px-3 text-sm text-white outline-none focus:border-[#FF0E1A]"
                />
              </label>
              {mode === 'signin' && (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={isSubmitting}
                    className="min-h-9 text-xs font-semibold text-[#FFFACD] underline underline-offset-2 disabled:opacity-60"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
              {notice && <p role="status" className="text-sm text-[#FFFACD]">{notice}</p>}
              {error && <p role="alert" className="text-sm text-[#FF7A80]">{error}</p>}
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 w-full bg-[#FF0E1A] px-4 py-2 text-sm font-bold disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Please wait…'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Sign In'}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-widest text-[#8B8F8E]">
              <span className="h-px flex-1 bg-[#1F4A52]" />
              or
              <span className="h-px flex-1 bg-[#1F4A52]" />
            </div>
            <button
              type="button"
              onClick={continueWithGoogle}
              disabled={isSubmitting}
              className="min-h-11 w-full border border-[#1F4A52] bg-[#1A1F22] px-4 py-2 text-sm font-semibold hover:border-[#8B8F8E] disabled:opacity-60"
            >
              Continue with Google
            </button>
            <p className="mt-4 text-center text-xs text-[#8B8F8E]">
              {mode === 'signup' ? 'Already have an account?' : 'New to PEELRO?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signup' ? 'signin' : 'signup');
                  setError('');
                }}
                className="font-semibold text-white underline underline-offset-2"
              >
                {mode === 'signup' ? 'Sign in' : 'Create one'}
              </button>
            </p>
          </>
        )}
        {error && user && <p role="alert" className="mt-3 text-sm text-[#FF7A80]">{error}</p>}
      </section>
    </div>
  );
}
