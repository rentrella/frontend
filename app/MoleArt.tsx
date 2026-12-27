const molePersonalities = [
  { look: "cap", line: "빼꼼. 우산 챙겼다!" },
  { look: "sprout", line: "새싹은 비가 좋아." },
  { look: "glasses", line: "우산 점검 완료. 끄덕." },
  { look: "beret", line: "오늘의 작품은 빗방울." },
  { look: "bow", line: "리본 묶고 나갈 준비!" },
  { look: "bucket", line: "모자도 우산도 챙겼어." },
  { look: "crown", line: "이 굴의 왕이 빌려주마." },
  { look: "sleep", line: "나 대신 우산이 가…" },
  { look: "headphones", line: "빗소리 재생 중 ♪" },
  { look: "flower", line: "비 그치면 꽃 보러 가자." },
  { look: "chef", line: "우산 한 개 나왔습니다." },
  { look: "scarf", line: "목도리 꽁꽁, 우산 쏙." },
] as const;


export function moleName(id: number) {
  return "두더지 " + String(id).padStart(2, "0");
}

export function getMolePersonality(id: number) {
  return molePersonalities[(id - 1) % molePersonalities.length] ?? molePersonalities[0];
}

export function MoleArt({ ready, look, boarded, mine = false }: { ready: boolean; look: string; boarded: boolean; mine?: boolean }) {
  return <span className="mole-art" data-look={look} aria-hidden="true">
    <span className="mole-ground" />
    {ready && <span className="mole-crop">
      <span className="mole-character">
        <span className="mole-canopy" />
        <span className="mole-body">
          <span className="mole-face"><i /><i /><b /></span>
          <span className="mole-paws" /><span className="mole-accessory" />
          <span className="mole-frost" /><span className="mole-breath" />
        </span>
      </span>
    </span>}
    {mine && <span className="mole-planted" />}
    <span className="mole-rim" />
    {boarded && <span className="mole-boards"><i /><i /></span>}
  </span>;
}

export function MoleEmblem({ id = 2 }: { id?: number }) {
  return <span className="burrow-emblem" aria-hidden="true">
    <MoleArt ready look={getMolePersonality(id).look} boarded={false} />
  </span>;
}
