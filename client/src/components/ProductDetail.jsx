import { useState } from 'react';
import { Heart, Minus, Plus } from 'lucide-react';
import ProductCard from './ProductCard';
import { INDIVIDUAL_PRICE } from '../lib/pricing';

const qualityDescription =
  'Printed on waterproof vinyl with Epson EcoTank inks, hand-cut with precision craft scissors, and made for laptops, bottles, phones, and other smooth surfaces. Peels off clean with zero sticky residue.';

export default function ProductDetail({
  product,
  allProducts,
  onBack,
  onAddToCart,
  onSelectProduct,
  cart,
  onUpdateQuantity,
  favorites = [],
  onToggleFavorite,
}) {
  const [quantity, setQuantity] = useState(1);
  const [addedNotice, setAddedNotice] = useState(false);
  const [openAccordion, setOpenAccordion] = useState('features');
  const imageFallback = '/stickers/calendar-wtf.png';
  const imageSource = product.imageUrl || imageFallback;
  const productFavoriteKey = product.slug || product.imageUrl || product._id;
  const isFavorite = favorites.includes(productFavoriteKey);
  const unitPrice = Number(product.price) > 0 ? Number(product.price) : INDIVIDUAL_PRICE;

  const recommended = allProducts
    .filter((item) => item._id !== product._id)
    .sort((a, b) => {
      const aMatches = a.category === product.category;
      const bMatches = b.category === product.category;

      if (aMatches && !bMatches) return -1;
      if (!aMatches && bMatches) return 1;
      return 0;
    })
    .slice(0, 4);

  const handleAdd = () => {
    onAddToCart(product, quantity);
    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 2000);
  };

  const toggleAccordion = (section) => {
    setOpenAccordion((current) => (current === section ? null : section));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-5 sm:px-6 sm:py-10 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[#6B7280] transition-colors hover:text-[#111827]"
      >
        <span aria-hidden="true">←</span>
        <span>Back to all stickers</span>
      </button>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-14">
        <div className="flex flex-col items-center">
          <div className="flex aspect-square w-full max-w-md items-center justify-center overflow-hidden bg-[#F3F4F6] p-8 sm:p-12">
            <img
              src={imageSource}
              alt={product.title}
              width={400}
              height={400}
              decoding="async"
              className="h-full w-full object-contain drop-shadow-md"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = imageFallback;
              }}
            />
          </div>

          <div className="mt-4 grid w-full max-w-md grid-cols-3 gap-2 text-center">
            {['100% Waterproof', 'Scratch-Proof', 'Zero Sticky Residue'].map((spec) => (
              <div
                key={spec}
                className="border border-[#E5E7EB] bg-white px-2 py-2.5 text-[11px] font-semibold text-[#111827] sm:text-xs"
              >
                {spec}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex items-start justify-between gap-4">
            <h1 className="font-serif text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
              {product.title}
            </h1>
            <button
              type="button"
              onClick={() => onToggleFavorite?.(productFavoriteKey)}
              aria-label={isFavorite ? 'Remove from saved stickers' : 'Save sticker'}
              aria-pressed={isFavorite}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-[#E5E7EB] px-3 text-xs font-semibold transition-colors ${
                isFavorite
                  ? 'text-[#B91C1C]'
                  : 'text-[#6B7280] hover:border-[#FF0E1A] hover:text-[#B91C1C]'
              }`}
            >
              <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
              <span>{isFavorite ? 'Saved' : 'Save'}</span>
            </button>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-[#111827]">₹{unitPrice}</span>
            <span className="text-sm text-[#6B7280]">each</span>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
            <p className="text-sm font-bold text-[#111827]">12 stickers for ₹199</p>
            <p className="mt-1 text-xs leading-5 text-[#6B7280]">
              Add any 12 designs and the pack price is applied automatically.
            </p>
          </div>

          <BuyControls
            quantity={quantity}
            setQuantity={setQuantity}
            handleAdd={handleAdd}
            addedNotice={addedNotice}
            price={unitPrice}
          />

          <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
            <Accordion
              title="FEATURES & DESCRIPTION"
              isOpen={openAccordion === 'features'}
              onToggle={() => toggleAccordion('features')}
              id="product-features"
            >
              <p className="text-sm leading-6 text-[#6B7280]">
                {product.description || qualityDescription}
              </p>
              <p className="mt-4 text-sm leading-6 text-[#111827]">
                <strong>PEELRO Premium Vinyl Stickers:</strong> {qualityDescription}
              </p>
              <dl className="mt-4 space-y-2 border-t border-[#E5E7EB] pt-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B7280]">Dimensions</dt>
                  <dd className="text-right font-medium text-[#111827]">
                    3 × 3 inches area; exact size depends on sticker shape
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B7280]">Finish</dt>
                  <dd className="text-right font-medium capitalize text-[#111827]">
                    {product.finish || 'matte'}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-xs leading-5 text-[#6B7280]">
                Colours may look slightly different depending on your screen brightness and display settings.
              </p>
            </Accordion>

            <Accordion
              title="SHIPPING & RETURNS"
              isOpen={openAccordion === 'shipping'}
              onToggle={() => toggleAccordion('shipping')}
              id="product-shipping"
            >
              <ul className="space-y-2 text-sm leading-6 text-[#6B7280]">
                <li>Packed flat in rigid board mailers from Barrackpore, Kolkata.</li>
                <li>Dispatched within 24–48 hours.</li>
                <li>Flat ₹40 delivery across India; free delivery on orders of ₹299 or more.</li>
                <li>Free replacement for damaged or misprinted stickers.</li>
              </ul>
            </Accordion>
          </div>
        </div>
      </div>

      <section className="mt-12 sm:mt-20">
        <h2 className="mb-6 font-serif text-xl font-bold text-[#111827] sm:text-2xl">
          Stickers You May Also Like
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-4">
          {recommended.map((item) => (
            <ProductCard
              key={item._id}
              product={item}
              onAddToCart={onAddToCart}
              onSelectProduct={onSelectProduct}
              cartQuantity={
                cart.find((cartItem) => cartItem._id === item._id)?.quantity || 0
              }
              onUpdateQuantity={onUpdateQuantity}
              isFavorite={favorites.includes(item.slug || item.imageUrl || item._id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function Accordion({ title, isOpen, onToggle, id, children }) {
  return (
    <section>
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-controls={`${id}-content`}
          className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left text-xs font-bold tracking-wide text-[#111827]"
        >
          <span>{title}</span>
          {isOpen ? <Minus size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
        </button>
      </h2>
      {isOpen && (
        <div id={`${id}-content`} className="pb-4">
          {children}
        </div>
      )}
    </section>
  );
}

function BuyControls({ quantity, setQuantity, handleAdd, addedNotice, price }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-12 items-center overflow-hidden rounded-lg border border-[#E5E7EB] bg-white">
        <button
          type="button"
          onClick={() => setQuantity((current) => Math.max(1, current - 1))}
          className="min-h-12 min-w-11 text-lg text-[#111827] transition-colors hover:bg-[#F3F4F6]"
          aria-label="Decrease quantity"
        >
          −
        </button>
        <span className="min-w-8 text-center text-sm font-bold text-[#111827]" aria-live="polite">
          {quantity}
        </span>
        <button
          type="button"
          onClick={() => setQuantity((current) => current + 1)}
          className="min-h-12 min-w-11 text-lg text-[#111827] transition-colors hover:bg-[#F3F4F6]"
          aria-label="Increase quantity"
        >
          +
        </button>
      </div>
      <button
        type="button"
        onClick={handleAdd}
        className="min-h-12 flex-1 rounded-lg bg-[#FF0E1A] px-3 text-sm font-bold text-white transition-colors hover:bg-[#D90B16]"
      >
        {addedNotice ? 'Added to bag' : `Add to bag · ₹${price * quantity}`}
      </button>
    </div>
  );
}
