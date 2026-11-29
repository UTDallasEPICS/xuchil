import prisma from "@/lib/db";
import { localMidnightUtc } from "@/lib/attendance";

export type AttendanceGateStatus =
  | "ok"
  | "exempt"
  | "needs-clock-in"
  | "needs-clock-out";

export const ATTENDANCE_GATE_MESSAGES: Record<
  "needs-clock-in" | "needs-clock-out",
  string
> = {
  "needs-clock-in":
    "Debes registrar tu entrada antes de continuar.",
  "needs-clock-out":
    "Tienes un turno abierto de un día anterior. Registra tu salida antes de continuar; un administrador ajustará la hora real.",
};

export function attendanceGateStatusForShift(
  openShift: { startedAt: Date } | null,
  now = new Date(),
): AttendanceGateStatus {
  if (!openShift) return "needs-clock-in";
  return openShift.startedAt < localMidnightUtc(now) ? "needs-clock-out" : "ok";
}

export async function getAttendanceGateStatus(context: {
  workerId: number | null;
  isAdmin: boolean;
}): Promise<AttendanceGateStatus> {
  if (context.isAdmin || context.workerId === null) return "exempt";

  const openShift = await prisma.workerShift.findFirst({
    where: { workerId: context.workerId, endedAt: null },
    orderBy: { startedAt: "desc" },
    select: { startedAt: true },
  });
  return attendanceGateStatusForShift(openShift);
}
