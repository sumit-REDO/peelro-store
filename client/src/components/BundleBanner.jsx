export default function BundleBanner() {
  const scrollToCatalog = () => {
    const el = document.getElementById('catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section id="bundles" className="my-8 px-4 max-w-7xl mx-auto">
      <div className="flex flex-col items-center justify-between gap-6 border border-[#E5E7EB] bg-[#F8F9FA] p-6 text-[#111827] shadow-lg sm:p-8 md:flex-row">
        <div className="space-y-2 text-center md:text-left">
          <div className="inline-flex items-center gap-2 border border-[#E5E7EB] bg-[#F3F4F6] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#B91C1C]">
            Better together
          </div>
          <h3 className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#111827]">
            Pick your favourites. 12 for ₹199.
          </h3>
          <p className="text-sm text-[#6B7280] max-w-xl">
            Add any 12 stickers to your bag and pay <span className="text-[#111827] font-semibold">₹199</span> instead of ₹216.
            That is a little over ₹16 each, with free India-wide delivery once your order crosses ₹299.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <button
            type="button"
            onClick={scrollToCatalog}
            className="min-h-20 rounded-xl border border-[#E5E7EB] bg-white px-5 py-3 text-center transition-colors hover:border-[#D90B16] hover:bg-[#F3F4F6]"
          >
            <div className="text-xs text-[#6B7280] uppercase font-medium">12 stickers</div>
            <div className="text-lg font-bold text-[#111827]">₹199</div>
            <div className="text-[11px] text-[#B91C1C]">Save ₹17</div>
          </button>
          <button
            type="button"
            onClick={scrollToCatalog}
            className="min-h-20 rounded-xl border border-[#E5E7EB] bg-white px-5 py-3 text-center transition-colors hover:border-[#D90B16] hover:bg-[#F3F4F6]"
          >
            <div className="text-xs text-[#6B7280] uppercase font-medium">24 stickers (2 packs)</div>
            <div className="text-lg font-bold text-[#111827]">₹398</div>
            <div className="text-[11px] text-[#B91C1C]">Save ₹34 + Free delivery</div>
          </button>
        </div>
      </div>
    </section>
  );
}