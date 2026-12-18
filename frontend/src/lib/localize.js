export function localizeHealth(health, hops, lang) {
  if (!health) {
    return { status: "", detail: "" };
  }
  if (lang !== "ar") {
    return { status: health.status, detail: health.detail };
  }

  const st = health.status || "";
  const culprit = hops.find((h) => h.hop === health.culpritHop);
  const finalHop = hops.length > 0 ? hops[hops.length - 1] : null;

  if (st.includes("Ready to Diagnose")) {
    return {
      status: "جاهز لتشخيص مسار الشبكة",
      detail:
        "اختر هدفاً سريعاً (8.8.8.8 أو 1.1.1.1) أو أدخل أي عنوان IP أو اسم نطاق ثم اضغط على «ابدأ الفحص».",
    };
  }
  if (st.includes("Initializing") || st.includes("Measuring")) {
    return {
      status: "جارٍ اكتشاف وتحليل مسار الشبكة...",
      detail:
        "يتم إرسال نبضات فحص متتالية عبر القفزات لقياس جودة الراوتر المحلي وبوابة مزود الخدمة والوجهة النهائية.",
    };
  }
  if (st.includes("Local Network")) {
    return {
      status: "تم رصد خلل في الشبكة المحلية أو الراوتر (القفزة 1)",
      detail: culprit
        ? `القفزة الأولى (${culprit.ip || "الراوتر المحلي"}) تسجل فقد حزم بنسبة ${culprit.lossPercent.toFixed(1)}% ومتوسط زمن استجابة قدره ${culprit.avgMs.toFixed(1)} مللي ثانية؛ تحقق من إشارة الواي فاي أو كابل الشبكة أو الراوتر.`
        : "تم رصد فقد حزم أو ارتفاع في زمن الاستجابة عند الراوتر المحلي؛ تحقق من إشارة الواي فاي أو كابل الشبكة.",
    };
  }
  if (st.includes("ISP / Backbone")) {
    return {
      status: "تم رصد مشكلة من جهة مزود خدمة الإنترنت",
      detail: culprit
        ? `الراوتر المحلي (القفزة 1) سليم تماماً، لكن القفزة رقم ${culprit.hop} (${culprit.ip || "بوابة المزود"}) تسجل فقد حزم بنسبة ${culprit.lossPercent.toFixed(1)}% ومتوسط استجابة ${culprit.avgMs.toFixed(1)} مللي ثانية؛ يمكنك تصدير التقرير الرسمي وإرساله للدعم الفني.`
        : "الراوتر المحلي سليم، لكن تم رصد فقد حزم أو تأخر عند بوابة مزود الخدمة.",
    };
  }
  if (st.includes("Downstream Transit")) {
    return {
      status: "تذبذب في مسار الربط الدولي أو الخادم الهدف",
      detail: culprit
        ? `الشبكة المحلية وبوابة مزود الخدمة مستقرتان، لكن القفزة رقم ${culprit.hop} (${culprit.ip || "عقدة عبور"}) تسجل فقد حزم بنسبة ${culprit.lossPercent.toFixed(1)}% ومتوسط استجابة ${culprit.avgMs.toFixed(1)} مللي ثانية.`
        : "الشبكة المحلية وبوابة مزود الخدمة مستقرتان، لكن يوجد تذبذب في مسار العبور الدولي.",
    };
  }
  if (st.includes("High Latency or Jitter")) {
    return {
      status: "الاتصال يعمل، لكن الاستجابة مرتفعة أو متذبذبة",
      detail: finalHop
        ? `متوسط زمن الاستجابة إلى الوجهة (${finalHop.ip}) هو ${finalHop.avgMs.toFixed(1)} مللي ثانية مع تذبذب قدره ${finalHop.jitterMs.toFixed(1)} مللي ثانية ونسبة فقد ${finalHop.lossPercent.toFixed(1)}%.`
        : "الحزم تصل، لكن زمن الاستجابة مرتفع أو غير مستقر.",
    };
  }
  if (st.includes("Connection is Healthy")) {
    return {
      status: "الاتصال سليم — أداء المسار مثالي ومستقر",
      detail:
        finalHop && finalHop.received > 0
          ? `متوسط زمن الاستجابة إلى الوجهة (${finalHop.ip}) هو ${finalHop.avgMs.toFixed(1)} مللي ثانية مع تذبذب منخفض قدره ${finalHop.jitterMs.toFixed(1)} مللي ثانية ونسبة فقد ${finalHop.lossPercent.toFixed(1)}% فقط.`
          : "لا يوجد فقد مؤثر في الحزم عبر الراوتر المحلي أو بوابة مزود الخدمة.",
    };
  }

  return { status: health.status, detail: health.detail };
}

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
  if (
    lower.includes("elevated privileges") ||
    lower.includes("access is denied") ||
    lower.includes("permission denied")
  ) {
    return isAr
      ? "يتطلب الفحص المباشر لحزم الشبكة تشغيل برنامج مسار بصلاحية المسؤول (التشغيل كمسؤول) في نظام ويندوز."
      : "Raw ICMPv4 socket access requires Administrator privileges on Windows. Please right-click Masar and choose 'Run as administrator'.";
  }
  if (lower.includes("no trace telemetry available")) {
    return isAr
      ? "لا توجد بيانات فحص مسار حالياً — اضغط على «ابدأ الفحص» أولاً لاستخراج القراءات."
      : "No trace telemetry is available yet — click 'Start trace' first to collect path metrics.";
  }
  if (lower.includes("failed to write report")) {
    return isAr
      ? "تعذّر حفظ ملف التقرير في المجلد المحدد — يرجى التحقق من صلاحيات الكتابة."
      : "Could not save the report file to the selected location — please check folder write permissions.";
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

  return msg;
}
