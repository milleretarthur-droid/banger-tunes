"use client";

/** Vinyle noir qui se remplit de rouge en rond, avec le pourcentage au centre. */
export default function VinylProgress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.floor((value / max) * 100))) : 0;
  return (
    <div className="vp" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className="vp-disc" style={{ ["--p" as string]: pct }}>
        <span className="vp-label">{pct}%</span>
      </div>
      <span className="vp-text">{label} : {value.toLocaleString()} / {max.toLocaleString()}</span>
    </div>
  );
}
