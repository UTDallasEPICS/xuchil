import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import {
  attendanceServerError,
  getAuthenticatedWorkerId,
} from "@/lib/attendance";

function isUniqueConstraintError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function POST() {
  try {
    const workerId = await getAuthenticatedWorkerId();
    if (!workerId) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const startedAt = new Date();
    const shift = await prisma.$transaction(async (transaction) => {
      const conflictingShift = await transaction.workerShift.findFirst({
        where: {
          workerId,
          OR: [{ endedAt: null }, { endedAt: { gt: startedAt } }],
        },
        select: { id: true },
      });

      if (conflictingShift) return null;
      return transaction.workerShift.create({ data: { workerId, startedAt } });
    });

    if (!shift) {
      return NextResponse.json(
        { error: "Ya tienes un turno abierto o que se traslapa con este horario." },
        { status: 409 },
      );
    }

    return NextResponse.json(shift, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        { error: "Ya tienes un turno abierto o que se traslapa con este horario." },
        { status: 409 },
      );
    }
    return attendanceServerError("No se pudo registrar la entrada.", error);
  }
}
