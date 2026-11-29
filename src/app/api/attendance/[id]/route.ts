import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { shiftCorrectionSchema } from "@/lib/schemas";
import { z } from "zod";
import {
  attendanceServerError,
  canManageAttendance,
  getAuthenticatedAttendanceContext,
} from "@/lib/attendance";
import { intervalsOverlap } from "@/lib/attendance-calculations";
import prisma from "@/lib/db";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, routeContext: RouteContext) {
  try {
    const authContext = await getAuthenticatedAttendanceContext();
    if (!authContext || !canManageAttendance(authContext)) {
      return NextResponse.json({ error: "No tienes permiso para corregir turnos." }, { status: 403 });
    }

    const shiftId = Number((await routeContext.params).id);
    if (
      !Number.isSafeInteger(shiftId) ||
      shiftId < 1 ||
      shiftId > 2_147_483_647
    ) {
      return NextResponse.json(
        { error: "El identificador del turno no es válido." },
        { status: 400 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "El cuerpo de la solicitud no es JSON válido." }, { status: 400 });
    }

    const parsed = shiftCorrectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Los datos de la corrección no son válidos.",
          details: z.flattenError(parsed.error),
        },
        { status: 400 },
      );
    }

    const requestedStartedAt = parsed.data.startedAt
      ? new Date(parsed.data.startedAt)
      : undefined;
    const requestedEndedAt =
      parsed.data.endedAt === undefined
        ? undefined
        : parsed.data.endedAt === null
          ? null
          : new Date(parsed.data.endedAt);
    if (requestedEndedAt && requestedEndedAt > new Date()) {
      return NextResponse.json(
        { error: "La hora de salida no puede ser posterior a la hora actual." },
        { status: 400 },
      );
    }

    const outcome = await prisma.$transaction(async (tx) => {
      const shift = await tx.workerShift.findUnique({ where: { id: shiftId } });
      if (!shift) return { kind: "not-found" as const };

      const startedAt = requestedStartedAt ?? shift.startedAt;
      const endedAt =
        requestedEndedAt === undefined ? shift.endedAt : requestedEndedAt;
      if (endedAt && endedAt <= startedAt) {
        return { kind: "invalid-range" as const };
      }

      const otherShifts = await tx.workerShift.findMany({
        where: { workerId: shift.workerId, id: { not: shift.id } },
        select: { startedAt: true, endedAt: true },
      });
      if (
        otherShifts.some((other) =>
          intervalsOverlap(startedAt, endedAt, other.startedAt, other.endedAt),
        )
      ) {
        return { kind: "overlap" as const };
      }

      const updatedShift = await tx.workerShift.update({
        where: { id: shift.id },
        data: { startedAt, endedAt },
      });
      await tx.shiftCorrection.create({
        data: {
          workerShiftId: shift.id,
          editorAuthUserId: authContext.authUserId,
          reason: parsed.data.reason,
          originalStartedAt: shift.startedAt,
          originalEndedAt: shift.endedAt,
          updatedStartedAt: startedAt,
          updatedEndedAt: endedAt,
        },
      });
      return { kind: "updated" as const, shift: updatedShift };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (outcome.kind === "not-found") {
      return NextResponse.json(
        { error: "No se encontró el turno." },
        { status: 404 },
      );
    }
    if (outcome.kind === "invalid-range") {
      return NextResponse.json(
        { error: "La hora de salida debe ser posterior a la hora de entrada." },
        { status: 400 },
      );
    }
    if (outcome.kind === "overlap") {
      return NextResponse.json(
        { error: "El turno corregido se traslapa con otro turno de este trabajador." },
        { status: 409 },
      );
    }
    return NextResponse.json(outcome.shift);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "La corrección dejaría al trabajador con más de un turno abierto." },
        { status: 409 },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      return NextResponse.json(
        { error: "La asistencia cambió mientras se guardaba. Recarga la página e inténtalo de nuevo." },
        { status: 409 },
      );
    }
    return attendanceServerError("No se pudo guardar la corrección.", error);
  }
}
