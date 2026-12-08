// Tool 21 in practice sessions, without the generators.

import type { PracticeInfo } from "@/practice/adapter";

export const SPEED_TYPE_LABEL = {
  find: "همه را پیدا کن",
  count: "بشمار",
  differ: "کدام فرق دارد؟",
  mental: "حساب ذهنی",
  pairs: "جفت‌های یکسان",
  match: "جفت‌کردن دو ستون",
  letters: "جدول حرف‌ها",
  strings: "مقایسه دو عدد بلند",
  code: "جدول رمز",
} as const;

export const SPEED_PRACTICE: PracticeInfo = {
  tool: "speed",
  id: 21,
  href: "/tools/speed/",
  types: (Object.keys(SPEED_TYPE_LABEL) as (keyof typeof SPEED_TYPE_LABEL)[]).map((key) => ({ key, label: SPEED_TYPE_LABEL[key] })),
  levels: [1, 2, 3],
  tags: {
    right: "درست",
    mirror: "شکل آینه‌ای (برعکس) را با شکل اصلی یکی می‌گیرد",
    rotated: "شکل چرخیده را با شکل اصلی یکی می‌گیرد",
    missed: "بعضی شکل‌ها را جا می‌اندازد (ردیف به ردیف نمی‌گردد)",
    careless: "از عجله روی شکل‌های کاملاً دیگر هم می‌زند",
    lookalike: "نویسه یا شکلِ شبیه را با اصلی یکی می‌گیرد (مثل «ب» و «پ»، ۲ و ۳، پرچم چرخیده)",
    swapped: "جابه‌جا شدن دو نویسه یا شکلِ کنار هم را نمی‌بیند",
    offByOne: "در شمردن یکی کم یا زیاد می‌شمارد",
    carry: "در جمع ذهنی ده‌بر را فراموش می‌کند",
    borrow: "در تفریق ذهنی رقم کوچک‌تر را از بزرگ‌تر کم می‌کند (قرض نمی‌گیرد)",
    times: "یک پله از جدول ضرب اشتباه می‌کند",
    partial: "در ضرب عدد دورقمی فقط دهگان را ضرب می‌کند و یکان را اضافه می‌کند",
    order: "در عبارت مخلوط، جمع را پیش از ضرب حساب می‌کند (از چپ به راست)",
    other: "جواب دیگری داد",
  },
};
