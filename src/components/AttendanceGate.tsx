"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Modal from "./Modal";

export const ATTENDANCE_CHANGED_EVENT = "attendance-changed";

const RECHECK_INTERVAL_MS = 5 * 60 * 1000;

type GateResponse = {
  status: "ok" | "exempt" | "needs-clock-in" | "needs-clock-out";
  message: string | null;
};

const AttendanceGate = () => {
  const pathname = usePathname();
  const router = useRouter();
  const [reminder, setReminder] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/attendance/status", {
        credentials: "include",
      });
      if (!response.ok) return setReminder(null);
      const body = (await response.json()) as GateResponse;
      setReminder(body.message);
    } catch {
      setReminder(null);
    }
  }, []);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus, pathname]);

  useEffect(() => {
    const recheck = () => void checkStatus();
    const interval = window.setInterval(recheck, RECHECK_INTERVAL_MS);
    window.addEventListener("focus", recheck);
    window.addEventListener(ATTENDANCE_CHANGED_EVENT, recheck);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", recheck);
      window.removeEventListener(ATTENDANCE_CHANGED_EVENT, recheck);
    };
  }, [checkStatus]);

  if (!reminder) return null;

  if (pathname === "/attendance") {
    return (
      <div
        role="alert"
        style={{
          margin: "12px 16px 0",
          padding: "12px 16px",
          borderRadius: "10px",
          backgroundColor: "#fff4e5",
          border: "1px solid #f0b55c",
          color: "#7a4b00",
          lineHeight: "1.4",
        }}
      >
        {reminder}
      </div>
    );
  }

  return (
    <Modal
      open
      title="Recordatorio de asistencia"
      message={reminder}
      confirmText="Ir a asistencia"
      cancelText="Cerrar sesión"
      onConfirm={() => router.push("/attendance")}
      onCancel={async () => {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
        setReminder(null);
        router.push("/login");
      }}
    />
  );
};

export default AttendanceGate;
