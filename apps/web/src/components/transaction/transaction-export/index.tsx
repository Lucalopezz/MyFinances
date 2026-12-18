"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileDown,
  LoaderCircle,
} from "lucide-react";
import toast from "react-hot-toast";

import {
  createTransactionExportAction,
  getTransactionExportStatusAction,
  type TransactionExportStatus,
  type TransactionExportFormat,
} from "@/actions/export/transactions";
import {
  resolveClientErrorMessage,
  unwrapActionResult,
} from "@/lib/action-result";
import {
  normalizeTransactionExportFormat,
  TRANSACTION_EXPORT_FORMATS,
} from "@/models/transaction-export";
import { Button } from "@/components/ui/button";
import { DirectTransactionExport } from "./direct-export";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const POLLING_INTERVAL = 2500;
const DOWNLOADED_EXPORTS_KEY = "myfinances:downloaded-transaction-exports";

function isActiveExport(exportStatus: TransactionExportStatus | null): boolean {
  return (
    exportStatus?.status === "PENDING" || exportStatus?.status === "PROCESSING"
  );
}

function getErrorMessage(
  error: unknown,
  fallback = "Não foi possível consultar a exportação.",
): string {
  return resolveClientErrorMessage(error, fallback);
}

function hasDownloadedExport(exportId: string): boolean {
  if (typeof window === "undefined") return false;

  try {
    const storedExports = JSON.parse(
      window.sessionStorage.getItem(DOWNLOADED_EXPORTS_KEY) ?? "[]",
    ) as unknown;

    return (
      Array.isArray(storedExports) &&
      storedExports.some((storedId) => storedId === exportId)
    );
  } catch {
    return false;
  }
}

function rememberDownloadedExport(exportId: string): void {
  if (typeof window === "undefined") return;

  try {
    const storedExports = JSON.parse(
      window.sessionStorage.getItem(DOWNLOADED_EXPORTS_KEY) ?? "[]",
    ) as unknown;
    const exportIds = Array.isArray(storedExports)
      ? storedExports.filter(
          (storedId): storedId is string => typeof storedId === "string",
        )
      : [];

    if (!exportIds.includes(exportId)) {
      window.sessionStorage.setItem(
        DOWNLOADED_EXPORTS_KEY,
        JSON.stringify([...exportIds, exportId]),
      );
    }
  } catch {
    // O download continua funcionando mesmo quando o storage está indisponível.
  }
}

function QueuedTransactionExport() {
  const [isConfirmationOpen, setIsConfirmationOpen] = useState(false);
  const [format, setFormat] = useState<TransactionExportFormat>("PDF");
  const [isCheckingStatus, setIsCheckingStatus] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [exportStatus, setExportStatus] =
    useState<TransactionExportStatus | null>(null);
  const previousStatus = useRef<TransactionExportStatus["status"] | null>(null);

  const refreshStatus = useCallback(async () => {
    const latestStatus = unwrapActionResult(
      await getTransactionExportStatusAction(),
    );
    if (latestStatus) {
      setExportStatus((current) => ({
        ...latestStatus,
        format:
          current?.id && current.id === latestStatus.id
            ? (current.format ?? latestStatus.format)
            : latestStatus.format,
      }));
    }
    return latestStatus;
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadStatus = async () => {
      try {
        const latestStatus = unwrapActionResult(
          await getTransactionExportStatusAction(),
        );
        const alreadyDownloaded =
          latestStatus?.status === "COMPLETED" &&
          Boolean(latestStatus.id) &&
          hasDownloadedExport(latestStatus.id as string);

        if (!cancelled && latestStatus && !alreadyDownloaded) {
          setExportStatus(latestStatus);
        }
      } catch (error) {
        if (!cancelled) setStatusError(getErrorMessage(error));
      } finally {
        if (!cancelled) setIsCheckingStatus(false);
      }
    };

    void loadStatus();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isCreating || !isActiveExport(exportStatus)) return;

    let cancelled = false;

    const pollStatus = async () => {
      try {
        const latestStatus = await refreshStatus();
        if (!cancelled && latestStatus) setStatusError(null);
      } catch (error) {
        if (cancelled) return;

        const message = getErrorMessage(error);
        setStatusError(message);
        setExportStatus((currentStatus) =>
          currentStatus
            ? { ...currentStatus, status: "FAILED", error: message }
            : currentStatus,
        );
        toast.error(message);
      }
    };

    const intervalId = window.setInterval(() => {
      void pollStatus();
    }, POLLING_INTERVAL);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [exportStatus, isCreating, refreshStatus]);

  useEffect(() => {
    const currentStatus = exportStatus?.status ?? null;

    if (
      previousStatus.current &&
      previousStatus.current !== "COMPLETED" &&
      currentStatus === "COMPLETED"
    ) {
      const label =
        TRANSACTION_EXPORT_FORMATS[exportStatus?.format ?? "PDF"].label;
      toast.success(`Seu arquivo ${label} está pronto para baixar.`);
    }

    previousStatus.current = currentStatus;
  }, [exportStatus?.status]);

  const handleConfirmExport = async () => {
    setIsConfirmationOpen(false);
    setIsCreating(true);
    setStatusError(null);
    setExportStatus({
      id: null,
      status: "PENDING",
      progress: 0,
      error: null,
      format,
    });

    try {
      const createdExport = unwrapActionResult(
        await createTransactionExportAction(format),
      );
      setExportStatus(createdExport);
    } catch (error) {
      const message = getErrorMessage(
        error,
        "Não foi possível iniciar a exportação das transações.",
      );
      setStatusError(message);
      setExportStatus(null);
      toast.error(message);
    } finally {
      setIsCreating(false);
    }
  };

  const isCompleted = exportStatus?.status === "COMPLETED";
  const isFailed = exportStatus?.status === "FAILED";
  const progress = exportStatus?.progress;
  const exportId = exportStatus?.id;
  const activeFormat = exportStatus?.format ?? "PDF";
  const activeFormatLabel = TRANSACTION_EXPORT_FORMATS[activeFormat].label;

  const handleDownload = () => {
    // O download acontece pelo link; ao mesmo tempo, liberamos a criação de
    // uma nova exportação sem esperar o status anterior sair da API.
    if (exportId) rememberDownloadedExport(exportId);
    setExportStatus(null);
    setStatusError(null);
    previousStatus.current = null;
  };

  const renderAction = () => {
    if (isCheckingStatus) {
      return (
        <Button type="button" variant="outline" disabled>
          <LoaderCircle className="animate-spin" aria-hidden="true" />
          Verificando exportação...
        </Button>
      );
    }

    if (isCompleted && exportId) {
      // O nome oficial vem do Content-Disposition, com período e data de geração.
      return (
        <Button type="button" variant="outline" asChild>
          <a
            href={`/api/exports/transactions/${encodeURIComponent(exportId)}/download?format=${activeFormat}`}
            download
            onClick={handleDownload}
          >
            <Download aria-hidden="true" />
            Baixar {activeFormatLabel}
          </a>
        </Button>
      );
    }

    if (isCreating || isActiveExport(exportStatus)) {
      const progressLabel =
        progress === null || progress === undefined
          ? `Gerando ${activeFormatLabel}...`
          : `Gerando ${activeFormatLabel}... ${progress}%`;

      return (
        <Button type="button" variant="outline" disabled>
          <LoaderCircle className="animate-spin" aria-hidden="true" />
          {progressLabel}
        </Button>
      );
    }

    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => setIsConfirmationOpen(true)}
      >
        <FileDown aria-hidden="true" />
        {isFailed ? "Tentar exportar" : "Exportar transações"}
      </Button>
    );
  };

  const helperMessage = isCompleted
    ? `${activeFormat} pronto para baixar.`
    : isFailed
      ? (exportStatus.error ?? statusError ?? "A exportação falhou.")
      : isActiveExport(exportStatus)
        ? "A exportação inclui todas as transações e pode demorar."
        : statusError;

  return (
    <div className="flex flex-col items-start gap-1 lg:items-end">
      {renderAction()}
      {helperMessage ? (
        <p
          className={`max-w-xs text-right text-xs ${
            isFailed || statusError
              ? "text-red-600 dark:text-red-400"
              : "text-gray-500 dark:text-gray-400"
          }`}
          aria-live="polite"
        >
          {isFailed || statusError ? (
            <AlertCircle className="mr-1 inline size-3.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mr-1 inline size-3.5" aria-hidden="true" />
          )}
          {helperMessage}
        </p>
      ) : null}

      <Dialog open={isConfirmationOpen} onOpenChange={setIsConfirmationOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Exportar transações</DialogTitle>
            <DialogDescription className="pt-2 leading-relaxed">
              O arquivo terá todas as suas transações, não apenas as exibidas
              nesta página ou pelos filtros atuais. A geração acontece em
              segundo plano e pode demorar um pouco.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <label
              className="text-sm font-medium"
              htmlFor="transaction-export-format"
            >
              Formato
            </label>
            <Select
              value={format}
              onValueChange={(value) =>
                setFormat(normalizeTransactionExportFormat(value))
              }
            >
              <SelectTrigger
                id="transaction-export-format"
                aria-label="Formato da exportação"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TRANSACTION_EXPORT_FORMATS).map(
                  ([value, details]) => (
                    <SelectItem key={value} value={value}>
                      {details.option}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsConfirmationOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="button" onClick={() => void handleConfirmExport()}>
              Confirmar exportação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Seleciona o contrato disponível no ambiente sem misturar estados dos fluxos. */
export function TransactionExport({
  mode = "queued",
}: {
  mode?: "queued" | "direct";
}) {
  return mode === "direct" ? (
    <DirectTransactionExport />
  ) : (
    <QueuedTransactionExport />
  );
}
