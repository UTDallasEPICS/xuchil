import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import {
  attendanceServerError,
  getAuthenticatedWorkerId,
} from "@/lib/attendance";

export async function GET() {
  try {
    const workerId = await getAuthenticatedWorkerId();
    if (!workerId) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const shift = await prisma.workerShift.findFirst({
      where: { workerId, endedAt: null },
      orderBy: { startedAt: "desc" },
    });
    return NextResponse.json(shift);
  } catch (error) {
    return attendanceServerError("No se pudo obtener el turno actual.", error);
  }
}
