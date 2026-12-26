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
        className="max-h-[90vh] w-full max-w-md overflow-y-auto border border-[#E5E7EB] bg-[#FFFFFF] p-5 text-[#111827] shadow-2xl sm:p-7"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[#B91C1C]">
              PEELRO account
            </p>
            <h2 id="account-modal-title" className="mt-1 font-serif text-2xl font-bold">
              {user ? 'Your account' : mode === 'signup' ? 'Create account' : 'Welcome back'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center border border-[#E5E7EB] text-[#6B7280] hover:text-[#111827]"
            aria-label="Close account dialog"
          >
            <X size={18} />
          </button>
        </div>

        {user ? (
          <div>
            <p className="text-sm text-[#6B7280]">
              Signed in as <span className="text-[#111827]">{user.displayName || user.email}</span>
            </p>
            <p className="mt-2 text-xs text-[#6B7280]">
              {favoritesCount} saved sticker{favoritesCount === 1 ? '' : 's'}
            </p>
            <div className="mt-5 border-t border-[#E5E7EB] pt-4">
              <h3 className="font-serif text-lg font-bold">My Orders</h3>
              {ordersLoading ? (
                <p className="mt-2 text-sm text-[#6B7280]">Loading order history…</p>
              ) : ordersError ? (
                <p role="alert" className="mt-2 text-sm text-[#B91C1C]">{ordersError}</p>
              ) : orders.length === 0 ? (
                <p className="mt-2 text-sm text-[#6B7280]">No saved orders yet.</p>
              ) : (
                <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto">
                  {orders.map((order) => (
                    <li key={order.orderNumber} className="border border-[#E5E7EB] bg-[#F8F9FA] p-3 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-mono font-bold text-[#111827]">{order.orderNumber}</span>
                        <span className="text-[#B91C1C]">₹{order.total}</span>
                      </div>
                      <p className="mt-1 text-[#6B7280]">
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
              className="mt-6 min-h-11 w-full rounded-lg bg-[#FF0E1A] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              {isSubmitting ? 'Signing out…' : 'Sign Out'}
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={submit} className="space-y-3">
              {mode === 'signup' && (
                <label className="block text-xs font-semibold text-[#6B7280]">
                  Name
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    required
                    className="mt-1 min-h-11 w-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 text-sm text-[#111827] outline-none focus:border-[#FF0E1A]"
                  />
                </label>
              )}
              <label className="block text-xs font-semibold text-[#6B7280]">
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  className="mt-1 min-h-11 w-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 text-sm text-[#111827] outline-none focus:border-[#FF0E1A]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#6B7280]">
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={mode === 'signup' ? 8 : 6}
                  required
                  className="mt-1 min-h-11 w-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 text-sm text-[#111827] outline-none focus:border-[#FF0E1A]"
                />
              </label>
              {mode === 'signin' && (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={isSubmitting}
                    className="min-h-9 text-xs font-semibold text-[#B91C1C] underline underline-offset-2 disabled:opacity-60"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
              {notice && <p role="status" className="text-sm text-[#B91C1C]">{notice}</p>}
              {error && <p role="alert" className="text-sm text-[#B91C1C]">{error}</p>}
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 w-full rounded-lg bg-[#FF0E1A] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Please wait…'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Sign In'}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-widest text-[#6B7280]">
              <span className="h-px flex-1 bg-[#E5E7EB]" />
              or
              <span className="h-px flex-1 bg-[#E5E7EB]" />
            </div>
            <button
              type="button"
              onClick={continueWithGoogle}
              disabled={isSubmitting}
              className="min-h-11 w-full border border-[#E5E7EB] bg-[#F8F9FA] px-4 py-2 text-sm font-semibold hover:border-[#6B7280] disabled:opacity-60"
            >
              Continue with Google
            </button>
            <p className="mt-4 text-center text-xs text-[#6B7280]">
              {mode === 'signup' ? 'Already have an account?' : 'New to PEELRO?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signup' ? 'signin' : 'signup');
                  setError('');
                }}
                className="font-semibold text-[#111827] underline underline-offset-2"
              >
                {mode === 'signup' ? 'Sign in' : 'Create one'}
              </button>
            </p>
          </>
        )}
        {error && user && <p role="alert" className="mt-3 text-sm text-[#B91C1C]">{error}</p>}
      </section>
    </div>
  );
}
