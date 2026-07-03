import { Panel } from "../../components/Panel";

const STEPS = [
  { n: 1, title: "CSI Input", text: "Channel State Information collected from the WiFi antenna array." },
  { n: 2, title: "Phase Sanitization", text: "Remove hardware-specific noise and normalize signal phase." },
  { n: 3, title: "Modality Translation", text: "Convert WiFi signals to a visual representation using a CNN." },
  { n: 4, title: "Pose Network", text: "Extract human pose keypoints and body-part segmentation." },
  { n: 5, title: "Wireframe Output", text: "Generate the final human-pose wireframe visualization." },
];

/** Static pipeline diagram (SVG) — mirrors docs/architecture.md's sensing flow. */
export function ArchitecturePage() {
  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">System Architecture</h1>

      <Panel>
        <svg viewBox="0 0 900 300" className="w-full">
          {/* Wi-Fi sources */}
          {["Wi-Fi Transmitters", "Wi-Fi Receivers", "Wi-Fi Sensors"].map((label, i) => (
            <g key={label}>
              <rect x={20} y={30 + i * 90} width={150} height={60} rx={10} fill="none" stroke="currentColor" strokeWidth={1.5} />
              <text x={95} y={55 + i * 90} textAnchor="middle" fontSize={13} fill="currentColor">
                {label.split(" ")[0]}
              </text>
              <text x={95} y={73 + i * 90} textAnchor="middle" fontSize={13} fill="currentColor">
                {label.split(" ")[1]}
              </text>
              <line x1={170} y1={60 + i * 90} x2={280} y2={150} stroke="currentColor" strokeDasharray="5 4" opacity={0.6} />
            </g>
          ))}
          <text x={225} y={135} fontSize={10} fill="currentColor" opacity={0.6}>raw Wi-Fi signals</text>

          {/* pipeline blocks */}
          <rect x={290} y={115} width={150} height={70} rx={10} fill="none" stroke="currentColor" strokeWidth={1.5} />
          <text x={365} y={145} textAnchor="middle" fontSize={13} fill="currentColor">CSI Phase</text>
          <text x={365} y={163} textAnchor="middle" fontSize={13} fill="currentColor">Sanitization</text>

          <line x1={440} y1={150} x2={480} y2={150} stroke="currentColor" markerEnd="url(#arrow)" />

          <rect x={485} y={115} width={160} height={70} rx={10} fill="none" stroke="currentColor" strokeWidth={1.5} />
          <text x={565} y={145} textAnchor="middle" fontSize={13} fill="currentColor">Modality Translation</text>
          <text x={565} y={163} textAnchor="middle" fontSize={13} fill="currentColor">Network</text>

          <line x1={645} y1={150} x2={700} y2={150} stroke="currentColor" markerEnd="url(#arrow)" />

          {/* outputs */}
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <line x1={700} y1={150} x2={730} y2={60 + i * 90} stroke="currentColor" opacity={0.6} />
              <circle cx={760} cy={45 + i * 90} r={9} fill="none" stroke="currentColor" />
              <line x1={760} y1={54 + i * 90} x2={760} y2={85 + i * 90} stroke="currentColor" />
              <line x1={745} y1={65 + i * 90} x2={775} y2={65 + i * 90} stroke="currentColor" />
              <line x1={760} y1={85 + i * 90} x2={748} y2={105 + i * 90} stroke="currentColor" />
              <line x1={760} y1={85 + i * 90} x2={772} y2={105 + i * 90} stroke="currentColor" />
            </g>
          ))}
          <defs>
            <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 z" fill="currentColor" />
            </marker>
          </defs>
        </svg>
      </Panel>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((s) => (
          <Panel key={s.n}>
            <div className="mb-2 flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
              {s.n}
            </div>
            <h3 className="mb-1 text-sm font-semibold">{s.title}</h3>
            <p className="text-xs text-slate-500">{s.text}</p>
          </Panel>
        ))}
      </div>

      <p className="mt-4 text-sm text-slate-400">
        In WiSense this pipeline is realized by the sensing simulator → NestJS
        API → analytics provider chain described in docs/architecture.md; the
        neural stages arrive with real hardware integration (roadmap M5).
      </p>
    </div>
  );
}
