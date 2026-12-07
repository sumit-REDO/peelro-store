import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ShoppingBag, Sparkles } from 'lucide-react';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const pendingScrollSectionRef = useRef(null);
  const favoritesSyncQueueRef = useRef(Promise.resolve());

  const updateFavorites = (nextFavorites) => {
    favoritesRef.current = nextFavorites;
    setFavorites(nextFavorites);
  };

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
          const missingFallbacks = FALLBACK_PRODUCTS.filter(
            (item) => !apiImageUrls.has(item.imageUrl)
          );
          const mergedProducts = [...apiProducts, ...missingFallbacks];
          setProducts(mergedProducts);
          updateFavorites(normalizeFavoriteKeys(favoritesRef.current, mergedProducts));
        }
      } catch {
        if (isMounted) {
          setProducts(FALLBACK_PRODUCTS);
          updateFavorites(
            normalizeFavoriteKeys(favoritesRef.current, FALLBACK_PRODUCTS)
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadCatalog();

    return () => {
      isMounted = false;
    };
  }, []);

  const addToCart = (product, qtyToAdd = 1) => {
    const unitPrice = getStickerPrice(product);
    setCart((prev) => {
      const existing = prev.find((item) => item._id === product._id);
      if (existing) {
        return prev.map((item) =>
          item._id === product._id
            ? { ...item, price: unitPrice, quantity: item.quantity + qtyToAdd }
            : item
        );
      }
      return [...prev, { ...product, price: unitPrice, quantity: qtyToAdd }];
    });
  };

  const updateQuantity = (id, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item._id === id) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (id) => {
    setCart((prev) => prev.filter((item) => item._id !== id));
  };

  const clearCart = () => {
    setCart([]);
  };

  const completeStudioPack = (neededCount) => {
    if (!neededCount || neededCount <= 0 || products.length === 0) return;

    setCart((prev) => {
      const nextCart = prev.map((item) => ({ ...item }));
      const inCartIds = new Set(nextCart.map((item) => item._id));

      const unpicked = products.filter((p) => !inCartIds.has(p._id));
      const pool = unpicked.length >= neededCount ? unpicked : products;

      for (let i = 0; i < neededCount; i += 1) {
        const candidate = pool[i % pool.length];
        const unitPrice = getStickerPrice(candidate);
        const existing = nextCart.find((item) => item._id === candidate._id);
        if (existing) {
          existing.quantity += 1;
          existing.price = unitPrice;
        } else {
          nextCart.push({ ...candidate, price: unitPrice, quantity: 1 });
        }
      }

      return nextCart;
    });
  };

  const getProductCartQuantity = (productId) => {
    const found = cart.find((item) => item._id === productId);
    return found ? found.quantity : 0;
  };

  const handleOpenProduct = (product) => {
    setSelectedProduct(product);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateToSection = (sectionId) => {
    if (selectedProduct) {
      pendingScrollSectionRef.current = sectionId;
      setSelectedProduct(null);
    } else {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  const handleSelectCategory = (categoryId) => {
    setSelectedCategory(categoryId);
    handleNavigateToSection('catalog');
  };

  const handleOpenSaved = () => {
    setSelectedCategory('saved');
    setSelectedFinish('all');
    setSearchQuery('');
    handleNavigateToSection('catalog');
  };

  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      selectedCategory === 'all'
        ? true
        : selectedCategory === 'saved'
          ? favorites.includes(favoriteKey(product))
          : product.category === selectedCategory;
    const matchesFinish =
      selectedFinish === 'all' ||
      (product.finish || 'matte').toLowerCase() === selectedFinish;
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      product.title.toLowerCase().includes(query) ||
      (product.description && product.description.toLowerCase().includes(query)) ||
      (product.category && product.category.toLowerCase().includes(query));
    return matchesCategory && matchesFinish && matchesSearch;
  });

  const pricing = calculateCart(cart);

  const relatedProducts = selectedProduct
    ? products
        .filter(
          (p) =>
            p._id !== selectedProduct._id &&
            (p.category === selectedProduct.category || p.featured)
        )
        .slice(0, 4)
    : [];

  return (
    <div className="min-h-screen bg-[#0A1518] text-white flex flex-col selection:bg-[#FF0E1A] selection:text-white">
      <div className="bg-[#FF0E1A] text-white text-[11px] sm:text-xs font-black tracking-widest uppercase py-2.5 px-4 text-center">
        WATERPROOF VINYL STICKERS • ₹{INDIVIDUAL_PRICE} EACH • 12 FOR ₹199 • FREE
        DELIVERY OVER ₹299
      </div>

      <Navbar
        cartCount={pricing.totalItems}
        savedCount={favorites.length}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenSaved={handleOpenSaved}
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          if (selectedProduct && val.trim()) {
            setSelectedProduct(null);
          }
        }}
        onSelectCategory={handleSelectCategory}
        selectedCategory={selectedCategory}
        onNavigateToSection={handleNavigateToSection}
        user={authUser}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />

      {selectedProduct ? (
        <main className="flex-1">
          <ProductDetail
            product={selectedProduct}
            cartQuantity={getProductCartQuantity(selectedProduct._id)}
            onBack={() => setSelectedProduct(null)}
            onAddToCart={addToCart}
            onUpdateQuantity={updateQuantity}
            onOpenCart={() => setIsCartOpen(true)}
            relatedProducts={relatedProducts}
            onSelectProduct={handleOpenProduct}
            isFavorite={favorites.includes(favoriteKey(selectedProduct))}
            onToggleFavorite={() =>
              handleToggleFavorite(favoriteKey(selectedProduct))
            }
          />
        </main>
      ) : (
        <>
          <Hero
            totalItems={pricing.totalItems}
            onOpenCart={() => setIsCartOpen(true)}
          />

          <main
            id="catalog"
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 flex-1 w-full"
          >
            <BundleBanner
              pricing={pricing}
              onOpenCart={() => setIsCartOpen(true)}
            />

            <div className="mt-12 flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#1F4A52] pb-6">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-widest text-[#FFFACD]">
                  FRESH STICKER DROPS
                </span>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-1">
                  Pick Your Vibe
                </h2>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 no-scrollbar">
                  {CATEGORIES.map((cat) => {
                    const label =
                      cat.id === 'saved'
                        ? `♥ Saved (${favorites.length})`
                        : cat.label;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-4 py-2.5 min-h-11 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                          selectedCategory === cat.id
                            ? 'bg-[#FF0E1A] text-white shadow-sm shadow-[#FF0E1A]/30'
                            : 'bg-[#1A1F22] text-[#8B8F8E] hover:bg-[#0D2F36] hover:text-white border border-[#1F4A52]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 bg-[#1A1F22] p-1 rounded-full border border-[#1F4A52] self-start sm:self-auto">
                  {FINISHES.map((fin) => (
                    <button
                      key={fin.id}
                      type="button"
                      onClick={() => setSelectedFinish(fin.id)}
                      className={`px-3.5 py-2 min-h-9 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                        selectedFinish === fin.id
                          ? 'bg-[#0D2F36] text-[#FFFACD] border border-[#1F4A52]'
                          : 'text-[#8B8F8E] hover:text-white'
                      }`}
                    >
                      {fin.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 mt-8">
                {[...Array(8)].map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-[#1A1F22] rounded-2xl p-4 border border-[#1F4A52] animate-pulse h-80 flex flex-col justify-between"
                  >
                    <div className="bg-[#0D2F36] rounded-xl h-48 w-full" />
                    <div className="space-y-2">
                      <div className="h-4 bg-[#0D2F36] rounded w-3/4" />
                      <div className="h-3 bg-[#0D2F36] rounded w-1/2" />
                    </div>
                    <div className="h-9 bg-[#0D2F36] rounded-xl w-full" />
                  </div>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="text-center py-16 bg-[#1A1F22] rounded-3xl border border-[#1F4A52] mt-8 px-4">
                <p className="text-lg font-bold text-white">
                  {selectedCategory === 'saved'
                    ? 'No saved stickers yet'
                    : 'No stickers matched your filter'}
                </p>
                <p className="text-sm text-[#8B8F8E] mt-1">
                  {selectedCategory === 'saved'
                    ? 'Tap the heart icon on any sticker to save it to your wishlist.'
                    : 'Try clearing your search or switching back to All Stickers.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedFinish('all');
                    setSearchQuery('');
                  }}
                  className="mt-4 px-5 py-2.5 bg-[#FF0E1A] hover:bg-[#B50B16] text-white text-xs font-bold rounded-full cursor-pointer transition-colors"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 mt-8">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product._id}
                    product={product}
                    cartQuantity={getProductCartQuantity(product._id)}
                    onAdd={() => addToCart(product, 1)}
                    onUpdateQuantity={updateQuantity}
                    onSelect={() => handleOpenProduct(product)}
                    isFavorite={favorites.includes(favoriteKey(product))}
                    onToggleFavorite={() =>
                      handleToggleFavorite(favoriteKey(product))
                    }
                  />
                ))}
              </div>
            )}
          </main>

          <Surfaces />
          <QualitySpecs />
          <AboutUs />
          <Faq />
        </>
      )}

      <Footer
        onSelectCategory={handleSelectCategory}
        onNavigateToSection={handleNavigateToSection}
      />

      {pricing.totalItems > 0 && !isCartOpen && (
        <div className="fixed bottom-4 inset-x-4 sm:hidden z-40">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-[#FF0E1A] hover:bg-[#B50B16] text-white rounded-2xl p-4 shadow-2xl shadow-black/80 border border-[#FFFACD]/20 flex items-center justify-between transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#B50B16] flex items-center justify-center font-black text-sm">
                {pricing.totalItems}
              </div>
              <div className="text-left">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFFACD] flex items-center gap-1">
                  {pricing.packs > 0 ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-[#FFFACD]" />
                      Studio Pack Active!
                    </>
                  ) : (
                    `${pricing.stickersNeededForNextPack} more for ₹199 pack`
                  )}
                </p>
                <p className="text-sm font-black text-white">
                  View Sticker Bag • ₹{pricing.finalPayable}
                </p>
              </div>
            </div>
            <span className="bg-white text-[#0A1518] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5" />
              Checkout
            </span>
          </button>
        </div>
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        pricing={pricing}
        onUpdateQuantity={updateQuantity}
        onRemove={removeFromCart}
        onClear={clearCart}
        onCompletePack={completeStudioPack}
        whatsappNumber={WHATSAPP_NUMBER}
        apiBase={API_BASE}
        user={authUser}
      />

      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            user={authUser}
            apiBase={API_BASE}
          />
        </Suspense>
      )}

      {favoriteNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1A1F22] border border-[#FF0E1A]/50 text-[#FFFACD] px-4 py-2.5 rounded-xl text-xs font-bold shadow-xl"
        >
          {favoriteNotice}
        </div>
      )}
    </div>
  );
}