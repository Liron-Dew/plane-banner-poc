export function DepartureLoader({ onSkip }) {
  return (
    <div className="option-loading departure-loader">
      <div className="departure-loader-inner">
        <p role="status">Loading flight experience…</p>
        <span className="departure-loader-progress" aria-hidden="true" />
        {onSkip && <button type="button" className="departure-skip" onClick={onSkip}>Skip intro</button>}
      </div>
    </div>
  );
}
