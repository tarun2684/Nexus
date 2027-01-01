export interface Notice { message: string; type: 'success' | 'error' }

export default function Toast({ message, type }: Notice) {
  return <div className={`toast ${type}`} role={type === 'error' ? 'alert' : 'status'}>{message}</div>
}
