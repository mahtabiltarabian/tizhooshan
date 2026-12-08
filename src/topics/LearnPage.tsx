"use client";

// /learn/: the five chapters, the topics of one chapter (#c=visual) and the
// lesson of one topic (#t=12). A lesson comes first – what it is, the rule,
// a quick trick, a worked example, common mistakes – then the practice.

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ToolPicture } from "@/app/ToolPicture";
import { TOOLS, fa } from "@/tools/registry";
import { CHAPTERS, TOPICS, topicByN, topicLabel, topicsOf, type ChapterId, type Topic } from "./catalog";
import { ChapterEmblem } from "./ChapterEmblem";
import { LESSONS } from "./lessons";
import styles from "./Learn.module.css";

type View = { kind: "home" } | { kind: "chapter"; id: ChapterId } | { kind: "topic"; topic: Topic };

function readView(): string {
  return typeof window === "undefined" ? "" : window.location.hash.slice(1);
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

function parse(hash: string): View {
  const p = new URLSearchParams(hash);
  const t = topicByN(Number(p.get("t")));
  if (t) return { kind: "topic", topic: t };
  const c = CHAPTERS.find((ch) => ch.id === p.get("c"));
  if (c) return { kind: "chapter", id: c.id };
  return { kind: "home" };
}

const AREA_OF: Record<ChapterId, "visual" | "computational" | "logical" | "speed"> = {
  visual: "visual",
  computational: "computational",
  logical: "logical",
  speed: "speed",
  creative: "logical",
};

const toolOf = (t: Topic) => TOOLS.find((x) => x.id === t.tool);

export function LearnPage() {
  const hash = useSyncExternalStore(subscribe, readView, () => "");
  const view = parse(hash);

  // A new view starts at the top of the page.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [hash]);

  return (
    <main className={styles.main}>
      <nav className={styles.crumbs} aria-label="مسیر">
        <Link href="/">صفحه اصلی</Link>
        {view.kind !== "home" && (
          <>
            <span aria-hidden> ‹ </span>
            <a href="#">بخش‌ها</a>
          </>
        )}
        {view.kind === "topic" && (
          <>
            <span aria-hidden> ‹ </span>
            <a href={`#c=${view.topic.chapter}`}>{CHAPTERS.find((c) => c.id === view.topic.chapter)!.title}</a>
          </>
        )}
      </nav>
      {view.kind === "home" && <Chapters />}
      {view.kind === "chapter" && <ChapterTopics id={view.id} />}
      {view.kind === "topic" && <TopicLesson key={view.topic.n} topic={view.topic} />}
    </main>
  );
}

/** The five chapters, as big cards. Also used on the main page. */
export function Chapters({ heading = true }: { heading?: boolean }) {
  return (
    <section>
      {heading && <h1 className={styles.title}>یادگیری، بخش به بخش</h1>}
      <ul className={styles.chapters}>
        {CHAPTERS.map((c) => {
          const all = topicsOf(c.id);
          const ready = all.filter((t) => t.fit !== "none").length;
          return (
            <li key={c.id}>
              <Link href={`/learn/#c=${c.id}`} className={`${styles.chapter} ${styles[c.id]}`}>
                <span className={styles.emblem}>
                  <ChapterEmblem id={c.id} size={88} />
                </span>
                <span className={styles.chapterText}>
                  <strong>{c.title}</strong>
                  <span>{c.blurb}</span>
                  <small>
                    {c.id === "speed" ? `${fa(all.length)} آزمون` : `${fa(all.length)} مبحث`}
                    {ready < all.length && ` · ${fa(ready)} تا آماده تمرین`}
                  </small>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ChapterTopics({ id }: { id: ChapterId }) {
  const chapter = CHAPTERS.find((c) => c.id === id)!;
  const list = topicsOf(id);
  return (
    <section>
      <header className={styles.chapterHead}>
        <ChapterEmblem id={id} size={72} />
        <div>
          <h1 className={styles.title}>{chapter.title}</h1>
          <p className={styles.soft}>هر مبحث را بزن: اول درسش را می‌خوانی، بعد تمرین می‌کنی.</p>
        </div>
      </header>
      <ul className={styles.topics}>
        {list.map((t) => (
          <li key={t.n}>
            <a href={`#t=${t.n}`} className={`${styles.topic} ${t.fit === "none" ? styles.soon : ""}`}>
              <span className={styles.topicPic}>
                {t.tool ? <ToolPicture id={t.tool} area={AREA_OF[t.chapter]} size={44} /> : <ChapterEmblem id={t.chapter} size={40} />}
              </span>
              <span className={styles.topicText}>
                <small>{topicLabel(t)}</small>
                <strong>{t.title}</strong>
                {t.fit === "none" && <em>تمرینش به‌زودی</em>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Depth = "simple" | "more";
const DEPTH_KEY = "tizhooshan:lessonDepth";

function TopicLesson({ topic }: { topic: Topic }) {
  const lesson = LESSONS[topic.n];
  const tool = toolOf(topic);
  const [depth, setDepthState] = useState<Depth>(() => {
    try {
      return localStorage.getItem(DEPTH_KEY) === "more" ? "more" : "simple";
    } catch {
      return "simple";
    }
  });
  const setDepth = (d: Depth) => {
    setDepthState(d);
    try {
      localStorage.setItem(DEPTH_KEY, d);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
  };
  const [shown, setShown] = useState(0);

  const index = TOPICS.indexOf(topic);
  const prev = TOPICS[index - 1]?.chapter === topic.chapter ? TOPICS[index - 1] : undefined;
  const next = TOPICS[index + 1]?.chapter === topic.chapter ? TOPICS[index + 1] : undefined;
  const practice = tool?.href && topic.type ? `${tool.href}#try=${topic.type}&level=1` : null;
  const sheet = tool?.href && topic.type ? `${tool.href.replace(/\/?$/, "/")}worksheet/?types=${topic.type}` : null;

  return (
    <article className={styles.lesson}>
      <header className={styles.lessonHead}>
        <span className={styles.lessonPic}>
          {topic.tool ? <ToolPicture id={topic.tool} area={AREA_OF[topic.chapter]} size={64} /> : <ChapterEmblem id={topic.chapter} size={60} />}
        </span>
        <div>
          <small className={styles.soft}>{topicLabel(topic)}</small>
          <h1 className={styles.title}>{topic.title}</h1>
        </div>
      </header>

      {lesson ? (
        <>
          <div className={styles.depth} role="radiogroup" aria-label="توضیح">
            {(
              [
                ["simple", "توضیح ساده"],
                ["more", "توضیح کامل‌تر"],
              ] as const
            ).map(([d, label]) => (
              <button key={d} type="button" role="radio" aria-checked={depth === d} onClick={() => setDepth(d)}>
                {depth === d && <span aria-hidden>✓ </span>}
                {label}
              </button>
            ))}
          </div>

          <section className={styles.block}>
            <h2>این مبحث چیست؟</h2>
            {(depth === "simple" ? lesson.simple : [...lesson.simple, ...lesson.more]).map((s) => (
              <p key={s}>{s}</p>
            ))}
          </section>

          <div className={styles.pair}>
            <section className={`${styles.block} ${styles.rule}`}>
              <h2>
                قانون
              </h2>
              <p>{lesson.rule}</p>
            </section>
            <section className={`${styles.block} ${styles.trick}`}>
              <h2>
                تریک
              </h2>
              <p>{lesson.trick}</p>
            </section>
          </div>

          <section className={styles.block}>
            <h2>یک مثال، قدم به قدم</h2>
            <p className={styles.question}>{lesson.example.q}</p>
            <ol className={styles.steps}>
              {lesson.example.steps.slice(0, shown).map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            {shown < lesson.example.steps.length && (
              <div className={styles.row}>
                <button type="button" className={styles.primary} onClick={() => setShown(shown + 1)}>
                  {shown === 0 ? "اولین قدم را نشانم بده" : "قدم بعد"}
                </button>
                <button type="button" className={styles.quiet} onClick={() => setShown(lesson.example.steps.length)}>
                  همه قدم‌ها
                </button>
              </div>
            )}
          </section>

          <section className={`${styles.block} ${styles.careful}`}>
            <h2>
              مراقب باش
            </h2>
            <ul>
              {lesson.mistakes.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <p className={styles.block}>درس این مبحث به‌زودی نوشته می‌شود.</p>
      )}

      <section className={styles.go}>
        {practice ? (
          <>
            <Link href={practice} className={styles.primary}>
              شروع تمرین
            </Link>
            {sheet && (
              <Link href={sheet} className={styles.quiet}>
                برگهٔ چاپی برای تمرین بیشتر
              </Link>
            )}
            {topic.fit === "partial" && (
              <p className={styles.soft}>
                این تمرین در ابزار «{tool!.title}» است و بخشی از این مبحث را پوشش می‌دهد.
              </p>
            )}
          </>
        ) : (
          <p className={styles.soft}>تمرین این مبحث به‌زودی ساخته می‌شود.</p>
        )}
      </section>

      <nav className={styles.prevNext} aria-label="مبحث قبلی و بعدی">
        {prev ? <a href={`#t=${prev.n}`}>→ {prev.title}</a> : <span />}
        {next ? <a href={`#t=${next.n}`}>{next.title} ←</a> : <span />}
      </nav>
    </article>
  );
}
