"use client";

// Speed of «نشانم بده» (and every other played animation), chosen from the
// board toolbar and shared by all tools. Kept on the device.

import { useSyncExternalStore } from "react";

export const SPEEDS = [0.5, 1, 1.5, 2] as const;
export type Speed = (typeof SPEEDS)[number];

const KEY = "tizhooshan:playSpeed";
const EVENT = "tizhooshan:playSpeed";
let current: Speed | null = null;

export function playSpeed(): Speed {
  if (current === null) {
    let v = 1;
    try {
      v = Number(localStorage.getItem(KEY));
    } catch {
      // Storage blocked: normal speed.
    }
    current = (SPEEDS as readonly number[]).includes(v) ? (v as Speed) : 1;
  }
  return current;
}

export function setPlaySpeed(s: Speed) {
  current = s;
  try {
    localStorage.setItem(KEY, String(s));
  } catch {
    // The choice lasts until the page closes.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** A play length in milliseconds at the chosen speed. */
export const playMs = (ms: number) => ms / (typeof window === "undefined" ? 1 : playSpeed());

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function usePlaySpeed(): Speed {
  return useSyncExternalStore(subscribe, playSpeed, () => 1);
}
