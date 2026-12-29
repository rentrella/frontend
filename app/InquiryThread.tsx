import { MessageCircleQuestion, MessageSquareReply } from "lucide-react";
import { dateTime, type Inquiry } from "./lib/models";
import { useT } from "./Locale";

export function awaitingAnswer(item: Inquiry) {
  return !item.completed && !item.answer;
}

export default function InquiryThread({ item, admin = false, editing = false }: {
  item: Inquiry; admin?: boolean; editing?: boolean;
}) {
  const t = useT();
  const state = item.completed ? "처리 완료" : awaitingAnswer(item) ? "답변 대기" : "답변 완료";
  const color = item.completed ? "bg-slate-100 text-slate-600" :
    awaitingAnswer(item) ? "bg-orange-50 text-orange-800" : "bg-emerald-50 text-emerald-800";
  return <div className="space-y-4 wrap-anywhere">
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <MessageCircleQuestion size={17} aria-hidden="true" />{admin ? t("학생 문의") : t("내 문의")}
        </h3>
        <span className={"rounded-full px-3 py-1 text-xs font-bold " + color}>{t(state)}</span>
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-600">
        {admin && t("사용자 {userId}", { userId: item.userId }) + " · "}{dateTime(item.createdAt)}
      </p>
      <p className="mt-2 leading-relaxed whitespace-pre-wrap">{item.content}</p>
    </div>
    {item.answer && !editing && <div className="inquiry-answer rounded-2xl border border-sky-100 bg-sky-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-sky-800">
          <MessageSquareReply size={17} aria-hidden="true" />{t("관리자 답변")}
        </h3>
        {item.answeredAt && <span className="text-xs text-slate-600">{dateTime(item.answeredAt)}</span>}
      </div>
      <p className="mt-2 leading-relaxed whitespace-pre-wrap text-slate-900">{item.answer}</p>
    </div>}
  </div>;
}
