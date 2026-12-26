import { Droplets, ShieldCheck, Check, Layers } from 'lucide-react';

export default function QualitySpecs() {
  const specs = [
    {
      id: '01',
      icon: <Droplets className="text-[#B91C1C]" size={20} />,
      tag: 'WATER-LOCK LAYER',
      title: '100% Waterproof',
      desc: 'Wash your water bottle with soap and cold water. The archival ink stays sharp and the vinyl stays sealed.',
    },
    {
      id: '02',
      icon: <ShieldCheck className="text-[#B91C1C]" size={20} />,
      tag: 'LAMINATED SHIELD',
      title: 'Ready for backpacks',
      desc: 'Chargers, keys, and daily travel are no problem. A protective overcoat prevents scratches and fading.',
    },
    {
      id: '03',
      icon: <Check className="text-[#B91C1C]" size={20} />,
      tag: 'REMOVABLE ADHESIVE',
      title: 'Zero sticky residue',
      desc: 'When you want to swap designs, peel it away in one piece without leaving gummy glue or torn paper behind.',
    },
    {
      id: '04',
      icon: <Layers className="text-[#B91C1C]" size={20} />,
      tag: 'FLEXIBLE PVC VINYL',
      title: 'Thick vinyl, not paper',
      desc: 'Durable vinyl flexes smoothly around curved bottles and helmets without tearing or wrinkling.',
    },
  ];

  return (
    <section id="why-peelro" className="border-b border-[#E5E7EB] bg-[#F3F4F6] py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 border-b border-[#E5E7EB] pb-5 md:flex-row md:items-end">
          <div>
            <span className="mb-1 block font-mono text-xs font-bold uppercase tracking-widest text-[#B91C1C]">
              Why they last
            </span>
            <h2 className="font-serif text-2xl font-black uppercase tracking-tight text-[#111827] sm:text-3xl">
              Built for everyday abuse.
            </h2>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-[#6B7280]">
            We print on thick waterproof vinyl and seal every sheet with a protective clear layer so
            your stickers handle bottles, backpacks, and daily commutes.
          </p>
        </div>

        <div className="grid grid-cols-1 border-t border-l border-[#E5E7EB] sm:grid-cols-2 lg:grid-cols-4">
          {specs.map((item) => (
            <div
              key={item.id}
              className="group flex flex-col justify-between border-r border-b border-[#E5E7EB] bg-[#F8F9FA] p-5 transition-colors hover:bg-[#F3F4F6]"
            >
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center border border-[#E5E7EB] bg-[#FFFFFF] transition-colors group-hover:border-[#FF0E1A]/60">
                    {item.icon}
                  </div>
                  <span className="font-mono text-xs font-bold text-[#6B7280] group-hover:text-[#B91C1C]">
                    {item.id}
                  </span>
                </div>

                <span className="text-xs font-medium text-[#6B7280]">
                  {item.tag}
                </span>
                <h3 className="mt-1 mb-1.5 font-serif text-base font-bold text-[#111827]">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#6B7280]">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}