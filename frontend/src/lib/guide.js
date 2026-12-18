const en = [
  {
    title: "Trace route",
    summary: "Probes every router between you and the target once a second, to show where delay or loss begins.",
    points: [
      "The verdict appears after 20 samples. A single lost packet is ignored.",
      "Hop 1 is usually your own router, and the next hops belong to your provider.",
      "Select a hop to see its details and its recent samples.",
      "A middle router that does not reply is not a fault while the destination replies.",
    ],
  },
  {
    title: "Speed test",
    summary: "Measures download, upload and latency, with the line idle and under load.",
    points: [
      "Multiple connections show the full capacity of the line. One connection shows the speed of a single download.",
      "The warm-up and the slowest and fastest slices are left out of the result.",
      "If latency rises a lot under load, calls and games will suffer while something is downloading.",
    ],
  },
  {
    title: "DNS records",
    summary: "Looks up all the records of a domain at once and times each reply.",
    points: [
      "Type an IP address to get its registered name (PTR).",
      "Choose a resolver other than System to use encrypted queries (DoH).",
    ],
  },
  {
    title: "Ports and certificate",
    summary: "Shows which ports answer on a host, how quickly, and whether its TLS certificate is valid.",
    points: [
      "Open accepts connections, closed refuses them, and filtered means no reply, usually because of a firewall.",
      "Scan only hosts you own or have permission to test.",
    ],
  },
  {
    title: "Reports",
    summary: "Save the trace from the Export menu as PDF, CSV or JSON, or copy a text summary for a support ticket.",
    points: ["For the PDF, open the saved file and print it.", "Before contacting your provider, let the trace run for at least a minute."],
  },
];

const ar = [
  {
    title: "فحص المسار",
    summary: "يفحص كل راوتر بينك وبين الهدف مرة كل ثانية، ليبيّن أين يبدأ التأخر أو الفقد.",
    points: [
      "يظهر الحكم بعد 20 عينة، ولا تُحتسب حزمة مفقودة واحدة.",
      "القفزة 1 هي راوترك غالبًا، والقفزات التالية لمزود الخدمة.",
      "اختر قفزة لترى تفاصيلها وآخر عيناتها.",
      "الراوتر الذي لا يرد في وسط المسار ليس عطلًا ما دامت الوجهة ترد.",
    ],
  },
  {
    title: "قياس السرعة",
    summary: "يقيس التحميل والرفع والاستجابة، والخط خالٍ ثم تحت الضغط.",
    points: [
      "متعدد القنوات يبيّن السعة الكاملة للخط، وقناة واحدة تبيّن سرعة تنزيل ملف واحد.",
      "لا تدخل في النتيجة فترة الإحماء ولا أبطأ الشرائح وأسرعها.",
      "إذا ارتفعت الاستجابة كثيرًا تحت الضغط فستتأثر المكالمات والألعاب أثناء التنزيل.",
    ],
  },
  {
    title: "سجلات DNS",
    summary: "يبحث عن كل سجلات النطاق دفعة واحدة ويقيس زمن كل رد.",
    points: [
      "اكتب عنوان IP لتحصل على اسمه المسجل (PTR).",
      "اختر خادمًا غير خادم النظام لاستخدام الاستعلام المشفّر (DoH).",
    ],
  },
  {
    title: "المنافذ والشهادة",
    summary: "يبيّن المنافذ التي ترد على المضيف وسرعة ردها، وهل شهادة TLS صالحة.",
    points: [
      "المفتوح يقبل الاتصال، والمغلق يرفضه، والمحجوب لا يرد، وغالبًا بسبب جدار حماية.",
      "افحص فقط الأجهزة التي تملكها أو لديك إذن بفحصها.",
    ],
  },
  {
    title: "التقارير",
    summary: "احفظ الفحص من قائمة «تصدير» بصيغة PDF أو CSV أو JSON، أو انسخ ملخصًا نصيًا لتذكرة الدعم.",
    points: ["لتقرير PDF افتح الملف المحفوظ ثم اطبعه.", "قبل التواصل مع المزود اترك الفحص يعمل دقيقة على الأقل."],
  },
];

export const guideSections = (lang) => (lang === "ar" ? ar : en);
