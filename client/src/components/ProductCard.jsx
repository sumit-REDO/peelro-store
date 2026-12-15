import { useState } from 'react';
import { Heart } from 'lucide-react';
import { INDIVIDUAL_PRICE } from '../lib/pricing';

const NEW_STICKER_IMAGES = new Set([
  '/stickers/bubble-cat-black.png',
  '/stickers/cat-reading-newspaper.png',
  '/stickers/breaking-code.png',
  '/stickers/sql-injection.png',
]);

export default function ProductCard({
  product,
  onAddToCart,
  onSelectProduct,
  cartQuantity = 0,
  onUpdateQuantity,
  isFavorite = false,
  onToggleFavorite,
}) {
  const [justAdded, setJustAdded] = useState(false);
  const imageFallback = '/stickers/calendar-wtf.png';
  const imageSource = product.imageUrl || imageFallback;
  const isNewSticker =
    product._id?.startsWith('new-') || NEW_STICKER_IMAGES.has(product.imageUrl);
  const productFavoriteKey = product.slug || product.imageUrl || product._id;
  const unitPrice = Number(product.price) > 0 ? Number(product.price) : INDIVIDUAL_PRICE;

  const handleAdd = (event) => {
    event.stopPropagation();
    onAddToCart(product);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  return (
    <article className="group flex min-w-0 flex-col justify-between border border-[#1F4A52]/80 bg-[#1A1F22] p-3 shadow-[inset_0_1px_0_rgba(255,250,205,0.04)] transition-colors hover:border-[#FFFACD]/50 sm:p-4">
      <div className="mb-2 flex min-h-8 items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[#8B8F8E]">
            {product.category || 'Vinyl'} vinyl
          </span>
          <span className="shrink-0 border border-[#1F4A52] bg-[#0D2F36] px-1.5 py-0.5 font-semibold capitalize text-[#FFFACD]">
            {product.finish || 'matte'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onToggleFavorite?.(productFavoriteKey)}
          aria-label={isFavorite ? `Remove ${product.title} from saved stickers` : `Save ${product.title}`}
          aria-pressed={isFavorite}
          className={`flex h-9 w-9 shrink-0 items-center justify-center border border-[#1F4A52] transition-colors ${
            isFavorite ? 'text-[#FFFACD]' : 'text-[#8B8F8E] hover:border-[#FFFACD]/50 hover:text-[#FFFACD]'
          }`}
        >
          <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <button
        type="button"
        onClick={() => onSelectProduct?.(product)}
        className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-[#FFFACD]"
        aria-label={`View ${product.title}`}
      >
        <div className="relative mb-3 flex aspect-square w-full items-center justify-center overflow-hidden border border-[#1F4A52] bg-[#0A1518] p-3 transition-colors group-hover:bg-[#0D2F36]">
          {isNewSticker && (
            <span className="absolute left-2 top-2 z-10 border border-[#FFFACD]/50 bg-[#0D2F36] px-2 py-1 text-[10px] font-bold text-[#FFFACD]">
              NEW
            </span>
          )}
          <img
            src={imageSource}
            alt={product.title}
            width={300}
            height={300}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = imageFallback;
            }}
          />
        </div>

        <div>
          <h3 className="truncate font-serif text-xs font-bold text-white sm:text-sm">
            {product.title}
          </h3>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-base font-extrabold text-white">₹{unitPrice}</span>
            <span className="text-xs text-[#8B8F8E]">each</span>
          </div>
          <p className="mt-1 text-xs text-[#8B8F8E]">12 for ₹199</p>
        </div>
      </button>

      {cartQuantity > 0 ? (
        <div className="mt-3 flex min-h-11 items-center justify-between border border-[#1F4A52] bg-[#0A1518]">
          <button
            type="button"
            onClick={() => onUpdateQuantity?.(product._id, -1)}
            className="min-h-11 min-w-11 text-lg text-[#FFFACD] transition-colors hover:bg-[#1A1F22]"
            aria-label={`Decrease ${product.title} quantity`}
          >
            −
          </button>
          <span className="text-xs font-bold text-white" aria-live="polite">
            {cartQuantity}
          </span>
          <button
            type="button"
            onClick={() => onUpdateQuantity?.(product._id, 1)}
            className="min-h-11 min-w-11 text-lg text-[#FFFACD] transition-colors hover:bg-[#1A1F22]"
            aria-label={`Increase ${product.title} quantity`}
          >
            +
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAdd}
          className={`mt-3 min-h-11 w-full border px-3 py-2 text-xs font-bold transition-colors ${
            justAdded
              ? 'border-[#A38C5A] bg-[#A38C5A] text-white'
              : 'border-[#FF0E1A] bg-[#FF0E1A] text-white hover:border-[#B50B16] hover:bg-[#B50B16]'
          }`}
        >
          {justAdded ? 'Added' : 'Add to bag'}
        </button>
      )}
    </article>
  );
}