export const guideSections = (lang) =>
  lang === "ar"
    ? [
        {
          badge: "القسم الأول",
          title: "الفحص البصري للمسار وخريطة الموقع الجغرافي",
          summary:
            "الأداة الرئيسية في البرنامج؛ تجمع بين فحص الاستجابة وتتبع المسار في وقت واحد كل ثانية لاكتشاف مكان التقطيع أو ارتفاع زمن الاستجابة بدقة.",
          points: [
            "مؤشر جودة الاتصال (من 0% إلى 100%): يقيّم كفاءة خطك تلقائياً ويخبرك باللغة الواضحة هل الاتصال سليم أم يوجد خلل من الشبكة المنزلية والراوتر (القفزة 1) أو من مزود الخدمة (القفزتين 2 و3) أو من الخادم البعيد.",
            "خريطة المسار المعماري (4 مراحل): تعرض مسار الحزم بصرياً عبر أربع محطات: جهازك الحالي، ثم الراوتر المحلي، ثم بوابة المزود والربط الدولي، وصولاً إلى الوجهة النهائية.",
            "جدول القفزات اللحظي: يعرض لكل راوتر في الطريق رقم القفزة، والعنوان الرقمي واسم المضيف، والموقع الجغرافي ومزود الخدمة، ونسبة الفقد، وعدد الحزم المرسلة والمستلمة، وزمن الاستجابة الحالي والمتوسط، والتذبذب الزمني، ومنحنى الاستقرار لآخر 60 ثانية.",
            "الراوترات الصامتة: إذا كان أحد راوترات العبور يحجب رسائل الفحص أمنياً بينما يستجيب الخادم النهائي دون فقد، يضع البرنامج علامة (—) ولا يحتسبه كعطل وهمي.",
          ],
        },
        {
          badge: "القسم الثاني",
          title: "فاحص سجلات النطاقات والفحص العكسي",
          summary:
            "أداة لفحص خوادم أسماء النطاقات وتحليل جميع السجلات المرتبطة بأي موقع أو عنوان رقمي في أجزاء من الثانية.",
          points: [
            "فحص متوازٍ للسجلات: يستعلم في اللحظة نفسها عن سجلات A (عنوان IPv4)، وAAAA (عنوان IPv6)، وCNAME (الاسم البديل)، وMX (خوادم البريد)، وNS (خوادم النطاق)، وTXT (سجلات التحقق والحماية).",
            "الفحص العكسي: عند إدخال عنوان رقمي مثل (8.8.8.8) يقوم البرنامج بجلب الاسم العكسي المسجل لهذا العنوان في سجلات PTR.",
            "زمن الاستعلام: يقيس سرعة استجابة خادم النطاقات الحالي على شبكتك بالمللي ثانية.",
          ],
        },
        {
          badge: "القسم الثالث",
          title: "فاحص المنافذ المتوازي",
          summary:
            "يفحص المنافذ الأساسية لأي خادم أو جهاز على الشبكة لمعرفة الخدمات النشطة أو المحجوبة وسرعة استجابتها.",
          points: [
            "المنافذ المفحوصة: يفحص بشكل متوازٍ منافذ الخدمات القياسية مثل SSH (22)، وDNS (53)، وHTTP (80)، وHTTPS (443)، وSMB (445)، وMySQL (3306)، وRDP (3389)، وPostgreSQL (5432)، وRedis (6379).",
            "حالة المنفذ وزمن الاتصال: يوضح لكل منفذ ما إذا كان مفتوحاً باللون الأخضر أو مغلقاً، ويحسب زمن مصافحة الاتصال بالمللي ثانية.",
          ],
        },
        {
          badge: "القسم الرابع",
          title: "قياس السرعة الاحترافي بمعايير Speedtest",
          summary:
            "محرك قياس سرعة واستجابة بمعايير Ookla القياسية: معايرة أولية لسرعة الخط، قنوات TCP مستقلة، ومتوسط مشذّب من 20 شريحة زمنية.",
          points: [
            "نمط متعدد القنوات أو قناة واحدة (Multi / Single): تكيّف تلقائي بين 4 إلى 12 قناة تحميل (و3 إلى 8 للرفع) عبر HTTP/1.1 المستقلة، مع إمكانية اختيار جلسة TCP مفردة.",
            "منهجية 20 شريحة واستبعاد الإحماء: استبعاد مرحلة بدء اتصال TCP ثم شطب أبطأ 30% وأسرع 10% من الشرائح لاستخراج سرعة ثابتة ودقيقة، مع قياس الاستجابة في الخمول وتحت ضغط التحميل والرفع.",
          ],
        },
        {
          badge: "القسم الخامس",
          title: "تصدير التقارير الاحترافية وشرح البيانات",
          summary:
            "أدوات توثيق حالة الشبكة لمشاركتها مع الدعم الفني لشركة الاتصالات أو فريق تقنية المعلومات.",
          points: [
            "نسخ التقرير النصي: ينسخ تقريراً تشخيصياً شاملاً ومنسقاً بضغطة واحدة للصقه في تذاكر الدعم الفني أو المحادثات.",
            "التقرير الرسمي القابل للطباعة (PDF / HTML): ينشئ وثيقة رسمية تحمل شعار مسار وملخص التشخيص وجدول القفزات وشرح المؤشرات جاهزة للحفظ بصيغة PDF.",
            "تصدير JSON وCSV: لحفظ البيانات المهيكلة أو فتحها مباشرة في برنامج Microsoft Excel بدعم كامل للغة العربية.",
          ],
        },
      ]
    : [
        {
          badge: "Section 1",
          title: "Visual MTR & Geo-IP Route Topology",
          summary:
            "Combines real-time Ping and Traceroute every second over raw ICMPv4 sockets to pinpoint packet loss and latency bottlenecks.",
          points: [
            "Connection Health Score (0% – 100%): Automatically evaluates Hop 1 (Local Router/Wi-Fi), Hops 2-3 (ISP Gateway), and the target server to deliver a plain-language verdict.",
            "4-Stage Route Architecture: Visualizes packet flow from This Device → Local Gateway (Hop 1) → ISP & Transit Backbone → Target Destination.",
            "Real-Time Telemetry Table: Displays Hop #, IP/Hostname, Geo-IP Location & ASN, Loss %, Sent/Recv counts, Last/Avg RTT (ms), Jitter (ms), and a live 60-second sparkline.",
            "Smart ICMP Silent Filtering: Intermediate routers that drop ICMP Time Exceeded packets while downstream hops reply cleanly are marked as silent (—) rather than false 100% packet loss.",
          ],
        },
        {
          badge: "Section 2",
          title: "DNS Record & Reverse PTR Inspector",
          summary:
            "Concurrently resolves domain records and reverse IP lookups while measuring DNS resolver latency.",
          points: [
            "Concurrent Record Resolution: Queries A, AAAA, CNAME, MX, NS, and TXT records simultaneously.",
            "Reverse PTR Lookup: Resolves PTR hostnames when given an IPv4/IPv6 address.",
            "Query Time Telemetry: Measures exact DNS response time in milliseconds (ms).",
          ],
        },
        {
          badge: "Section 3",
          title: "Concurrent TCP Port Scanner",
          summary:
            "Tests standard infrastructure and service ports in parallel to verify reachability and firewall rules.",
          points: [
            "Standard Ports Scanned: Probes ports 22 (SSH), 53 (DNS), 80 (HTTP), 443 (HTTPS), 445 (SMB), 3306 (MySQL), 3389 (RDP), 5432 (PostgreSQL), 6379 (Redis), and 8080 (HTTP-Alt).",
            "Handshake Latency: Reports OPEN/CLOSED status and exact TCP three-way handshake RTT in milliseconds.",
          ],
        },
        {
          badge: "Section 4",
          title: "Speedtest-Calibrated Bandwidth & Edge Benchmark",
          summary:
            "Follows Ookla Speedtest standards: adaptive HTTP/1.1 TCP calibration, idle vs. loaded latency tracking, and 20-slice trimmed mean scoring.",
          points: [
            "Multi & Single Connection Modes: Scales dynamically across independent HTTP/1.1 TCP streams (up to 12 download / 8 upload) or tests single-stream performance with warmup buffer exclusion and slowest-30% / fastest-10% slice trimming.",
            "Loaded Ping & Global Edge Matrix: Separately tracks Idle Ping, Download Latency, Upload Latency (Bufferbloat), and continuous Anycast latencies across Cloudflare, Google, Quad9, and OpenDNS.",
          ],
        },
        {
          badge: "Section 5",
          title: "Diagnostic Reports & Export (Copy / PDF / JSON / CSV)",
          summary:
            "One-click reporting tools designed for ISP support tickets and network engineering documentation.",
          points: [
            "Copy Summary: Copies a formatted ASCII report directly to your clipboard.",
            "PDF / HTML Report: Generates a printable branded diagnostic report with health verdict and hop table.",
            "JSON & CSV Exports: Exports structured telemetry for Excel or monitoring pipelines.",
          ],
        },
      ];
