"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  LogIn,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { ATTENDANCE_CHANGED_EVENT } from "@/components/AttendanceGate";
import Button from "@/components/Button";
import Card from "@/components/Card";
import HeaderXuchil from "@/components/HeaderXuchil";
import Modal from "@/components/Modal";
import TextField from "@/components/TextField";
import styles from "./Attendance.module.css";

const ATTENDANCE_TIME_ZONE = "America/Mexico_City";

interface ShiftCorrection {
  id: number;
  reason: string;
  correctedAt: string;
  originalStartedAt: string;
  originalEndedAt: string | null;
  updatedStartedAt: string;
  updatedEndedAt: string | null;
  editor: { id: number; email: string };
}

interface WorkerShift {
  id: number;
  startedAt: string;
  endedAt: string | null;
  worker?: { id: number; fullName: string };
  corrections?: ShiftCorrection[];
}

interface Totals {
  completedMinutes: number;
  openShiftCount: number;
}

interface AttendanceTotals {
  daily: Totals;
  weekly: Totals;
  timezone: string;
  scope: "worker" | "all-workers";
  workerId: number | null;
}

interface HistoryResponse {
  data: WorkerShift[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

interface WorkerOption {
  id: number;
  fullName: string;
}

interface Profile {
  isAdmin: boolean;
  worker: { id: number; fullName: string } | null;
}

class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function dateParts(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
}

function formatDate(value: string, timeZone: string) {
  return new Date(value).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  });
}

function formatTime(value: string, timeZone: string) {
  return new Date(value).toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}

function formatDateInput(date: Date, timeZone: string) {
  const parts = dateParts(date.toISOString(), timeZone);
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function formatDateTimeLocal(value: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function timeZoneOffsetMs(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  return (
    Date.UTC(
      value("year"),
      value("month") - 1,
      value("day"),
      value("hour"),
      value("minute"),
      value("second"),
    ) - date.getTime()
  );
}

function dateTimeLocalToIso(value: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const [, yearValue, monthValue, dayValue, hourValue, minuteValue] = match;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const hour = Number(hourValue);
  const minute = Number(minuteValue);
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const firstGuess = new Date(
    localAsUtc - timeZoneOffsetMs(new Date(localAsUtc), timeZone),
  );
  const result = new Date(
    localAsUtc - timeZoneOffsetMs(firstGuess, timeZone),
  );
  if (
    Number.isNaN(result.getTime()) ||
    formatDateTimeLocal(result.toISOString(), timeZone) !== value
  ) {
    return null;
  }
  return result.toISOString();
}

function formatDuration(shift: WorkerShift) {
  if (!shift.endedAt) return "Turno en curso";
  const minutes = Math.max(
    0,
    Math.round(
      (new Date(shift.endedAt).getTime() -
        new Date(shift.startedAt).getTime()) /
        60_000,
    ),
  );
  return formatMinutes(minutes);
}

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (!hours) return `${remainingMinutes} min`;
  return `${hours} h ${remainingMinutes} min`;
}

function messageForError(status: number, fallback: string) {
  if (status === 401) return "Tu sesión ha terminado. Inicia sesión nuevamente.";
  if (status === 403) return "No tienes un trabajador activo asociado a tu cuenta.";
  if (status === 404) return "No hay un turno activo para registrar la salida.";
  if (status === 409) return "Ya existe un turno activo o hay un conflicto de horario.";
  return fallback;
}

const AttendancePage = () => {
  const router = useRouter();
  const [currentShift, setCurrentShift] = useState<WorkerShift | null>(null);
  const [workerName, setWorkerName] = useState("");
  const [hasWorker, setHasWorker] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [workerOptions, setWorkerOptions] = useState<WorkerOption[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const selectedWorkerIdRef = useRef("");
  const [history, setHistory] = useState<WorkerShift[]>([]);
  const [totals, setTotals] = useState<AttendanceTotals | null>(null);
  const [nextPage, setNextPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [correctionShift, setCorrectionShift] = useState<WorkerShift | null>(null);
  const [correctionStartedAt, setCorrectionStartedAt] = useState("");
  const [correctionEndedAt, setCorrectionEndedAt] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const timeZone = totals?.timezone ?? ATTENDANCE_TIME_ZONE;

  const requestJson = useCallback(async <T,>(
    url: string,
    options?: RequestInit,
  ): Promise<T> => {
    const response = await fetch(url, {
      credentials: "include",
      ...options,
    });
    if (!response.ok) {
      let apiMessage = "";
      try {
        const body = (await response.json()) as { error?: string };
        apiMessage = body.error ?? "";
      } catch {
        // The status-specific message below handles non-JSON responses.
      }
      throw new ApiError(
        response.status,
        apiMessage ||
          messageForError(response.status, "No se pudo cargar la información."),
      );
    }
    return response.json() as Promise<T>;
  }, []);

  const loadHistoryPage = useCallback(
    async (page: number, workerId = selectedWorkerIdRef.current) => {
      const workerQuery = workerId
        ? `&workerId=${encodeURIComponent(workerId)}`
        : "";
      const response = await requestJson<HistoryResponse>(
        `/api/attendance/history?page=${page}&pageSize=20${workerQuery}`,
      );
      setHistory(response.data);
      setNextPage(page + 1);
      setHasMore(response.pagination.page < response.pagination.totalPages);
    },
    [requestJson],
  );

  const loadAttendance = useCallback(
    async (preserveMessages = false) => {
      setLoading(true);
      if (!preserveMessages) setError(null);
      try {
        const profile = await requestJson<Profile>("/api/users/me");
        const profileIsAdmin = Boolean(profile.isAdmin);
        const profileHasWorker = Boolean(profile.worker?.id);
        const selectedId = selectedWorkerIdRef.current;
        const workerQuery =
          profileIsAdmin && selectedId
            ? `&workerId=${encodeURIComponent(selectedId)}`
            : "";
        const totalsWorkerId = profileIsAdmin
          ? selectedId
          : profileHasWorker
            ? String(profile.worker!.id)
            : "";
        const totalsQuery =
          profileIsAdmin || profileHasWorker
            ? `?date=${formatDateInput(new Date(), ATTENDANCE_TIME_ZONE)}${totalsWorkerId ? `&workerId=${encodeURIComponent(totalsWorkerId)}` : ""}`
            : "";

        const [historyResult, workersResult, currentResult, totalsResult] =
          await Promise.allSettled([
            requestJson<HistoryResponse>(
              `/api/attendance/history?page=1&pageSize=20${workerQuery}`,
            ),
            profileIsAdmin
              ? requestJson<Array<{ worker?: WorkerOption | null }>>("/api/users")
              : Promise.resolve(null),
            profileHasWorker
              ? requestJson<WorkerShift | null>("/api/attendance/current")
              : Promise.resolve(null),
            totalsQuery
              ? requestJson<AttendanceTotals>(`/api/attendance/totals${totalsQuery}`)
              : Promise.resolve(null),
          ]);

        setWorkerName(profile.worker?.fullName ?? "");
        setHasWorker(profileHasWorker);
        setIsAdmin(profileIsAdmin);
        if (!profileIsAdmin) {
          setWorkerOptions([]);
          setSelectedWorkerId("");
          selectedWorkerIdRef.current = "";
        }
        if (historyResult.status === "fulfilled") {
          setHistory(historyResult.value.data);
          setNextPage(2);
          setHasMore(
            historyResult.value.pagination.page <
              historyResult.value.pagination.totalPages,
          );
        }
        if (workersResult.status === "fulfilled" && workersResult.value) {
          setWorkerOptions(
            workersResult.value.flatMap((user) =>
              user.worker ? [user.worker] : [],
            ),
          );
        }
        setCurrentShift(
          currentResult.status === "fulfilled" ? currentResult.value : null,
        );
        setTotals(totalsResult.status === "fulfilled" ? totalsResult.value : null);

        const failedRequests = [
          historyResult,
          workersResult,
          currentResult,
          totalsResult,
        ].filter(
          (result): result is PromiseRejectedResult =>
            result.status === "rejected",
        );
        if (failedRequests.length) {
          const firstError = failedRequests[0].reason;
          throw firstError instanceof Error
            ? firstError
            : new Error("No se pudo cargar la asistencia.");
        }
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "No se pudo cargar la asistencia.",
        );
        if (requestError instanceof ApiError && requestError.status === 401) {
          router.push("/login");
        }
      } finally {
        setLoading(false);
      }
    },
    [requestJson, router],
  );

  useEffect(() => {
    void loadAttendance();
  }, [loadAttendance]);

  const handleShiftAction = async () => {
    if (!hasWorker || processing) return;
    setProcessing(true);
    setError(null);
    setMessage(null);
    try {
      const endpoint = currentShift
        ? "/api/attendance/clock-out"
        : "/api/attendance/clock-in";
      await requestJson<WorkerShift>(endpoint, { method: "POST" });
      setMessage(
        currentShift
          ? "Salida registrada correctamente."
          : "Entrada registrada correctamente.",
      );
      await loadAttendance(true);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "No se pudo registrar el movimiento.",
      );
      await loadAttendance(true);
    } finally {
      window.dispatchEvent(new Event(ATTENDANCE_CHANGED_EVENT));
      setProcessing(false);
    }
  };

  const openShiftNeedsAttention = currentShift
    ? Date.now() - new Date(currentShift.startedAt).getTime() >= 24 * 60 * 60 * 1000 ||
      formatDate(currentShift.startedAt, timeZone) !==
        formatDate(new Date().toISOString(), timeZone)
    : false;
  const totalsWorkerName =
    totals && totals.scope === "worker"
      ? workerOptions.find((worker) => worker.id === totals.workerId)?.fullName ??
        (isAdmin && selectedWorkerId
          ? `Trabajador ${selectedWorkerId}`
          : workerName)
      : null;
  const totalsScopeLabel =
    totals?.scope === "all-workers"
      ? "Horas acumuladas de todos los trabajadores."
      : totalsWorkerName
        ? `Trabajador: ${totalsWorkerName}`
        : null;

  const loadMoreHistory = async () => {
    setLoadingMore(true);
    setError(null);
    try {
      const workerQuery = selectedWorkerId
        ? `&workerId=${encodeURIComponent(selectedWorkerId)}`
        : "";
      const response = await requestJson<HistoryResponse>(
        `/api/attendance/history?page=${nextPage}&pageSize=20${workerQuery}`,
      );
      setHistory((previous) => [...previous, ...response.data]);
      setNextPage((page) => page + 1);
      setHasMore(response.pagination.page < response.pagination.totalPages);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo cargar más historial.",
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const handleWorkerFilterChange = async (
    event: ChangeEvent<HTMLSelectElement>,
  ) => {
    const workerId = event.target.value;
    setSelectedWorkerId(workerId);
    selectedWorkerIdRef.current = workerId;
    setMessage(null);
    await loadAttendance();
  };

  const openCorrection = (shift: WorkerShift) => {
    if (!isAdmin || !shift.worker) return;
    setCorrectionShift(shift);
    setCorrectionStartedAt(formatDateTimeLocal(shift.startedAt, timeZone));
    setCorrectionEndedAt(
      shift.endedAt ? formatDateTimeLocal(shift.endedAt, timeZone) : "",
    );
    setCorrectionReason("");
    setCorrectionError(null);
  };

  const saveCorrection = async () => {
    if (!correctionShift || correctionSaving) return;
    if (!correctionReason.trim()) {
      setCorrectionError("El motivo de la corrección es obligatorio.");
      return;
    }

    const startedAt = dateTimeLocalToIso(correctionStartedAt, timeZone);
    const endedAt = correctionEndedAt
      ? dateTimeLocalToIso(correctionEndedAt, timeZone)
      : null;
    if (!startedAt || (correctionEndedAt && !endedAt)) {
      setCorrectionError("Ingresa fechas y horas válidas.");
      return;
    }
    if (endedAt && new Date(endedAt) > new Date()) {
      setCorrectionError("La hora de salida no puede ser posterior a la hora actual.");
      return;
    }

    setCorrectionSaving(true);
    setCorrectionError(null);
    try {
      await requestJson<WorkerShift>(`/api/attendance/${correctionShift.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startedAt,
          endedAt,
          reason: correctionReason.trim(),
        }),
      });
      setCorrectionShift(null);
      setMessage("Corrección guardada correctamente.");
      await loadAttendance(true);
    } catch (requestError) {
      setCorrectionError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo guardar la corrección.",
      );
    } finally {
      setCorrectionSaving(false);
    }
  };

  return (
    <div className={`page ${styles.page}`}>
      <HeaderXuchil />
      <main className={styles.content}>
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>Control personal</p>
            <h1>Asistencia</h1>
            {workerName && (
              <p className={styles.workerName}>Trabajador: {workerName}</p>
            )}
          </div>
          <button
            type="button"
            className={styles.refreshButton}
            onClick={() => void loadAttendance()}
            disabled={loading || processing}
            aria-label="Actualizar asistencia"
            title="Actualizar asistencia"
          >
            <RefreshCw size={19} />
          </button>
        </div>

        {error && (
          <div className={styles.alertError} role="alert">
            {error}
          </div>
        )}
        {message && (
          <div className={styles.alertSuccess} role="status">
            <CheckCircle2 size={18} />
            {message}
          </div>
        )}

        <Card className={styles.attendanceCard}>
          <section className={styles.statusCard} aria-live="polite">
            <div
              className={`${styles.statusIcon} ${currentShift ? styles.statusActive : styles.statusInactive}`}
            >
              {currentShift ? <Clock3 size={28} /> : <CalendarClock size={28} />}
            </div>
            <div className={styles.statusCopy}>
              <p className={styles.statusLabel}>
                {hasWorker
                  ? currentShift
                    ? "Turno en curso"
                    : "Sin turno activo"
                  : "Sin trabajador asociado"}
              </p>
              <p className={styles.statusDetail}>
                {!hasWorker
                  ? "La asistencia personal no está disponible para esta cuenta."
                  : currentShift
                    ? `Entrada: ${formatDate(currentShift.startedAt, timeZone)} a las ${formatTime(currentShift.startedAt, timeZone)}`
                    : "Registra tu entrada para comenzar tu turno."}
              </p>
              {openShiftNeedsAttention && (
                <p className={styles.attentionMessage}>
                  Este turno comenzó anteriormente y puede requerir una
                  corrección administrativa.
                </p>
              )}
            </div>
            {hasWorker && (
              <Button
                size="regular"
                action={currentShift ? "negative" : "primary"}
                onClick={handleShiftAction}
                disabled={processing || loading}
                className={styles.actionButton}
              >
                <span className={styles.actionContent}>
                  <span className={styles.actionIcon} aria-hidden="true">
                    {processing ? (
                      <RefreshCw size={18} />
                    ) : currentShift ? (
                      <LogOut size={18} />
                    ) : (
                      <LogIn size={18} />
                    )}
                  </span>
                  <span>
                    {processing
                      ? "Registrando..."
                      : currentShift
                        ? "Registrar salida"
                        : "Registrar entrada"}
                  </span>
                </span>
              </Button>
            )}
          </section>
        </Card>

        <section className={styles.summarySection}>
          <h2>Resumen</h2>
          {totalsScopeLabel && (
            <p className={styles.summaryMeta}>{totalsScopeLabel}</p>
          )}
          <div className={styles.summaryGrid}>
            <Card className={styles.attendanceCard}>
              <div className={styles.summaryCard}>
                <span className={styles.summaryLabel}>Resumen de hoy</span>
                <strong>
                  {totals ? formatMinutes(totals.daily.completedMinutes) : "—"}
                </strong>
                <span className={styles.summaryMeta}>
                  {totals?.daily.openShiftCount
                    ? "Hay un turno en curso"
                    : "Tiempo completado"}
                </span>
              </div>
            </Card>
            <Card className={styles.attendanceCard}>
              <div className={styles.summaryCard}>
                <span className={styles.summaryLabel}>Resumen semanal</span>
                <strong>
                  {totals ? formatMinutes(totals.weekly.completedMinutes) : "—"}
                </strong>
                <span className={styles.summaryMeta}>
                  {totals?.weekly.openShiftCount
                    ? "Hay un turno en curso"
                    : "Tiempo completado"}
                </span>
              </div>
            </Card>
          </div>
        </section>

        <section className={styles.historySection}>
          <div className={styles.sectionHeading}>
            <div>
              <h2>Historial de asistencia</h2>
              <p>Consulta tus entradas y salidas registradas.</p>
            </div>
            {isAdmin && (
              <label className={styles.workerFilter}>
                <span>Trabajador</span>
                <select
                  value={selectedWorkerId}
                  onChange={handleWorkerFilterChange}
                  disabled={loading || correctionSaving}
                >
                  <option value="">Todos los trabajadores</option>
                  {workerOptions.map((worker) => (
                    <option value={worker.id} key={worker.id}>
                      {worker.fullName}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {loading ? (
            <div className={styles.state}>Cargando historial...</div>
          ) : history.length === 0 ? (
            <div className={styles.state}>Aún no tienes turnos registrados.</div>
          ) : (
            <>
              <div className={styles.historyTable}>
                <div
                  className={`${styles.tableHeader} ${isAdmin ? styles.withWorker : ""} ${isAdmin ? styles.withActions : ""}`}
                >
                  {isAdmin && <span>Trabajador</span>}
                  <span>Fecha</span>
                  <span>Hora de entrada</span>
                  <span>Hora de salida</span>
                  <span>Duración</span>
                  {isAdmin && <span>Acción</span>}
                </div>
                {history.map((shift) => (
                  <div
                    className={`${styles.tableRow} ${isAdmin ? styles.withWorker : ""} ${isAdmin ? styles.withActions : ""}`}
                    key={shift.id}
                  >
                    {isAdmin && (
                      <span data-label="Trabajador">
                        {shift.worker?.fullName ?? "—"}
                      </span>
                    )}
                    <span data-label="Fecha">
                      {formatDate(shift.startedAt, timeZone)}
                    </span>
                    <span data-label="Hora de entrada">
                      {formatTime(shift.startedAt, timeZone)}
                    </span>
                    <span data-label="Hora de salida">
                      {shift.endedAt ? (
                        formatTime(shift.endedAt, timeZone)
                      ) : (
                        <em className={styles.openLabel}>Turno en curso</em>
                      )}
                    </span>
                    <span data-label="Duración">{formatDuration(shift)}</span>
                    {isAdmin && (
                      <span data-label="Acción">
                        <Button
                          size="mini"
                          action="secondary"
                          onClick={() => openCorrection(shift)}
                          disabled={correctionSaving}
                        >
                          Editar
                        </Button>
                      </span>
                    )}
                    {shift.corrections && shift.corrections.length > 0 && (
                      <details className={styles.correctionAudit}>
                        <summary>
                          Historial de correcciones ({shift.corrections.length})
                        </summary>
                        {shift.corrections.map((correction) => (
                          <div className={styles.auditEntry} key={correction.id}>
                            <strong>
                              {formatDate(correction.correctedAt, timeZone)}{" "}
                              {formatTime(correction.correctedAt, timeZone)} ·{" "}
                              {correction.editor.email}
                            </strong>
                            <span>Motivo: {correction.reason}</span>
                            <span>
                              Antes: {formatDate(correction.originalStartedAt, timeZone)}{" "}
                              {formatTime(correction.originalStartedAt, timeZone)}
                              {" — "}
                              {correction.originalEndedAt
                                ? `${formatDate(correction.originalEndedAt, timeZone)} ${formatTime(correction.originalEndedAt, timeZone)}`
                                : "Turno abierto"}
                            </span>
                            <span>
                              Después: {formatDate(correction.updatedStartedAt, timeZone)}{" "}
                              {formatTime(correction.updatedStartedAt, timeZone)}
                              {" — "}
                              {correction.updatedEndedAt
                                ? `${formatDate(correction.updatedEndedAt, timeZone)} ${formatTime(correction.updatedEndedAt, timeZone)}`
                                : "Turno abierto"}
                            </span>
                          </div>
                        ))}
                      </details>
                    )}
                  </div>
                ))}
              </div>
              {hasMore && (
                <Button
                  size="small"
                  action="secondary"
                  onClick={() => void loadMoreHistory()}
                  disabled={loadingMore}
                >
                  {loadingMore ? "Cargando..." : "Cargar más"}
                </Button>
              )}
            </>
          )}
        </section>
      </main>
      <Modal
        open={Boolean(correctionShift)}
        title="Corregir asistencia"
        confirmText={correctionSaving ? "Guardando..." : "Guardar corrección"}
        cancelText="Cancelar"
        onCancel={() => {
          if (!correctionSaving) setCorrectionShift(null);
        }}
        onConfirm={saveCorrection}
        width="min(92%, 520px)"
      >
        {correctionShift && (
          <div className={styles.correctionForm}>
            <p className={styles.correctionWorker}>
              {correctionShift.worker?.fullName}
            </p>
            <label>
              <span>Entrada</span>
              <input
                type="datetime-local"
                value={correctionStartedAt}
                onChange={(event) => setCorrectionStartedAt(event.target.value)}
                disabled={correctionSaving}
              />
            </label>
            <label>
              <span>Salida</span>
              <input
                type="datetime-local"
                value={correctionEndedAt}
                onChange={(event) => setCorrectionEndedAt(event.target.value)}
                disabled={correctionSaving}
              />
              <small>Déjala vacía para conservar el turno abierto.</small>
            </label>
            <label>
              <span>Motivo</span>
              <TextField
                placeholder="Describe el motivo de la corrección"
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
                disabled={correctionSaving}
              />
            </label>
            {correctionError && (
              <div className={styles.correctionError} role="alert">
                {correctionError}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AttendancePage;
