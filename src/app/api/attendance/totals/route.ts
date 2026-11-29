import { NextRequest, NextResponse } from "next/server";
import {
  addLocalDays,
  attendanceServerError,
  ATTENDANCE_TIME_ZONE,
  ATTENDANCE_WEEK_START,
  currentAttendanceDate,
  dateOnlyToUtc,
  getAuthenticatedAttendanceContext,
  parseDateOnly,
  resolveAttendanceWorkerId,
  weekStartUtc,
} from "@/lib/attendance";
import {
  calculateDailyTotals,
  calculateWeeklyTotals,
} from "@/lib/attendance-calculations";
import prisma from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const context = await getAuthenticatedAttendanceContext();
    if (!context) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const params = request.nextUrl.searchParams;
    const requestedDateValue = params.get("date");
    const requestedDate = parseDateOnly(requestedDateValue);
    if (requestedDateValue && !requestedDate) {
      return NextResponse.json(
        { error: "La fecha debe tener el formato AAAA-MM-DD." },
        { status: 400 },
      );
    }
    const attendanceDate = requestedDate ?? currentAttendanceDate();
    const dailyStart = dateOnlyToUtc(attendanceDate);
    const weeklyStart = weekStartUtc(dailyStart);
    const rangeEnd = addLocalDays(weeklyStart, 7);

    const workerIdValue = params.get("workerId");
    let requestedWorkerId: number | null = null;
    if (workerIdValue) {
      requestedWorkerId = Number(workerIdValue);
      if (
        !Number.isSafeInteger(requestedWorkerId) ||
        requestedWorkerId < 1 ||
        requestedWorkerId > 2_147_483_647
      ) {
        return NextResponse.json(
          { error: "El trabajador seleccionado no es válido." },
          { status: 400 },
        );
      }
    }

    const scopedWorkerId = resolveAttendanceWorkerId(context, requestedWorkerId);
    if (!context.isAdmin && !scopedWorkerId) {
      return NextResponse.json(
        { error: "Tu cuenta no tiene un trabajador asociado." },
        { status: 403 },
      );
    }

    const shifts = await prisma.workerShift.findMany({
      where: {
        ...(scopedWorkerId ? { workerId: scopedWorkerId } : {}),
        startedAt: { lt: rangeEnd },
        OR: [{ endedAt: null }, { endedAt: { gt: weeklyStart } }],
      },
      select: { workerId: true, startedAt: true, endedAt: true },
    });

    const daily = calculateDailyTotals(shifts, dailyStart);
    const weekly = calculateWeeklyTotals(shifts, weeklyStart);
    return NextResponse.json({
      workerId: scopedWorkerId,
      date: requestedDateValue ?? undefined,
      timezone: ATTENDANCE_TIME_ZONE,
      weekStartsOn: ATTENDANCE_WEEK_START === 1 ? "monday" : "sunday",
      scope: scopedWorkerId === null ? "all-workers" : "worker",
      daily,
      weekly,
    });
  } catch (error) {
    return attendanceServerError("No se pudieron calcular las horas trabajadas.", error);
  }
}
