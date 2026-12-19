export function localizeErrorMessage(rawErr, lang) {
  if (!rawErr) return "";
  const msg = String(rawErr).trim();
  if (!msg) return "";
  const lower = msg.toLowerCase();
  const isAr = lang === "ar";

  if (lower.includes("valid target ipv4") || lower.includes("valid ipv4 address or hostname")) {
    return isAr
      ? "يرجى إدخال عنوان IPv4 صحيح أو اسم نطاق صالح للفحص."
      : "Please enter a valid IPv4 address or hostname.";
  }
  if (lower.includes("valid domain name or ip")) {
    return isAr
      ? "يرجى إدخال اسم نطاق صالح أو عنوان IP صحيح."
      : "Please enter a valid domain name or IP address.";
  }
  if (lower.includes("valid host or ipv4")) {
    return isAr
      ? "يرجى إدخال اسم مضيف صالح أو عنوان IPv4 صحيح."
      : "Please enter a valid host or IPv4 address.";
  }
  // Before the host name errors: the cause can be that the name of the DNS server was not found.
  if (lower.includes("dns server did not answer")) {
    return isAr
      ? "لم يرد خادم DNS. جرّب خادمًا آخر أو تحقق من الاتصال."
      : "The DNS server did not answer. Try another resolver or check your connection.";
  }
  if (lower.includes("failed to resolve host") || lower.includes("no such host")) {
    return isAr
      ? "تعذّر تحويل اسم النطاق إلى عنوان رقمي — يرجى التحقق من صحة كتابة النطاق أو من اتصال الإنترنت."
      : "Could not resolve the specified hostname — please check the domain spelling and your internet connection.";
  }
  if (lower.includes("no ipv4 address found")) {
    return isAr
      ? "لم يتم العثور على عنوان IPv4 مرتبط بهذا النطاق."
      : "No IPv4 address was found for the specified hostname.";
  }
  if (lower.includes("is ipv6")) {
    return isAr
      ? "العنوان المدخل من نوع IPv6 — يتطلب محرك مسار عنوان IPv4 أو نطاقاً يدعم IPv4."
      : "The entered address is IPv6 — Masar requires an IPv4 address or dual-stack hostname.";
  }
  if (lower.includes("failed to write report")) {
    return isAr
      ? "تعذّر حفظ ملف التقرير في المجلد المحدد — يرجى التحقق من صلاحيات الكتابة."
      : "Could not save the report file to the selected location — please check folder write permissions.";
  }
  if (lower.includes("cancelled at the windows permission prompt")) {
    return isAr
      ? "لم يُثبَّت التحديث لأن طلب الصلاحية من ويندوز رُفض. أعد المحاولة واختر «نعم»."
      : "The update was not installed because the Windows permission request was declined. Try again and choose Yes.";
  }
  if (
    lower.includes("elevated privileges") ||
    lower.includes("administrator privileges") ||
    lower.includes("access is denied") ||
    lower.includes("permission denied")
  ) {
    return isAr
      ? "يحتاج هذا الفحص إلى صلاحية المسؤول. استخدم ICMP أو TCP، أو أغلق مسار ثم انقر عليه بالزر الأيمن واختر «تشغيل كمسؤول»."
      : "This trace needs administrator rights. Use ICMP or TCP, or close Masar, right-click it and choose 'Run as administrator'.";
  }
  if (lower.includes("no trace telemetry available")) {
    return isAr
      ? "لا توجد بيانات فحص مسار حالياً — اضغط على «ابدأ الفحص» أولاً لاستخراج القراءات."
      : "No trace telemetry is available yet — click 'Start trace' first to collect path metrics.";
  }
  if (lower.includes("limiting requests")) {
    return isAr
      ? "خادم القياس يحدّ من عدد الطلبات الآن. أعد القياس بعد دقائق."
      : "The speed test server is limiting requests. Try again in a few minutes.";
  }
  if (lower.includes("unable to reach speed benchmark servers")) {
    return isAr
      ? "تعذّر الوصول إلى خوادم قياس السرعة — تأكد من اتصال الإنترنت أو إعدادات البروكسي والجدار الناري."
      : "Unable to reach speed benchmark servers — check your internet connection, proxy, or firewall.";
  }
  if (lower.includes("blocked unsafe redirect") || lower.includes("captive portal")) {
    return isAr
      ? "تم حظر إعادة توجيه غير آمنة أو بوابة تسجيل دخول شبكة (Captive Portal) أثناء الاتصال بخادم قياس السرعة."
      : "Blocked unsafe redirect or captive portal while connecting to the benchmark server.";
  }
  if (lower.includes("unable to download benchmark stream")) {
    return isAr
      ? "تعذّر تحميل حزم الفحص من خادم التوزيع (قد يكون محجوباً عبر الجدار الناري أو البروكسي)."
      : "Unable to download benchmark stream from CDN (blocked by proxy, captive portal, or firewall).";
  }

  if (lower.includes("dns server could not resolve")) {
    return isAr
      ? "ردّ خادم DNS بأنه عجز عن حل النطاق. قد تكون خوادم النطاق متوقفة أو توقيع DNSSEC غير صالح."
      : "The DNS server replied that it could not resolve this domain. Its name servers may be down, or its DNSSEC signature may be invalid.";
  }
  if (lower.includes("port scan limit exceeded")) {
    return isAr ? "الحد الأقصى 256 منفذًا في كل فحص." : "You can scan up to 256 ports at a time.";
  }
  if (lower.includes("invalid port") || lower.includes("no valid ports")) {
    return isAr
      ? "قائمة المنافذ غير صحيحة. اكتب أرقامًا من 1 إلى 65535، مثل \u206622,80,8000-8010\u2069."
      : "The port list is not valid. Use numbers from 1 to 65535, such as 22,80,8000-8010.";
  }
  if (lower.includes("inspect tls") || lower.includes("tls handshake to")) {
    if (lower.includes("refused")) {
      return isAr ? "رفض المضيف الاتصال على هذا المنفذ." : "The host refused the connection on this port.";
    }
    if (lower.includes("timeout") || lower.includes("did not properly respond")) {
      return isAr ? "لم يرد المضيف على هذا المنفذ." : "The host did not answer on this port.";
    }
    return isAr
      ? "لا يقدّم هذا المنفذ شهادة TLS يمكن قراءتها."
      : "This port does not offer a TLS certificate that can be read.";
  }

  return msg;
}
