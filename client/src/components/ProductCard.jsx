import { useState } from 'react';
import { Heart } from 'lucide-react';
import { INDIVIDUAL_PRICE } from '../lib/pricing';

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
  const productFavoriteKey = product.slug || product.imageUrl || product._id;
  const unitPrice = Number(product.price) > 0 ? Number(product.price) : INDIVIDUAL_PRICE;

  const handleAdd = (event) => {
    event.stopPropagation();
    onAddToCart(product);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  return (
    <article className="group flex min-w-0 flex-col border border-[#E5E7EB] bg-white p-3 transition-shadow hover:shadow-md sm:p-4">
      <div className="relative">
        <button
          type="button"
          onClick={() => onSelectProduct?.(product)}
          className="flex aspect-square w-full items-center justify-center overflow-hidden bg-[#F3F4F6] p-5 focus-visible:outline-2 focus-visible:outline-[#FF0E1A] sm:p-7"
          aria-label={`View ${product.title}`}
        >
          <img
            src={imageSource}
            alt={product.title}
            width={300}
            height={300}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain drop-shadow-md transition-transform duration-200 group-hover:scale-[1.03]"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = imageFallback;
            }}
          />
        </button>
        <button
          type="button"
          onClick={() => onToggleFavorite?.(productFavoriteKey)}
          aria-label={isFavorite ? `Remove ${product.title} from saved stickers` : `Save ${product.title}`}
          aria-pressed={isFavorite}
          className={`absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md transition-colors ${
            isFavorite ? 'text-[#B91C1C]' : 'text-[#6B7280] hover:text-[#B91C1C]'
          }`}
        >
          <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="mt-3 min-w-0">
        <h3 className="truncate font-serif text-sm font-bold text-[#111827] sm:text-base">
          {product.title}
        </h3>
        <p className="mt-1 text-base font-extrabold text-[#111827]">₹{unitPrice}</p>
      </div>

      {cartQuantity > 0 ? (
        <div className="mt-3 flex min-h-11 w-full items-center justify-between border border-[#E5E7EB] bg-[#F8F9FA]">
          <button
            type="button"
            onClick={() => onUpdateQuantity?.(product._id, -1)}
            className="min-h-11 min-w-12 text-lg text-[#111827] transition-colors hover:bg-[#F3F4F6]"
            aria-label={`Decrease ${product.title} quantity`}
          >
            −
          </button>
          <span className="text-sm font-bold text-[#111827]" aria-live="polite">
            {cartQuantity}
          </span>
          <button
            type="button"
            onClick={() => onUpdateQuantity?.(product._id, 1)}
            className="min-h-11 min-w-12 text-lg text-[#111827] transition-colors hover:bg-[#F3F4F6]"
            aria-label={`Increase ${product.title} quantity`}
          >
            +
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAdd}
          className={`mt-3 min-h-11 w-full px-3 py-2 text-xs font-bold text-white transition-colors ${
            justAdded ? 'bg-[#D90B16]' : 'bg-[#FF0E1A] hover:bg-[#D90B16]'
          }`}
        >
          {justAdded ? 'Added' : 'Add to bag'}
        </button>
      )}
    </article>
  );
}
