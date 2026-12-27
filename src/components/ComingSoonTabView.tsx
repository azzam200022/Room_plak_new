import { Bell, BellRing, Gamepad2, Headphones, ShoppingBag, Users } from 'lucide-react';

export type ComingSoonTab = 'friends' | 'games' | 'store';

interface ComingSoonTabViewProps {
  tab: ComingSoonTab;
  isNotified: boolean;
  onToggleNotify: (tab: ComingSoonTab) => void;
  onGoToRooms: () => void;
}

const TAB_DETAILS: Record<
  ComingSoonTab,
  {
    title: string;
    subtitle: string;
    description: string;
    Icon: typeof Users;
    accentClass: string;
    bgGlow: string;
    features: { title: string; detail: string }[];
  }
> = {
  friends: {
    title: 'الأصدقاء',
    subtitle: 'يتوفر قريباً في التحديث القادم',
    description:
      'نجهز لك تجربة تواصل متكاملة مع أصدقائك لمتابعة غرفهم المباشرة ودعوتهم بلمسة واحدة.',
    Icon: Users,
    accentClass: 'text-amber-400',
    bgGlow: 'rgba(245, 158, 11, 0.14)',
    features: [
      {
        title: 'رادار الغرف النشطة',
        detail: 'اعرف الغرف التي يتواجد فيها أصدقاؤك الآن وانضم إليهم فوراً.',
      },
      {
        title: 'دعوات المايك الفورية',
        detail: 'أرسل دعوة مباشرة لصديقك للصعود معك إلى نفس المنصة.',
      },
      {
        title: 'محادثات خاصة سريعة',
        detail: 'تبادل الرسائل والتنبيهات المباشرة خارج الغرف الصوتية.',
      },
    ],
  },
  games: {
    title: 'الألعاب',
    subtitle: 'يتوفر قريباً في التحديث القادم',
    description:
      'ألعاب جماعية وتحديات صوتية ممتعة داخل الغرف لزيادة التفاعل والحماس بين المتحدثين والمستمعين.',
    Icon: Gamepad2,
    accentClass: 'text-sky-400',
    bgGlow: 'rgba(56, 189, 248, 0.14)',
    features: [
      {
        title: 'لودو ودومينو صوتية',
        detail: 'العب مع أصدقائك على نفس الطاولة أثناء الدردشة الصوتية المباشرة.',
      },
      {
        title: 'مسابقات الأسئلة السريعة',
        detail: 'جولات تحدي مباشرة بين المستمعين مع لوحة نتائج فورية.',
      },
      {
        title: 'جوائز ومكافآت يومية',
        detail: 'اربح ذهباً إضافياً وهدايا حصرية عند تصدّر التحديات.',
      },
    ],
  },
  store: {
    title: 'المتجر',
    subtitle: 'يتوفر قريباً في التحديث القادم',
    description:
      'متجر متكامل لإطارات الصور الشخصية، تأثيرات الدخول الملكية، وتخصيص مظهر مقعدك على المنصة.',
    Icon: ShoppingBag,
    accentClass: 'text-emerald-400',
    bgGlow: 'rgba(52, 211, 153, 0.14)',
    features: [
      {
        title: 'إطارات VIP للملف الشخصي',
        detail: 'إطارات ذهبية ومتحركة تميز حضورك في قائمة المتحدثين.',
      },
      {
        title: 'تأثيرات دخول سينمائية',
        detail: 'تأثير بصري وصوتي خاص عند انضمامك إلى أي غرفة صوتية.',
      },
      {
        title: 'ثيمات ومقاعد مخصصة',
        detail: 'خصص خلفية مقعدك وتوهج المايك بما يناسب ذوقك.',
      },
    ],
  },
};

export function ComingSoonTabView({
  tab,
  isNotified,
  onToggleNotify,
  onGoToRooms,
}: ComingSoonTabViewProps) {
  const info = TAB_DETAILS[tab];
  const IconComponent = info.Icon;

  return (
    <div className="space-y-4" data-testid={`coming-soon-${tab}`}>
      <section className="studio-panel relative overflow-hidden rounded-3xl p-5 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 0%, ${info.bgGlow} 0%, transparent 62%)`,
          }}
        />

        <div className="relative flex flex-col items-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-200/15 bg-[#161230] shadow-inner">
            <IconComponent className={`h-8 w-8 ${info.accentClass}`} aria-hidden="true" />
          </div>

          <p className={`mt-4 text-xs font-semibold ${info.accentClass}`}>{info.subtitle}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-white">{info.title}</h1>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-300">{info.description}</p>

          <div className="mt-5 flex w-full flex-col gap-2.5">
            <button
              type="button"
              onClick={onGoToRooms}
              className="luxe-gold-btn inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold"
            >
              <Headphones className="h-4 w-4" aria-hidden="true" />
              <span>العودة إلى الغرف المباشرة</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleNotify(tab)}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
                isNotified
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-200/12 bg-[#161230] text-slate-200 hover:bg-white/10'
              }`}
            >
              {isNotified ? (
                <>
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                  <span>تم تفعيل التنبيه عند الإطلاق</span>
                </>
              ) : (
                <>
                  <Bell className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span>نبّهني عند توفر القسم</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      <section className="studio-panel rounded-3xl p-5">
        <h2 className="font-display text-sm font-bold text-white">ما الذي نعمل على تجهيزه؟</h2>
        <div className="mt-3 divide-y divide-white/[0.06]">
          {info.features.map((feat, idx) => (
            <div key={feat.title} className="py-3 first:pt-1 last:pb-1">
              <div className="flex items-start gap-3">
                <span className="font-mono-num mt-0.5 text-xs font-semibold text-amber-400">
                  0{idx + 1}.
                </span>
                <div>
                  <h3 className="text-xs font-bold text-white">{feat.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{feat.detail}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
