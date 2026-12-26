import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Check, ChevronDown, ShoppingBag, Sparkles, X } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import AboutUs from './components/AboutUs';
import QualitySpecs from './components/QualitySpecs';
import Surfaces from './components/Surfaces';
import ProductCard from './components/ProductCard';
import ProductDetail from './components/ProductDetail';
import BundleBanner from './components/BundleBanner';
import CartDrawer from './components/CartDrawer';
import Faq from './components/Faq';
import Footer from './components/Footer';
import {
  calculateCart,
  getStickerPrice,
  INDIVIDUAL_PRICE,
  WHATSAPP_NUMBER,
} from './lib/pricing';
import { FALLBACK_PRODUCTS } from './data/products';
import { auth } from './lib/firebase';

const API_BASE = import.meta.env.VITE_API_URL || 'https://peelro-store.onrender.com';
const AuthModal = lazy(() => import('./components/AuthModal'));
const CART_STORAGE_KEY = 'peelro_cart_v1';
const FAVORITES_STORAGE_KEY = 'peelro_favorites_v1';
const RECENTLY_VIEWED_STORAGE_KEY = 'peelro_recently_viewed_v1';

function loadFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY) || '[]');
    return Array.isArray(stored)
      ? [...new Set(stored.filter((id) => typeof id === 'string' && id.trim()))]
      : [];
  } catch {
    return [];
  }
}

function favoriteKey(product) {
  return product.slug || product.imageUrl || product._id;
}

function normalizeFavoriteKeys(values, products) {
  const aliases = new Map();
  products.forEach((product) => {
    const key = favoriteKey(product);
    [product._id, product.slug, product.imageUrl].forEach((alias) => {
      if (alias) aliases.set(alias, key);
    });
  });
  return [...new Set(values.map((value) => aliases.get(value) || value))];
}

function loadValidatedCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (item) =>
          item &&
          typeof item === 'object' &&
          typeof item._id === 'string' &&
          item._id.trim() !== '' &&
          typeof item.title === 'string' &&
          item.title.trim() !== '' &&
          Number.isFinite(Number(item.quantity)) &&
          Number(item.quantity) >= 1
      )
      .map((item) => ({
        ...item,
        _id: item._id.trim(),
        title: item.title.trim(),
        price: Number(item.price) > 0 ? Number(item.price) : INDIVIDUAL_PRICE,
        quantity: Math.floor(Number(item.quantity)),
      }));
  } catch {
    return [];
  }
}

const CATEGORIES = [
  { id: 'all', label: 'All Stickers' },
  { id: 'saved', label: '♥ Saved' },
  { id: 'meme', label: 'Memes & Pop' },
  { id: 'quote', label: 'Quotes' },
  { id: 'aesthetic', label: 'Aesthetic' },
  { id: 'college', label: 'College & B-Tech' },
];

const FINISHES = [
  { id: 'all', label: 'All Finishes' },
  { id: 'matte', label: 'Matte' },
  { id: 'gloss', label: 'Gloss' },
];

const SORT_OPTIONS = [
  { id: 'featured', label: 'Featured' },
  { id: 'newest', label: 'Newest Drops' },
  { id: 'title-asc', label: 'Name A–Z' },
  { id: 'finish-matte', label: 'Matte First' },
  { id: 'finish-gloss', label: 'Gloss First' },
];

const FEATURED_IMAGE_ORDER = [
  '/stickers/breaking-news.png',
  '/stickers/bad-idea.png',
  '/stickers/calendar-wtf.png',
  '/stickers/do-not-quit.png',
];

const POPULAR_PICK_IMAGE_ORDER = [
  '/stickers/breaking-news.png',
  '/stickers/bad-idea.png',
  '/stickers/calendar-wtf.png',
  '/stickers/bubble-cat-black.png',
];

function loadRecentlyViewed() {
  try {
    const stored = JSON.parse(
      localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY) || '[]'
    );
    return Array.isArray(stored)
      ? [...new Set(stored.filter((id) => typeof id === 'string' && id.trim()))].slice(0, 4)
      : [];
  } catch {
    return [];
  }
}

function getCatalogFilterFromUrl(parameter, options) {
  const value = new URLSearchParams(window.location.search).get(parameter);
  return options.some((option) => option.id === value) ? value : 'all';
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [favorites, setFavorites] = useState(loadFavorites);
  const favoritesRef = useRef(favorites);
  const [favoriteNotice, setFavoriteNotice] = useState('');
  const [authUser, setAuthUser] = useState(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState(loadValidatedCart);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(() =>
    getCatalogFilterFromUrl('category', CATEGORIES)
  );
  const [selectedFinish, setSelectedFinish] = useState(() =>
    getCatalogFilterFromUrl('finish', FINISHES)
  );
  const [sortBy, setSortBy] = useState('featured');
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState(loadRecentlyViewed);
  const pendingScrollSectionRef = useRef(null);
  const favoritesSyncQueueRef = useRef(Promise.resolve());
  const sortMenuRef = useRef(null);
  const sortTriggerRef = useRef(null);

  const updateFavorites = (nextFavorites) => {
    favoritesRef.current = nextFavorites;
    setFavorites(nextFavorites);
  };

  useEffect(() => {
    if (!isSortOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!sortMenuRef.current?.contains(event.target)) setIsSortOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsSortOpen(false);
        sortTriggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSortOpen]);

  const rememberRecentlyViewed = useCallback((productId) => {
    setRecentlyViewedIds((previous) => [
      productId,
      ...previous.filter((id) => id !== productId),
    ].slice(0, 4));
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/api/health`, { cache: 'no-store' }).catch((error) => {
      console.error('API health check failed:', error);
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch (error) {
      console.error('Failed to save favorites locally:', error);
    }
  }, [favorites]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user || products.length === 0) return;

      const sync = favoritesSyncQueueRef.current.then(async () => {
        const token = await user.getIdToken();
        const localFavorites = normalizeFavoriteKeys(loadFavorites(), products);
        const response = await fetch(`${API_BASE}/api/users/sync-favorites`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ favorites: localFavorites }),
        });
        if (!response.ok) throw new Error(`Favorite sync failed (HTTP ${response.status})`);
        const result = await response.json();
        if (Array.isArray(result.favorites)) {
          const stableFavorites = normalizeFavoriteKeys(result.favorites, products);
          updateFavorites(stableFavorites);
          if (stableFavorites.some((favorite) => !result.favorites.includes(favorite))) {
            const canonicalResponse = await fetch(`${API_BASE}/api/users/favorites`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ favorites: stableFavorites }),
            });
            if (!canonicalResponse.ok) {
              throw new Error(`Favorite migration failed (HTTP ${canonicalResponse.status})`);
            }
          }
        }
      });
      favoritesSyncQueueRef.current = sync.catch((error) => {
        console.warn('Could not sync account favorites with server; using local favorites:', error);
      });
    });

    return unsubscribe;
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(
        RECENTLY_VIEWED_STORAGE_KEY,
        JSON.stringify(recentlyViewedIds)
      );
    } catch (error) {
      console.error('Failed to save recently viewed stickers:', error);
    }
  }, [recentlyViewedIds]);

  const handleToggleFavorite = async (productKey) => {
    const previousFavorites = favoritesRef.current;
    const nextFavorites = previousFavorites.includes(productKey)
      ? previousFavorites.filter((id) => id !== productKey)
      : [...previousFavorites, productKey];
    updateFavorites(nextFavorites);
    setFavoriteNotice('');

    if (!authUser) return;

    const update = favoritesSyncQueueRef.current.then(async () => {
      const token = await authUser.getIdToken();
      const response = await fetch(`${API_BASE}/api/users/favorites`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ favorites: nextFavorites }),
      });
      if (!response.ok) throw new Error(`Favorite update failed (HTTP ${response.status})`);
    });
    favoritesSyncQueueRef.current = update.catch((error) => {
      console.warn('Cloud favorite sync skipped; kept locally in browser:', error);
    });
  };

  useEffect(() => {
    const url = new URL(window.location.href);
    if (selectedCategory === 'all') {
      url.searchParams.delete('category');
    } else {
      url.searchParams.set('category', selectedCategory);
    }

    if (selectedFinish === 'all') {
      url.searchParams.delete('finish');
    } else {
      url.searchParams.set('finish', selectedFinish);
    }

    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`
    );
  }, [selectedCategory, selectedFinish]);

  useEffect(() => {
    const restoreFiltersFromUrl = () => {
      setSelectedCategory(getCatalogFilterFromUrl('category', CATEGORIES));
      setSelectedFinish(getCatalogFilterFromUrl('finish', FINISHES));
    };

    window.addEventListener('popstate', restoreFiltersFromUrl);
    return () => window.removeEventListener('popstate', restoreFiltersFromUrl);
  }, []);

  useEffect(() => {
    const sectionId = pendingScrollSectionRef.current;
    if (!sectionId || selectedProduct) return;
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
    pendingScrollSectionRef.current = null;
  }, [selectedProduct]);

  useEffect(() => {
    let isMounted = true;

    async function loadCatalog() {
      try {
        const res = await fetch(`${API_BASE}/api/products`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (isMounted) {
          const apiProducts =
            Array.isArray(data) && data.length > 0 ? data : FALLBACK_PRODUCTS;
          const apiImageUrls = new Set(apiProducts.map((item) => item.imageUrl));
          const newStickerProducts = FALLBACK_PRODUCTS.filter(
            (item) => item._id.startsWith('new-') && !apiImageUrls.has(item.imageUrl)
          );
          setProducts([...apiProducts, ...newStickerProducts]);
        }
      } catch (err) {
        console.error('Error fetching catalog, using built-in studio catalog:', err);
        if (isMounted) setProducts(FALLBACK_PRODUCTS);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadCatalog();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const syncProductFromHash = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#product-')) {
        const productId = hash.replace('#product-', '');
        const match = products.find((item) => item._id === productId);
        if (match) {
          setSelectedProduct(match);
          rememberRecentlyViewed(match._id);
        }
      } else {
        setSelectedProduct(null);
      }
    };

    syncProductFromHash();
    window.addEventListener('hashchange', syncProductFromHash);
    window.addEventListener('popstate', syncProductFromHash);
    return () => {
      window.removeEventListener('hashchange', syncProductFromHash);
      window.removeEventListener('popstate', syncProductFromHash);
    };
  }, [products, rememberRecentlyViewed]);

  const handleSelectProduct = (product) => {
    setSelectedProduct(product);
    rememberRecentlyViewed(product._id);
    window.location.hash = `product-${product._id}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToCatalog = () => {
    setSelectedProduct(null);
    window.history.pushState('', document.title, window.location.pathname + window.location.search);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (sectionId) => {
    if (selectedProduct) {
      setSelectedProduct(null);
      window.history.pushState('', document.title, window.location.pathname + window.location.search);
    } else {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    pendingScrollSectionRef.current = sectionId;
  };

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setSelectedFinish('all');
    setSortBy('featured');
    setSearchQuery('');
  };

  const getCategoryCount = (catId) => {
    if (catId === 'all') return products.length;
    if (catId === 'saved') {
      return products.filter((item) => favorites.includes(favoriteKey(item))).length;
    }
    return products.filter((item) => item.category === catId).length;
  };

  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      selectedCategory === 'all' ||
      (selectedCategory === 'saved'
        ? favorites.includes(favoriteKey(product))
        : product.category === selectedCategory);
    const matchesFinish =
      selectedFinish === 'all' || (product.finish || 'matte') === selectedFinish;
    const term = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !term ||
      (product.title && product.title.toLowerCase().includes(term)) ||
      (product.category && product.category.toLowerCase().includes(term)) ||
      (product.description && product.description.toLowerCase().includes(term));

    return matchesCategory && matchesFinish && matchesSearch;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === 'newest') {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      const aIsNew = a._id?.startsWith('new-') ? 1 : 0;
      const bIsNew = b._id?.startsWith('new-') ? 1 : 0;
      return bTime - aTime || bIsNew - aIsNew;
    }
    if (sortBy === 'featured') {
      const aRank = FEATURED_IMAGE_ORDER.indexOf(a.imageUrl);
      const bRank = FEATURED_IMAGE_ORDER.indexOf(b.imageUrl);
      return (aRank < 0 ? Number.MAX_SAFE_INTEGER : aRank) -
        (bRank < 0 ? Number.MAX_SAFE_INTEGER : bRank);
    }
    if (sortBy === 'title-asc') {
      return (a.title || '').localeCompare(b.title || '');
    }
    if (sortBy === 'finish-matte') {
      const aScore = (a.finish || 'matte') === 'matte' ? 0 : 1;
      const bScore = (b.finish || 'matte') === 'matte' ? 0 : 1;
      return aScore - bScore;
    }
    if (sortBy === 'finish-gloss') {
      const aScore = (a.finish || 'matte') === 'gloss' ? 0 : 1;
      const bScore = (b.finish || 'matte') === 'gloss' ? 0 : 1;
      return aScore - bScore;
    }
    return 0;
  });

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedFinish !== 'all' ||
    sortBy !== 'featured' ||
    searchQuery.trim() !== '';

  const recommendedProducts = products
    .filter((product) => product.inStock !== false)
    .sort((a, b) => {
      const aRank = POPULAR_PICK_IMAGE_ORDER.indexOf(a.imageUrl);
      const bRank = POPULAR_PICK_IMAGE_ORDER.indexOf(b.imageUrl);
      return (aRank < 0 ? Number.MAX_SAFE_INTEGER : aRank) -
        (bRank < 0 ? Number.MAX_SAFE_INTEGER : bRank);
    })
    .slice(0, 4);

  const recentlyViewedProducts = recentlyViewedIds
    .map((id) => products.find((product) => product._id === id))
    .filter((product) => product && product.inStock !== false);

  const handleAddToCart = (product, qty = 1) => {
    if (!product || product.inStock === false) return;
    const countToAdd = Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 1;
    setCart((prev) => {
      const existing = prev.find((item) => item._id === product._id);
      if (existing) {
        return prev.map((item) =>
          item._id === product._id
            ? { ...item, quantity: item.quantity + countToAdd }
            : item
        );
      }
      return [...prev, { ...product, quantity: countToAdd }];
    });
  };

  const handleUpdateQuantity = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item._id === productId) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const handleRemoveFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item._id !== productId));
  };

  const handleQuickCompletePack = () => {
    const { remainingStickers } = calculateCart(cart);
    if (remainingStickers === 0 || products.length === 0) return;

    const needed = 12 - remainingStickers;
    const cartIds = new Set(cart.map((item) => item._id));
    const unpickedProducts = products.filter(
      (product) => product.inStock !== false && !cartIds.has(product._id)
    );
    const shuffledProducts = [...unpickedProducts];

    for (let index = shuffledProducts.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffledProducts[index], shuffledProducts[swapIndex]] = [
        shuffledProducts[swapIndex],
        shuffledProducts[index],
      ];
    }

    const selectedProducts = shuffledProducts.slice(0, needed);
    while (selectedProducts.length < needed) {
      const availableProducts = products.filter((product) => product.inStock !== false);
      if (availableProducts.length === 0) return;
      selectedProducts.push(
        availableProducts[Math.floor(Math.random() * availableProducts.length)]
      );
    }

    setCart((prev) => {
      const additions = new Map();
      selectedProducts.forEach((product) => {
        const current = additions.get(product._id);
        additions.set(product._id, {
          product,
          quantity: (current?.quantity || 0) + 1,
        });
      });

      const existingIds = new Set(prev.map((item) => item._id));
      const updatedItems = prev.map((item) => {
        const addition = additions.get(item._id);
        return addition
          ? { ...item, quantity: item.quantity + addition.quantity }
          : item;
      });
      const newItems = [...additions.values()]
        .filter(({ product }) => !existingIds.has(product._id))
        .map(({ product, quantity }) => ({ ...product, quantity }));

      return [...updatedItems, ...newItems];
    });
  };

  const handleProceedToCheckout = async ({
    cart: items,
    customer,
  }) => {
    const fallbackSummary = calculateCart(items);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);
    let response;

    try {
      let token = null;
      try {
        token = await auth.currentUser?.getIdToken();
      } catch (error) {
        console.error('Could not attach the signed-in user to the order:', error);
      }
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      response = await fetch(`${API_BASE}/api/orders`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: String(item._id),
            title: item.title,
            quantity: item.quantity,
            unitPrice: getStickerPrice(item),
          })),
          customer,
        }),
        signal: controller.signal,
      }).catch(() => null);
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (response?.status === 400) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody.message || 'Check your order and delivery details.');
    }

    let savedOrder = null;
    if (response?.ok) {
      try {
        const orderBody = await response.json();
        if (
          typeof orderBody.orderNumber === 'string' &&
          Number.isFinite(orderBody.total) &&
          Number.isFinite(orderBody.subtotal) &&
          Number.isFinite(orderBody.deliveryFee)
        ) {
          savedOrder = orderBody;
        }
      } catch {
        savedOrder = null;
      }
    }

    const orderNumber = savedOrder?.orderNumber || null;
    const subtotal = savedOrder?.subtotal ?? fallbackSummary.subtotal;
    const deliveryFee = savedOrder?.deliveryFee ?? fallbackSummary.deliveryFee;
    const total = savedOrder?.total ?? fallbackSummary.total;
    const packSavings = Math.max(
      0,
      fallbackSummary.rawSubtotal - subtotal
    );
    const itemLines = items
      .map((item, idx) => {
        return `${idx + 1}. ${item.title} × ${item.quantity} — ₹${getStickerPrice(item) * item.quantity}`;
      })
      .join('\n');
    const deliveryText = deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`;
    const packDiscountText = packSavings > 0 ? `\nPack discount: -₹${packSavings}` : '';
    const addressBlock = `\n\nDelivery Details:\nName: ${customer.name}\nPhone: ${customer.phone}\nAddress: ${customer.address}, ${customer.city} - ${customer.pincode}\nPayment preference: ${customer.paymentMethod}`;
    const orderReference = orderNumber ? `\nOrder reference: ${orderNumber}\n` : '';
    const message = `Hi PEELRO! I would like to place an order.${orderReference}\n${itemLines}${packDiscountText}\n\nTotal stickers: ${fallbackSummary.totalStickers}\nSubtotal: ₹${subtotal}\nDelivery: ${deliveryText}\nTotal payable: ₹${total}${addressBlock}`;
    const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    return {
      orderNumber,
      whatsappUrl,
      backupSaved: Boolean(savedOrder),
      total,
    };
  };

  const {
    totalStickers: cartCount,
    packCount,
    remainingStickers: remainingForPack,
    subtotal: currentSubtotal,
  } = calculateCart(cart);

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#111827] selection:bg-[#FF0E1A] selection:text-white">
      <Navbar
        cartCount={cartCount}
        user={authUser}
        onOpenAccount={() => setIsAuthModalOpen(true)}
        onOpenCart={() => setIsCartOpen(true)}
        products={products}
        onSelectProduct={handleSelectProduct}
        onAddToCart={handleAddToCart}
        onNavigate={handleNavigate}
      />

      <main className="flex-1">
        {favoriteNotice && (
          <div role="status" className="fixed bottom-4 left-1/2 z-80 -translate-x-1/2 border border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3 text-sm text-[#111827] shadow-xl">
            {favoriteNotice}
          </div>
        )}
        {selectedProduct ? (
          <ProductDetail
            key={selectedProduct._id}
            product={selectedProduct}
            allProducts={products}
            onBack={handleBackToCatalog}
            onAddToCart={handleAddToCart}
            onSelectProduct={handleSelectProduct}
            cart={cart}
            onUpdateQuantity={handleUpdateQuantity}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : (
          <>
            <Hero
              featuredProducts={products.slice(0, 4)}
              onSelectProduct={handleSelectProduct}
            />
            <QualitySpecs />
            <Surfaces />

            {recentlyViewedProducts.length > 0 && (
              <section
                aria-labelledby="recently-viewed-heading"
                className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8"
              >
                <div className="mb-4 flex items-end justify-between gap-4">
                  <div>
                    <h2
                      id="recently-viewed-heading"
                      className="font-serif text-xl font-bold text-[#111827]"
                    >
                      Recently viewed
                    </h2>
                    <p className="mt-1 text-sm text-[#6B7280]">
                      Pick up where you left off.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecentlyViewedIds([])}
                    className="text-xs font-semibold text-[#B91C1C] underline underline-offset-4 hover:text-[#111827]"
                  >
                    Clear history
                  </button>
                </div>
                <div className="scrollbar-none flex gap-3 overflow-x-auto pb-2">
                  {recentlyViewedProducts.map((product) => (
                    <div className="w-56 shrink-0" key={product._id}>
                      <ProductCard
                        product={product}
                        onAddToCart={handleAddToCart}
                        onSelectProduct={handleSelectProduct}
                        cartQuantity={
                          cart.find((item) => item._id === product._id)?.quantity || 0
                        }
                        onUpdateQuantity={handleUpdateQuantity}
                        isFavorite={favorites.includes(favoriteKey(product))}
                        onToggleFavorite={() =>
                          handleToggleFavorite(favoriteKey(product))
                        }
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section id="catalog" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
              <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <div className="mb-1 font-mono text-xs uppercase tracking-widest text-[#B91C1C]">
                    Sticker Collection
                  </div>
                  <h2 className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl">
                    Handcrafted Vinyl Stickers
                  </h2>
                </div>
                <div className="text-xs text-[#6B7280]">
                  Showing {sortedProducts.length} of {products.length} designs
                </div>
              </div>

              <div className="mb-5 space-y-3 border-b border-[#E5E7EB] pb-4">
                {/* Row 1: Full-width Categories (nothing gets cut off) */}
                <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`min-h-11 shrink-0 border-b-2 px-4 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                        selectedCategory === cat.id
                          ? 'border-[#FF0E1A] bg-[#FF0E1A] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FF0E1A]/50 hover:bg-[#F3F4F6] hover:text-[#111827]'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span className="ml-1.5 font-mono text-[10px] opacity-80">
                        ({getCategoryCount(cat.id)})
                      </span>
                    </button>
                  ))}
                </div>

                {/* Row 2: Finish on the left, Sort cleanly aligned on the right */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                      Finish:
                    </span>
                    {FINISHES.map((fin) => (
                      <button
                        key={fin.id}
                        type="button"
                        onClick={() => setSelectedFinish(fin.id)}
                        className={`min-h-10 border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selectedFinish === fin.id
                            ? 'border-[#FF0E1A] bg-[#FF0E1A] text-white'
                            : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FF0E1A]/40 hover:bg-[#F3F4F6] hover:text-[#111827]'
                        }`}
                      >
                        {fin.label}
                      </button>
                    ))}
                  </div>

                  <div ref={sortMenuRef} className="relative">
                    <button
                      ref={sortTriggerRef}
                      id="catalog-sort"
                      type="button"
                      aria-haspopup="dialog"
                      aria-expanded={isSortOpen}
                      aria-controls="catalog-sort-options"
                      onClick={() => setIsSortOpen((open) => !open)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] shadow-sm transition-colors hover:bg-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[#FF0E1A]"
                    >
                      <ArrowUpDown size={14} aria-hidden="true" />
                      <span>{SORT_OPTIONS.find((option) => option.id === sortBy)?.label}</span>
                      <ChevronDown
                        size={14}
                        aria-hidden="true"
                        className={`transition-transform ${isSortOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isSortOpen && (
                      <div
                        id="catalog-sort-options"
                        role="dialog"
                        aria-label="Sort stickers"
                        className="absolute right-0 top-full z-30 mt-2 w-52 rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-lg"
                      >
                        {SORT_OPTIONS.map((option) => {
                          const isSelected = sortBy === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => {
                                setSortBy(option.id);
                                setIsSortOpen(false);
                              }}
                              className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-xs font-medium transition-colors ${
                                isSelected
                                  ? 'bg-[#F3F4F6] text-[#111827]'
                                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
                              }`}
                            >
                              <span>{option.label}</span>
                              {isSelected && <Check size={15} className="text-[#B91C1C]" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {hasActiveFilters && (
                <div className="mb-6 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7280]">
                    Active:
                  </span>
                  {selectedCategory !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className="inline-flex items-center gap-1.5 border border-[#E5E7EB] bg-[#F3F4F6] px-2.5 py-1 text-[#111827] hover:border-[#FF0E1A]/60"
                    >
                      <span>{CATEGORIES.find((c) => c.id === selectedCategory)?.label}</span>
                      <X size={12} />
                    </button>
                  )}
                  {selectedFinish !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedFinish('all')}
                      className="inline-flex items-center gap-1.5 border border-[#E5E7EB] bg-[#F3F4F6] px-2.5 py-1 text-[#111827] hover:border-[#FF0E1A]/60"
                    >
                      <span>{FINISHES.find((f) => f.id === selectedFinish)?.label}</span>
                      <X size={12} />
                    </button>
                  )}
                  {sortBy !== 'featured' && (
                    <button
                      type="button"
                      onClick={() => setSortBy('featured')}
                      className="inline-flex items-center gap-1.5 border border-[#E5E7EB] bg-[#F3F4F6] px-2.5 py-1 text-[#111827] hover:border-[#FF0E1A]/60"
                    >
                      <span>{SORT_OPTIONS.find((s) => s.id === sortBy)?.label}</span>
                      <X size={12} />
                    </button>
                  )}
                  {searchQuery.trim() !== '' && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="inline-flex items-center gap-1.5 border border-[#E5E7EB] bg-[#F3F4F6] px-2.5 py-1 text-[#111827] hover:border-[#FF0E1A]/60"
                    >
                      <span>Search: &ldquo;{searchQuery.trim()}&rdquo;</span>
                      <X size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="ml-1 text-xs font-semibold text-[#B91C1C] underline underline-offset-4 hover:text-[#111827]"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {loading ? (
                <div className="py-24 text-center">
                  <div className="mb-4 inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#FF0E1A] border-t-transparent" />
                  <p className="text-sm text-[#6B7280]">Loading studio collection...</p>
                </div>
              ) : sortedProducts.length === 0 ? (
                <div className="space-y-8">
                  <div className="border-y border-[#E5E7EB] bg-[#F8F9FA] p-8 py-14 text-center">
                    <p className="mb-2 font-serif text-lg font-bold text-[#111827]">
                      {selectedCategory === 'saved'
                        ? 'Your wishlist is empty'
                        : 'No stickers matched your filter'}
                    </p>
                    <p className="mx-auto mb-5 max-w-sm text-sm text-[#6B7280]">
                      {selectedCategory === 'saved'
                        ? 'Tap the heart icon on any sticker to save your favorites for later.'
                        : 'Try clearing a filter or explore our most popular stickers below.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="min-h-11 bg-[#FF0E1A] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D90B16]"
                    >
                      View All {products.length} Stickers
                    </button>
                  </div>

                  {recommendedProducts.length > 0 && (
                    <div>
                      <div className="mb-4 flex items-center justify-between">
                        <h3 className="font-serif text-lg font-bold text-[#111827]">
                          Popular Picks to Try
                        </h3>
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="text-xs font-semibold text-[#B91C1C] hover:text-[#111827]"
                        >
                          See full catalog →
                        </button>
                      </div>
                      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-6 md:grid-cols-4">
                        {recommendedProducts.map((product) => (
                          <ProductCard
                            key={product._id}
                            product={product}
                            onAddToCart={handleAddToCart}
                            onSelectProduct={handleSelectProduct}
                            cartQuantity={
                              cart.find((item) => item._id === product._id)?.quantity || 0
                            }
                            onUpdateQuantity={handleUpdateQuantity}
                            isFavorite={favorites.includes(favoriteKey(product))}
                            onToggleFavorite={() => handleToggleFavorite(favoriteKey(product))}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                  {sortedProducts.map((product) => (
                    <ProductCard
                      key={product._id}
                      product={product}
                      onAddToCart={handleAddToCart}
                      onSelectProduct={handleSelectProduct}
                      cartQuantity={
                        cart.find((item) => item._id === product._id)?.quantity || 0
                      }
                      onUpdateQuantity={handleUpdateQuantity}
                      isFavorite={favorites.includes(favoriteKey(product))}
                      onToggleFavorite={() => handleToggleFavorite(favoriteKey(product))}
                    />
                  ))}
                </div>
              )}
            </section>

            <BundleBanner />
            <AboutUs />
            <Faq />
          </>
        )}
      </main>

      <Footer />

      {cartCount > 0 && !isCartOpen && !selectedProduct && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-xl px-4">
          <div className="flex items-center justify-between gap-3 border border-[#E5E7EB] bg-white px-4 py-3 text-[#111827] shadow-lg">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Sparkles size={13} className="shrink-0 text-[#B91C1C]" />
                <span className="truncate">
                  {remainingForPack === 0
                    ? `${packCount} × 12-Sticker Pack Unlocked (₹199/pack)!`
                    : `${remainingForPack}/12 in pack · Add ${12 - remainingForPack} more for ₹199 deal`}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#6B7280]">
                {cartCount} sticker{cartCount > 1 ? 's' : ''} in bag · Subtotal ₹{currentSubtotal}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 bg-[#FF0E1A] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#D90B16]"
            >
              <ShoppingBag size={13} />
              <span>View Bag</span>
            </button>
          </div>
        </div>
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemove={handleRemoveFromCart}
        onClearCart={() => setCart([])}
        onQuickCompletePack={handleQuickCompletePack}
        onProceedToCheckout={handleProceedToCheckout}
      />

      <Suspense fallback={null}>
        <AuthModal
          isOpen={isAuthModalOpen}
          user={authUser}
          favoritesCount={favorites.length}
          onClose={() => setIsAuthModalOpen(false)}
        />
      </Suspense>
    </div>
  );
}