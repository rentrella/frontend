import type { CSSProperties } from "react";
import "./cloud-bank.css";

const layers = [
  [[-8, 23, 20, 13], [6, 20, 22, 12], [22, 24, 19, 15], [36, 19, 22, 13], [53, 22, 19, 12], [67, 23, 22, 14], [84, 20, 21, 13]],
  [[-11, 9, 25, 15], [9, 12, 22, 16], [26, 9, 26, 14], [45, 13, 22, 15], [63, 8, 23, 17], [80, 10, 25, 15]],
  [[-10, -7, 31, 21], [15, -5, 27, 20], [35, -8, 31, 22], [57, -6, 29, 20], [79, -8, 29, 23]],
] as const;

export default function CloudBank({ visible }: { visible: boolean }) {
  return <div className="student-cloud-bank" data-visible={visible} aria-hidden="true">
    {layers.map((clouds, layer) => <div className="student-cloud-row" key={layer}>
      {clouds.map(([left, bottom, width, height], index) => <i key={left}
        data-form={(index + layer) % 4}
        style={{
          "--cloud-left": `${left}%`, "--cloud-bottom": `${bottom}%`,
          "--cloud-width": `${width}%`, "--cloud-height": `${height}%`,
        } as CSSProperties} />)}
    </div>)}
  </div>;
}
