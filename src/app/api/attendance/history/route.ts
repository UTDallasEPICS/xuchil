import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import {
  addLocalDays,
  attendanceServerError,
  dateOnlyToUtc,
  getAuthenticatedAttendanceContext,
  parseDateOnly,
  resolveAttendanceWorkerId,
} from "@/lib/attendance";
import prisma from "@/lib/db";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export async function GET(request: NextRequest) {
  try {
    const context = await getAuthenticatedAttendanceContext();
    if (!context) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const params = request.nextUrl.searchParams;
    const dateFromValue = params.get("dateFrom");
    const dateToValue = params.get("dateTo");
    const dateFrom = parseDateOnly(dateFromValue);
    const dateTo = parseDateOnly(dateToValue);

    if ((dateFromValue && !dateFrom) || (dateToValue && !dateTo)) {
      return NextResponse.json(
        { error: "Las fechas deben tener el formato AAAA-MM-DD." },
        { status: 400 },
      );
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return NextResponse.json(
        { error: "La fecha inicial debe ser anterior o igual a la fecha final." },
        { status: 400 },
      );
    }

    const page = Number(params.get("page") ?? "1");
    const requestedPageSize = Number(params.get("pageSize") ?? DEFAULT_PAGE_SIZE);
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(requestedPageSize) ||
      requestedPageSize < 1
    ) {
      return NextResponse.json(
        { error: "La página y el tamaño de página deben ser enteros positivos." },
        { status: 400 },
      );
    }
    const pageSize = Math.min(requestedPageSize, MAX_PAGE_SIZE);
    if (!Number.isSafeInteger((page - 1) * pageSize)) {
      return NextResponse.json(
        { error: "La página solicitada está fuera del rango permitido." },
        { status: 400 },
      );
    }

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

    const where: Prisma.WorkerShiftWhereInput = {};
    if (scopedWorkerId) where.workerId = scopedWorkerId;
    if (dateFrom || dateTo) {
      const rangeStart = dateFrom ? dateOnlyToUtc(dateFrom) : undefined;
      const rangeEnd = dateTo
        ? addLocalDays(dateOnlyToUtc(dateTo), 1)
        : undefined;
      where.startedAt = {};
      if (rangeEnd) where.startedAt.lt = rangeEnd;
      if (rangeStart) {
        where.OR = [{ endedAt: null }, { endedAt: { gt: rangeStart } }];
      }
    }

    const [total, shifts] = await prisma.$transaction([
      prisma.workerShift.count({ where }),
      prisma.workerShift.findMany({
        where,
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          worker: { select: { id: true, fullName: true } },
          corrections: {
            orderBy: { correctedAt: "desc" },
            include: {
              editor: { select: { id: true, email: true } },
            },
          },
        },
      }),
    ]);

    return NextResponse.json({
      data: shifts,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    return attendanceServerError("No se pudo obtener el historial de asistencia.", error);
  }
}
