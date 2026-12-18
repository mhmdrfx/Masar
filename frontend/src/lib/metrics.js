// What each reading means, for the reports window: [name, meaning, good, warning, problem].
const en = [
  ["Loss", "Probes that got no reply. It matters when it continues to the destination; loss at one middle router alone is not a fault.", "0–2%", "2–5%", "over 5%"],
  ["Average", "Time for a probe to go and come back, averaged over the whole trace.", "under 45 ms", "45–150 ms", "over 150 ms"],
  ["Range", "Lowest and highest latency so far. A wide gap usually means a busy line.", "under 15 ms apart", "15–80 ms", "over 80 ms"],
  ["Jitter", "How much latency changes from one reply to the next. High jitter breaks up calls and games even when the average is low.", "under 8 ms", "8–20 ms", "over 20 ms"],
  ["Quality", "One score that compares your router, your provider and the destination. It appears after 20 samples.", "85–100%", "60–84%", "under 60%"],
  ["Calls (MOS)", "Expected voice quality on a scale that ends near 4.5, worked out from latency, jitter and loss.", "4 or more", "3.6–4", "under 3.6"],
];

const ar = [
  ["الفقد", "الفحوص التي لم يصل ردها. يهم عندما يستمر حتى الوجهة، أما الفقد عند راوتر واحد في الوسط فليس عطلًا.", "0–2%", "2–5%", "أكثر من 5%"],
  ["المتوسط", "زمن ذهاب الفحص وعودته، محسوبًا على كامل مدة الفحص.", "أقل من 45 ms", "45–150 ms", "أكثر من 150 ms"],
  ["المدى", "أدنى استجابة وأعلاها حتى الآن. الفارق الكبير يعني غالبًا أن الخط مزدحم.", "فارق أقل من 15 ms", "15–80 ms", "أكثر من 80 ms"],
  ["التذبذب", "مقدار تغيّر الاستجابة بين رد والذي يليه. ارتفاعه يقطّع المكالمات والألعاب حتى لو كان المتوسط منخفضًا.", "أقل من 8 ms", "8–20 ms", "أكثر من 20 ms"],
  ["الجودة", "درجة واحدة تقارن الراوتر والمزود والوجهة. تظهر بعد 20 عينة.", "85–100%", "60–84%", "أقل من 60%"],
  ["المكالمات (MOS)", "جودة الصوت المتوقعة على مقياس أعلاه نحو 4.5، محسوبة من الاستجابة والتذبذب والفقد.", "4 فأكثر", "3.6–4", "أقل من 3.6"],
];

// Keeps "5%" and "45 ms" in reading order inside Arabic text.
export const isolate = (text) => text.replace(/[\d.–]+(%| ms| Mbps)/g, "\u2066$&\u2069");

export const metricGuide = (lang) => (lang === "ar" ? ar.map((row) => row.map(isolate)) : en);
