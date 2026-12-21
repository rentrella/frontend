"use client";

import { useState } from "react";
import { Icon } from "../ui";
import CloudBank from "../student/CloudBank";
import "./preview.css";

const scenes = [
  ["비 · 대여 가능", "rain", "available", false],
  ["흐림 · 연체", "cloudy", "overdue", false],
  ["맑음 · 대여 중", "sunny", "renting", false],
  ["눈 · 대여 불가", "snow", "unavailable", false],
  ["연체 · 반납 대기", "cloudy", "overdue", false, "wait"],
  ["비 · 우산 목록", "rain", "available", true],
  ["흐림 · 연체 목록", "cloudy", "overdue", true],
  ["맑음 · 대여 중 목록", "sunny", "renting", true],
  ["눈 · 대여 불가 목록", "snow", "unavailable", true],
  ["대여 중 · 반납 대기", "sunny", "renting", false, "wait"],
  ["로그아웃", "rain", "available", false, "logout"],
  ["우산 대여하기", "rain", "available", true, "rent"],
  ["분실 신고", "sunny", "renting", false, "loss"],
  ["문의하기", "rain", "available", false, "inquiry"],
] as const;

const statusContent = {
  available: ["준비됨", "우산 대여가 가능해요!", "대여하면 반납까지 남은 기간을 알려드릴게요.", "ready"],
  overdue: ["연체됨", "우산 #01 연체 중", "연체 기간에 따라 패널티가 부과될 예정이에요.", "overdue"],
  renting: ["대여중", "우산 #01 대여 중", "남은 대여 기간에 맞춰 제시간에 반납해 주세요.", "renting"],
  unavailable: ["대여불가", "지금은 대여할 수 없어요", "아래 사유를 확인해 주세요.", "unavailable"],
} as const;

const weatherContent = {
  rain: ["비", "안녕하세요, 오늘도 비 조심하세요"],
  cloudy: ["흐림", "안녕하세요, 흐린 하루, 우산 챙기세요"],
  sunny: ["맑음", "안녕하세요, 맑은 하루 보내세요"],
  snow: ["눈", "안녕하세요, 눈길 조심하세요"],
} as const;

const dialogs = {
  logout: ["로그아웃 하기", "Rentrella 계정을 로그아웃 하시겠어요?", "돌아가기", "로그아웃"],
  rent: ["우산 대여하기", "우산 #01을 대여하시겠어요? 분실 시 변상 책임이 있습니다.", "취소", "대여하기"],
  loss: ["분실 신고", "잃어버린 물건을 선택해주세요.", "취소", "신고하기"],
  inquiry: ["문의하기", "우산 대여, 반납, 서비스 이용 중 궁금한 내용을 남겨주세요.", "취소", "문의 제출하기"],
} as const;

export default function DesignPreview() {
  const [selected, select] = useState(0);
  const [dialog, setDialog] = useState<keyof typeof dialogs | null>(null);
  const [, weather, status, inventory, mode] = scenes[selected];
  const [badge, title, description, icon] = statusContent[status];
  const [weatherLabel, greeting] = weatherContent[weather];
  const dialogContent = dialog ? dialogs[dialog] : null;

  function changeScene(index: number) {
    select(index);
    const next = scenes[index][4];
    setDialog(next && next !== "wait" ? next : null);
  }

  return <main className="canvas-publish" data-weather={weather} data-inventory={inventory}>
    <header className="canvas-header">
      <div className="canvas-width canvas-header-inner">
        <button className="canvas-logo" type="button" onClick={() => changeScene(0)} aria-label="Rentrella">
          <Icon name="main-logo" className="canvas-logo-icon" />
          <span><Icon name="wordmark" className="canvas-wordmark" />우산 대여 서비스</span>
        </button>
        <nav aria-label="학생 메뉴">
          <button type="button">♙ 마이페이지</button>
          <button type="button" onClick={() => setDialog("inquiry")}>문의하기</button>
          <button type="button" onClick={() => setDialog("logout")}>로그아웃</button>
        </nav>
      </div>
    </header>
    <div className="canvas-body">
      <div className="canvas-art" aria-hidden="true">
        <i /><i /><i /><i /><i />
        {weather === "rain" && <div className="canvas-rain">
          {Array.from({ length: 300 }, (_, index) => <span key={index} style={{
            left: `${(index * 73.37) % 100}%`,
            top: `${(index * 47.21) % 100}%`,
            height: 13 + (index % 11),
          }} />)}
        </div>}
        {weather === "snow" && <div className="canvas-flurries">
          {Array.from({ length: 260 }, (_, index) => <span key={index} style={{
            left: `${(index * 73.37) % 100}%`,
            top: `${(index * 47.21) % 100}%`,
            width: 2 + (index % 6),
            opacity: .25 + (index % 7) / 12,
          }} />)}
        </div>}
        {weather === "rain" || weather === "cloudy" ? <CloudBank visible={inventory} />
          : <div className="canvas-horizon"><span /><span /><span /><span /><span /><span /></div>}
      </div>
      {!inventory ? <section className="canvas-hero canvas-width">
        <div className="canvas-weather">
          <h1>현재 대여 가능</h1>
          <p className="canvas-count"><strong>12</strong><span>/ 12</span></p>
          <p>현재 날씨: {weatherLabel} <span aria-hidden="true">・</span> 25°C</p>
          <p className="canvas-greeting">{greeting}</p>
        </div>
        <div className="canvas-status" data-status={status}>
          <div className="canvas-badge-row">
            <span className="canvas-badge">{badge}</span>
            {(status === "renting" || status === "overdue") && <button type="button" aria-label="분실 신고" onClick={() => setDialog("loss")}>ⓘ</button>}
          </div>
          <div className="canvas-status-summary">
            <span className="canvas-status-icon"><Icon name={icon + "-lg"} className="size-11" /></span>
            <div><h2>{title}</h2><p>{description}</p></div>
          </div>
          <dl className="canvas-details">
            {status === "available" ? <><div><dt>대여 가능 우산</dt><dd>9개</dd></div><div><dt>전체 우산</dt><dd>12개</dd></div></> :
              status === "unavailable" ? <div><dt>대여 불가 사유</dt><dd>대여 가능한 우산이 없어요.</dd></div> : <>
              <div><dt>대여 시작</dt><dd>2026-09-07 14:22</dd></div>
              <div><dt>반납 기한</dt><dd>2026-09-14 14:22</dd></div>
              <div><dt>{status === "overdue" ? "연체 시간" : "남은 기간"}</dt><dd>{status === "overdue" ? "+2시간 15분" : "6일 3시간 20분"}</dd></div>
              </>}
          </dl>
          {status !== "unavailable" && <button className="canvas-action" type="button" disabled={mode === "wait"}
            onClick={() => status === "available" && changeScene(5)}>
            {mode === "wait" ? "30초 후 보관함이 잠겨요" : status === "available" ? "우산 대여하기" : "반납하기"}
          </button>}
        </div>
      </section> : <section className="canvas-inventory canvas-width">
        <div className="canvas-inventory-heading"><h1>우산 목록</h1><p>총 12개 중 9개 가능</p></div>
        <div className="canvas-grid">
          {Array.from({ length: 12 }, (_, index) => {
            const mine = (status === "overdue" && index === 1) || (status === "renting" && index === 2);
            const available = status === "available" && ![1, 2, 3].includes(index);
            const cardStatus = mine ? status : available ? "available" : "unavailable";
            const cardIcon = index === 1 ? "overdue" : index === 2 ? "renting" : statusContent[cardStatus][3];
            const message = mine ? status === "overdue" ? "우산을 반납하지 않아 연체 되었어요." : "현재 우산 대여중에 있어요."
              : available ? "현재 우산 대여가 가능해요."
                : ["현재 우산 대여가 가능하지 않아요.", "다른 사용자의 반납이 지연되고 있어요.", "다른 사용자가 우산을 사용 중이에요.", "우산이 파손되어 사용할 수 없어요."][index] ?? "현재 우산 대여가 가능하지 않아요.";
            return <article className="canvas-card" data-status={cardStatus} key={index}>
              <div className="canvas-card-top"><span className="canvas-mini-icon" data-icon={cardIcon}><Icon name={cardIcon} className="size-4" /></span><span className="canvas-badge">{statusContent[cardStatus][0]}</span></div>
              <h2>우산 #{String(index + 1).padStart(2, "0")}</h2>
              <p>{message}</p>
              <button type="button" className="canvas-action" disabled={!available && !mine} onClick={() => available && setDialog("rent")}>{mine ? "반납하기" : "대여하기"}</button>
            </article>;
          })}
        </div>
      </section>}
      {!inventory && <button className="canvas-jump" type="button" onClick={() => changeScene(5 + ["rain","cloudy","sunny","snow"].indexOf(weather))}>우산 목록 보기 <span aria-hidden="true">⌄</span></button>}
      <nav className="canvas-dots" aria-label="메인 페이지">
        <button type="button" aria-label="첫 화면" aria-current={!inventory} onClick={() => changeScene(["rain","cloudy","sunny","snow"].indexOf(weather))} />
        <button type="button" aria-label="우산 목록" aria-current={inventory} onClick={() => changeScene(5 + ["rain","cloudy","sunny","snow"].indexOf(weather))} />
      </nav>
    </div>
    <label className="canvas-review">시안 <select value={selected} onChange={event => changeScene(Number(event.target.value))}>{scenes.map(([name], index) => <option key={name} value={index}>{name}</option>)}</select></label>
    {dialog && dialogContent && <div className="canvas-overlay">
      <section className="canvas-dialog" role="dialog" aria-modal="true" aria-label={dialogContent[0]}>
        <Icon name="mini-logo" className="h-4 w-16" />
        <button type="button" className="canvas-close" aria-label="닫기" onClick={() => setDialog(null)}>×</button>
        <h2>{dialogContent[0]}</h2><p>{dialogContent[1]}</p>
        {dialog === "loss" && <div className="canvas-loss"><label><input type="radio" name="loss" defaultChecked /> 우산</label><label><input type="radio" name="loss" /> 열쇠</label></div>}
        {dialog === "inquiry" && <label className="canvas-inquiry">문의 내용<textarea placeholder="문의할 내용을 입력해 주세요." maxLength={2000} /></label>}
        <div className="canvas-dialog-actions"><button type="button" onClick={() => setDialog(null)}>{dialogContent[2]}</button><button type="button" onClick={() => setDialog(null)}>{dialogContent[3]}</button></div>
      </section>
    </div>}
  </main>;
}
