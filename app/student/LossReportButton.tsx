import { TriangleAlert } from "lucide-react";
import "./loss-report.css";

export default function LossReportButton({ rentalId, onReport, disabled = false }: {
  rentalId: number; onReport: (id: number) => void; disabled?: boolean;
}) {
  return <button type="button" className="loss-report-button" aria-label="분실 신고" title="분실 신고"
    disabled={disabled} onClick={() => onReport(rentalId)}>
    <TriangleAlert size={17} strokeWidth={2} aria-hidden="true" />
  </button>;
}
