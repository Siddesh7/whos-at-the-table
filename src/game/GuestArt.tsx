import type { GuestId } from "./guests";

export type Mood = "neutral" | "happy" | "confused";

type Look = {
  skin: string;
  shade: string;
  robe: string; // main outfit colour
  robeShade: string;
  long: boolean; // outfit reaches the ankles
  legA: string;
  legB: string;
  shoe: string;
  brow: string;
};

const LOOKS: Record<GuestId, Look> = {
  paaji: { skin: "#B8774E", shade: "#A0653F", robe: "#F4EBDD", robeShade: "#E3D6BF", long: false, legA: "#F4EBDD", legB: "#E6DAC6", shoe: "#3A2416", brow: "#3A2E2A" },
  ngozi: { skin: "#7A4A2E", shade: "#663C24", robe: "#E8702A", robeShade: "#CF5E1C", long: true, legA: "#7A4A2E", legB: "#663C24", shoe: "#F2C14E", brow: "#241712" },
  hamish: { skin: "#F1C6A6", shade: "#E2AE8C", robe: "#7B5B3A", robeShade: "#66492D", long: false, legA: "#5E6470", legB: "#4F5560", shoe: "#2A1C14", brow: "#B5532A" },
  khalid: { skin: "#C98E62", shade: "#B27A50", robe: "#F7F6F0", robeShade: "#E4E2D8", long: true, legA: "#C98E62", legB: "#B27A50", shoe: "#6B4A2E", brow: "#241B18" },
  dolly: { skin: "#F3CDB0", shade: "#E5B593", robe: "#4A78B8", robeShade: "#3D659D", long: false, legA: "#2F4F7F", legB: "#2A4570", shoe: "#7A4520", brow: "#9C7A3A" },
  mick: { skin: "#D9A07A", shade: "#C68B64", robe: "#F2B544", robeShade: "#DDA032", long: false, legA: "#D9A07A", legB: "#C68B64", shoe: "#2F7FB8", brow: "#B88A3A" },
};

function Mouth({ mood, y, color }: { mood: Mood; y: number; color: string }) {
  if (mood === "happy") return <path d={`M98 ${y} Q110 ${y + 12} 122 ${y}`} stroke={color} strokeWidth="3.5" fill={color === "#5A2A1E" ? "#5A2A1E" : "none"} strokeLinecap="round" />;
  if (mood === "confused") return <path d={`M101 ${y + 4} Q107 ${y} 113 ${y + 3} T121 ${y + 2}`} stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" />;
  return <path d={`M101 ${y + 2} Q110 ${y + 7} 119 ${y + 2}`} stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" />;
}

function Brows({ mood, color }: { mood: Mood; color: string }) {
  const lift = mood === "confused" ? -6 : 0;
  const happy = mood === "happy" ? -2 : 0;
  return (
    <g stroke={color} strokeWidth="3.2" fill="none" strokeLinecap="round">
      <path d={`M88 ${86 + happy} Q96 ${81 + happy} 104 ${85 + happy}`} />
      <path d={`M116 ${85 + happy + lift} Q124 ${80 + happy + lift} 132 ${86 + happy + lift}`} />
    </g>
  );
}

function Eyes({ mood }: { mood: Mood }) {
  if (mood === "happy")
    return (
      <g stroke="#241B18" strokeWidth="3.2" fill="none" strokeLinecap="round">
        <path d="M91 97 Q96 92 101 97" />
        <path d="M119 97 Q124 92 129 97" />
      </g>
    );
  return (
    <g fill="#241B18">
      <circle cx="96" cy="96" r="4.2" />
      <circle cx="124" cy="96" r="4.2" />
      <circle cx="97.5" cy="94.5" r="1.2" fill="#fff" />
      <circle cx="125.5" cy="94.5" r="1.2" fill="#fff" />
    </g>
  );
}

function BackLayer({ id }: { id: GuestId }) {
  switch (id) {
    case "dolly":
      return <path d="M70 70 C60 110 62 150 74 170 L146 170 C158 150 160 110 150 70 Z" fill="#E8C26A" />;
    case "khalid":
      return <path d="M66 86 C58 120 50 150 46 176 L174 176 C170 150 162 120 154 86 Z" fill="#F7F6F0" stroke="#E4E2D8" strokeWidth="2" />;
    default:
      return null;
  }
}

function Headwear({ id }: { id: GuestId }) {
  switch (id) {
    case "paaji":
      return (
        <g>
          <path d="M68 78 C66 40 90 22 110 22 C134 22 156 40 152 78 C140 70 124 66 110 66 C96 66 80 70 68 78 Z" fill="#F08A24" />
          <g stroke="#D16F12" strokeWidth="3" fill="none">
            <path d="M110 24 C100 40 98 56 110 66" />
            <path d="M78 54 Q110 40 146 58" />
            <path d="M72 68 Q110 52 150 70" />
          </g>
        </g>
      );
    case "ngozi":
      return (
        <g>
          <path d="M62 84 C36 50 58 6 110 12 C162 6 186 50 158 84 C140 66 80 66 62 84 Z" fill="#2E9E5B" />
          <g stroke="#F2C14E" strokeWidth="3" fill="none" strokeLinecap="round">
            <path d="M70 66 C80 36 100 24 122 22" />
            <path d="M150 66 C140 40 126 28 104 26" />
            <path d="M74 78 Q110 60 146 78" />
          </g>
          <circle cx="72" cy="118" r="5" fill="#F2C14E" />
          <circle cx="148" cy="118" r="5" fill="#F2C14E" />
        </g>
      );
    case "hamish":
      return (
        <g>
          <path d="M66 98 C64 86 66 80 70 76 L74 104 Z" fill="#C2552B" />
          <path d="M154 98 C156 86 154 80 150 76 L146 104 Z" fill="#C2552B" />
          <path d="M66 72 C68 44 92 34 112 34 C138 34 154 46 156 66 L172 74 C160 84 80 82 66 72 Z" fill="#2F5D3A" />
          <g stroke="#C8371E" strokeWidth="2.5">
            <path d="M84 40 L84 78" />
            <path d="M110 34 L110 80" />
            <path d="M136 38 L136 80" />
            <path d="M68 60 L156 60" />
          </g>
          <g stroke="#F2C14E" strokeWidth="1.2">
            <path d="M97 36 L97 80" />
            <path d="M123 35 L123 80" />
          </g>
        </g>
      );
    case "khalid":
      return (
        <g>
          <path d="M66 90 C62 44 90 28 110 28 C130 28 158 44 154 90 C146 70 128 64 110 64 C92 64 74 70 66 90 Z" fill="#F7F6F0" stroke="#E4E2D8" strokeWidth="2" />
          <ellipse cx="110" cy="50" rx="42" ry="9" fill="none" stroke="#1E1E1E" strokeWidth="5" />
          <ellipse cx="110" cy="58" rx="44" ry="9" fill="none" stroke="#1E1E1E" strokeWidth="5" />
        </g>
      );
    case "dolly":
      return (
        <g>
          <path d="M74 66 C74 30 92 20 110 30 C128 20 146 30 146 66 Z" fill="#A86A34" />
          <path d="M76 58 L144 58" stroke="#5A3418" strokeWidth="6" />
          <ellipse cx="110" cy="66" rx="72" ry="12" fill="#8B5A2B" />
          <path d="M40 64 Q110 84 180 64" stroke="#6E4520" strokeWidth="3" fill="none" />
        </g>
      );
    case "mick":
      return (
        <g>
          <path d="M72 70 C72 38 148 38 148 70 Z" fill="#3FA7A0" />
          <path d="M56 72 Q110 58 164 72 L158 82 Q110 70 62 82 Z" fill="#2E8C86" />
          <rect x="84" y="50" width="22" height="12" rx="5" fill="#1E1E1E" />
          <rect x="114" y="50" width="22" height="12" rx="5" fill="#1E1E1E" />
          <path d="M106 55 L114 55" stroke="#1E1E1E" strokeWidth="3" />
        </g>
      );
  }
}

function FacialHair({ id }: { id: GuestId }) {
  switch (id) {
    case "paaji":
      return (
        <g fill="#3A2E2A">
          <path d="M74 100 C74 140 92 160 110 160 C128 160 146 140 146 100 C140 120 128 124 110 124 C92 124 80 120 74 100 Z" />
          <path d="M94 118 C100 114 120 114 126 118 C120 122 100 122 94 118 Z" />
        </g>
      );
    case "khalid":
      return (
        <g fill="#241B18">
          <path d="M96 116 C102 113 118 113 124 116 C118 119 102 119 96 116 Z" />
          <path d="M100 132 C104 142 116 142 120 132 C116 136 104 136 100 132 Z" />
        </g>
      );
    case "hamish":
      return <path d="M78 112 C82 138 96 146 110 146 C124 146 138 138 142 112 C134 126 124 130 110 130 C96 130 86 126 78 112 Z" fill="#C2552B" opacity=".85" />;
    case "mick":
      return <path d="M82 118 C88 136 100 142 110 142 C120 142 132 136 138 118 C130 128 122 132 110 132 C98 132 90 128 82 118 Z" fill="#B88A3A" opacity=".45" />;
    default:
      return null;
  }
}

function Outfit({ id, look }: { id: GuestId; look: Look }) {
  const bottom = look.long ? 344 : 300;
  const body = `M48 ${bottom} C48 190 72 150 110 150 C148 150 172 190 172 ${bottom} Z`;
  return (
    <g>
      <path d={body} fill={look.robe} />
      <path d={`M110 150 C96 200 96 260 100 ${bottom} L120 ${bottom} C124 260 124 200 110 150 Z`} fill={look.robeShade} opacity=".35" />
      {id === "paaji" && (
        <g>
          <path d="M110 150 L110 215" stroke="#D9CBB3" strokeWidth="3" />
          <circle cx="110" cy="178" r="3" fill="#C9874A" />
          <circle cx="110" cy="194" r="3" fill="#C9874A" />
        </g>
      )}
      {id === "ngozi" && (
        <g fill="#2E9E5B">
          {[[80, 200], [130, 190], [100, 240], [150, 250], [70, 290], [120, 300], [90, 330], [150, 320]].map(([x, y]) => (
            <g key={`${x}-${y}`}>
              <circle cx={x} cy={y} r="10" />
              <circle cx={x} cy={y} r="4" fill="#F2C14E" />
            </g>
          ))}
        </g>
      )}
      {id === "hamish" && (
        <g>
          <path d="M96 152 L110 200 L124 152 Z" fill="#F4F1EA" />
          <path d="M84 156 C96 170 124 170 136 156 L132 236 L120 236 L120 176 L100 176 L100 236 L88 236 Z" fill="#2F5D3A" />
          <path d="M100 176 L100 236 M120 176 L120 236" stroke="#C8371E" strokeWidth="2" />
        </g>
      )}
      {id === "khalid" && <path d="M110 152 L110 200" stroke="#E4E2D8" strokeWidth="3" />}
      {id === "dolly" && (
        <g>
          <path d="M90 154 L130 154 L110 186 Z" fill="#C8371E" />
          <circle cx="104" cy="162" r="2" fill="#fff" />
          <circle cx="116" cy="164" r="2" fill="#fff" />
          <rect x="60" y="284" width="100" height="10" fill="#5A3418" />
          <rect x="102" y="282" width="16" height="14" rx="2" fill="#F2C14E" />
        </g>
      )}
      {id === "mick" && (
        <g>
          <path d="M90 150 C94 170 126 170 130 150" stroke={look.skin} strokeWidth="10" fill="none" />
          <path d="M52 270 L168 270 L172 304 L114 304 L110 292 L106 304 L48 304 Z" fill="#2F7FB8" />
          <path d="M70 284 L90 284 M130 284 L150 284" stroke="#F2F2F2" strokeWidth="3" />
        </g>
      )}
    </g>
  );
}

export function GuestArt({ id, mood }: { id: GuestId; mood: Mood }) {
  const look = LOOKS[id];
  const sleeve = id === "mick" ? look.skin : id === "hamish" ? "#66492D" : look.robeShade;
  const mouthColor = id === "paaji" ? "#F4EBDD" : "#5A2A1E";
  const mouthY = id === "paaji" ? 128 : 124;
  return (
    <svg className="guest-svg" width="220" height="360" viewBox="0 0 220 360" aria-hidden="true">
      <g className="leg leg-a">
        <rect x="88" y="285" width="18" height="62" rx="8" fill={look.legA} />
        <ellipse cx="94" cy="350" rx="16" ry="8" fill={look.shoe} />
      </g>
      <g className="leg leg-b">
        <rect x="114" y="285" width="18" height="62" rx="8" fill={look.legB} />
        <ellipse cx="126" cy="350" rx="16" ry="8" fill={look.shoe} />
      </g>
      <BackLayer id={id} />
      <Outfit id={id} look={look} />
      <g className="arm arm-a">
        <path d="M60 172 C46 200 44 240 50 268" stroke={sleeve} strokeWidth="18" fill="none" strokeLinecap="round" />
        <circle cx="50" cy="276" r="9" fill={look.skin} />
      </g>
      <g className="arm arm-b">
        <path d="M160 172 C174 200 176 240 170 268" stroke={sleeve} strokeWidth="18" fill="none" strokeLinecap="round" />
        <circle cx="170" cy="276" r="9" fill={look.skin} />
      </g>
      <rect x="98" y="128" width="24" height="26" rx="8" fill={look.shade} />
      <ellipse cx="72" cy="102" rx="6" ry="10" fill={look.shade} />
      <ellipse cx="148" cy="102" rx="6" ry="10" fill={look.shade} />
      <ellipse cx="110" cy="98" rx="38" ry="42" fill={look.skin} />
      <FacialHair id={id} />
      <Eyes mood={mood} />
      <Brows mood={mood} color={look.brow} />
      <path d="M110 98 Q106 108 112 110" stroke={look.shade} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {mood === "happy" && (
        <g fill="#E8735A" opacity=".35">
          <ellipse cx="88" cy="112" rx="7" ry="4" />
          <ellipse cx="132" cy="112" rx="7" ry="4" />
        </g>
      )}
      <Mouth mood={mood} y={mouthY} color={mouthColor} />
      <Headwear id={id} />
    </svg>
  );
}
