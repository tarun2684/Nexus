export default function ErrorNote({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="error-note" role="alert">
      <span>{message}</span>
      <button type="button" className="btn ghost" onClick={onRetry}>Retry</button>
    </div>
  )
}
