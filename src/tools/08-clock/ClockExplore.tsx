"use client";

// Explore-panel parts: type the hour and minute, ask for an angle, and the
// 12/24-hour and minute-number switches.

import { useState } from "react";
import { fa } from "@/tools/registry";
import { clockFa, halfFa, nearestAngle, parseDecimal, parseWhole, timesForAngle, withHour, withMinute, wrapDay } from "./clockInput";
import { timeFa } from "./Pictures";
import css from "./Clock.module.css";

/** Hour and minute boxes. They take Persian or Latin digits and set the clock as you type. */
export function TimeInputs({ time, h24, onTime }: { time: number; h24: boolean; onTime: (t: number) => void }) {
  const [hourDraft, setHourDraft] = useState<string | null>(null);
  const [minuteDraft, setMinuteDraft] = useState<string | null>(null);
  const w = wrapDay(time);
  const hourShown = h24 ? Math.floor(w / 60) : Math.floor(w / 60) % 12 || 12;
  const hourValue = hourDraft ?? fa(hourShown);
  const minuteValue = minuteDraft ?? fa(String(w % 60).padStart(2, "0"));
  const hour = hourDraft === null ? hourShown : parseWhole(hourDraft);
  const hourBad = hourDraft !== null && hourDraft !== "" && (hour === null || withHour(time, hour, h24) === null);
  const minute = minuteDraft === null ? 0 : parseWhole(minuteDraft);
  const minuteBad = minuteDraft !== null && minuteDraft !== "" && (minute === null || withMinute(time, minute) === null);

  return (
    <>
      <div className={css.fields} dir="rtl">
        <label className={css.field}>
          ساعت ({h24 ? "۰ تا ۲۳" : "۱ تا ۱۲"})
          <input
            inputMode="numeric"
            dir="ltr"
            value={hourValue}
            aria-invalid={hourBad}
            onFocus={() => setHourDraft(fa(hourShown))}
            onBlur={() => setHourDraft(null)}
            onChange={(e) => {
              setHourDraft(e.target.value);
              const v = parseWhole(e.target.value);
              const t = v === null ? null : withHour(time, v, h24);
              if (t !== null) onTime(t);
            }}
          />
        </label>
        <span aria-hidden style={{ fontSize: "1.6rem", fontWeight: 700, paddingBottom: 6 }}>
          :
        </span>
        <label className={css.field}>
          دقیقه (۰ تا ۵۹)
          <input
            inputMode="numeric"
            dir="ltr"
            value={minuteValue}
            aria-invalid={minuteBad}
            onFocus={() => setMinuteDraft(fa(w % 60))}
            onBlur={() => setMinuteDraft(null)}
            onChange={(e) => {
              setMinuteDraft(e.target.value);
              const v = parseWhole(e.target.value);
              const t = v === null ? null : withMinute(time, v);
              if (t !== null) onTime(t);
            }}
          />
        </label>
      </div>
      {(hourBad || minuteBad) && (
        <p role="status" style={{ margin: "0 0 6px", fontSize: "0.85rem", fontWeight: 700 }}>
          ⚠ {hourBad ? `ساعت باید عددی از ${h24 ? "۰ تا ۲۳" : "۱ تا ۱۲"} باشد.` : ""} {minuteBad ? "دقیقه باید عددی از ۰ تا ۵۹ باشد." : ""}
        </p>
      )}
      <p style={{ margin: "0 0 4px", fontSize: "0.85rem" }}>
        روی ساعت دیجیتال: <bdi dir="ltr" style={{ fontWeight: 700 }}>{clockFa(time, h24)}</bdi>
        {h24 ? "" : ` ${halfFa(time)}`}
        {h24 && w >= 780 ? ` (یعنی ${clockFa(time, false)} بعد از ظهر: ${fa(Math.floor(w / 60))} − ۱۲ = ${fa(Math.floor(w / 60) - 12)})` : ""}
      </p>
    </>
  );
}

/** The 12/24-hour and minute-number switches. */
export function ClockChecks(p: { h24: boolean; onH24: (v: boolean) => void; minutes: boolean; onMinutes: (v: boolean) => void }) {
  return (
    <div className={css.checks}>
      <label>
        <input type="checkbox" checked={p.h24} onChange={(e) => p.onH24(e.target.checked)} />
        ساعت ۲۴ ساعته (۰۰ تا ۲۳) به‌جای ۱۲ ساعته
      </label>
      <label>
        <input type="checkbox" checked={p.minutes} onChange={(e) => p.onMinutes(e.target.checked)} />
        عددهای دقیقه را روی ساعت بنویس (۵، ۱۰، … ۶۰)
      </label>
    </div>
  );
}

type Found = { kind: "bad" } | { kind: "found"; deg: number; asked: number; times: number[] } | { kind: "none"; deg: number; near: number; times: number[] };

/** Type an angle: the clock goes to a time whose hands make it, or says why none does. */
export function AngleFinder({ time, onTime }: { time: number; onTime: (t: number) => void }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  // Keep morning or afternoon when moving the clock to a 12-hour time.
  const half = wrapDay(time) >= 720 ? 720 : 0;
  const go = (t: number) => onTime(half + t);

  const find = () => {
    const v = parseDecimal(text);
    if (v === null || v > 360) return setFound({ kind: "bad" });
    // The angle between the hands is the smaller side; a bigger angle means its other side.
    const deg = v > 180 ? 360 - v : v;
    const times = timesForAngle(deg);
    if (times.length) {
      setFound({ kind: "found", deg, asked: v, times });
      go(times[0]);
    } else {
      const n = nearestAngle(deg);
      setFound({ kind: "none", deg, near: n.angle, times: n.times });
      go(n.times[0]);
    }
  };

  const list = (times: number[]) => (
    <ul className={css.times} aria-label="ساعت‌ها">
      {times.map((t) => (
        <li key={t}>
          <button aria-pressed={wrapDay(time) % 720 === t} onClick={() => go(t)}>
            {timeFa(t)}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <h2 style={{ marginTop: 12 }}>زاویه دلخواه</h2>
      <div className={css.fields}>
        <label className={css.field}>
          زاویه بین عقربه‌ها (درجه)
          <input
            inputMode="decimal"
            dir="ltr"
            value={text}
            placeholder="مثلاً ۹۰"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") find();
            }}
          />
        </label>
        <button className={css.go} onClick={find} disabled={!text.trim()}>
          پیدا کن
        </button>
      </div>
      {found?.kind === "bad" && <p role="status">⚠ یک عدد از ۰ تا ۳۶۰ بنویس؛ مثل ۹۰ یا ۷۲٫۵.</p>}
      {found?.kind === "found" && (
        <div role="status">
          <p style={{ margin: "4px 0" }}>
            {found.asked > 180 ? `زاویه کوچک‌تر را می‌خوانیم: ${fa(360)} − ${fa(found.asked)} = ${fa(found.deg)}°. ` : ""}✓ در این {fa(found.times.length)} ساعت، عقربه‌ها {fa(found.deg)}° با هم فاصله دارند. روی هر کدام بزنی، ساعت همان را نشان می‌دهد:
          </p>
          {list(found.times)}
        </div>
      )}
      {found?.kind === "none" && (
        <div role="status">
          <p style={{ margin: "4px 0" }}>
            ✗ با دقیقه‌های کامل (بدون ثانیه)، هیچ ساعتی زاویه {fa(found.deg)}° نمی‌سازد. چرا؟ هر دقیقه فاصله دو عقربه ۵٫۵° عوض می‌شود، پس فقط بعضی زاویه‌ها درست درمی‌آیند (همیشه مضرب ۰٫۵°). نزدیک‌ترین زاویه {fa(found.near)}° است:
          </p>
          {list(found.times)}
        </div>
      )}
      <div className={css.rule}>
        <p>
          <b>قانون:</b> عقربه دقیقه هر دقیقه ۶° می‌رود؛ عقربه ساعت هر ساعت ۳۰° و هر دقیقه ۰٫۵°.
        </p>
        <p>
          <b>فرمول:</b> زاویه = اختلافِ (۳۰ × ساعت) و (۵٫۵ × دقیقه)؛ همیشه کوچک‌تر را از بزرگ‌تر کم کن. اگر جواب از ۱۸۰ بیشتر شد، آن را از ۳۶۰ کم کن.
        </p>
        <p>
          <b>ترفند:</b> سر ساعت، فقط ساعت را در ۳۰ ضرب کن: ساعت ۴ می‌شود ۱۲۰°.
        </p>
      </div>
    </>
  );
}
