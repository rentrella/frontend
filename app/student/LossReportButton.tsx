import { TriangleAlert } from "lucide-react";
import { useT } from "../Locale";
import "./loss-report.css";

export default function LossReportButton({ rentalId, onReport, disabled = false }: {
  rentalId: number; onReport: (id: number) => void; disabled?: boolean;
}) {
  const t = useT();
  return <button type="button" className="loss-report-button" aria-label={t("분실 신고")} title={t("분실 신고")}
    disabled={disabled} onClick={() => onReport(rentalId)}>
    <TriangleAlert size={17} strokeWidth={2} aria-hidden="true" />
  </button>;
}
