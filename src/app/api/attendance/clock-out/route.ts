import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import {
  attendanceServerError,
  getAuthenticatedWorkerId,
} from "@/lib/attendance";

export async function POST() {
  try {
    const workerId = await getAuthenticatedWorkerId();
    if (!workerId) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const endedAt = new Date();
    const openShift = await prisma.workerShift.findFirst({
      where: { workerId, endedAt: null },
      orderBy: { startedAt: "desc" },
      select: { id: true, startedAt: true },
    });

    if (!openShift) {
      return NextResponse.json(
        { error: "No tienes un turno abierto para registrar la salida." },
        { status: 404 },
      );
    }
    if (openShift.startedAt > endedAt) {
      return NextResponse.json(
        { error: "La hora de entrada del turno es posterior a la hora actual." },
        { status: 409 },
      );
    }

    const result = await prisma.workerShift.updateMany({
      where: { id: openShift.id, workerId, endedAt: null },
      data: { endedAt },
    });
    if (result.count !== 1) {
      return NextResponse.json(
        { error: "El turno ya se cerró o fue modificado. Recarga la página." },
        { status: 409 },
      );
    }

    const shift = await prisma.workerShift.findUnique({
      where: { id: openShift.id },
    });
    return NextResponse.json(shift);
  } catch (error) {
    return attendanceServerError("No se pudo registrar la salida.", error);
  }
}
