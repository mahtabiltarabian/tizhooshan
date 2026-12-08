"use client";

// Who uses this device: a student (the default) or a teacher. Teacher-only
// things, such as the teacher guide inside each tool, show only for teachers.
// Kept on the device (localStorage); nothing is sent anywhere.

import { useSyncExternalStore } from "react";

export type Role = "student" | "teacher";

const KEY = "tizhooshan:role";
const EVENT = "tizhooshan:role";

function read(): Role {
  try {
    return localStorage.getItem(KEY) === "teacher" ? "teacher" : "student";
  } catch {
    return "student";
  }
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function setRole(role: Role) {
  try {
    localStorage.setItem(KEY, role);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useRole(): Role {
  return useSyncExternalStore(subscribe, read, () => "student");
}
