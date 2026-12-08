"use client";

// Main page: who is using this device. Teachers also get the teacher guide
// inside each tool (and the teacher panel when there is a server).

import Link from "next/link";
import { setRole, useRole } from "@/toolkit/role";
import styles from "./page.module.css";

export function RoleSwitch({ panel }: { panel: boolean }) {
  const role = useRole();
  return (
    <div className={styles.role}>
      <span id="role-label">کاربر این دستگاه:</span>
      <div role="radiogroup" aria-labelledby="role-label" className={styles.roleButtons}>
        {(
          [
            ["student", "دانش‌آموز"],
            ["teacher", "معلم"],
          ] as const
        ).map(([r, label]) => (
          <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)}>
            {role === r && <span aria-hidden>✓ </span>}
            {label}
          </button>
        ))}
      </div>
      {role === "teacher" && (
        <span className={styles.roleNote}>
          راهنمای معلم داخل هر ابزار نشان داده می‌شود.
          {panel && (
            <>
              {" "}
              <Link href="/panel/">پنل معلم</Link>
            </>
          )}
        </span>
      )}
    </div>
  );
}
