import type { ReactNode } from 'react'

export interface ModalContent {
  title: string
  body: ReactNode
  emoji?: string
}

interface ModalProps {
  modal: ModalContent | null
  onClose: () => void
}

/**
 * Pixel-styled modal used for level-up, combo and achievement celebrations.
 */
function Modal({ modal, onClose }: ModalProps) {
  if (!modal) return null

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={modal.title}
      onClick={onClose}
    >
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        {modal.emoji && <div className="modal-emoji">{modal.emoji}</div>}
        <h2 className="modal-title">{modal.title}</h2>
        <div className="modal-body">{modal.body}</div>
        <button className="btn modal-close" onClick={onClose}>
          OK
        </button>
      </div>
    </div>
  )
}

export default Modal
