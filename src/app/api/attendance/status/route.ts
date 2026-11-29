import { NextResponse } from "next/server";
import {
  attendanceServerError,
  getAuthenticatedAttendanceContext,
} from "@/lib/attendance";
import {
  ATTENDANCE_GATE_MESSAGES,
  getAttendanceGateStatus,
} from "@/lib/attendance-gate";

export async function GET() {
  try {
    const context = await getAuthenticatedAttendanceContext();
    if (!context) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const status = await getAttendanceGateStatus(context);
    const message =
      status === "needs-clock-in" || status === "needs-clock-out"
        ? ATTENDANCE_GATE_MESSAGES[status]
        : null;
    return NextResponse.json({ status, message });
  } catch (error) {
    return attendanceServerError(
      "No se pudo verificar el estado de asistencia.",
      error,
    );
  }
}
